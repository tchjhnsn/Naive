// Tests running a workflow again from one of its steps (`naive workflow rerun <run> --from <step> --by <person>`):
// a new run that carries the steps before that one the old run proved and runs the rest.
//
// The pure rule first (which steps a rerun carries), then every refusal the command gives, then one venture: a run
// that verifies, a rerun from its third step, and the run line the rerun leaves.
//
//   node packages/naive/src/engine/workflow-rerun-test.ts

import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { closeRunEffect, openRunEffect } from "../core/effect/durable.ts";
import { runPromise } from "../core/effect/run.ts";
import type { WorkflowRun } from "./due.ts";
import { carriedSteps, sessionOf, type RunCheck, type Step, type StepVerdict } from "./run-proof.ts";
import { subjectKey } from "./workflow-subject.ts";
import { rerunWorkflow, runWorkflow } from "./workflow-run.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
for (const k of ["MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_SESSION", "NAIVE_AGENT_CMD"]) Reflect.deleteProperty(process.env, k);

// ---- Which steps a rerun carries (packages/naive/src/engine/run-proof.ts).
const steps = ["a", "b", "c", "d"].map((id) => ({ id, do: "Do.", engine: "code" }) as Step);
const checked = (verdicts: Record<string, StepVerdict>): RunCheck =>
  ({ steps: Object.entries(verdicts).map(([step, verdict]) => ({ step, verdict, problems: [] })) } as unknown as RunCheck);
const all = checked({ a: "proven", b: "considered", c: "reasoned", d: "proven" });
expect("a rerun carries the proven steps before the one it runs from, and never that step or the ones after it",
  carriedSteps(steps, all, "c").carried.join() === "a,b", carriedSteps(steps, all, "c"));
expect("a rerun from the first step carries nothing, so the whole workflow runs again", carriedSteps(steps, all, "a").carried.length === 0);
expect("the steps the old run did not prove are not carried, whatever came of them",
  carriedSteps(steps, checked({ a: "proven", b: "unproven", c: "proven" }), "d").carried.join() === "a,c");
expect("a step the old run never reached is not carried either, because it left no verdict",
  carriedSteps(steps, checked({ a: "proven" }), "d").carried.join() === "a");
expect("a step considered or reasoned is carried, because settled is run proof's own verdict",
  carriedSteps(steps, checked({ a: "considered", b: "reasoned" }), "c").carried.join() === "a,b");
expect("a step the workflow does not have is no step to run from", carriedSteps(steps, all, "gone").at === null);
expect("the step to run from is given by its place in the workflow, not by the order the run recorded",
  carriedSteps(steps, checked({ d: "proven", a: "proven" }), "c").carried.join() === "a");

// ---- A venture, a stand-in harness, and a real rerun.
const ws = mkdtempSync(join(tmpdir(), "workflow-rerun-"));
/** A strategy workflow with no person's step, so an agent runs it through to the end on its own. */
const FLOW = "strategy/1-3-1-develop-strategic-initiatives";
const dir = join(ws, "works");
mkdirSync(join(dir, "people"), { recursive: true });
writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "works", name: "V", parent: null, owner: "self", status: "active", layers: {}, phase: "discovery", departments: ["strategy"] }));
writeFileSync(join(dir, "people", "people.json"), JSON.stringify({ venture: "works", mode: "solo", updated: "2026-12-07", people: [{ id: "ada", name: "Ada", role: "founder", hats: ["strategy"] }] }));
writeFileSync(join(dir, "naive.config.json"), JSON.stringify({
  prerequisites: { set_by: { person: "ada", at: "2026-12-07" }, workflows: { [FLOW]: { off: ["foundation/pre-registration", "strategy/intake"] } } },
}));
const repo = new URL("../../../../", import.meta.url).pathname;
const harness = join(ws, "harness.ts");
const ran = join(ws, "ran.jsonl");
// The stand-in agent writes a record of the kind each step declares, and notes the step it was asked for, so the
// rerun can be held to running only the steps it did not carry.
writeFileSync(harness, `
import { appendFileSync, writeFileSync } from "node:fs";
import { call } from ${JSON.stringify(join(repo, "packages/naive/src/router/router.ts"))};
const step = process.env.NAIVE_STEP;
appendFileSync(${JSON.stringify(ran)}, JSON.stringify({ run: process.env.NAIVE_RUN, step }) + "\\n");
const handoff = step.startsWith("review-with");
const route = handoff ? "operations/handoff/" + step : "foundation/goals/" + step;
const input = handoff
  ? { id: step, title: "Review the initiatives", venture: "works", role: "strategy-agent", brief: "Read the initiatives and say what is missing.", decision_classes: ["strategy-or-constitution"], done_criteria: [{ id: "read", kind: "self-proof", check: "the initiatives were read and what is missing is written down" }], status: "ready", attempts: 0, max_attempts: 1, run_cap: "1h" }
  : { id: step, statement: "Reach ten paying businesses by March", kind: "venture" };
const r = await call({ workspace: ${JSON.stringify(ws)}, venture: "works", route, action: "write", actor: "agent", actor_id: process.env.MENTURA_ACTOR_ID, input });
if (!r.ok) { console.error(JSON.stringify(r)); process.exit(3); }
writeFileSync(process.env.NAIVE_STEP_RESULT, JSON.stringify({ status: "done" }));
`);
const lines = (): WorkflowRun[] => (existsSync(join(dir, ".naive", "workflow-runs.jsonl")) ? readFileSync(join(dir, ".naive", "workflow-runs.jsonl"), "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l) as WorkflowRun) : []);
const asked = (run: string): string[] => (existsSync(ran) ? readFileSync(ran, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l) as { run: string; step: string }).filter((r) => r.run === run).map((r) => r.step) : []);
const quiet = () => {};
process.env.NAIVE_AGENT_CMD = `${process.execPath} ${harness}`;

const first = await runWorkflow(dir, FLOW, { log: quiet });
const was = first.run?.run as string;
expect("the first run verifies, so every step of it is one a rerun may carry", first.check?.verdict === "verified", first.check?.problems);

// ---- What the command refuses.
const refusal = async (why: string, opts: Parameters<typeof rerunWorkflow>[2], rule: string, text: RegExp) => {
  const r = await runPromise(rerunWorkflow(dir, was, opts)).then(() => null, (e: { rule?: string; message?: string; hint?: string }) => e);
  expect(why, r?.rule === rule && text.test(`${r.message ?? ""} ${r.hint ?? ""}`), r);
};
process.env.MENTURA_ACTOR_ID = "strategy-agent";
await refusal("an acting agent is refused, because rerunning a run is a person's", { from: "review-with-stakeholders", by: "ada" }, "person-only", /strategy-agent is acting/);
Reflect.deleteProperty(process.env, "MENTURA_ACTOR_ID");
await refusal("a rerun with nobody's name is refused", { from: "review-with-stakeholders" }, "person-only", /name the person/);
await refusal("a rerun that names no step is refused", { by: "ada" }, "name-the-step", /name the step to run from/);
await refusal("a step the workflow does not have is refused, with the steps it has", { from: "gone", by: "ada" }, "name-the-step", /gone is no step of .*its steps are identify-strategic-priorities/s);
const unknown = await runPromise(rerunWorkflow(dir, "nosuchrun", { from: "feed-decisions", by: "ada" })).then(() => null, (e: { rule?: string }) => e);
expect("a run the log does not have is refused", unknown?.rule === "known-run", unknown);
// A run of this workflow still open is picked up, never rerun: two runs under one key are one run to the engine.
const open = await runPromise(openRunEffect(dir, "workflows", subjectKey(FLOW, undefined)));
await refusal("a rerun while a run of that workflow is still open is refused, naming the run to pick up first",
  { from: "review-with-stakeholders", by: "ada" }, "run-still-open", new RegExp(`run ${open} of ${FLOW} is still open.*naive workflow resume ${open}`, "s"));
await runPromise(closeRunEffect(dir, "workflows", subjectKey(FLOW, undefined)));

// ---- The rerun itself.
const again = await runPromise(rerunWorkflow(dir, was, { from: "review-with-stakeholders", by: "ada", log: quiet }));
const now = again.run?.run as string;
const line = lines().find((r) => r.run === now);
expect("the rerun is a run of its own, not the run it reran", typeof now === "string" && now !== was, { was, now });
expect("its run line names the run it reran and the step it ran from", line?.rerun?.from === was && line.rerun.step === "review-with-stakeholders", line?.rerun);
const carried = (line?.results ?? []).filter((r) => r.carried);
expect("it carried the two steps before that one, each naming the run it was carried from",
  carried.map((r) => r.step).join() === "identify-strategic-priorities,develop-strategic-initiatives-based-on-value"
  && carried.every((r) => r.carried?.run === was), carried.map((r) => ({ step: r.step, carried: r.carried })));
expect("a carried step keeps the session it was proven under, which is the old run's, so its evidence is still its own",
  carried[0]?.session === sessionOf(was, "identify-strategic-priorities"), carried[0]?.session);
expect("only the steps it did not carry were asked of the harness, and the two it carried were not run again",
  asked(now).join() === "review-with-stakeholders", asked(now));
expect("the rerun verifies, and it claims every step of the workflow",
  again.check?.verdict === "verified" && (line?.results ?? []).length === 5, again.check?.problems);
expect("the rerun's run state is finished, because a carried step settles on the rerun itself", again.check?.state?.s === "finished", again.check?.state);
expect("the run it reran is left as it was, so nothing is rewritten", lines().filter((r) => r.run === was).length === 1);

const fromFirst = await runPromise(rerunWorkflow(dir, was, { from: "identify-strategic-priorities", by: "ada", log: quiet }));
expect("a rerun from the first step carries nothing and runs every step the harness is asked for again",
  (fromFirst.run?.results ?? []).every((r) => !r.carried)
  && asked(fromFirst.run?.run as string).join() === asked(was).join(), { then: asked(was), now: asked(fromFirst.run?.run as string) });

rmSync(ws, { recursive: true, force: true });
if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("workflow rerun: all passed");
