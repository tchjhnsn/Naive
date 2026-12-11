#!/usr/bin/env node
// Tests two people working one decision at once against the real doors in packages/naive/src/engine/decisions.ts,
// replaying each bug path of the TLA+ model docs/design/models/decision/DecisionRace.tla. One door runs in its own
// process with pause-before-write.ts preloaded, which stops it after it has read the decision and before its first
// write; this process runs the door that lands in between; then the stopped door goes on. The rules checked are the
// model's: every decide or revise a door reported ok is the current answer or kept in versions (NoLostDecision), and
// merged names a version only when its target holds that version's answer (MergedMeansWritten). A fourth case kills a
// merge between its target write and its flag write and runs it again (Converges). Cases 5 and 6 replay the router's
// own write of a decision record (the Routers of the same model): stopped between its read and its write, or naming
// the version its caller read, it is refused when a door wrote the decision in between, and case 7 lands it while a
// merge holds the decision's lock (DecisionRaceRouterMerge.cfg). Case 8 sends the base from the command line and over
// the HTTP API. Case 9 replays docs/design/models/decision/DecisionRaceShared.tla: two decisions whose merges set two
// fields of one target, the later merge refused rather than writing the earlier one's field away. Every venture is
// temporary.
//
//   node packages/naive/src/interfaces/tests/decision-race-test.ts

import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { approve, merge, propose } from "../../engine/decisions.ts";
import { call } from "../../router/router.ts";
import { route } from "../api/server.ts";

let failed = 0;
const expect = (name: string, ok: unknown, detail?: unknown): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const HOOK = new URL("./pause-before-write.ts", import.meta.url).pathname;
const DECISIONS = new URL("../../engine/decisions.ts", import.meta.url).pathname;
const ROUTER = new URL("../../router/router.ts", import.meta.url).pathname;
const MENTURA = new URL("../cli/mentura.ts", import.meta.url).pathname;
const D = "governance/decisions/price.decision.json";
// The router serves decisions/[id] at decisions/<id>.decision.json, so the router's cases propose there.
const RD = "decisions/price.decision.json";
const PLAN = "notes/plan.json";
const TARGET = "notes/price.json";
const roots: string[] = [];

type Decision = { status: string; version?: number; answer?: string | null; merged?: { version: number }; versions?: { version: number; status: string; answer?: string | null }[] };
type DoorOut = { ok: boolean; error?: string };
const json = (v: string, rel: string): Decision => JSON.parse(readFileSync(join(v, rel), "utf8"));
const target = (v: string): { answer?: string } | null => (existsSync(join(v, TARGET)) ? JSON.parse(readFileSync(join(v, TARGET), "utf8")) : null);

/** A venture with one person and one open decision whose answer merges into notes/price.json. */
function venture(at: string | null = "governance"): string {
  const v = mkdtempSync(join(tmpdir(), "decision-race-"));
  roots.push(v);
  mkdirSync(join(v, "people"), { recursive: true });
  writeFileSync(join(v, "venture.json"), JSON.stringify({ id: "race", name: "Race", type: "software-startup", parent: null, owner: "self", status: "active", phase: "discovery", layers: { purpose: true, knowledge: false, operations: false, evidence: false, governance: true, interface: false } }, null, 2));
  writeFileSync(join(v, "people/people.json"), JSON.stringify({ venture: "race", mode: "team", people: [{ id: "founder", name: "Torian", role: "founder" }, { id: "ops", name: "Ada", role: "operator" }] }, null, 2));
  const p = propose(v, { ...(at ? { at } : {}), id: "price", question: "Which price do we charge?", applies_to: [{ file: TARGET, field: "answer" }] }, { agentId: "finance-agent" });
  if (!p.ok) throw p.error;
  return v;
}

/** Runs one door call in its own process, stopped before its first write until go() is called. */
function stopped(v: string, call: string, at?: string, gateName?: string) {
  const gate = join(v, "..", gateName ?? `${v.split("/").at(-1)}-gate`);
  const env: NodeJS.ProcessEnv = { ...process.env, RACE_DIR: v, RACE_GATE: gate, ...(at ? { RACE_AT: at } : {}) };
  delete env.MENTURA_ACTOR_ID;
  const script = `import { approve, merge } from ${JSON.stringify(DECISIONS)}; import { call } from ${JSON.stringify(ROUTER)}; const dir = ${JSON.stringify(v)}; process.stdout.write(JSON.stringify(await ${call}));`;
  const child = spawn(process.execPath, ["--import", HOOK, "--input-type=module", "-e", script], { env });
  let out = "", err = "", exited = false;
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { err += d; });
  const done = new Promise<{ code: number | null; result: DoorOut | null; err: string }>((ok) => child.on("close", (code) => { exited = true; let result: DoorOut | null = null; try { result = JSON.parse(out); } catch {} ok({ code, result, err }); }));
  const ready = async (): Promise<string | null> => {
    const end = Date.now() + 30000;
    while (!exited && Date.now() < end) {
      if (existsSync(`${gate}.ready`)) {
        const text = readFileSync(`${gate}.ready`, "utf8");
        if (text) return text;
      }
      await sleep(10);
    }
    return existsSync(`${gate}.ready`) ? readFileSync(`${gate}.ready`, "utf8") : null;
  };
  return { ready, done, go: () => writeFileSync(`${gate}.go`, ""), kill: () => child.kill("SIGKILL") };
}

/** NoLostDecision: the answer is the current one, or a decided version kept in versions. */
const kept = (d: Decision, answer: string): boolean => (d.status === "decided" && d.answer === answer) || (d.versions ?? []).some((s) => s.status === "decided" && s.answer === answer);
/** MergedMeansWritten: merged names the current version only when the target holds its answer. */
const mergedMeansWritten = (v: string): boolean => { const d = json(v, D); return d.merged?.version !== (d.version ?? 1) || target(v)?.answer === d.answer; };
/** MergedMeansWritten for the router's decision file. */
const mergedMeansWritten2 = (v: string): boolean => { const d = json(v, RD); return d.merged?.version !== (d.version ?? 1) || target(v)?.answer === d.answer; };
const conflict = (r: DoorOut | null): boolean => !!r && !r.ok && /changed after you read it/.test(r.error ?? "");
/** The router's refusal of a write over a record that moved since the version it decided from. */
const moved = (r: DoorOut | null): boolean => !!r && !r.ok && /changed while this was being checked/.test(r.error ?? "");
/** A router write of the decision as a person, deciding it with this answer, from the record as given. */
const decideInput = (d: Decision & { provenance?: Record<string, unknown> }, answer: string, by: string) => ({ ...d, status: "decided", answer, provenance: { ...(d.provenance ?? {}), approved_by: by } });

try {
  // 1. Two people approve an open decision at once. Before the fix both were told their answer was decided, and the
  // later write replaced the earlier one, which survived only in provenance.
  {
    const v = venture();
    const ada = stopped(v, `approve(dir, "price", { by: "Ada", answer: "monthly" })`);
    const at = await ada.ready();
    expect("1. Ada's approve has read the open decision and stopped before writing", at !== null, at);
    const torian = approve(v, "price", { by: "Torian", answer: "yearly" });
    expect("1. Torian's approve lands in between", torian.ok, torian);
    ada.go();
    const a = await ada.done;
    const d = json(v, D);
    expect("1. every approval a door reported ok is the answer or kept in versions", (!torian.ok || kept(d, "yearly")) && (!a.result?.ok || kept(d, "monthly")), { d, ada: a.result, err: a.err });
    expect("1. Ada is told the decision changed after she read it, and nothing she decided was written", conflict(a.result) && d.answer === "yearly" && (d.version ?? 1) === 1, { ada: a.result, d });
  }

  // 2. A revise lands between a merge's read and its write. Before the fix the merge wrote the version it had read back
  // over the revise, so the revised answer was in neither the record nor its versions.
  {
    const v = venture();
    expect("2. Torian decides monthly", approve(v, "price", { by: "Torian", answer: "monthly" }).ok);
    const m = stopped(v, `merge(dir, "price", { by: "Torian" })`);
    const at = await m.ready();
    expect("2. the merge has read version 1 and stopped before writing", at !== null, at);
    const revise = approve(v, "price", { by: "Ada", answer: "yearly" });
    expect("2. Ada revises to yearly as version 2", revise.ok && json(v, D).version === 2, revise);
    m.go();
    const r = await m.done;
    const d = json(v, D);
    expect("2. the revise survives: yearly is the answer or kept", kept(d, "yearly"), { d, merge: r.result, err: r.err });
    expect("2. the stale merge is refused and writes nothing, not even its target", conflict(r.result) && target(v) === null && !d.merged, { merge: r.result, d, target: target(v) });
    expect("2. merged never names a version its target does not hold", mergedMeansWritten(v), { d, target: target(v) });
    const again = merge(v, "price", { by: "Torian" });
    expect("2. merging again merges version 2 with its answer", again.ok && json(v, D).merged?.version === 2 && target(v)?.answer === "yearly", { again, target: target(v) });
  }

  // 3. A stale merge goes on after a newer version was merged. Before the fix it wrote version 1's answer into the
  // target and then version 1 back over the record, losing version 2.
  {
    const v = venture();
    expect("3. Torian decides monthly", approve(v, "price", { by: "Torian", answer: "monthly" }).ok);
    const m = stopped(v, `merge(dir, "price", { by: "Torian" })`);
    const at = await m.ready();
    expect("3. the first merge has read version 1 and stopped before writing", at !== null, at);
    const revise = approve(v, "price", { by: "Ada", answer: "yearly" });
    const newer = merge(v, "price", { by: "Torian" });
    expect("3. Ada revises to yearly and version 2 is merged", revise.ok && newer.ok && target(v)?.answer === "yearly", { revise, newer });
    m.go();
    const r = await m.done;
    const d = json(v, D);
    expect("3. version 2 survives: yearly is the answer or kept", kept(d, "yearly"), { d, merge: r.result, err: r.err });
    expect("3. the stale merge is refused, and the target still holds version 2's answer", conflict(r.result) && target(v)?.answer === "yearly" && d.merged?.version === 2, { merge: r.result, d, target: target(v) });
    expect("3. merged names version 2 and the target holds its answer", mergedMeansWritten(v), { d, target: target(v) });
  }

  // 4. A merge dies after writing its target and before setting merged, holding the decision's lock. Running it again
  // takes the dead holder's lock, writes the target again and sets merged.
  {
    const v = venture();
    expect("4. Torian decides monthly", approve(v, "price", { by: "Torian", answer: "monthly" }).ok);
    const m = stopped(v, `merge(dir, "price", { by: "Torian" })`, D);
    const at = await m.ready();
    expect("4. the merge has written its target and stopped before writing merged", at?.endsWith(D) && target(v)?.answer === "monthly" && !json(v, D).merged, { at, target: target(v) });
    m.kill();
    await m.done;
    const again = merge(v, "price", { by: "Torian" });
    expect("4. running the merge again converges: merged version 1, target monthly", again.ok && json(v, D).merged?.version === 1 && target(v)?.answer === "monthly" && mergedMeansWritten(v), { again, d: json(v, D) });
  }
  // 5. The router's own write of a decision record (mentura decisions/<id> write) reads the record, decides through
  // the decision kind's admission and writes later. Torian's approve lands in between. Before the fix the router
  // wrote the record it had built over Torian's answer, and both were told they had decided.
  {
    const v = venture(null);
    const open = json(v, RD);
    const input = decideInput(open, "monthly", "Ada");
    const ada = stopped(v, `call({ venture: "race", workspace: dir, route: "decisions/price", action: "write", actor: "person", input: ${JSON.stringify(input)} })`);
    const at = await ada.ready();
    expect("5. Ada's router write has read the open decision and stopped before writing", at !== null, at);
    const torian = approve(v, "price", { by: "Torian", answer: "yearly" });
    expect("5. Torian's approve lands in between", torian.ok, torian);
    ada.go();
    const a = await ada.done;
    const d = json(v, RD);
    expect("5. every decision a write reported ok is the answer or kept in versions", (!torian.ok || kept(d, "yearly")) && (!a.result?.ok || kept(d, "monthly")), { d, ada: a.result, err: a.err });
    expect("5. the router refuses Ada's write and writes nothing over Torian's answer", moved(a.result) && d.answer === "yearly", { ada: a.result, d });
  }

  // 6. A caller that read the decision names the version it read (base, the source.version of its read): a door
  // wrote the decision since, so the router refuses the write even though nothing raced inside the router.
  {
    const v = venture(null);
    const read = await call({ venture: "race", workspace: v, route: "decisions/price", action: "read", actor: "person" }) as { ok: boolean; result: Decision; source?: { version?: string } };
    expect("6. a read names the version it read", read.ok && typeof read.source?.version === "string", read);
    const torian = approve(v, "price", { by: "Torian", answer: "yearly" });
    expect("6. Torian approves after Ada read", torian.ok, torian);
    const ada = await call({ venture: "race", workspace: v, route: "decisions/price", action: "write", actor: "person", base: read.source?.version, input: decideInput(read.result, "monthly", "Ada") } as Parameters<typeof call>[0]) as DoorOut;
    const d = json(v, RD);
    expect("6. a write naming the version Ada read is refused, and Torian's answer stands", moved(ada) && d.answer === "yearly", { ada, d });
    const fresh = await call({ venture: "race", workspace: v, route: "decisions/price", action: "read", actor: "person" }) as { ok: boolean; result: Decision; source?: { version?: string } };
    const again = await call({ venture: "race", workspace: v, route: "decisions/price", action: "write", actor: "person", base: fresh.source?.version, input: { ...fresh.result, question: "Which price do we charge first?" } } as Parameters<typeof call>[0]) as DoorOut;
    expect("6. a write naming the version it read now goes through", again.ok && (json(v, RD) as Decision & { question?: string }).question === "Which price do we charge first?", again);
  }

  // 7. The router's write lands while a merge holds the decision's lock, between its target write and its flag write
  // (DecisionRaceRouterMerge.cfg). Before the fix the router took only the connector's lock beside the file, so it
  // wrote at once and the merge's flag write put the version it had loaded back over it. Now the router waits for the
  // record's lock and then finds the record moved.
  {
    const v = venture(null);
    expect("7. Torian decides monthly", approve(v, "price", { by: "Torian", answer: "monthly" }).ok);
    const m = stopped(v, `merge(dir, "price", { by: "Torian" })`, RD);
    const at = await m.ready();
    expect("7. the merge has written its target and stopped before writing merged", !!at?.endsWith(RD) && target(v)?.answer === "monthly", at);
    const edit = { ...json(v, RD), question: "Which price do we charge first?" };
    // Stop Ada at the record lock, after she has read the decision and before she waits on the lock the merge
    // holds. A fixed sleep loses the race when loading the router takes longer than the sleep: the merge finishes
    // and Ada then writes the record she finds, which is the failure this case exists to refuse.
    const lock = `${createHash("sha256").update(RD).digest("hex").slice(0, 16)}.lock`;
    const ada = stopped(v, `call({ venture: "race", workspace: dir, route: "decisions/price", action: "write", actor: "person", input: ${JSON.stringify(edit)} })`, lock, `${v.split("/").at(-1)}-ada`);
    const held = await ada.ready();
    expect("7. the router write has read the decision and is waiting on its lock", !!held?.endsWith(lock), held);
    m.go();
    const r = await m.done;
    ada.go();
    const a = await ada.done;
    const d = json(v, RD) as Decision & { question?: string };
    expect("7. the merge goes on and merged names the version its target holds", !!r.result?.ok && mergedMeansWritten2(v), { merge: r.result, d });
    expect("7. a router write reported ok is in the record", !a.result?.ok || d.question === "Which price do we charge first?", { ada: a.result, err: a.err, d });
    expect("7. the router write is refused, because the merge moved the record", moved(a.result), { ada: a.result, err: a.err });
  }

  // 8. The same base from the command line (--base) and over the HTTP API (If-Match): a version Ada read before
  // Torian approved is refused, and the version read now goes through.
  {
    const v = venture(null);
    const read = await call({ venture: "race", workspace: v, route: "decisions/price", action: "read", actor: "person" }) as { result: Decision & { question?: string }; source?: { version?: string } };
    const stale = read.source?.version ?? "";
    expect("8. Torian approves after Ada read", approve(v, "price", { by: "Torian", answer: "yearly" }).ok);
    const inputFile = join(v, "..", `${v.split("/").at(-1)}-input.json`);
    roots.push(inputFile);
    writeFileSync(inputFile, JSON.stringify(decideInput(read.result, "monthly", "Ada")));
    const env: NodeJS.ProcessEnv = { ...process.env, MENTURA_WORKSPACE: v };
    delete env.MENTURA_ACTOR_ID;
    const cli = spawnSync(process.execPath, [MENTURA, "decisions/price", "write", "--venture", "race", "--as", "person", "--input", inputFile, "--base", stale], { encoding: "utf8", env });
    expect("8. mentura decisions/price write --base <the version Ada read> is refused and writes nothing", cli.status === 1 && /changed while this was being checked/.test(cli.stderr) && json(v, RD).answer === "yearly", { status: cli.status, stderr: cli.stderr });
    const was = process.env.MENTURA_WORKSPACE;
    process.env.MENTURA_WORKSPACE = v;
    try {
      const fresh = await call({ venture: "race", workspace: v, route: "decisions/price", action: "read", actor: "person" }) as { result: Decision & { question?: string }; source?: { version?: string } };
      const edit = { ...fresh.result, question: "Which price do we charge first?" };
      const [code, out] = await route("PUT", "/ventures/race/decisions/price", edit, { "if-match": `"${stale}"` }) as [number, DoorOut];
      expect("8. PUT with If-Match naming the version Ada read is refused and writes nothing", !out.ok && /changed while this was being checked/.test(out.error ?? "") && (json(v, RD) as Decision & { question?: string }).question === "Which price do we charge?", { code, out });
      const [code2, out2] = await route("PUT", "/ventures/race/decisions/price", edit, { "if-match": `"${fresh.source?.version}"` }) as [number, DoorOut];
      expect("8. PUT with If-Match naming the version read now is not refused as moved", !moved(out2), { code2, out2 });
    } finally {
      if (was === undefined) delete process.env.MENTURA_WORKSPACE; else process.env.MENTURA_WORKSPACE = was;
    }
  }

  // 9. Two decisions merge into two fields of one target. The first merge has read the target and stopped; the second
  // merges whole; the first goes on. Before the fix it wrote back the target it had read, so the second decision said
  // merged while its field was gone (DecisionRaceShared.tla, MergedMeansWritten).
  {
    const v = venture();
    for (const [id, field, answer] of [["price", "price", "monthly"], ["term", "term", "yearly"]]) {
      if (id !== "price") { const p = propose(v, { at: "governance", id, question: `Which ${field}?`, applies_to: [{ file: PLAN, field }] }, { agentId: "finance-agent" }); if (!p.ok) throw p.error; }
      expect(`9. Torian decides ${id}`, approve(v, id, { by: "Torian", answer }).ok);
    }
    // price merges into PLAN too: point its applies_to there before it is merged.
    const priceFile = join(v, D);
    writeFileSync(priceFile, JSON.stringify({ ...json(v, D), applies_to: [{ file: PLAN, field: "price" }] }, null, 2) + "\n");
    const first = stopped(v, `merge(dir, "price", { by: "Torian" })`);
    const at = await first.ready();
    expect("9. the price merge has read the target and stopped before writing", at !== null, at);
    const term = merge(v, "term", { by: "Torian" });
    expect("9. the term merge lands in between", term.ok, term);
    first.go();
    const r = await first.done;
    const plan = JSON.parse(readFileSync(join(v, PLAN), "utf8")) as { price?: string; term?: string };
    const termMerged = (json(v, "governance/decisions/term.decision.json").merged?.version ?? 0) === 1;
    expect("9. a decision that says merged still has its field in the target", !termMerged || plan.term === "yearly", { plan, merge: r.result, err: r.err });
    expect("9. the price merge is refused and writes nothing", !!r.result && !r.result.ok && plan.price === undefined && !json(v, D).merged, { merge: r.result, plan });
    const again = merge(v, "price", { by: "Torian" });
    const after = JSON.parse(readFileSync(join(v, PLAN), "utf8")) as { price?: string; term?: string };
    expect("9. merging price again keeps both fields", again.ok && after.price === "monthly" && after.term === "yearly", { again, after });
  }
} finally {
  for (const r of roots) { rmSync(r, { recursive: true, force: true }); rmSync(`${r}-gate.ready`, { force: true }); rmSync(`${r}-gate.go`, { force: true }); }
}

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
