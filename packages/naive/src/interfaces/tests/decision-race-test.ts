#!/usr/bin/env node
// Tests two people working one decision at once against the real doors in packages/naive/src/engine/decisions.ts,
// replaying each bug path of the TLA+ model docs/design/models/decision/DecisionRace.tla. One door runs in its own
// process with pause-before-write.ts preloaded, which stops it after it has read the decision and before its first
// write; this process runs the door that lands in between; then the stopped door goes on. The rules checked are the
// model's: every decide or revise a door reported ok is the current answer or kept in versions (NoLostDecision), and
// merged names a version only when its target holds that version's answer (MergedMeansWritten). A last case kills a
// merge between its target write and its flag write and runs it again (Converges). Every venture is temporary.
//
//   node packages/naive/src/interfaces/tests/decision-race-test.ts

import { spawn } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { approve, merge, propose } from "../../engine/decisions.ts";

let failed = 0;
const expect = (name: string, ok: unknown, detail?: unknown): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };
const sleep = (ms: number) => new Promise((ok) => setTimeout(ok, ms));
const HOOK = new URL("./pause-before-write.ts", import.meta.url).pathname;
const DECISIONS = new URL("../../engine/decisions.ts", import.meta.url).pathname;
const D = "governance/decisions/price.decision.json";
const TARGET = "notes/price.json";
const roots: string[] = [];

type Decision = { status: string; version?: number; answer?: string | null; merged?: { version: number }; versions?: { version: number; status: string; answer?: string | null }[] };
type DoorOut = { ok: boolean; error?: string };
const json = (v: string, rel: string): Decision => JSON.parse(readFileSync(join(v, rel), "utf8"));
const target = (v: string): { answer?: string } | null => (existsSync(join(v, TARGET)) ? JSON.parse(readFileSync(join(v, TARGET), "utf8")) : null);

/** A venture with one person and one open decision whose answer merges into notes/price.json. */
function venture(): string {
  const v = mkdtempSync(join(tmpdir(), "decision-race-"));
  roots.push(v);
  mkdirSync(join(v, "people"), { recursive: true });
  writeFileSync(join(v, "venture.json"), JSON.stringify({ id: "race", name: "Race", type: "software-startup", parent: null, owner: "self", status: "active", phase: "discovery", layers: { purpose: true, knowledge: false, operations: false, evidence: false, governance: true, interface: false } }, null, 2));
  writeFileSync(join(v, "people/people.json"), JSON.stringify({ venture: "race", mode: "team", people: [{ id: "founder", name: "Torian", role: "founder" }, { id: "ops", name: "Ada", role: "operator" }] }, null, 2));
  const p = propose(v, { at: "governance", id: "price", question: "Which price do we charge?", applies_to: [{ file: TARGET, field: "answer" }] }, { agentId: "finance-agent" });
  if (!p.ok) throw p.error;
  return v;
}

/** Runs one door call in its own process, stopped before its first write until go() is called. */
function stopped(v: string, call: string, at?: string) {
  const gate = join(v, "..", `${v.split("/").at(-1)}-gate`);
  const env: NodeJS.ProcessEnv = { ...process.env, RACE_DIR: v, RACE_GATE: gate, ...(at ? { RACE_AT: at } : {}) };
  delete env.MENTURA_ACTOR_ID;
  const script = `import { approve, merge } from ${JSON.stringify(DECISIONS)}; const dir = ${JSON.stringify(v)}; process.stdout.write(JSON.stringify(${call}));`;
  const child = spawn(process.execPath, ["--import", HOOK, "--input-type=module", "-e", script], { env });
  let out = "", err = "", exited = false;
  child.stdout.on("data", (d) => { out += d; });
  child.stderr.on("data", (d) => { err += d; });
  const done = new Promise<{ code: number | null; result: DoorOut | null; err: string }>((ok) => child.on("close", (code) => { exited = true; let result: DoorOut | null = null; try { result = JSON.parse(out); } catch {} ok({ code, result, err }); }));
  const ready = async (): Promise<string | null> => {
    const end = Date.now() + 30000;
    while (!existsSync(`${gate}.ready`) && !exited && Date.now() < end) await sleep(10);
    return existsSync(`${gate}.ready`) ? readFileSync(`${gate}.ready`, "utf8") : null;
  };
  return { ready, done, go: () => writeFileSync(`${gate}.go`, ""), kill: () => child.kill("SIGKILL") };
}

/** NoLostDecision: the answer is the current one, or a decided version kept in versions. */
const kept = (d: Decision, answer: string): boolean => (d.status === "decided" && d.answer === answer) || (d.versions ?? []).some((s) => s.status === "decided" && s.answer === answer);
/** MergedMeansWritten: merged names the current version only when the target holds its answer. */
const mergedMeansWritten = (v: string): boolean => { const d = json(v, D); return d.merged?.version !== (d.version ?? 1) || target(v)?.answer === d.answer; };
const conflict = (r: DoorOut | null): boolean => !!r && !r.ok && /changed after you read it/.test(r.error ?? "");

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
} finally {
  for (const r of roots) { rmSync(r, { recursive: true, force: true }); rmSync(`${r}-gate.ready`, { force: true }); rmSync(`${r}-gate.go`, { force: true }); }
}

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
