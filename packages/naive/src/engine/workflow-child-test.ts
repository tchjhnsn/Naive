// Tests a step that calls another workflow (docs/design/models/workflows-as-effect/RunPlus.tla, the subgraph row of
// the gap table): the child is a run of its own under the id its parent run and step derive, the parent waits on the
// child's end state, and the child's run line names its parent.
//
// The pure rules first (what check-functions.ts refuses, and the derived id against the RunPlusNoKey bug path),
// then one venture: a child that does the work and verifies, a child that does not, and a call the venture cannot
// run at all.
//
//   node packages/naive/src/engine/workflow-child-test.ts

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openRunEffect } from "../core/effect/durable.ts";
import { runSync } from "../core/effect/run.ts";
import type { WorkflowRun } from "./due.ts";
import { childRunId, verifyStep, type ProofFacts, type Step, type StepResult } from "./run-proof.ts";
import { callProblems, callsOf, type Calling } from "./workflow-calls.ts";
import { callChild } from "./workflow-run.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
for (const k of ["MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_SESSION", "NAIVE_AGENT_CMD"]) Reflect.deleteProperty(process.env, k);

// ---- What a call must hold (packages/naive/src/engine/workflow-calls.ts).
const flow = (steps: Calling["steps"], subject?: unknown): Calling => ({ ...(subject ? { subject } : {}), steps });
const call = (id: string, to: string, over: Record<string, unknown> = {}) => ({ id, engine: "code", calls: to, ...over });
const errorsOf = (m: Record<string, Calling>) => callProblems(new Map(Object.entries(m))).map((p) => `${p.workflow}: ${p.error}`);
expect("the workflows a workflow calls, in step order", callsOf(flow([{ id: "a", engine: "code" }, call("b", "x/y"), call("c", "x/z")])).join() === "x/y,x/z");
expect("a call to a workflow that exists and takes no subject holds",
  errorsOf({ "a/one": flow([call("go", "b/two")]), "b/two": flow([{ id: "s", engine: "code" }]) }).length === 0,
  errorsOf({ "a/one": flow([call("go", "b/two")]), "b/two": flow([{ id: "s", engine: "code" }]) }));
expect("a call that names no workflow is refused", /calls b\/gone, which is no function workflow/.test(errorsOf({ "a/one": flow([call("go", "b/gone")]) }).join()));
expect("a workflow that calls itself is refused", /calls a\/one, the workflow it is a step of/.test(errorsOf({ "a/one": flow([call("go", "a/one")]) }).join()));
const round = errorsOf({ "a/one": flow([call("go", "b/two")]), "b/two": flow([call("back", "a/one")]) });
expect("a cycle through another workflow is refused on both workflows, each naming the way round",
  round.length === 2 && round[0] === "a/one: its calls come back round to it (a/one calls b/two calls a/one); a run that called itself would never end"
  && /b\/two calls a\/one calls b\/two/.test(round[1] ?? ""), round);
expect("a workflow that runs once per subject cannot be called, because nothing names a subject for a child",
  /runs once per subject/.test(errorsOf({ "a/one": flow([call("go", "b/two")]), "b/two": flow([{ id: "s", engine: "code" }], { kind: "experiment", from: "x.json", in: "items" }) }).join()));
expect("a calling step that is not a code step is refused", /is a generate step/.test(errorsOf({ "a/one": flow([call("go", "b/two", { engine: "generate" })]), "b/two": flow([]) }).join()));
expect("a calling step that writes records of its own is refused, because the child's run line holds the evidence",
  /records nothing of its own/.test(errorsOf({ "a/one": flow([call("go", "b/two", { writes: ["foundation/goals/[id]"] })]), "b/two": flow([]) }).join()));

// ---- The derived id (OneChildPerStep, and the RunPlusNoKey bug path: a fresh id per attempt starts a second child).
const ws = mkdtempSync(join(tmpdir(), "workflow-child-"));
expect("a child's id is its parent run and its step", childRunId("9f1e", "review-them") === "9f1e/review-them");
const held = `child:${childRunId("9f1e", "review-them")}`;
const openChild = (derived?: string) => runSync(openRunEffect(ws, "workflows", held, derived));
const first = openChild(childRunId("9f1e", "review-them"));
expect("the derived id is the one the open run takes", first === "9f1e/review-them");
expect("a second attempt finds the same child", openChild(childRunId("9f1e", "review-them")) === first);
rmSync(join(ws, ".naive", "durable-runs"), { recursive: true, force: true });
expect("an attempt after a crash that lost the open run still finds the same child, which is what keeps one child to a step",
  openChild(childRunId("9f1e", "review-them")) === first);
rmSync(join(ws, ".naive", "durable-runs"), { recursive: true, force: true });
expect("a minted id would be a second child, which is the bug RunPlusNoKey finds", openChild() !== first);

// ---- What run proof makes of a calling step's result.
const facts: ProofFacts = { byHash: new Map(), blob: () => false, brokenAt: null };
const step = { id: "review-them", do: "Review them.", engine: "code", calls: "strategy/competitor-review" } as Step;
const run = { run: "9f1e", by: "strategy-agent", started: "2026-12-07T09:00:00.000Z", at: "2026-12-07T10:00:00.000Z" };
const said = (child: StepResult["child"]): StepResult => ({ step: "review-them", status: "nothing-to-record", why: "the child run did this step's work, and its own run line holds the evidence", engine: { declared: "code", by: "child" }, ...(child ? { child } : {}) });
expect("a calling step whose child finished is reasoned on the child's run",
  verifyStep(step, said({ run: "9f1e/review-them", workflow: "strategy/competitor-review", end: "finished" }), run, facts).verdict === "reasoned");
expect("a calling step that names another run's child is not allowed, because a child's id is derived",
  verifyStep(step, said({ run: "other/review-them", workflow: "strategy/competitor-review", end: "finished" }), run, facts).verdict === "not-allowed");
expect("a calling step whose child failed is unproven, so the run does not verify",
  verifyStep(step, said({ run: "9f1e/review-them", workflow: "strategy/competitor-review", end: "failed" }), run, facts).verdict === "unproven");
expect("a step that records nothing, calls nothing and names no child is not allowed, as it was",
  verifyStep({ id: "x", do: "Do.", engine: "code" } as Step, { step: "x", status: "nothing-to-record", why: "nothing needed doing here" }, run, facts).verdict === "not-allowed");

// ---- A venture, a stand-in harness, and a real child run.
/** The child the parent calls: a strategy workflow with no person's step, so an agent can finish it on its own. */
const CHILD = "strategy/1-3-1-develop-strategic-initiatives";
/** A venture of one function whose founder took the child's prerequisites off, as a person may (EE-217). */
function venture(name: string): string {
  const dir = join(ws, name);
  mkdirSync(join(dir, "people"), { recursive: true });
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: name, name: "V", parent: null, owner: "self", status: "active", layers: {}, phase: "discovery", departments: ["strategy"] }));
  writeFileSync(join(dir, "people", "people.json"), JSON.stringify({ venture: name, mode: "solo", updated: "2026-12-07", people: [{ id: "ada", name: "Ada", role: "founder", hats: ["strategy"] }] }));
  writeFileSync(join(dir, "naive.config.json"), JSON.stringify({
    prerequisites: { set_by: { person: "ada", at: "2026-12-07" }, workflows: { [CHILD]: { off: ["foundation/pre-registration", "strategy/intake"] } } },
  }));
  return dir;
}
const repo = new URL("../../../../", import.meta.url).pathname;
const harness = join(ws, "harness.ts");
// The stand-in agent writes a record of the kind each step the child hands it declares, so the child's steps are
// proven, unless NAIVE_CHILD_IDLE says to do nothing, which is how the failing child is made.
writeFileSync(harness, `
import { writeFileSync } from "node:fs";
import { call } from ${JSON.stringify(join(repo, "packages/naive/src/router/router.ts"))};
const step = process.env.NAIVE_STEP;
const say = (r) => writeFileSync(process.env.NAIVE_STEP_RESULT, JSON.stringify(r));
const venture = process.env.NAIVE_CHILD_VENTURE;
const handoff = step.startsWith("review-with");
const route = handoff ? "operations/handoff/" + step : "foundation/goals/" + step;
const input = handoff
  ? { id: step, title: "Review the initiatives", venture, role: "strategy-agent", brief: "Read the initiatives and say what is missing.", decision_classes: ["strategy-or-constitution"], done_criteria: [{ id: "read", kind: "self-proof", check: "the initiatives were read and what is missing is written down" }], status: "ready", attempts: 0, max_attempts: 1, run_cap: "1h" }
  : { id: step, statement: "Reach ten paying businesses by March", kind: "venture" };
if (process.env.NAIVE_CHILD_IDLE) say({ status: "skipped", why: "the stand-in agent does no work" });
else {
  const r = await call({ workspace: process.env.NAIVE_CHILD_WS, venture, route, action: "write", actor: "agent", actor_id: process.env.MENTURA_ACTOR_ID, input });
  if (!r.ok) { console.error(JSON.stringify(r)); process.exit(3); }
  say({ status: "done" });
}
`);
const runs = (dir: string): WorkflowRun[] => (existsSync(join(dir, ".naive", "workflow-runs.jsonl")) ? readFileSync(join(dir, ".naive", "workflow-runs.jsonl"), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l) as WorkflowRun) : []);
const calling = { id: "review-them", do: "Work out the initiatives.", engine: "code", calls: CHILD } as Step;
const quiet = () => {};

const good = venture("works");
process.env.NAIVE_AGENT_CMD = `${process.execPath} ${harness}`;
process.env.NAIVE_CHILD_WS = good;
process.env.NAIVE_CHILD_VENTURE = "works";
const done = await callChild(good, calling, "9f1e", { log: quiet });
expect("a child that did the work finishes, and the parent's step records nothing of its own",
  done.status === "nothing-to-record" && done.child?.end === "finished" && done.failed === undefined && done.child?.run === "9f1e/review-them", done);
const childLine = runs(good).find((r) => r.run === "9f1e/review-them");
expect("the child's run is logged under the derived id and names its parent",
  childLine?.parent?.run === "9f1e" && childLine.parent.step === "review-them" && childLine.workflow === CHILD, childLine?.parent);
expect("the child's steps wrote under the child's own sessions, so its evidence is its own",
  (childLine?.results ?? []).some((r) => r.session?.startsWith("run:9f1e/review-them/")), (childLine?.results ?? [])[1]);
expect("the parent's own step left no evidence of its own, because the work is the child's", done.evidence === undefined);
expect("the child run is closed once it is recorded, so nothing holds it open", !existsSync(join(good, ".naive", "durable-runs", "workflows-child_9f1e_review-them.json")));

const idle = venture("idles");
process.env.NAIVE_CHILD_WS = idle;
process.env.NAIVE_CHILD_VENTURE = "idles";
process.env.NAIVE_CHILD_IDLE = "1";
const stopped = await callChild(idle, calling, "7a2c", { log: quiet });
expect("a child that did not verify fails the parent's step, which stops the run",
  stopped.child?.end === "failed" && typeof stopped.failed === "string" && /did not verify/.test(stopped.failed), stopped);
Reflect.deleteProperty(process.env, "NAIVE_CHILD_IDLE");

const other = venture("elsewhere");
const away = await callChild(other, { ...calling, calls: "finance/weekly-close" } as Step, "4b8d", { log: quiet });
expect("a call the venture cannot run is skipped, saying the child did not start",
  away.status === "skipped" && /did not start/.test(away.why ?? "") && away.child === undefined, away);

rmSync(ws, { recursive: true, force: true });
if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("workflow child runs: all passed");
