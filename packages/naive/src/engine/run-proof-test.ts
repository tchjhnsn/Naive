// Tests proof of work (EE-227): the pure verdicts on each kind of step result and each way a claim can be false, a run
// recorded by hand with a package, and `naive workflow run` driving a stand-in harness through the strategy intake
// step by step: what it wrote is proven, what it only said is not, a write under another session or by another role
// does not count, and a durable run killed mid-step resumes without running finished steps again.
//
//   node packages/naive/src/engine/run-proof-test.ts

import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runSync } from "../core/effect/run.ts";
import { actOf, keyIdOf, newKeyPair, signAct } from "../core/signing.ts";
import { entriesEffect, type Entry } from "../core/provenance.ts";
import type { SigningKey } from "../records/types/records.d.ts";
import type { DueWorkflow, WorkflowRun } from "./due.ts";
import { chainBreak, sessionOf, verifyRun, verifyRuns, verifyStep, type ProofFacts, type Step } from "./run-proof.ts";
import { skippedFor } from "./skipped.ts";
import { finished, runWorkflow } from "./workflow-run.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
/** How many steps the shipped strategy intake has, so a run records one result per step. */
const INTAKE_STEPS = (JSON.parse(readFileSync(join(repo, "packages/naive/src/functions/strategy/workflows/intake.json"), "utf8")) as { steps: unknown[] }).steps.length;
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
for (const k of ["MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_SESSION", "MENTURA_MODEL", "NAIVE_AGENT_CMD", "NAIVE_DURABLE_KILL"]) Reflect.deleteProperty(process.env, k);

// ---- The pure verdicts, on a stand-in log.
const line = (over: Partial<Entry>): Entry => ({ at: "2026-11-27T10:00:30.000Z", entity: "foundation/problem.json", route: "foundation/problem", activity: "write", agent: { kind: "agent", via: "cli", id: "strategy-agent", session: "run:r1/s" }, sha256: "aa", prev: "", hash: "h1", ...over } as Entry);
const facts = (lines: Entry[], blobs: string[] = ["aa"]): ProofFacts => ({ byHash: new Map(lines.map((l) => [l.hash as string, l])), blob: (s) => blobs.includes(s), brokenAt: null });
const run = { run: "r1", by: "strategy-agent", started: "2026-11-27T10:00:00.000Z", at: "2026-11-27T10:05:00.000Z" };
const step = (over: Partial<Step> = {}): Step => ({ id: "s", do: "Write the problem.", writes: ["foundation/problem"], ...over } as Step);
const done = (evidence: string[]) => ({ step: "s", status: "done" as const, session: "run:r1/s", started: run.started, ended: run.at, evidence });

expect("a step whose evidence is a line it wrote, in its window, under its session, to a route it may write, with its bytes kept, is proven",
  verifyStep(step(), done(["h1"]), run, facts([line({})])).verdict === "proven");
expect("a done step with no evidence is unproven: its word is not evidence",
  verifyStep(step(), done([]), run, facts([])).verdict === "unproven");
const lies: [string, Partial<Entry>, RegExp, string[]?][] = [
  ["a line under another session", { agent: { kind: "agent", via: "cli", id: "strategy-agent", session: "run:other/s" } }, /session/],
  ["a line another role wrote", { agent: { kind: "agent", via: "cli", id: "finance-agent", session: "run:r1/s" } }, /written by finance-agent/],
  ["a line written before the step started", { at: "2026-11-27T09:00:00.000Z" }, /before the step started/],
  ["a line written after the step ended", { at: "2026-11-27T11:00:00.000Z" }, /after the step ended/],
  ["a line to a route the step may not write", { route: "finance/spend/x" }, /may not write/],
  ["a line written outside the router", { route: undefined }, /did not go through the router/],
  ["a line whose bytes the blob store lacks", {}, /blob store/, []],
  ["a line that puts no work down", { activity: "gate" }, /puts no work down/],
];
for (const [name, over, why, blobs] of lies) {
  const v = verifyStep(step(), done(["h1"]), run, facts([line(over)], blobs));
  expect(`${name} does not prove the step`, v.verdict === "unproven" && v.problems.some((p) => why.test(p)), v);
}
expect("evidence that is no line of the log does not prove the step", /no line of this venture's provenance log/.test(verifyStep(step(), done(["zz"]), run, facts([line({})])).problems.join()));

const pair = newKeyPair();
const keyId = keyIdOf(pair.publicKey);
const personRun = { ...run, by: "person" };
const personLine = (over: Partial<Entry> = {}): Entry => line({ agent: { kind: "person", via: "cli", id: "maya", session: "run:r1/s" }, ...over });
const personKey = (activatedAt: string): SigningKey => ({ id: keyId, holder: { kind: "person", id: "maya" }, alg: "ed25519", public_key: pair.publicKey, status: "active", proposed_at: activatedAt, activated: { by: "bootstrap", person: "maya", at: activatedAt } });
const stamped = (lines: Entry[], activatedAt: string | null): ProofFacts => ({ ...facts(lines), identity: { business: "v", keys: activatedAt ? [personKey(activatedAt)] : [] } });
const signedPerson = (): Entry => {
  const act = actOf({ business: "v", route: "foundation/problem", action: "write", holder: { kind: "person", id: "maya" }, at: "2026-11-27T10:00:30.000Z", nonce: "0123456789abcdef" });
  return personLine({ signature: signAct(act, pair.privateKeyPem, pair.publicKey) as NonNullable<Entry["signature"]> });
};
expect("a person's line still proves a step when the business has activated no person key", verifyStep(step(), done(["h1"]), personRun, stamped([personLine()], null)).verdict === "proven");
expect("once a person key is active, a person's unsigned line does not prove the step", (() => {
  const v = verifyStep(step(), done(["h1"]), personRun, stamped([personLine()], "2026-11-01T00:00:00.000Z"));
  return v.verdict === "unproven" && v.problems.some((p) => /carries no signature/.test(p));
})());
expect("a person's line whose signature verifies proves the step", verifyStep(step(), done(["h1"]), personRun, stamped([signedPerson()], "2026-11-01T00:00:00.000Z")).verdict === "proven");
expect("a person's line written before the key was activated still proves the step", verifyStep(step(), done(["h1"]), personRun, stamped([personLine()], "2026-12-01T00:00:00.000Z")).verdict === "proven");
expect("an agent's line still proves a step after a person key is active", verifyStep(step(), done(["h1"]), run, stamped([line({})], "2026-11-01T00:00:00.000Z")).verdict === "proven");
expect("a person's line whose signature does not verify does not prove the step", (() => {
  const forged = signedPerson();
  forged.signature = { ...forged.signature!, sig: "not-a-signature" };
  const v = verifyStep(step(), done(["h1"]), personRun, stamped([forged], "2026-11-01T00:00:00.000Z"));
  return v.verdict === "unproven" && v.problems.some((p) => /signature is not/.test(p));
})());
expect("a worker of the runner's function, migrated from a specialist (strategy-specialist-pricing) or new (strategy-worker-pricing), stands for it",
  ["strategy-specialist-pricing", "strategy-worker-pricing"].every((id) => verifyStep(step(), done(["h1"]), run, facts([line({ agent: { kind: "agent", via: "cli", id, session: "run:r1/s" } })])).verdict === "proven"));
expect("a held draft is evidence of work, marked held", verifyStep(step(), done(["h1"]), run, facts([line({ activity: "draft" })])).evidence[0].held);
expect("with no declared writes, a write inside the function's reach fits", verifyStep(step({ writes: undefined }), done(["h1"]), run, facts([line({ route: "operations/handoff/x" })])).verdict === "proven");
expect("a required step cannot be judged not needed", verifyStep(step(), { step: "s", status: "not-needed", why: "we are too early for this" }, run, facts([])).verdict === "not-allowed");
expect("a step to consider judged not needed, with why, is considered",
  verifyStep(step({ consider: { why: "early", when: "after first revenue" } }), { step: "s", status: "not-needed", why: "the venture has no revenue yet" }, run, facts([])).verdict === "considered");
expect("not needed with no reason is not allowed", verifyStep(step({ consider: { why: "early", when: "later" } }), { step: "s", status: "not-needed" }, run, facts([])).verdict === "not-allowed");
expect("nothing to record is only for a step that feeds decisions",
  verifyStep(step(), { step: "s", status: "nothing-to-record", why: "no decision was needed at all" }, run, facts([])).verdict === "not-allowed"
  && verifyStep(step({ writes: ["decisions/*"] }), { step: "s", status: "nothing-to-record", why: "no decision was needed at all" }, run, facts([])).verdict === "reasoned");
expect("a skipped step and a step with no result are not proven",
  verifyStep(step(), { step: "s", status: "skipped", why: "no time" }, run, facts([])).verdict === "skipped" && verifyStep(step(), undefined, run, facts([])).verdict === "missing");

const flow = { id: "w", function: "strategy", title: "W", trigger: { kind: "request" }, steps: [step(), step({ id: "t", writes: ["decisions/*"] })] } as DueWorkflow;
const base: WorkflowRun = { workflow: "strategy/w", at: run.at, outcome: "done", by: "strategy-agent", run: "r1", started: run.started };
expect("a run verifies when every step is proven, considered or reasoned",
  verifyRun({ ...base, results: [done(["h1"]), { step: "t", status: "nothing-to-record", why: "nothing was left to decide" }] }, flow, facts([line({})])).verdict === "verified");
const one = verifyRun({ ...base, results: [done(["h1"])] }, flow, facts([line({})]));
expect("a run missing one step's result does not verify, and names it", one.verdict === "unverified" && one.problems.some((p) => /^t: missing/.test(p)), one);
const older = verifyRun({ workflow: "strategy/w", at: run.at, outcome: "done", by: "strategy-agent", steps: ["s", "t"] }, flow, facts([]));
expect("a run that only names the steps it finished proves nothing", older.verdict === "unverified" && /gives no result or evidence/.test(older.problems[0]), older);
expect("a verified run is finished on the graph machine, and a run missing a step fails at it",
  verifyRun({ ...base, results: [done(["h1"]), { step: "t", status: "nothing-to-record", why: "nothing was left to decide" }] }, flow, facts([line({})])).state.s === "finished"
  && one.state.s === "failed" && one.state.failed === "t", one.state);
const asked = verifyRun({ ...base, results: [done(["h1"]), { step: "t", status: "skipped", why: "waits for a person", engine: { declared: "person", by: "person" } }] }, flow, facts([line({})]));
expect("a person's step skipped for a person leaves the run waiting on it, not finished", asked.verdict === "unverified" && asked.state.s === "waiting" && asked.state.waiting.join() === "t", asked.state);
expect("a skipped occurrence is abandoned", verifyRun({ ...base, outcome: "skipped" }, flow, facts([])).state.s === "abandoned");
expect("a failed run claims no step", verifyRun({ ...base, outcome: "failed" }, flow, facts([])).verdict === "not-finished");
expect("an intact chain has no break, and an edited line breaks it", chainBreak([]) === null && chainBreak([line({ prev: "x" })]) !== null);

// ---- End to end: a venture, a stand-in harness and the strategy intake.
const ws = mkdtempSync(join(tmpdir(), "run-proof-"));
const dir = join(ws, "v");
const count = join(ws, "count.json");
const harness = join(ws, "harness.ts");
// The stand-in agent: per step, what it does. It writes through the router as the role the runner set, under the
// session the runner set, and writes its result where the runner asked.
writeFileSync(harness, `
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { call } from ${JSON.stringify(join(repo, "packages/naive/src/router/router.ts"))};
const step = process.env.NAIVE_STEP;
const seen = existsSync(${JSON.stringify(count)}) ? JSON.parse(readFileSync(${JSON.stringify(count)}, "utf8")) : {};
seen[step] = (seen[step] ?? 0) + 1;
writeFileSync(${JSON.stringify(count)}, JSON.stringify(seen));
writeFileSync(${JSON.stringify(join(ws, "prompt-"))} + step + ".txt", readFileSync(0, "utf8"));
const say = (r) => writeFileSync(process.env.NAIVE_STEP_RESULT, JSON.stringify(r));
const write = (route, input) => call({ workspace: ${JSON.stringify(ws)}, venture: "v", route, action: "write", actor: "agent", actor_id: process.env.MENTURA_ACTOR_ID, input });
if (step === "read-what-exists") {
  const r = await write("foundation/pre-registration/first", { id: "first", status: "draft", thesis: { statement: "Solo founders pay for a weekly plan", falsified_if: "Fewer than two of ten pay" } });
  if (!r.ok) { console.error(r.error); process.exit(3); }
  say({ status: "done" });
} else if (step === "summarize") {
  process.env.MENTURA_SESSION = "run:someone-else/summarize";
  await write("foundation/pre-registration/second", { id: "second", status: "draft", thesis: { statement: "A second thesis", falsified_if: "It fails" } });
  say({ status: "done" });
}
else say({ status: "skipped", why: "the runner should never hand this step to the agent" });
`);
writeFileSync(join(ws, "v.json"), "{}");
try {
  const { mkdirSync } = await import("node:fs");
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "v", name: "V", type: "software-startup", parent: null, owner: "self", status: "active", layers: {}, phase: "discovery", departments: ["strategy"] }));
  const lines: string[] = [];
  const r = finished(await runWorkflow(dir, "strategy/intake", { harness: `${process.execPath} ${harness}`, log: (l) => lines.push(l) }));
  const v = new Map(r.check.steps.map((s) => [s.step, s]));
  const ran = existsSync(count) ? JSON.parse(readFileSync(count, "utf8")) as Record<string, number> : {};
  const byResult = new Map((r.run.results ?? []).map((x) => [x.step, x]));
  expect("the runner records the run with one result per step, observed", r.run.observed === true && r.run.results?.length === INTAKE_STEPS && r.run.outcome === "done", r.run);
  expect("the step that wrote its record is proven from the log, with the evidence the runner gathered", v.get("read-what-exists")?.verdict === "proven" && (v.get("read-what-exists")?.evidence.length ?? 0) >= 1, v.get("read-what-exists"));
  expect("the step that wrote under another session has no evidence, so it is unproven", v.get("summarize")?.verdict === "unproven" && (v.get("summarize")?.evidence.length ?? 1) === 0, v.get("summarize"));
  const person = ["pre-register-the-first-test", "ask-telos", "ask-problem-and-customer", "ask-limits", "ask-goals-and-kill-criteria"];
  expect("a person's step (engine person) is never handed to the agent: it is skipped for a person, saying so (EE-256)",
    person.every((id) => !ran[id] && v.get(id)?.verdict === "skipped" && byResult.get(id)?.engine?.by === "person" && /a person's step/.test(byResult.get(id)?.why ?? "")), { ran, results: person.map((id) => byResult.get(id)) });
  expect("a citation check over records that cite nothing is settled by a rule in code, no agent started; its nothing to record is reasoned",
    !ran["summarize-check-citations"] && byResult.get("summarize-check-citations")?.engine?.by === "rule" && /cite no record/.test(byResult.get("summarize-check-citations")?.why ?? "") && v.get("summarize-check-citations")?.verdict === "reasoned", byResult.get("summarize-check-citations"));
  expect("the run does not verify, and says why step by step", r.check.verdict === "unverified" && r.check.counts.skipped === person.length, r.check);
  const ledger = runSync(skippedFor(dir, new Date().toISOString()));
  expect("the skipped ledger lists the step claimed done but not proven and each person's step, not the proven one", ledger.some((i) => i.id === "strategy/intake#summarize") && ledger.some((i) => i.id === "strategy/intake#ask-telos") && !ledger.some((i) => i.id === "strategy/intake#read-what-exists"), ledger.map((i) => i.id));
  const listed = spawnSync(process.execPath, [join(repo, "packages/naive/src/engine/run-proof.ts"), dir, "verify", r.run.run as string], { encoding: "utf8" });
  expect("naive runs verify exits 1 on a run that does not verify, naming the unproven steps", listed.status === 1 && /NOT VERIFIED/.test(listed.stdout) && /summarize: unproven/.test(listed.stdout), listed.stdout + listed.stderr);
  expect("with no consent, naive runs verify says the judge's review was not asked, and why (EE-261)", /review: not asked \(no person has let/.test(listed.stdout) && !/flags from the judge/.test(listed.stdout), listed.stdout);

  // A run recorded by hand with a package: evidence is gathered by session, never listed by the agent.
  const results = join(ws, "results.json");
  writeFileSync(results, JSON.stringify([{ step: "read-what-exists", status: "done" }]));
  const at = new Date().toISOString();
  const rec = spawnSync(process.execPath, [join(repo, "packages/naive/src/engine/due.ts"), dir, "record", "strategy/intake", "--run", "hand", "--started", "2026-01-01T00:00:00.000Z", "--results", results, "--by", "strategy-agent", "--json"], { encoding: "utf8" });
  const hand = JSON.parse(rec.stdout || "{}") as WorkflowRun;
  expect("a hand-recorded run takes its results from a file, reported, with no evidence under a session nobody wrote", rec.status === 0 && hand.observed === false && hand.results?.[0].evidence?.length === 0 && hand.at >= at, rec.stdout + rec.stderr);
  const all = runSync(verifyRuns(dir));
  expect("every run in the log is checked", all.length === 2 && all.every((x) => x.verdict === "unverified"), all.map((x) => x.verdict));

  // Durable: a run killed right after a step resumes, and the steps before it are not run again.
  writeFileSync(join(dir, "naive.config.json"), JSON.stringify({ durable: { engine: "sqlite" } }));
  rmSync(count, { force: true });
  const marker = join(ws, "killed");
  const script = join(ws, "drive.ts");
  writeFileSync(script, `import { runWorkflow } from ${JSON.stringify(join(repo, "packages/naive/src/engine/workflow-run.ts"))};\nconst r = await runWorkflow(${JSON.stringify(dir)}, "strategy/intake", { harness: ${JSON.stringify(`${process.execPath} ${harness}`)}, log: () => {} });\nconsole.log(JSON.stringify({ run: r.run.run, results: r.run.results.length }));\n`);
  const killed = spawnSync(process.execPath, [script], { encoding: "utf8", env: { ...process.env, NAIVE_DURABLE_KILL: `step/summarize:${marker}` } });
  const resumed = spawnSync(process.execPath, [script], { encoding: "utf8" });
  const seen = existsSync(count) ? JSON.parse(readFileSync(count, "utf8")) as Record<string, number> : {};
  expect("a run killed after a step resumes and finishes, recording every result once",
    killed.status !== 0 && existsSync(marker) && resumed.status === 0 && JSON.parse(resumed.stdout.trim().split("\n").at(-1) ?? "{}").results === INTAKE_STEPS, { killed: killed.stderr.slice(-300), resumed: resumed.stdout + resumed.stderr });
  expect("steps finished before the crash ran once; the step whose agent finished before the crash is not run again", seen["read-what-exists"] === 1 && seen["summarize"] === 1 && !seen["summarize-check-citations"], seen);
  // The TLC path of docs/design/models/workflow-run/WorkflowRun.tla: the agent writes the step's record and its result
  // file, the process dies before the step's result is stored, and the resumed run settles the step from that file
  // and the log (evidence first) without starting the agent again. The step keeps the start it had before the crash,
  // so the first attempt's line is inside its window and it is proven.
  rmSync(count, { force: true });
  const marker2 = join(ws, "killed-after-write");
  const killed2 = spawnSync(process.execPath, [script], { encoding: "utf8", env: { ...process.env, NAIVE_DURABLE_KILL: `step/read-what-exists:${marker2}` } });
  const resumed2 = spawnSync(process.execPath, [script], { encoding: "utf8" });
  const seen2 = existsSync(count) ? JSON.parse(readFileSync(count, "utf8")) as Record<string, number> : {};
  const rerun = JSON.parse(resumed2.stdout.trim().split("\n").at(-1) ?? "{}") as { run?: string };
  const rerunCheck = rerun.run ? runSync(verifyRuns(dir)).filter((x) => x.run === rerun.run).at(-1) : undefined;
  const rwe = rerunCheck?.steps.find((s) => s.step === "read-what-exists");
  expect("a step killed after its agent wrote, before its result was stored, is not run again and is proven from the first attempt's lines",
    killed2.status !== 0 && existsSync(marker2) && resumed2.status === 0 && seen2["read-what-exists"] === 1 && rwe?.verdict === "proven", { killed: killed2.stderr.slice(-300), seen2, rwe });
  // An attempt that died midway: lines under the session and no result file. The agent runs again, told what it
  // already wrote under this session, and the step is proven.
  rmSync(count, { force: true });
  const marker3 = join(ws, "killed-midway");
  const killed3 = spawnSync(process.execPath, [script], { encoding: "utf8", env: { ...process.env, NAIVE_DURABLE_KILL: `step/read-what-exists:${marker3}` } });
  const runsDir = join(dir, ".naive", "runs");
  const open3 = readdirSync(runsDir).map((r) => join(runsDir, r, "read-what-exists.json")).filter(existsSync).sort((a, b) => statSync(b).mtimeMs - statSync(a).mtimeMs)[0];
  if (open3) rmSync(open3);
  const resumed3 = spawnSync(process.execPath, [script], { encoding: "utf8" });
  const seen3 = existsSync(count) ? JSON.parse(readFileSync(count, "utf8")) as Record<string, number> : {};
  const prompt3 = readFileSync(join(ws, "prompt-read-what-exists.txt"), "utf8");
  const rerun3 = JSON.parse(resumed3.stdout.trim().split("\n").at(-1) ?? "{}") as { run?: string };
  const rwe3 = rerun3.run ? runSync(verifyRuns(dir)).filter((x) => x.run === rerun3.run).at(-1)?.steps.find((s) => s.step === "read-what-exists") : undefined;
  expect("a step whose agent wrote but left no result runs again, told what it already wrote, and is proven",
    killed3.status !== 0 && Boolean(open3) && resumed3.status === 0 && seen3["read-what-exists"] === 2 && /started before and stopped before it finished/.test(prompt3) && /foundation\/pre-registration/.test(prompt3) && rwe3?.verdict === "proven", { seen3, rwe3, tail: prompt3.slice(-400) });
  const evidenceLines = runSync(entriesEffect(dir)).filter((l) => l.agent?.session === sessionOf("x", "y"));
  expect("no line names a session the runner did not set", evidenceLines.length === 0);
} finally {
  rmSync(ws, { recursive: true, force: true });
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("run-proof: all passed");
