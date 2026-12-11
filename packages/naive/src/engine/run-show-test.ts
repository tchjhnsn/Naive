// Tests `naive runs show` (EE-227, build item 9 of docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md): the
// workflow-run kind's chart read from its own table with the run's state marked, each step with its result, engine,
// why and evidence, and the child runs when a run has any.
//
//   node packages/naive/src/engine/run-show-test.ts

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runPromise, runSync } from "../core/effect/run.ts";
import { openRunEffect } from "../core/effect/durable.ts";
import type { DueWorkflow, WorkflowRun } from "./due.ts";
import { workflowRun } from "./kinds/workflow-run.ts";
import { childrenOf, runChart, runReportText, runShow, showRun } from "./run-show.ts";
import { verifyRun, type ProofFacts, type RunCheck, type Step } from "./run-proof.ts";
import type { Entry } from "../core/provenance.ts";
import { finished, runWorkflow } from "./workflow-run.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 800)}`}`); if (!ok) failed++; };
for (const k of ["MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_SESSION", "MENTURA_MODEL", "NAIVE_AGENT_CMD"]) Reflect.deleteProperty(process.env, k);

// ---- The chart, read from the kind's own table.
const chart = runChart("waiting");
const moves = workflowRun.moves.flatMap((m) => (Array.isArray(m.from) ? m.from : [m.from]).map((f) => `${f} --> ${m.to === "same" ? f : m.to}: ${m.on}`));
expect("the chart is a mermaid state diagram that starts where the kind starts",
  chart.startsWith("stateDiagram-v2\n    [*] --> absent"), chart.split("\n").slice(0, 2));
expect("every move of the kind's table is an arrow, and a move to the same state is a loop",
  moves.every((m) => chart.includes(`    ${m}`)) && chart.includes("    running --> running: step-done") && chart.includes("    waiting --> waiting: step-done"), moves);
expect("a guarded move names its guards, so the chart says what holds it",
  chart.includes("    absent --> running: start [prerequisites-met]") && chart.includes("    running --> finished: finish [every-step-settled, children-finished]"));
expect("each absorbing state ends the chart, and no other does",
  ["finished", "failed", "abandoned"].every((s) => chart.includes(`    ${s} --> [*]`)) && !chart.includes("    running --> [*]") && !chart.includes("    waiting --> [*]"));
expect("the run's state is marked", chart.includes("    class waiting now") && chart.includes("    note right of waiting : the run is here"));
expect("a run with no state marks nothing", !runChart(null).includes("class "));
expect("the chart is the table, so a kind with a move added needs no edit here",
  runChart(null).split("\n").filter((l) => l.includes(" --> ") && !l.includes("[*]")).length === moves.length);

// ---- The steps, on a stand-in run.
const line = (over: Partial<Entry>): Entry => ({ at: "2026-12-07T10:00:30.000Z", entity: "foundation/problem.json", route: "foundation/problem", activity: "write", agent: { kind: "agent", via: "cli", id: "strategy-agent", session: "run:r1/a" }, sha256: "aa", seq: 7, prev: "", hash: "h1", ...over } as Entry);
const facts = (lines: Entry[]): ProofFacts => ({ byHash: new Map(lines.map((l) => [l.hash as string, l])), blob: (s) => s === "aa", brokenAt: null, answers: new Set(["j1"]) });
const step = (over: Partial<Step> = {}): Step => ({ id: "a", do: "Write the problem.", writes: ["foundation/problem"], ...over } as Step);
const flow = { id: "w", function: "strategy", title: "W", trigger: { kind: "request" }, steps: [step(), step({ id: "b", writes: ["decisions/*"], engine: "judge" })] } as DueWorkflow;
const wrote = [line({})];
const runLine = {
  workflow: "strategy/w", at: "2026-12-07T10:05:00.000Z", outcome: "done", by: "strategy-agent", run: "r1", started: "2026-12-07T10:00:00.000Z", seq: 9, hash: "runhash",
  results: [
    { step: "a", status: "done", session: "run:r1/a", started: "2026-12-07T10:00:00.000Z", ended: "2026-12-07T10:05:00.000Z", evidence: ["h1"], engine: { declared: "generate", by: "agent" } },
    { step: "b", status: "nothing-to-record", why: "no decision was needed", engine: { declared: "judge", by: "judge", why: "the judge found no match" }, judged: { site: "feed-decisions", line: "j1", call: "none" } },
  ],
} as WorkflowRun;
const others: WorkflowRun[] = [
  runLine,
  { ...runLine, run: "r1/a", workflow: "strategy/child", at: "2026-12-07T10:02:00.000Z", results: [] } as WorkflowRun,
  { ...runLine, run: "r2", workflow: "strategy/other" } as WorkflowRun,
];
const check: RunCheck = verifyRun(runLine, flow, facts(wrote));
const shown = runShow(check, runLine, others);

expect("the report keeps run proof's verdict and the kind's state, and does not compute its own",
  shown.verdict === check.verdict && shown.state.s === check.state.s && shown.workflow === "strategy/w", { verdict: shown.verdict, state: shown.state.s });
expect("each step carries its result and the engine that settled it",
  shown.steps.map((s) => `${s.step}:${s.status}:${s.engine?.by}`).join() === "a:done:agent,b:nothing-to-record:judge", shown.steps.map((s) => ({ s: s.step, status: s.status, engine: s.engine })));
expect("a step says why it had nothing to record", shown.steps[1].why === "no decision was needed", shown.steps[1].why);
expect("a step's evidence is the provenance lines it wrote, by hash, with what each wrote",
  shown.steps[0].evidence.length === 1 && shown.steps[0].evidence[0].hash === "h1" && shown.steps[0].evidence[0].route === "foundation/problem", shown.steps[0].evidence);
expect("a judge step's evidence is its answer line, with the site and the call",
  shown.steps[1].judged?.line === "j1" && shown.steps[1].judged?.site === "feed-decisions" && shown.steps[1].judged?.call === "none", shown.steps[1].judged);
expect("the chart in the report is marked with this run's state", shown.chart.includes(`class ${shown.state.s} now`), shown.state.s);

// ---- Children, by the id the design derives, and their absence.
expect("a run started under this one is a child, with the step of the parent that started it",
  shown.children.length === 1 && shown.children[0].run === "r1/a" && shown.children[0].step === "a" && shown.children[0].workflow === "strategy/child", shown.children);
expect("another run of the venture is not a child", !shown.children.some((c) => c.run === "r2"));
expect("a line that names its parent outright is a child too, for when the run log carries one",
  childrenOf("r1", [{ ...runLine, run: "r9", parent: "r1" } as WorkflowRun & { parent: string }]).map((c) => `${c.run}:${c.step}`).join() === "r9:null");
expect("a venture whose runs have neither shows no children", childrenOf("r1", [runLine, { ...runLine, run: "r2" } as WorkflowRun]).length === 0);

const text = runReportText(shown);
expect("the text shows the chart, every step with its evidence, and the children",
  text.includes("```mermaid") && text.includes("✓ a: proven (done), generate by agent") && text.includes("line h1") && text.includes("judged feed-decisions: none  answer line j1") && /child runs\n {2}r1\/a/.test(text), text.slice(0, 600));
expect("a run with no children says so", runReportText({ ...shown, children: [] }).endsWith("child runs\n  none"));
expect("a step that says why it was left out does not say it twice",
  runReportText({ ...shown, steps: [{ ...shown.steps[1], verdict: "skipped", why: "a person runs it", problems: ["left out: a person runs it"] }] }).split("left out").length === 1);
expect("a step whose line said done and left nothing behind says so, and one with nothing to record does not",
  runReportText({ ...shown, steps: [{ ...shown.steps[0], evidence: [], judged: null }] }).includes("no evidence")
  && !runReportText({ ...shown, steps: [shown.steps[1]] }).includes("no evidence"));

// ---- A real run, read through run proof's own reads.
const ws = mkdtempSync(join(tmpdir(), "run-show-"));
const dir = join(ws, "v");
const harness = join(ws, "harness.ts");
writeFileSync(harness, `
import { writeFileSync } from "node:fs";
import { call } from ${JSON.stringify(join(repo, "packages/naive/src/router/router.ts"))};
const step = process.env.NAIVE_STEP;
const say = (r) => writeFileSync(process.env.NAIVE_STEP_RESULT, JSON.stringify(r));
if (step === "read-what-exists") {
  const r = await call({ workspace: ${JSON.stringify(ws)}, venture: "v", route: "foundation/pre-registration/first", action: "write", actor: "agent", actor_id: process.env.MENTURA_ACTOR_ID,
    input: { id: "first", status: "draft", thesis: { statement: "Solo founders pay for a weekly plan", falsified_if: "Fewer than two of ten pay" } } });
  if (!r.ok) { console.error(r.error); process.exit(3); }
  say({ status: "done" });
} else say({ status: "nothing-to-record", why: "no decision was needed from this intake" });
`);
try {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "v", name: "V", type: "software-startup", parent: null, owner: "self", status: "active", layers: {}, phase: "discovery", departments: ["strategy"] }));
  const id = await runPromise(openRunEffect(dir, "workflows", "strategy/intake"));
  const ran = finished(await runWorkflow(dir, "strategy/intake", { harness: `${process.execPath} ${harness}`, log: () => {} }));
  const report = runSync(showRun(dir, id));
  expect("the report is of the run the runner recorded, with its state marked on the chart",
    report.run === ran.run.run && report.state.s === "waiting" && report.chart.includes("class waiting now"), { run: report.run, state: report.state.s });
  expect("the first step's evidence is the record it wrote through the router",
    report.steps[0].evidence.length === 1 && /^foundation\/pre-registration/.test(report.steps[0].evidence[0].route ?? ""), report.steps[0]);
  expect("a person's step the runner skipped says a person runs it, and is what the run waits on",
    report.steps.some((s) => s.step === "ask-telos" && s.engine?.by === "person") && report.state.waiting.includes("ask-telos"), report.state.waiting);
  expect("a real run has no children today, because no run log line names a parent", report.children.length === 0, report.children);
  expect("showing a run the log does not have is refused, saying which run", (() => {
    try { runSync(showRun(dir, "no-such-run")); return false; } catch (e) { return /no run no-such-run/.test(String((e as { message?: string }).message ?? e)); }
  })());
} finally {
  rmSync(ws, { recursive: true, force: true });
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("run-show: all passed");
