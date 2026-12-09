// Tests naive recipes search (packages/naive/src/router/orchestration/recipe-search.ts), the verifier of autoresearch
// build plan item 10: a fixture venture improves with no model. The search steps the example recipe's knobs, each step
// an experiment write scored by the router; it keeps at least one, the tip's dev loss falls, and the tip differs from the
// start only in knob values. Also: every step is an agent's (knob-search), so a keep is held as a draft and the live
// recipe is unchanged; the evaluator alone writes the log; no candidate is scored twice; the search stops when the
// plan's dev budget is spent; and it refuses with no plan. The ventures are temporary folders, and no model is set.
//
//   node packages/naive/src/interfaces/tests/recipe-search-test.ts

import { spawn, spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { signalId } from "../../core/signal-id.ts";
import { record } from "../../core/provenance.ts";
import { planRecipe } from "../../engine/recipes/eval-set.ts";
import { knobsIn, setKnob } from "../../engine/recipes/knobs.ts";
import { claimFile } from "../../core/effect/durable.ts";
import { Refused } from "../../core/effect/errors.ts";
import { search, searchDurable } from "../../router/orchestration/recipe-search.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
const repo = fileURLToPath(new URL("../../../../../", import.meta.url));
const example = readFileSync(join(repo, "packages/naive/src/records/examples/signals/competitors/[id]/signals.recipe.ts"), "utf8");
const PATTERN = "competitors/[id]/signals";
const DAY = 86_400_000;
const sha = (s: string) => createHash("sha256").update(s).digest("hex");
const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");
const tmp = mkdtempSync(join(tmpdir(), "naive-recipe-search-"));
for (const k of ["MENTURA_MODEL", "MENTURA_ACTOR", "MENTURA_ACTOR_ID"]) delete process.env[k];

// The four competitors of the recipe route test: each round reported by two producers, a low-rated duplicate, a rumor.
const ROUNDS: Record<string, [string, string][]> = {
  "alpha-robotics": [["seed", "2024-02-05"], ["series-a", "2024-11-11"], ["series-b", "2025-09-01"]],
  "beta-labs": [["seed", "2024-03-18"], ["series-a", "2025-02-10"]],
  "gamma-ai": [["seed", "2024-01-22"], ["series-a", "2024-08-19"], ["series-b", "2025-05-05"]],
  "delta-works": [["seed", "2024-04-15"], ["series-a", "2025-07-14"]],
};

/** A venture with two signal libraries, the example recipe live as a person's, and a plan with this dev budget. */
async function venture(name: string, budget: number | null): Promise<string> {
  const dir = join(tmp, name);
  const signal = (subject: string, producer: string, series: string, time: string, lag: number, rating: [string, number] = ["B", 2]) => {
    const body = { type: "competitor-funding@1.0", producer, subject, time, observed: iso(Date.parse(`${time}T00:00:00Z`) + lag * DAY),
      props: { org: { name: subject }, round: { series, amount: 1000000, currency: "USD" } }, rating: { reliability: rating[0], credibility: rating[1] }, cites: [] };
    return { ...body, id: signalId(body) };
  };
  const put = (root: string, s: ReturnType<typeof signal>) => {
    const f = join(dir, root, "signals/competitor-funding", s.subject, `${s.time}-${s.id}.json`);
    mkdirSync(dirname(f), { recursive: true });
    writeFileSync(f, JSON.stringify(s, null, 2) + "\n");
  };
  mkdirSync(join(dir, "knowledge"), { recursive: true });
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: name, name, parent: null, phase: "discovery", owner: "self", status: "active",
    layers: { purpose: false, knowledge: { location: "knowledge/" }, operations: false, evidence: false } }) + "\n");
  writeFileSync(join(dir, "knowledge/sources.json"), JSON.stringify({ sources: [
    { id: "lib-a", connector: "filesystem", root: "libs/a", writes: "none", carries: "signals" },
    { id: "lib-b", connector: "filesystem", root: "libs/b", writes: "none", carries: "signals" },
  ], records: {} }, null, 2));
  for (const [subject, rounds] of Object.entries(ROUNDS)) {
    for (const [series, time] of rounds) { put("libs/a", signal(subject, "lib-a/research", series, time, 2)); put("libs/b", signal(subject, "lib-b/news", series, time, 20)); }
    put("libs/a", signal(subject, "lib-a/research", "seed", iso(Date.parse(`${rounds[0][1]}T00:00:00Z`) - 10 * DAY).slice(0, 10), 15, ["D", 4]));
  }
  put("libs/a", signal("beta-labs", "lib-a/research", "series-b", "2025-08-04", 2));
  mkdirSync(join(dir, "competitors/[id]"), { recursive: true });
  writeFileSync(join(dir, `${PATTERN}.recipe.ts`), example);
  record(dir, { entity: `${PATTERN}.recipe.ts`, activity: "create", agent: { kind: "person", via: "cli", id: "founder" } });
  if (budget !== null) {
    const plan = await planRecipe(dir, PATTERN, { by: "founder", made: "2026-06-01T00:00:00Z", budgets: { dev_evaluations: budget, holdout_checks: 1 } });
    if (!plan.ok) throw new Error(`no plan: ${plan.errors.join("; ")}`);
  }
  return dir;
}
const lines = (dir: string) => existsSync(join(dir, `${PATTERN}.experiments.jsonl`)) ? readFileSync(join(dir, `${PATTERN}.experiments.jsonl`), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l)) : [];

try {
  // Refused: nothing scores a step without a plan.
  const bare = await venture("bare", null);
  const none = await search(bare, PATTERN);
  expect("refused: no eval plan, and nothing is written", !none.ok && /no eval plan/.test(String(none.error)) && lines(bare).length === 0, none);

  // The verifier: a fixture venture improves with no model.
  const dir = await venture("lab", 24);
  const r = await search(dir, PATTERN);
  const log = lines(dir);
  const keeps = r.steps.filter((s) => s.verdict === "keep");
  for (const s of r.steps) console.log(`      ${s.verdict.padEnd(7)}  ${s.knob} ${JSON.stringify(s.from)} -> ${JSON.stringify(s.to)}  ${s.reason}`);
  console.log(`      ${r.stopped}`);
  expect("search: it keeps at least one step and moves the tip", r.ok && r.kept >= 1 && keeps.length === r.kept && r.tip !== r.start && r.start === sha(example), r);
  const first = keeps[0]?.dev, last = keeps.at(-1)?.dev;
  expect("search: the tip's dev loss falls below the start's", !!first && !!last && first.tip_score !== null && last.score < first.tip_score, { first, last });
  const tipSource = readFileSync(join(dir, "_drafts", `${PATTERN.replace(/\//g, "__")}.recipe.ts.draft`), "utf8");
  const k0 = knobsIn(example), k1 = knobsIn(tipSource);
  let back = tipSource;
  if (k0.ok) for (const k of k0.knobs) { const e = setKnob(back, k.name, k.value); if (e.ok) back = e.source; }
  expect("search: the tip differs from the start only in knob values", k0.ok && k1.ok && sha(tipSource) === r.tip && back === example
    && JSON.stringify(k0.knobs.map((k) => k.name)) === JSON.stringify(k1.knobs.map((k) => k.name)) && JSON.stringify(k0.knobs.map((k) => k.value)) !== JSON.stringify(k1.knobs.map((k) => k.value)), { k0, k1 });
  expect("search: each knob step reports the value it left and the one it tried", r.steps.every((s) => ["min_rating", "raise_base", "raise_per_month"].includes(s.knob) && JSON.stringify(s.from) !== JSON.stringify(s.to)), r.steps);

  // Every step is a normal experiment write, an agent's.
  expect("writes: one experiment line per step, the evaluator's, naming the agent knob-search", log.length === r.steps.length
    && log.every((l, i) => l.candidate === r.steps[i].candidate && l.verdict === r.steps[i].verdict && l.actor?.kind === "agent" && l.actor?.id === "knob-search"), log.map((l) => [l.verdict, l.actor]));
  const prov = readFileSync(join(dir, "provenance.jsonl"), "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l));
  expect("writes: the log is written by the evaluator only", prov.filter((e) => e.entity === `${PATTERN}.experiments.jsonl`).every((e) => e.agent?.id === "evaluator"));
  expect("writes: a keep is held as a draft, and the live recipe is the person's, unchanged", readFileSync(join(dir, `${PATTERN}.recipe.ts`), "utf8") === example
    && existsSync(join(dir, "_drafts", `${PATTERN.replace(/\//g, "__")}.recipe.ts.draft.gate`)));
  expect("writes: no candidate is scored twice", new Set(log.map((l) => l.candidate)).size === log.length);
  expect("writes: the spent count matches the log's keeps and discards", r.spent === log.filter((l) => l.verdict === "keep" || l.verdict === "discard").length && r.spent <= 24, r);
  expect("search: it stops for a reason it names", r.ok && /no step kept|budget is spent|no step was kept/.test(r.stopped), r.stopped);

  // A search again from the tip writes nothing it has scored, and spends at most what is left.
  const again = await search(dir, PATTERN);
  const log2 = lines(dir);
  expect("again: a second search starts at the tip and scores no candidate twice", again.ok && again.start === r.tip && new Set(log2.map((l) => l.candidate)).size === log2.length, again);

  // The budget stops the search.
  const small = await venture("small", 2);
  const b = await search(small, PATTERN);
  expect("budget: the search stops when the plan's dev evaluations are spent", b.ok && b.spent === 2 && /budget is spent/.test(b.stopped)
    && lines(small).filter((l) => l.verdict === "keep" || l.verdict === "discard").length === 2, b);

  // Durable (EE-161, phase 12c): killed right after its first experiment write lands, the search resumes on the next
  // run, writes no step twice and ends where the plain search ended.
  const dur = await venture("durable", 24);
  writeFileSync(join(dur, "naive.config.json"), JSON.stringify({ durable: { engine: "sqlite" } }, null, 2) + "\n");
  const marker = join(tmp, "search-killed");
  const cli = (env: Record<string, string> = {}) => spawnSync("node", [join(repo, "packages/naive/src/router/orchestration/recipe-search.ts"), dur, PATTERN, "--json"], { encoding: "utf8", input: "", env: { ...process.env, ...env } });
  const died = cli({ NAIVE_DURABLE_KILL: `write/:${marker}` });
  expect("durable: the first run dies right after its first write lands", died.status !== 0 && existsSync(marker) && lines(dur).length === 1, { status: died.status, signal: died.signal, lines: lines(dur).length, err: died.stderr.slice(-400) });
  const resumed = cli();
  const rd = resumed.status === 0 ? JSON.parse(resumed.stdout) as typeof r : null;
  const dlog = lines(dur);
  expect("durable: the next run resumes and ends at the plain search's tip", !!rd && rd.ok && rd.tip === r.tip && rd.kept === r.kept && rd.steps.length === r.steps.length, { status: resumed.status, err: resumed.stderr.slice(-600), rd: rd && { tip: rd.tip, kept: rd.kept, steps: rd.steps.length }, want: { tip: r.tip, kept: r.kept, steps: r.steps.length } });
  expect("durable: no step is written twice, and the spent count matches the log", new Set(dlog.map((l) => l.candidate)).size === dlog.length && dlog.length === r.steps.length && rd?.spent === dlog.filter((l) => l.verdict === "keep" || l.verdict === "discard").length, { lines: dlog.length, spent: rd?.spent });
  expect("durable: the run is closed, so the next search starts afresh", !existsSync(join(dur, ".naive/durable-runs")) || readdirSync(join(dur, ".naive/durable-runs")).length === 0);

  // Two searches of one pattern at once on a durable engine. The first is held right after its first experiment write,
  // inside its run, so it holds the run's claim while the second starts. Before the claim both opened the run the file
  // held and drove it side by side (WorkflowRun.tla, ConcurrentDurable.cfg: OneProcessPerRun breaks).
  const race = await venture("race", 24);
  writeFileSync(join(race, "naive.config.json"), JSON.stringify({ durable: { engine: "sqlite" } }, null, 2) + "\n");
  const raceCli = (env: Record<string, string> = {}) => spawnSync("node", [join(repo, "packages/naive/src/router/orchestration/recipe-search.ts"), race, PATTERN, "--json"], { encoding: "utf8", input: "", env: { ...process.env, ...env } });
  const slow = spawn("node", [join(repo, "packages/naive/src/router/orchestration/recipe-search.ts"), race, PATTERN, "--json"], { env: { ...process.env, NAIVE_DURABLE_PAUSE: `write/:5000` }, stdio: ["ignore", "pipe", "pipe"] });
  let slowOut = "", slowErr = "";
  slow.stdout.on("data", (b: Buffer) => { slowOut += b.toString(); });
  slow.stderr.on("data", (b: Buffer) => { slowErr += b.toString(); });
  const slowDone = new Promise<number | null>((ok) => slow.on("close", ok));
  for (let i = 0; i < 800 && !/naive: paused after write\//.test(slowErr); i++) await new Promise((ok) => setTimeout(ok, 25));
  const second = raceCli();
  const slowCode = await slowDone;
  const rlog = lines(race);
  const rr = (() => { try { return slowCode === 0 ? JSON.parse(slowOut) as typeof r : null; } catch { return null; } })();
  expect("race: a second search of the pattern while the first runs is refused at once with exit 5, rule one-run, and writes nothing",
    /naive: paused after write\//.test(slowErr) && second.status === 5 && /refused \(one-run\): another process is running competitors\/\[id\]\/signals/.test(second.stderr), { status: second.status, out: second.stdout.slice(-300), err: second.stderr.slice(-400) });
  expect("race: the first search finishes alone, at the plain search's tip, and scores no candidate twice",
    !!rr && rr.ok && rr.tip === r.tip && rlog.length === r.steps.length && new Set(rlog.map((l) => l.candidate)).size === rlog.length, { slowCode, err: slowErr.slice(-400), lines: rlog.length, want: r.steps.length });
  expect("race: the claim is let go and the run is closed", !existsSync(claimFile(race, "recipes", PATTERN)) && readdirSync(join(race, ".naive/durable-runs")).length === 0);

  // The same refusal in process, with the claim held by a live process (this one), and a dead holder's claim taken.
  const held = claimFile(race, "recipes", PATTERN);
  writeFileSync(held, String(process.pid));
  const refused = await searchDurable(race, PATTERN).then(() => null, (e: unknown) => e);
  expect("held: a search whose claim a live process holds is refused before it opens a run, and opens none",
    refused instanceof Refused && refused.rule === "one-run" && readdirSync(join(race, ".naive/durable-runs")).filter((f) => f.endsWith(".json")).length === 0 && existsSync(held), String(refused));
  writeFileSync(held, String(spawnSync(process.execPath, ["-e", ""]).pid));
  const taken = await searchDurable(race, PATTERN);
  expect("held: a claim left by a process that died is taken, and the search goes ahead and lets it go", taken.ok && !existsSync(held), { ok: taken.ok, error: taken.error, held: existsSync(held) });

  // A factor that is not above 1 is refused.
  const bad = await search(small, PATTERN, { factor: 1 });
  expect("refused: a factor that is not above 1", !bad.ok && /above 1/.test(String(bad.error)), bad);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log(failed === 0 ? "\nall passed" : `\n${failed} failed`);
process.exit(failed === 0 ? 0 : 1);
