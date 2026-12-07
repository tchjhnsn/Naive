#!/usr/bin/env node
// strategy/run-experiment, the one workflow that runs any experiment of the catalog
// (packages/naive/src/functions/strategy/workflows/run-experiment.json,
// docs/design/PHASES_SUBPHASES_AND_PLAYBOOKS_2026-11-30.md): the subject rules, the workflow as check-functions holds
// it, and one non-public experiment run end to end on a copy of the software example venture with a stand-in agent.
//
//   node packages/naive/src/interfaces/tests/run-experiment-test.ts
//
// The run is in two passes with the founder's work between them, which is what the workflow says: an agent drafts the
// plan, a person accepts it, sets every line and every date and registers it, and only then is the method run and the
// results recorded. A step that writes nothing (reading the catalog, running a method nothing departed from) leaves no
// provenance line, so proof of work (EE-227) calls it unproven, as it does the intake's reading step; the steps that
// write records are proven from the log, and the agent's write of the plan is held for the founder, which counts as
// work done and marked held.

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { latestRuns } from "../../checks/check-runs.ts";
import { runSync } from "../../core/effect/run.ts";
import { readCatalog, experimentById, planFrom } from "../../engine/experiments.ts";
import { phaseProofSync } from "../../engine/phase-proof.ts";
import { verifyRuns, type RunCheck, type StepCheck } from "../../engine/run-proof.ts";
import { readRuns } from "../../engine/due.ts";
import { finished, runWorkflow } from "../../engine/workflow-run.ts";
import { listProblem, subjectItems, subjectKey, subjectLine, subjectRefusal, type Subject } from "../../engine/workflow-subject.ts";
import { register, result } from "../../router/orchestration/pre-registration.ts";
import { call } from "../../router/router.ts";
import type { FunctionWorkflow, PreRegistration } from "../../records/types/records.d.ts";

const repo = new URL("../../../../..", import.meta.url).pathname;
const FILE = "packages/naive/src/functions/strategy/workflows/run-experiment.json";
const EXPERIMENT = "customer-interview";
const PLAN = "interest-in-triage";
let failed = 0;
const expect = (name: string, ok: unknown, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 700)}`}`); if (!ok) failed++; };

// ---- The subject rules, pure (packages/naive/src/engine/workflow-subject.ts).

const flow = JSON.parse(readFileSync(join(repo, FILE), "utf8")) as FunctionWorkflow;
const subject = flow.subject as Subject;
const catalog = runSync(readCatalog(repo));
const items = subjectItems(catalog, subject.list);
expect("the workflow takes one experiment of the catalog as its subject",
  subject.kind === "experiment" && subject.from === "packages/naive/src/functions/strategy/experiments.json" && subject.list === "experiments", subject);
expect("its list resolves to every experiment the catalog holds, with their titles", items.length === catalog.experiments.length && items.every((i) => i.id && i.title), items.length);
expect("the list the workflow names has no problem", listProblem(subject, catalog) === null, listProblem(subject, catalog));
expect("a run with no experiment named is refused, and says which to name",
  /runs once per experiment, so a run names one with --for <experiment>: customer-interview/.test(subjectRefusal("strategy/run-experiment", subject, undefined, items) ?? ""), subjectRefusal("strategy/run-experiment", subject, undefined, items));
expect("an experiment the catalog does not hold is refused before the run starts",
  /no-such is no experiment in packages\/naive\/src\/functions\/strategy\/experiments\.json/.test(subjectRefusal("strategy/run-experiment", subject, "no-such", items) ?? ""));
expect("an experiment the catalog holds starts the run", subjectRefusal("strategy/run-experiment", subject, EXPERIMENT, items) === null);
expect("a subject named for a workflow that runs once for the venture is refused",
  /takes no subject/.test(subjectRefusal("strategy/intake", undefined, EXPERIMENT, []) ?? ""));
expect("a workflow that takes no subject and is given none runs", subjectRefusal("strategy/intake", undefined, undefined, []) === null);
expect("each subject's run is held under its own key, so two never share one",
  subjectKey("strategy/run-experiment", EXPERIMENT) === `strategy/run-experiment#${EXPERIMENT}` && subjectKey("strategy/intake") === "strategy/intake");
expect("every step's task names the experiment, its title and the file that defines it",
  subjectLine(subject, { id: EXPERIMENT, title: "Customer Interview" }).includes(`one experiment, ${EXPERIMENT}, "Customer Interview", as packages/naive/src/functions/strategy/experiments.json defines it`));
expect("a list the file does not hold is a problem", /has no such array/.test(listProblem({ ...subject, list: "trials" }, catalog) ?? ""));
expect("a list outside this repository is a problem", /not a path inside this repository/.test(listProblem({ ...subject, from: "../elsewhere.json" }, catalog) ?? ""));
expect("a file this repository does not have is a problem", /which this repository does not have/.test(listProblem(subject, null) ?? ""));

// ---- The workflow as check-functions holds it, and on a copy whose verdict is an agent's.

type Finding = { fn: string; file: string; error: string };
const checkFunctions = (root: string): { status: number | null; findings: Finding[] } => {
  const r = spawnSync(process.execPath, [join(repo, "packages/naive/src/checks/check-functions.ts"), "--root", root, "--json"], { encoding: "utf8" });
  try { return { status: r.status, findings: (JSON.parse(r.stdout) as { findings: Finding[] }).findings }; } catch { return { status: r.status, findings: [{ fn: "", file: "", error: r.stdout + r.stderr }] }; }
};
const real = checkFunctions(repo);
expect("check-functions passes with strategy/run-experiment in the strategy module", real.status === 0 && !real.findings.some((f) => f.file === FILE), real.findings);
const step = (id: string) => flow.steps.find((s) => s.id === id);
const order = flow.steps.map((s) => s.id);
expect("it is strategy's, runs on request, and moves a measure strategy lists",
  flow.function === "strategy" && flow.trigger.kind === "request" && flow.measures.includes("learning"), { fn: flow.function, trigger: flow.trigger, measures: flow.measures });
expect("the order is read, draft, the founder's lines, the page, run, record, hand off, results, verdict",
  order.indexOf("draft-the-plan") < order.indexOf("ask-the-lines") && order.indexOf("ask-the-lines") < order.indexOf("build-the-page")
  && order.indexOf("build-the-page") < order.indexOf("run-the-method") && order.indexOf("run-the-method") < order.indexOf("record-the-results")
  && order.indexOf("record-the-results") < order.indexOf("bring-the-verdict") && order.at(-1) === "bring-the-verdict", order);
expect("the lines and the dates are a person's step, asked of them, through the pre-registration skill",
  step("ask-the-lines")?.engine === "person" && step("ask-the-lines")?.ask === true && step("ask-the-lines")?.skill === "pre-registration", step("ask-the-lines"));
expect("the page is a step to consider, for a public experiment, and it writes only a handoff",
  !!step("build-the-page")?.consider && /public/.test(step("build-the-page")?.consider?.when ?? "") && JSON.stringify(step("build-the-page")?.writes) === JSON.stringify(["operations/handoff/[id]"]), step("build-the-page"));
expect("the page step hands the page to the site workflow and names the capabilities by id, building and publishing nothing",
  /site-build/.test(step("build-the-page")?.do ?? "") && /site-publish/.test(step("build-the-page")?.do ?? "") && /marketing-and-sales\/site-copy/.test(step("build-the-page")?.do ?? ""), step("build-the-page")?.do);
expect("the verdict is a person's step and raises continue-or-stop, the class a verdict is",
  step("bring-the-verdict")?.engine === "person" && (step("bring-the-verdict")?.raises ?? []).includes("continue-or-stop"), step("bring-the-verdict"));
expect("every step names its engine and every step but two is required",
  flow.steps.every((s) => ["code", "judge", "generate", "person"].includes(s.engine)) && flow.steps.filter((s) => s.consider).length === 2, flow.steps.map((s) => [s.id, s.engine]));

{
  const d = mkdtempSync(join(tmpdir(), "run-experiment-check-"));
  try {
    for (const p of ["packages/naive/src/functions", "packages/naive/src/records", "packages/naive/src/roles", "packages/naive/template/governance", "packages/naive/src/engine/need-now.json"]) cpSync(join(repo, p), join(d, p), { recursive: true });
    // The question files a judge step names, so the copy carries no finding of its own.
    for (const f of readdirSync(join(repo, "packages/naive/src/engine")).filter((x) => x.endsWith(".questions.json"))) cpSync(join(repo, "packages/naive/src/engine", f), join(d, "packages/naive/src/engine", f));
    const copy = JSON.parse(readFileSync(join(d, FILE), "utf8")) as FunctionWorkflow;
    copy.steps[copy.steps.length - 1].engine = "generate";
    writeFileSync(join(d, FILE), JSON.stringify(copy, null, 2) + "\n");
    const broken = checkFunctions(d);
    expect("a verdict step handed to an agent would fail: continue-or-stop is a one-way door, and nothing else on the copy fails",
      broken.status === 1 && broken.findings.length === 1 && /raises continue-or-stop, a one-way door/.test(broken.findings[0].error) && broken.findings[0].file === FILE, broken.findings);
  } finally { rmSync(d, { recursive: true, force: true }); }
}

// ---- End to end on a copy of the software example venture, with a stand-in agent.

const ws = mkdtempSync(join(tmpdir(), "run-experiment-"));
const dir = join(ws, "relay");
const harness = join(ws, "harness.ts");
const planFile = join(dir, "foundation/pre-registration", `${PLAN}.json`);
const plan = (): PreRegistration => JSON.parse(readFileSync(planFile, "utf8"));
const mentura = (...a: string[]) => spawnSync(process.execPath, [join(repo, "packages/naive/src/interfaces/cli/mentura.ts"), ...a], { encoding: "utf8", env: { ...process.env, MENTURA_WORKSPACE: ws, MENTURA_ACTOR_ID: "" } });
/** The founder accepts what the agent left held, which is how an agent's write of the plan goes live. */
const accept = (route: string) => mentura("accept", route, "--venture", "relay", "--confirm", route, "--by", "Ada");

try {
  cpSync(join(repo, "packages/naive/src/records/examples/software/ventures/relay"), dir, { recursive: true });
  const venture = JSON.parse(readFileSync(join(dir, "venture.json"), "utf8")) as Record<string, unknown>;
  // The example venture lists no departments, and a workflow runs only for a function the venture lists.
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ ...venture, departments: ["strategy"] }, null, 2) + "\n");

  // The stand-in agent: one step at a time, through the router, under the session the runner set. It does what the
  // state allows and says why when it does not: no method is run before the founder has registered the plan.
  writeFileSync(harness, `
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { draft, result } from ${JSON.stringify(join(repo, "packages/naive/src/router/orchestration/pre-registration.ts"))};
import { call } from ${JSON.stringify(join(repo, "packages/naive/src/router/router.ts"))};
const dir = ${JSON.stringify(dir)};
const subject = process.env.NAIVE_SUBJECT;
const plan = subject === ${JSON.stringify(EXPERIMENT)} ? ${JSON.stringify(PLAN)} : "plan-" + subject;
const planFile = join(dir, "foundation/pre-registration", plan + ".json");
const step = process.env.NAIVE_STEP;
const say = (r) => writeFileSync(process.env.NAIVE_STEP_RESULT, JSON.stringify(r));
const write = (route, input) => call({ workspace: ${JSON.stringify(ws)}, venture: "relay", route, action: "write", actor: "agent", actor_id: process.env.MENTURA_ACTOR_ID, input });
const stored = existsSync(planFile) ? JSON.parse(readFileSync(planFile, "utf8")) : null;
const registered = !!stored && ["registered", "judged"].includes(stored.status);
if (step === "read-the-experiment") say({ status: "done" });
else if (step === "draft-the-plan") {
  if (stored) say({ status: "skipped", why: "the plan is written already, and a registered plan is never redrafted" });
  else { const a = await draft(dir, plan, { experiment: subject }); if (!a.ok) { console.error(a.error); process.exit(3); } say({ status: "done" }); }
} else if (step === "build-the-page") say({ status: "not-needed", why: "the catalog marks " + subject + " not public, so it needs no page and no site capability" });
else if (step === "run-the-method") {
  if (!registered) say({ status: "skipped", why: "the plan is not registered, and the method is run as registered or not at all" });
  else say({ status: "done" });
} else if (step === "write-what-the-run-produced") {
  if (!registered) say({ status: "skipped", why: "nothing is observed before the plan is registered" });
  else {
    const a = await write("validation/interviews/p-07", { id: "p-07", venture: "relay", at: "2026-12-02", person: "p-07", icp: "maintainers", consent: { given: true, at: "2026-12-02T15:00:00.000Z", method: "verbal-recorded" }, transcript: { source: "raw/sources/p-07-call" }, bottlenecks: ["Each release installs differently on each machine", "A failed install is reported days later"], chosen_problem: "Each release installs differently on each machine" });
    if (!a.ok) { console.error(a.error); process.exit(3); }
    say({ status: "done" });
  }
} else if (step === "hand-off-the-rest") {
  if (!registered) say({ status: "not-needed", why: "nothing has been observed yet, so no record another function owns exists" });
  else {
    const a = await write("operations/handoff/interview-sources", { id: "interview-sources", title: "File the " + subject + " recordings and notes as raw sources", venture: "relay", role: "builder", brief: "interview-sources.md", decision_classes: ["implementation-detail"], status: "draft", attempts: 0, max_attempts: 3, run_cap: "2h", done_criteria: [{ id: "sources-filed", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \\"$NAIVE_VENTURE\\"" }] });
    if (!a.ok) { console.error(a.error); process.exit(3); }
    say({ status: "done" });
  }
} else if (step === "record-the-results") {
  if (!registered) say({ status: "skipped", why: "a result is read against a registered line, and there is none yet" });
  else {
    const a = await result(dir, plan, { measures: [{ measure: "raised-unprompted", value: "0.7" }, { measure: "interviews-coded", value: "18" }] });
    if (!a.ok) { console.error(a.error); process.exit(3); }
    say({ status: "done" });
  }
} else say({ status: "skipped", why: "the runner should never hand a person's step to the agent" });
`);

  const options = { harness: `${process.execPath} ${harness}`, log: () => {} };
  // Pass one: the agent drafts the plan from the catalog and stops at what only the founder can do.
  const first = finished(await runWorkflow(dir, "strategy/run-experiment", { ...options, for: EXPERIMENT }));
  const byStep = (r: RunCheck): Map<string, StepCheck> => new Map(r.steps.map((s): [string, StepCheck] => [s.step, s]));
  const one = byStep(first.check);
  expect("the run is recorded about the experiment it was run for, with one result per step",
    first.run.for === EXPERIMENT && first.run.results?.length === flow.steps.length && first.run.observed === true, { for: first.run.for, results: first.run.results?.length });
  expect("the agent's draft of the plan is proven from the log and held for the founder",
    one.get("draft-the-plan")?.verdict === "proven" && one.get("draft-the-plan")?.evidence.some((e) => e.held), one.get("draft-the-plan"));
  expect("the plan is drafted from the catalog's template, with no line and no date on any measure",
    accept("foundation/pre-registration/interest-in-triage").status === 0 && plan().experiment === EXPERIMENT
    && (plan().measures ?? []).every((m) => m.threshold === undefined && m.judged_by === undefined), { measures: existsSync(planFile) ? plan().measures : "no file" });
  expect("the founder's steps are never handed to the agent: they wait on the skipped ledger",
    one.get("ask-the-lines")?.verdict === "skipped" && one.get("bring-the-verdict")?.verdict === "skipped", [one.get("ask-the-lines"), one.get("bring-the-verdict")]);
  expect("a non-public experiment needs no page, and the step says so rather than running",
    one.get("build-the-page")?.verdict === "considered" && /not public/.test(first.run.results?.find((r) => r.step === "build-the-page")?.why ?? ""), first.run.results?.find((r) => r.step === "build-the-page"));
  expect("the method is not run before the plan is registered",
    one.get("run-the-method")?.verdict === "skipped" && /not registered/.test(first.run.results?.find((r) => r.step === "run-the-method")?.why ?? ""), first.run.results?.find((r) => r.step === "run-the-method"));

  // The founder: the lines and the dates are theirs, and registering fixes the plan.
  const template = planFrom(experimentById(catalog, EXPERIMENT)!, PLAN);
  const lines = {
    ...plan(),
    measures: (template.measures ?? []).map((m) => ({ ...m,
      threshold: m.id === "interviews-coded" ? { operator: ">=" as const, value: 15, unit: "interviews", set_by: "Ada" } : { operator: ">=" as const, value: 0.6, unit: "share of interviews", set_by: "Ada" },
      judged_by: "2026-12-20" })),
  };
  const set = await call({ workspace: ws, venture: "relay", route: `foundation/pre-registration/${PLAN}`, action: "write", actor: "person", input: lines });
  expect("the founder writes a line and a date on every measure", set.ok && (plan().measures ?? []).every((m) => m.threshold?.set_by === "Ada" && m.judged_by === "2026-12-20"), set);
  const registered = await register(dir, PLAN, { by: "Ada" });
  expect("the founder registers the plan, which fixes it", registered.ok && plan().status === "registered" && plan().registered_by === "Ada", registered);

  // Pass two: with the plan registered, the method runs, the records are written and each measure is recorded.
  const second = finished(await runWorkflow(dir, "strategy/run-experiment", { ...options, for: EXPERIMENT }));
  const two = byStep(second.check);
  expect("the second run is about the same experiment and runs the method",
    second.run.for === EXPERIMENT && two.get("run-the-method")?.verdict !== "skipped", { for: second.run.for, method: two.get("run-the-method")?.verdict });
  expect("the interview the run produced is written through the router and proven from the log",
    two.get("write-what-the-run-produced")?.verdict === "proven" && existsSync(join(dir, "validation/interviews/p-07.json")), two.get("write-what-the-run-produced"));
  expect("the record types strategy does not own leave it as a handoff, proven from the log",
    two.get("hand-off-the-rest")?.verdict === "proven" && existsSync(join(dir, "operations/handoffs/interview-sources.json")), two.get("hand-off-the-rest"));
  expect("each measure is recorded, and the agent's write of it is held for the founder",
    two.get("record-the-results")?.verdict === "proven" && two.get("record-the-results")?.evidence.some((e) => e.held), two.get("record-the-results"));
  expect("accepting the results puts them on the plan, each read against the line the founder registered",
    accept(`foundation/pre-registration/${PLAN}`).status === 0 && (plan().results ?? []).length === 2
    && (plan().results ?? []).every((r) => r.verdict === "pass"), plan().results);

  // The verdict and the decision are the founder's.
  const judged = await call({ workspace: ws, venture: "relay", route: `foundation/pre-registration/${PLAN}`, action: "write", actor: "person",
    input: { ...plan(), status: "judged", verdict: { outcome: "pass", action_taken: "persevere", why: "both measures passed the lines set before the run", at: "2026-12-20T18:00:00.000Z", by: "Ada" } } });
  expect("the founder writes the verdict once, with the action the plan said it would take",
    judged.ok && plan().verdict?.outcome === "pass" && plan().verdict?.action_taken === "persevere" && plan().verdict?.by === "Ada", judged);
  const decided = await call({ workspace: ws, venture: "relay", route: `decisions/${PLAN}-verdict`, action: "write", actor: "person",
    input: { id: `${PLAN}-verdict`, question: `Does Relay carry on with the problem the ${EXPERIMENT} experiment tested?`, class: "continue-or-stop", status: "decided", needed_in: "discovery", answer: "persevere: write the problem record from the coded interviews and take them to the Discovery gate", decided_by: "Ada", decided_at: "2026-12-20T18:05:00.000Z", provenance: { drafted_by: { kind: "agent" }, approved_by: "Ada", approved_at: "2026-12-20T18:05:00.000Z", phase: "discovery", wording: "own", via: "api" } } });
  expect("the decision the verdict raises is a decided decision record of class continue-or-stop",
    decided.ok && existsSync(join(dir, `decisions/${PLAN}-verdict.decision.json`))
    && (JSON.parse(readFileSync(join(dir, `decisions/${PLAN}-verdict.decision.json`), "utf8")) as { class?: string; status?: string }).class === "continue-or-stop", decided);

  // Several experiments at once: another experiment's run is its own, and each subject's latest run stands alone.
  const other = finished(await runWorkflow(dir, "strategy/run-experiment", { ...options, for: "search-trend-analysis" }));
  const otherPlan = join(dir, "foundation/pre-registration/plan-search-trend-analysis.json");
  expect("a second experiment runs beside the first, with its own run and its own plan from its own template",
    other.run.for === "search-trend-analysis" && runSync(readRuns(dir)).filter((r) => r.workflow === "strategy/run-experiment").length === 3
    && accept("foundation/pre-registration/plan-search-trend-analysis").status === 0
    && (JSON.parse(readFileSync(otherPlan, "utf8")) as PreRegistration).experiment === "search-trend-analysis"
    && plan().experiment === EXPERIMENT, { for: other.run.for, runs: runSync(readRuns(dir)).map((r) => [r.workflow, r.for]) });
  const phase = phaseProofSync(dir, "discovery").work.filter((w) => w.workflow === "strategy/run-experiment");
  expect("the phase is proven per experiment: one row each, naming its own run and how to run that one again",
    phase.length === 2 && new Set(phase.map((w) => w.subject)).size === 2 && phase.every((w) => !w.why.includes("--for") || w.why.includes(`--for ${w.subject}`)), phase.map((w) => [w.subject, w.verdict]));
  const checked = runSync(verifyRuns(dir));
  const { latest } = latestRuns(checked);
  expect("each experiment's latest run is counted on its own, so one never stands for another",
    latest.filter((r) => r.workflow === "strategy/run-experiment").length === 2
    && new Set(latest.filter((r) => r.workflow === "strategy/run-experiment").map((r) => r.for)).size === 2, latest.map((r) => [r.workflow, r.for, r.verdict]));
  let refused = "";
  try { await runWorkflow(dir, "strategy/run-experiment", options); } catch (e) { refused = e instanceof Error ? e.message : String(e); }
  expect("a run of it with no experiment named is refused before anything is written", /runs once per experiment/.test(refused), refused);
} finally {
  rmSync(ws, { recursive: true, force: true });
}

if (failed) { console.log(`\n${failed} failing`); process.exit(1); }
console.log("run-experiment: all passed");
