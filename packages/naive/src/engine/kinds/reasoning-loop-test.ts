// Tests the reasoning-loop kind (reasoning-loop.ts): the table of Naive's own agent loop on the venture graph's one
// machine. The reference is the TLC-checked model docs/design/models/workflows-as-effect/Reason.tla, whose four
// invariants each have a case here: DoneMeansValid (a loop is done only with an output that passed its schema),
// WithinBudget (no model call past the budget), EveryRefusalIsSeen (the answer the router gave is the answer the
// model is told, which ReasonDrop.cfg breaks in three moves) and NoCallAfterEnd (no end while a call is pending).
//
//   node packages/naive/src/engine/kinds/reasoning-loop-test.ts

import { kindProblems, type Actor, type NodeState } from "../../platform/graph/machine.ts";
import {
  fireLoop, LOOP_ENDS, LOOP_STATES, loopStart, reasoningLoopKind, REGISTERED, type LoopData, type LoopState, type ToolOutcome,
} from "./reasoning-loop.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };

const PERSON: Actor = { kind: "person", id: "Torian", verified: true };
const AGENT: Actor = { kind: "agent", id: "strategy-agent", session: null };

type State = NodeState<LoopState, LoopData>;
/** One tool call and its answer fed back, as the program runs it. */
const turnWithTool = (s: State, outcome: ToolOutcome): State => {
  const calling = fireLoop(s, { kind: "call-tool", payload: { tool: "write__purpose_competitor", route: "purpose/competitor/[id]" } }).to;
  const feeding = fireLoop(calling, { kind: "router-answers", payload: { outcome } }).to;
  return fireLoop(feeding, { kind: "feed", payload: { outcome } }).to;
};

expect("the table breaks no rule every kind is held to", kindProblems(new Map(REGISTERED.map((k) => [k.id, k]))).length === 0, kindProblems(new Map(REGISTERED.map((k) => [k.id, k]))));
expect("the six states are the design's, and the three ends absorb", LOOP_STATES.length === 6
  && [...LOOP_ENDS].every((s) => reasoningLoopKind.states[s].absorbing === true)
  && LOOP_STATES.filter((s) => !LOOP_ENDS.has(s)).every((s) => reasoningLoopKind.states[s].absorbing !== true));
expect("a loop starts asking, with the step's budget and no call spent", loopStart(4).s === "asking" && loopStart(4).data.budget === 4 && loopStart(4).data.calls === 0);

// ---- Rule 1 and 2: every tool call goes through the router, and its answer goes back.
for (const outcome of ["written", "held", "refused", "read", "failed"] as const) {
  const after = turnWithTool(loopStart(4), outcome);
  expect(`a ${outcome} call goes back to the model, and the loop asks again`, after.s === "asking" && after.data.fed === 1 && after.data.pending === null, after);
}
const calling = fireLoop(loopStart(4), { kind: "call-tool", payload: { tool: "t", route: "purpose/competitor/[id]" } }).to;
expect("a tool call leaves asking for calling and costs one model call", calling.s === "calling" && calling.data.calls === 1);
const noOutcome = fireLoop(calling, { kind: "router-answers", payload: { outcome: "fine" as ToolOutcome } });
expect("an answer that is not one of the router's five is refused", noOutcome.to.s === "calling" && noOutcome.refused?.rule === "guard", noOutcome.refused);

// ---- The ReasonDrop bug path, as a regression test. The model drops the refusal and feeds back something else, or
// nothing: the machine refuses, so a loop cannot leave feeding without telling the model what the router said.
const refusedCall = fireLoop(calling, { kind: "router-answers", payload: { outcome: "refused" } }).to;
const dropped = fireLoop(refusedCall, { kind: "feed", payload: { outcome: "written" } });
expect("feeding back an answer the router did not give is refused (EveryRefusalIsSeen)", dropped.to.s === "feeding" && dropped.to.data.fed === 0 && dropped.refused?.rule === "guard", dropped.refused);
const nothing = fireLoop(refusedCall, { kind: "feed", payload: {} as { outcome: ToolOutcome } });
expect("feeding back nothing is refused: a dropped refusal is three moves in ReasonDrop.cfg", nothing.to.s === "feeding" && nothing.refused?.rule === "guard", nothing.refused);
const fedRefusal = fireLoop(refusedCall, { kind: "feed", payload: { outcome: "refused" } });
expect("the refusal itself goes back, and the model asks again", fedRefusal.to.s === "asking" && fedRefusal.to.data.fed === 1);
expect("the answer cannot be fed back twice: nothing is pending after it went back", fireLoop(fedRefusal.to, { kind: "feed", payload: { outcome: "refused" } }).refused?.rule === "no-row");

// ---- Rule 3: DoneMeansValid.
const valid = fireLoop(loopStart(4), { kind: "answer", payload: { valid: true } });
expect("a final output that passes the step's schema ends the loop done", valid.to.s === "done" && valid.to.data.calls === 1);
const invalid = fireLoop(loopStart(4), { kind: "answer", payload: { valid: false, why: "no id" } });
expect("an output that does not pass stays asking, costs a call and keeps why (DoneMeansValid)", invalid.to.s === "asking" && invalid.to.data.calls === 1 && invalid.to.data.invalid === 1 && invalid.to.data.why === "no id", invalid.to.data);
expect("done is absorbing: nothing moves a finished loop", fireLoop(valid.to, { kind: "answer", payload: { valid: true } }).refused?.rule === "no-row");

// ---- Rule 4: WithinBudget.
let spent = loopStart(2);
spent = turnWithTool(spent, "written");
spent = turnWithTool(spent, "written");
expect("two turns spend a budget of two", spent.data.calls === 2 && spent.s === "asking");
expect("a third tool call is refused: the budget is spent (WithinBudget)", fireLoop(spent, { kind: "call-tool", payload: { tool: "t", route: "r" } }).refused?.rule === "guard");
expect("a final output past the budget is refused too", fireLoop(spent, { kind: "answer", payload: { valid: true } }).refused?.rule === "guard");
const out = fireLoop(spent, { kind: "budget-out", payload: {} });
expect("a loop with its budget spent ends out-of-budget", out.to.s === "out-of-budget" && out.to.data.why !== null, out.to.data);
expect("out-of-budget is absorbing", fireLoop(out.to, { kind: "answer", payload: { valid: true } }).refused?.rule === "no-row");
expect("a loop with calls left cannot end out of budget", fireLoop(loopStart(4), { kind: "budget-out", payload: {} }).refused?.rule === "guard");

// ---- NoCallAfterEnd: no end while the router holds a call.
const pending = fireLoop(fireLoop(loopStart(1), { kind: "call-tool", payload: { tool: "t", route: "r" } }).to, { kind: "router-answers", payload: { outcome: "written" } }).to;
expect("a loop in feeding cannot answer or run out of budget: the call's answer is still pending (NoCallAfterEnd)",
  fireLoop(pending, { kind: "answer", payload: { valid: true } }).refused?.rule === "no-row"
  && fireLoop(pending, { kind: "budget-out", payload: {} }).refused?.rule === "no-row");

// ---- Rule 5: only a person stops a loop.
for (const from of [loopStart(4), calling, refusedCall]) {
  const stopped = fireLoop(from, { kind: "stop", payload: { by: "Torian" } }, PERSON);
  expect(`a person stops a loop from ${from.s}`, stopped.to.s === "stopped" && stopped.to.data.why === "Torian stopped the loop", stopped.to);
}
const agentStop = fireLoop(loopStart(4), { kind: "stop", payload: { by: "strategy-agent" } }, AGENT);
expect("an agent's stop is refused, not held: a held stop would leave the loop running", agentStop.to.s === "asking" && agentStop.refused?.rule === "authority" && agentStop.refused.refuse_rule === "person-originates", agentStop.refused);
expect("the runner itself does not stop a loop", fireLoop(loopStart(4), { kind: "stop", payload: { by: "runner" } }).refused?.rule === "authority");
expect("a stop names who stopped it", fireLoop(loopStart(4), { kind: "stop", payload: { by: "  " } }, PERSON).refused?.rule === "guard");
expect("a stopped loop stays stopped", fireLoop(fireLoop(loopStart(4), { kind: "stop", payload: { by: "Torian" } }, PERSON).to, { kind: "answer", payload: { valid: true } }).refused?.rule === "no-row");
expect("an event the kind does not have is refused", fireLoop(loopStart(4), { kind: "compact" as "answer", payload: { valid: true } }).refused?.rule === "no-event");

console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
