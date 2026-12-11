// A recipe for a pattern with no [id] (everything-ecosystem docs/design/AUTORESEARCH_RECORDS_2026-11-06.md, build
// plan items 5 and 9): competition/landscape is one record for the whole venture, folded from every heard signal
// whatever company each is about. A venture reads one filesystem library whose signal type field-round projects
// there. naive recipes init writes the starter; a pull renders the record through it with its receptions beside it,
// and a pull after a pull writes nothing; naive recipes plan freezes an eval set whose one subject is the pattern
// itself, and check and scoring run on it; past the horizon a pull labels each reception, and a pull that commits runs monitor;
// check-recipes agrees with every file; the probe estimate reads the one receptions file. The sandbox's lint refuses
// a literal that holds a company's id the record folds, and never the token that stands for the whole pattern.
//
//   node packages/naive/src/interfaces/tests/recipe-whole-test.ts

import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";
import { pull } from "../../router/orchestration/signals.ts";
import { checkRecipe, loadEvalSet, loadSignals, planRecipe, scoreExperiment } from "../../engine/recipes/eval-set.ts";
import { WHOLE, baselineRecord } from "../../engine/recipes/outcomes.ts";
import { projectedPatterns, subjectIn } from "../../engine/recipes/render.ts";
import { checkRecipes } from "../../checks/check-recipes.ts";
import { canonicalJson, signalId } from "../../core/signal-id.ts";
import { validateValue } from "../../records/validate.ts";
import type { Reception } from "../../records/types/records.d.ts";

const repo = new URL("../../../../../", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`); if (!ok) failed++; };
const show = (r: unknown): string => String(JSON.stringify(r)).slice(0, 800);
const ws = mkdtempSync(join(tmpdir(), "recipe-whole-test-"));
const env: NodeJS.ProcessEnv = { ...process.env, MENTURA_WORKSPACE: ws };
for (const k of ["MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_PERSON", "MENTURA_MODEL"]) { delete env[k]; delete process.env[k]; }
process.env.MENTURA_WORKSPACE = ws;
const node = (script: string, a: string[]) => spawnSync(process.execPath, [join(repo, script), ...a], { encoding: "utf8", env });
const naive = (a: string[]) => node("packages/naive/src/interfaces/cli/naive.ts", a);
const read = (f: string): unknown => JSON.parse(readFileSync(f, "utf8"));
function snapshot(dir: string): Record<string, string> {
  const out: Record<string, string> = {};
  const walk = (d: string) => { for (const e of readdirSync(d)) { const f = join(d, e); if (statSync(f).isDirectory()) walk(f); else out[relative(dir, f)] = createHash("sha1").update(readFileSync(f)).digest("hex"); } };
  walk(dir);
  return out;
}
const same = (a: Record<string, string>, b: Record<string, string>) => JSON.stringify(a) === JSON.stringify(b);

const PATTERN = "competition/landscape";
const NOW = "2026-06-01T00:00:00Z";
const LATER = "2026-09-01T00:00:00Z"; // NOW plus 92 days: past the landscape's 90 day horizon
const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString().replace(/\.\d+Z$/, "Z");

const TYPE = {
  id: "field-round", version: "1.0.0", title: "Field round", description: "A company in the venture's field raised a round. It folds into the one landscape record.", subject: "The company's slug",
  props: { type: "object", required: ["company", "series"], additionalProperties: false, properties: { company: { type: "string" }, series: { type: "string" }, amount: { type: "number" } } },
  projects: [{ route: PATTERN, fields: { rounds: { reducer: "append", value: "props", unique_by: ["subject", "props.series"] }, first_seen: { reducer: "min", value: "time" }, last_seen: { reducer: "max", value: "time" } } }],
  cases: [{ id: "two-companies", given: [{ subject: "c-alpha", time: "2025-01-06", props: { company: "c-alpha", series: "seed" } }, { subject: "c-bravo", time: "2025-02-03", props: { company: "c-bravo", series: "seed" } }],
    expect: { [PATTERN]: { first_seen: "2025-01-06", last_seen: "2025-02-03", rounds: [{ company: "c-alpha", series: "seed", support: "supported" }, { company: "c-bravo", series: "seed", support: "supported" }] } } }],
};

/** Puts a signal in the shared library with its day log line, and returns its id. */
function publish(subject: string, producer: string, series: string, time: string, lag: number, rating: [string, number] = ["B", 2]): string {
  const observed = iso(Date.parse(`${time}T00:00:00Z`) + lag * DAY);
  const body = { type: "field-round@1.0", producer, subject, time, observed, props: { company: subject, series, amount: 1000000 }, rating: { reliability: rating[0], credibility: rating[1] }, cites: [] };
  const id = signalId(body);
  const path = `signals/field-round/${subject}/${time}-${id}.json`;
  mkdirSync(join(ws, "library", path, ".."), { recursive: true });
  writeFileSync(join(ws, "library", path), JSON.stringify({ id, ...body }, null, 2) + "\n");
  mkdirSync(join(ws, "library/log/field-round"), { recursive: true });
  appendFileSync(join(ws, "library/log/field-round", `${observed.slice(0, 10)}.jsonl`), JSON.stringify({ id, subject, path, published: observed }) + "\n");
  return id;
}

try {
  // ---- the pattern itself ----
  expect("a projected record type with no [id] is a pattern", projectedPatterns().includes(PATTERN), show(projectedPatterns()));
  expect("its one record's subject is the whole pattern, and no route below it is", subjectIn(PATTERN, PATTERN) === WHOLE && subjectIn(PATTERN, `${PATTERN}/x`) === null && subjectIn("competitors/[id]/signals", "competitors/acme/signals") === "acme");

  mkdirSync(join(ws, "library/types/field-round"), { recursive: true });
  writeFileSync(join(ws, "library/library.json"), JSON.stringify({ id: "field", title: "A field library", publisher: "test", contract: "naive-signal-library@1", license: "CC0-1.0" }, null, 2) + "\n");
  writeFileSync(join(ws, "library/types/field-round/1.0.0.signal.json"), JSON.stringify(TYPE, null, 2) + "\n");
  // Six companies. Each round is reported by desk-a two days after it and by desk-b twenty days after it, so it
  // settles; a rumour only desk-a reports, rated D4, settles nothing.
  const ROUNDS: Record<string, [string, string][]> = {
    "c-alpha": [["seed", "2025-01-06"], ["series-a", "2025-08-04"]], "c-bravo": [["seed", "2025-02-03"], ["series-a", "2025-10-06"]],
    "c-charlie": [["seed", "2025-03-03"]], "c-delta": [["seed", "2025-04-07"], ["series-a", "2025-12-01"]],
    "c-echo": [["seed", "2025-05-05"]], "c-foxtrot": [["seed", "2025-06-02"], ["series-a", "2026-01-05"]],
  };
  for (const [subject, rounds] of Object.entries(ROUNDS)) for (const [series, time] of rounds) { publish(subject, "desk-a/research", series, time, 2); publish(subject, "desk-b/news", series, time, 20); }
  const RUMOUR = publish("c-echo", "desk-a/research", "series-a", "2026-02-02", 2, ["D", 4]);

  const made = node("packages/naive/src/interfaces/cli/mentura.ts", ["init", join(ws, "ventures", "omega"), "--id", "omega", "--layers", "purpose"]);
  if (made.status !== 0) throw new Error(made.stderr);
  const dir = join(ws, "ventures", "omega");
  mkdirSync(join(dir, "knowledge"), { recursive: true });
  writeFileSync(join(dir, "knowledge/sources.json"), JSON.stringify({ sources: [{ id: "field", connector: "filesystem", root: "../../library", writes: "none", carries: "signals" }], records: {} }, null, 2) + "\n");
  const recipeFile = join(dir, `${PATTERN}.recipe.ts`), recordFile = join(dir, `${PATTERN}.json`), receptionFile = join(dir, `${PATTERN}.reception.json`);

  // ---- naive recipes init ----
  const init = naive(["recipes", "init", PATTERN, "--venture", dir, "--by", "dana"]);
  expect("naive recipes init writes the starter for a pattern with no [id]", init.status === 0 && existsSync(recipeFile) && /field-round@\^1/.test(init.stdout), init.stdout + init.stderr);
  const literal = naive(["recipes", "init", "competitors/acme/signals", "--venture", dir, "--by", "dana"]);
  expect("init refuses a route under a collection, which names no pattern", literal.status === 1 && /not a projected record type/.test(literal.stderr), literal.stderr);

  // ---- the first pull ----
  const p1 = await pull(dir, { now: NOW });
  expect("the pull renders the one record through the recipe and writes its receptions beside it", p1.ok && p1.written.join() === `${PATTERN}.json` && p1.receptions.join() === `${PATTERN}.reception.json`, show(p1));
  const { known, types } = await loadSignals(dir);
  const plain = baselineRecord(known, types, PATTERN, WHOLE, Date.parse(NOW));
  const rec = read(recordFile) as { rounds: { company: string; series: string }[] };
  expect("the starter renders exactly the plain fold, every company's rounds and the rumour in one record", canonicalJson(rec) === canonicalJson(plain) && new Set(rec.rounds.map((r) => r.company)).size === 6 && rec.rounds.length === 11, show({ same: canonicalJson(rec) === canonicalJson(plain), n: rec.rounds.length, rec: Object.keys(rec), plain: Object.keys(plain ?? {}), last: rec.rounds.slice(-2) }));
  const rc = read(receptionFile) as Reception;
  expect("every heard signal about any company has one reception, and the file passes its schema", validateValue("reception.schema.json", rc).status === 0 && rc.record === `${PATTERN}.json` && rc.receptions.length === known.length && rc.receptions.some((r) => r.signal === RUMOUR), show(rc.receptions.length));
  const snap = snapshot(dir);
  const p2 = await pull(dir, { now: NOW });
  expect("a pull after a pull writes nothing", p2.status === "nothing new" && same(snap, snapshot(dir)), show(p2));

  // ---- the plan, whose one subject is the pattern ----
  const plan = await planRecipe(dir, PATTERN, { by: "dana", made: NOW });
  expect("naive recipes plan freezes an eval set for a pattern with no [id]", plan.ok && plan.rows.training >= 8 && plan.rows.dev >= 3 && plan.rows.holdout >= 3, show(plan));
  if (!plan.ok) throw new Error("no plan; the rest needs one");
  const set = loadEvalSet(dir, plan.plan.sha);
  expect("its one subject is the whole pattern, every row keyed by it, and the index holds every company's signals", set !== null && set.subjects.join() === WHOLE && set.rows.every((r) => r.subject === WHOLE && r.key.startsWith(`${WHOLE}@`)) && new Set(set.index.map((k) => k.signal.subject)).size === 6, show(set?.subjects));
  const check = await checkRecipe(dir, PATTERN);
  expect("naive recipes check runs the starter on the training rows with no noise disagreement", check.ok && check.rows.length === plan.rows.training && check.disagreements.length === 0 && check.score === check.baseline_score, show(check));
  const starter = readFileSync(recipeFile, "utf8");
  const scored = set ? await scoreExperiment(set, plan.plan, starter, null) : null;
  expect("the starter scores against the plain fold on dev, not a fail", scored !== null && scored.verdict !== "fail", show(scored));
  const viaCli = spawnSync(process.execPath, [join(repo, "packages/naive/src/interfaces/cli/naive.ts"), "recipes", "plan", PATTERN, "--venture", dir, "--by", "dana"], { encoding: "utf8", env: { ...env, NAIVE_NOW: NOW } });
  expect("the plan's holdout is never reused: a second plan at the same time is refused", viaCli.status === 1 && /holdout/.test(viaCli.stderr), viaCli.stdout + viaCli.stderr);

  // ---- hindsight and monitor, past the horizon ----
  const p3 = await pull(dir, { now: LATER });
  const h = read(receptionFile) as Reception;
  expect("past the horizon a pull labels every reception of the one record", p3.ok && p3.hindsight.join() === `${PATTERN}.reception.json` && h.receptions.every((r) => r.hindsight) && validateValue("reception.schema.json", h).status === 0, show(p3));
  expect("the unconfirmed rumour was harmful", h.receptions.find((r) => r.signal === RUMOUR)?.hindsight?.label === "harmful", show(h.receptions.find((r) => r.signal === RUMOUR)));
  const cr = await checkRecipes(dir);
  expect("check-recipes agrees with the recipe, the plan and the receptions of the one record", cr.recipes === 1 && cr.findings.length === 0, show(cr.findings));
  writeFileSync(join(ws, "candidate.recipe.ts"), starter);
  const est = naive(["recipes", "estimate", PATTERN, "--venture", dir, "--candidate", join(ws, "candidate.recipe.ts"), "--json"]);
  expect("the probe estimate reads the one receptions file", est.status === 0 && (JSON.parse(est.stdout || "{}") as { records?: number }).records === 1, est.stdout + est.stderr);

  // ---- the lint: a company's id is refused as a literal, the whole pattern's token is not ----
  const NEW = publish("c-golf", "desk-a/research", "seed", "2026-09-02", 1);
  writeFileSync(recipeFile, starter.replace("export default", "const STAR = \"*\";\nexport default"));
  const p4 = await pull(dir, { now: "2026-09-05T00:00:00Z" });
  expect("a literal holding the token of the whole pattern does not trip the lint", p4.ok && p4.written.includes(`${PATTERN}.json`) && (read(recordFile) as { rounds: { company: string }[] }).rounds.some((r) => r.company === "c-golf"), show(p4));
  expect("a pull that committed ran monitor for the pattern, which has a plan", p4.monitored.length === 1 && p4.monitored[0].pattern === PATTERN && p4.monitored[0].status !== "failed", show(p4.monitored));
  publish("c-golf", "desk-b/news", "seed", "2026-09-02", 4);
  writeFileSync(recipeFile, starter.replace("export default", "const SKIP = \"c-golf\";\nexport default"));
  const before = snapshot(dir);
  const p5 = await pull(dir, { now: "2026-09-07T00:00:00Z" });
  expect("a literal holding a company's id the record folds fails the pull, and nothing is written", !p5.ok && /c-golf/.test(p5.error ?? "") && same(before, snapshot(dir)), show(p5));
  expect("the signal that tripped it was heard", NEW.length === 24);
} finally {
  rmSync(ws, { recursive: true, force: true });
}
console.log(failed ? `${failed} failed` : "all passed");
process.exit(failed ? 1 : 0);
