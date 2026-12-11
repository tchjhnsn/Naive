// Tests the workflow run kind (EE-227, EE-300, workflow-run.ts): the table breaks none of the machine's rules, the
// three end states absorb, only a person answers or abandons, a run with a person's step unanswered never finishes,
// the step after a parallel group starts only when every step of the group has settled, a step that calls another
// workflow starts one child and no child is left running under an ended parent, a rerun from a step is a person's
// and carries only what still proves, and a run line with its verdicts folds to the state the design names.
//
//   node packages/naive/src/engine/kinds/workflow-run-test.ts

import type { Actor, EventOf, Instant, NodeState, StepCtx } from "../../platform/graph/machine.ts";
import { kindProblems, step } from "../../platform/graph/machine.ts";
import type { RunData, RunEvents, RunState } from "./workflow-run.ts";
import { REGISTERED, RUN_STATES, runEvents, runStateOf, workflowRun } from "./workflow-run.ts";

const at = "2026-01-01T00:00:00Z" as Instant;
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };

const PERSON: Actor = { kind: "person", id: "p", verified: true };
const AGENT: Actor = { kind: "agent", id: "strategy-agent", session: null };
const RUNNER: Actor = { kind: "system", id: "runner" };
const ctx = (actor: Actor): StepCtx => ({ actor, at, depends: () => [], override: null, party: () => false, admitted: false });
const state = (s: RunState, data: Partial<RunData> = {}): NodeState<RunState, RunData> => ({ s, data: { ...workflowRun.initial.data, ...data }, causes: [] });
const fire = (st: NodeState<RunState, RunData>, event: EventOf<RunEvents>, actor: Actor) => step(workflowRun, st, event, ctx(actor));

const SAMPLE: readonly EventOf<RunEvents>[] = [
  { kind: "start", payload: { prerequisites: true } },
  { kind: "step-start", payload: { step: "a", after: [] } },
  { kind: "step-done", payload: { step: "a" } },
  { kind: "await-person", payload: { step: "ask" } },
  { kind: "step-fail", payload: { step: "a", why: "unproven" } },
  { kind: "answer", payload: { step: "ask" } },
  { kind: "finish", payload: { steps: [] } },
  { kind: "abandon", payload: { reason: "no longer needed" } },
];

const described = REGISTERED[0]!;
const problems = kindProblems(new Map([[described.id, described]]));
expect("the kind's table breaks none of the machine's rules", problems.length === 0, problems);
expect("every state reads as a stage: running and waiting open, finished done, failed and abandoned gone",
  described.stageOf("absent") === "absent" && described.stageOf("running") === "open" && described.stageOf("waiting") === "open"
  && described.stageOf("finished") === "done" && described.stageOf("failed") === "gone" && described.stageOf("abandoned") === "gone");

const ends: RunState[] = ["finished", "failed", "abandoned"];
const everyMove = ends.flatMap((s) => SAMPLE.flatMap((e) => [PERSON, AGENT, RUNNER].map((a) => fire(state(s, { waiting: ["ask"], settled: ["a"] }), e, a))));
expect("the three end states are absorbing: nothing moves a run out of one", everyMove.every((o, i) => o.to.s === ends[Math.floor(i / (SAMPLE.length * 3))]));

const waiting = state("waiting", { waiting: ["ask"], settled: ["a"] });
expect("only a person answers a person's step: an agent is refused, not held", fire(waiting, { kind: "answer", payload: { step: "ask" } }, AGENT).refused !== null && !fire(waiting, { kind: "answer", payload: { step: "ask" } }, AGENT).held);
expect("a person's answer to the last waiting step moves the run back to running and settles the step", (() => { const o = fire(waiting, { kind: "answer", payload: { step: "ask" } }, PERSON); return o.to.s === "running" && o.to.data.waiting.length === 0 && o.to.data.settled.includes("ask"); })());
expect("an answer to one of two waiting steps keeps the run waiting", fire(state("waiting", { waiting: ["ask", "sign"] }), { kind: "answer", payload: { step: "ask" } }, PERSON).to.s === "waiting");
expect("an answer naming no waiting step is refused", fire(waiting, { kind: "answer", payload: { step: "other" } }, PERSON).refused !== null);
expect("only a person abandons, and only with a reason", fire(waiting, { kind: "abandon", payload: { reason: "dropped" } }, AGENT).refused !== null
  && fire(waiting, { kind: "abandon", payload: { reason: " " } }, PERSON).to.s === "waiting"
  && fire(waiting, { kind: "abandon", payload: { reason: "dropped" } }, PERSON).to.s === "abandoned");
expect("a waiting run never finishes", fire(waiting, { kind: "finish", payload: { steps: ["a"] } }, RUNNER).to.s === "waiting");
expect("finish needs every named step settled", fire(state("running", { settled: ["a"] }), { kind: "finish", payload: { steps: ["a", "b"] } }, RUNNER).to.s === "running"
  && fire(state("running", { settled: ["a", "b"] }), { kind: "finish", payload: { steps: ["a", "b"] } }, RUNNER).to.s === "finished");
expect("start is refused while the prerequisites are not met", fire(state("absent"), { kind: "start", payload: { prerequisites: false } }, PERSON).to.s === "absent");
expect("the runner's verdicts are reactions nobody refuses: an agent firing one is refused as the wrong party", fire(state("running"), { kind: "step-done", payload: { step: "a" } }, AGENT).refused !== null && fire(state("running"), { kind: "step-done", payload: { step: "a" } }, RUNNER).refused === null);

// The fold from a run line and run-proof's verdicts.
const s1 = runStateOf({ outcome: "done", steps: [{ step: "a", verdict: "proven", person: false }, { step: "b", verdict: "considered", person: false }], at });
expect("a run whose every step settled is finished", s1.s === "finished" && s1.data.settled.join() === "a,b", s1);
const s2 = runStateOf({ outcome: "done", steps: [{ step: "a", verdict: "proven", person: false }, { step: "ask", verdict: "skipped", person: true }, { step: "c", verdict: "proven", person: false }], at });
expect("a run with a person's step skipped for a person waits, and the later steps still settle", s2.s === "waiting" && s2.data.waiting.join() === "ask" && s2.data.settled.join() === "a,c", s2);
const s3 = runStateOf({ outcome: "done", steps: [{ step: "a", verdict: "unproven", person: false }, { step: "b", verdict: "proven", person: false }], at });
expect("a step that is not a person's and did not settle fails the run on that step", s3.s === "failed" && s3.data.failed === "a", s3);
const s4 = runStateOf({ outcome: "failed", steps: [{ step: "a", verdict: "proven", person: false }], at });
expect("a run the runner stopped fails on its last result", s4.s === "failed" && s4.data.failed === "a", s4);
const s5 = runStateOf({ outcome: "skipped", steps: [], why: "not this week", at });
expect("an occurrence a person skipped is abandoned with the reason", s5.s === "abandoned" && s5.data.reason === "not this week", s5);
expect("a skipped occurrence with no reason gets one, because abandoning needs a reason", runStateOf({ outcome: "skipped", steps: [], at }).s === "abandoned");
expect("runEvents starts every run and stops at the first failed step", (() => { const ev = runEvents({ outcome: "done", steps: [{ step: "a", verdict: "missing", person: false }, { step: "b", verdict: "proven", person: false }] }); return ev.map((e) => e.event.kind).join() === "start,step-start,step-fail"; })());
expect("RUN_STATES lists the kind's states", RUN_STATES.every((s) => s in workflowRun.states) && Object.keys(workflowRun.states).length === RUN_STATES.length);

// ---- Parallel step groups: the join (JoinHolds in docs/design/models/workflows-as-effect/RunPlus.tla).
const joining: EventOf<RunEvents> = { kind: "step-start", payload: { step: "c", after: ["p", "q"] } };
const halfDone = fire(state("running", { settled: ["p"] }), joining, RUNNER);
expect("the step after a group does not start while a step of the group has not settled",
  halfDone.refused?.rule === "guard" && /q has not/.test(halfDone.refused?.why ?? ""), halfDone.refused);
expect("it starts once every step of the group has settled", fire(state("running", { settled: ["p", "q"] }), joining, RUNNER).moved);
expect("a step after no group names no join and starts whatever has settled", fire(state("running"), { kind: "step-start", payload: { step: "a", after: [] } }, RUNNER).moved);
expect("a group's step considered or reasoned counts as settled, because settled is run proof's own verdict",
  runStateOf({ outcome: "done", steps: [{ step: "p", verdict: "considered", person: false }, { step: "q", verdict: "reasoned", person: false }, { step: "c", verdict: "proven", person: false, after: ["p", "q"] }], at }).s === "finished");
expect("starting a step is the runner's: an agent firing it is refused as the wrong party", fire(state("running", { settled: ["p", "q"] }), joining, AGENT).refused !== null);

// ---- Child runs: OneChildPerStep, NoOrphanChild and FinishedMeansChildFinished in RunPlus.tla.
const started: EventOf<RunEvents> = { kind: "child-started", payload: { step: "c", child: "r1/c" } };
const running = fire(state("running"), started, RUNNER);
expect("a step that calls another workflow starts one child, named by the id its run and step derive",
  running.moved && running.to.data.children.length === 1 && running.to.data.children[0]?.child === "r1/c" && running.to.data.children[0]?.end === "running", running.to.data.children);
const twice = fire(running.to, { kind: "child-started", payload: { step: "c", child: "r1/c-again" } }, RUNNER);
expect("a second child for one step is refused: the child's id is derived, so a step picked up again finds the one it started",
  twice.refused?.rule === "guard" && /already started the child run r1\/c/.test(twice.refused?.why ?? ""), twice.refused);
expect("a child-ended for a step that started none is refused", fire(state("running"), { kind: "child-ended", payload: { step: "c", child: "r1/c", end: "finished" } }, RUNNER).refused !== null);
const ended = fire(running.to, { kind: "child-ended", payload: { step: "c", child: "r1/c", end: "finished" } }, RUNNER);
expect("the parent reads the child's end state", ended.moved && ended.to.data.children[0]?.end === "finished");
expect("the child's end is read once: a second reading is refused", fire(ended.to, { kind: "child-ended", payload: { step: "c", child: "r1/c", end: "failed" } }, RUNNER).refused !== null);
expect("a run whose child is still running cannot finish, so no child is left running under a finished parent",
  !fire({ ...running.to, data: { ...running.to.data, settled: ["c"] } }, { kind: "finish", payload: { steps: ["c"] } }, RUNNER).moved);
expect("a run finishes once its child finished, which is what a finished parent claims",
  fire({ ...ended.to, data: { ...ended.to.data, settled: ["c"] } }, { kind: "finish", payload: { steps: ["c"] } }, RUNNER).to.s === "finished");
const abandonedParent = fire(running.to, { kind: "abandon", payload: { reason: "no longer needed" } }, PERSON);
expect("abandoning a parent abandons its running child", abandonedParent.to.s === "abandoned" && abandonedParent.to.data.children[0]?.end === "abandoned", abandonedParent.to.data.children);
const failedParent = fire(running.to, { kind: "step-fail", payload: { step: "x", why: "unproven" } }, RUNNER);
expect("a parent that fails leaves no child running either", failedParent.to.s === "failed" && failedParent.to.data.children[0]?.end === "abandoned");
expect("starting a child is the runner's: an agent firing it is refused", fire(state("running"), started, AGENT).refused !== null);
const callRun = runStateOf({ outcome: "done", steps: [{ step: "c", verdict: "reasoned", person: false, child: { run: "r1/c", end: "finished" } }], at });
expect("a run whose calling step's child finished folds to finished, with the child on the run's data",
  callRun.s === "finished" && callRun.data.children.length === 1 && callRun.data.children[0]?.end === "finished", callRun);
const failedChild = runStateOf({ outcome: "failed", steps: [{ step: "c", verdict: "unproven", person: false, child: { run: "r1/c", end: "failed" } }], at });
expect("a run whose child failed fails on that step", failedChild.s === "failed" && failedChild.data.failed === "c", failedChild);

// ---- A run still open, with no line of its own (WaitingRunIsFindable in docs/design/models/workflow-run/WorkflowWait.tla).
const inFlight = runStateOf({ outcome: "done", open: true, steps: [{ step: "a", verdict: "proven", person: false }, { step: "ask", verdict: "skipped", person: true }], at });
expect("a run still open that waits on a person reads as waiting, not as a run that never started",
  inFlight.s === "waiting" && inFlight.data.waiting.join() === "ask", inFlight);
expect("a run still open that waits on nobody reads as running",
  runStateOf({ outcome: "done", open: true, steps: [{ step: "a", verdict: "proven", person: false }], at }).s === "running");
expect("an open run fires no finish, because a run line is written only once every step has a result",
  !runEvents({ outcome: "done", open: true, steps: [{ step: "a", verdict: "proven", person: false }] }).some((e) => e.event.kind === "finish"));

// ---- A rerun from a step: RerunCarriesOnlyProven in RunPlus.tla.
const reran: EventOf<RunEvents> = { kind: "rerun", payload: { from: "9f1e", step: "q", carried: ["a", "p"], proven: ["a", "p"] } };
const begun = fire(state("absent"), reran, PERSON);
expect("a rerun begins a new run and settles the steps it carried, in place of a start",
  begun.to.s === "running" && begun.to.data.settled.join() === "a,p", begun.to);
const carriedUnproven = fire(state("absent"), { kind: "rerun", payload: { from: "9f1e", step: "q", carried: ["a", "p"], proven: ["a"] } }, PERSON);
expect("a rerun that carries a step the new run cannot prove is refused, naming it",
  carriedUnproven.refused?.rule === "guard" && /carries only the steps that still prove, and p does not/.test(carriedUnproven.refused?.why ?? ""), carriedUnproven.refused);
expect("a rerun that carries nothing is a run of every step, which is always allowed",
  fire(state("absent"), { kind: "rerun", payload: { from: "9f1e", step: "a", carried: [], proven: [] } }, PERSON).to.s === "running");
expect("only a person reruns a run: an agent is refused, not held",
  fire(state("absent"), reran, AGENT).refused?.refuse_rule === "person-originates" && !fire(state("absent"), reran, AGENT).held);
expect("a rerun of a run that already ended moves nothing, because an end state absorbs",
  ends.every((s) => fire(state(s), reran, PERSON).to.s === s));
const rerunFold = runStateOf({
  outcome: "done",
  rerun: { from: "9f1e", step: "q" },
  steps: [{ step: "a", verdict: "proven", person: false, carried: true }, { step: "q", verdict: "proven", person: false }],
  at,
});
expect("a rerun's run line folds to finished, with the carried step settled by the rerun and no step of its own",
  rerunFold.s === "finished" && rerunFold.data.settled.join() === "a,q", rerunFold);
expect("a carried step fires no step-start, because this run never reached it",
  runEvents({ outcome: "done", rerun: { from: "9f1e", step: "q" }, steps: [{ step: "a", verdict: "proven", person: false, carried: true }, { step: "q", verdict: "proven", person: false }] })
    .map((e) => e.event.kind).join() === "rerun,step-start,step-done,finish");

console.log(failed ? `\n${failed} failed` : "\nworkflow run kind: all passed");
process.exit(failed ? 1 : 0);
