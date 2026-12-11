// The reasoning loop as a node kind (EE-300, the venture graph; the design "workflows as Effect programs",
// docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, section "A reasoning loop of our own"). One run of Naive's
// own agent loop over one step: the model is asked, a tool call goes to the router, the router's answer goes back to
// the model, and the loop ends done, out of budget or stopped by a person. The program that fires these events is
// packages/naive/src/engine/agents/loop.ts; this file is the table and nothing else.
//
//   let s = loopStart(4);                                            // asking, no call spent
//   s = fireLoop(s, { kind: "call-tool", payload: { tool: "write__purpose_competitor", route: "purpose/competitor/[id]" } }, RUNNER).to;
//   s = fireLoop(s, { kind: "router-answers", payload: { outcome: "held" } }, RUNNER).to;
//   s = fireLoop(s, { kind: "feed", payload: { outcome: "held" } }, RUNNER).to;   // back to asking
//
// Six states, three of them absorbing: `asking` (the model is called), `calling` (a tool call is at the router),
// `feeding` (the router's answer goes back to the model), and the ends `done`, `out-of-budget` and `stopped`.
//
// The five rules of the design are rows and guards here, so the Lean tables carry them:
//
//   1. Every tool is a router route, so every write meets the gate and provenance. The loop holds no tool of its own:
//      `call-tool` names the route it calls, and running it is the program's work.
//   2. Whatever the router says, written, held, read, refused or failed, goes back to the model. `router-answers`
//      records what happened and `feed` must carry that same answer (`carries-the-answer`), so a loop that dropped a
//      refusal could not leave `feeding`. The TLC model's ReasonDrop.cfg breaks `EveryRefusalIsSeen` in three moves
//      without that rule (docs/design/models/workflows-as-effect/Reason.tla), which is why it is a guard.
//   3. A final output counts only if it passes the step's output schema: `answer` reaches `done` only with
//      `output-valid`, and an invalid one stays in `asking` and costs a call, so the model is told why and asked again.
//   4. The call budget is never passed: every model reply costs one call (`call-tool` and `answer` both reduce it),
//      both are guarded by `within-budget`, and a loop with its budget spent ends `out-of-budget`, which fails the step.
//   5. Only a person stops a loop, from any state but an end: `stop` is a person's act and an agent is refused rather
//      than held, because a held stop would leave the loop running.
//
// `nothing-pending` on the two ends from `asking` is the model's NoCallAfterEnd: a loop never ends done or out of
// budget with a tool call still at the router.
//
// Not built: nothing stores a loop, so it is replayed from no log and has no `stored` projection; streaming tokens,
// compaction of the transcript and parallel tool calls in one reply are not built, so one reply carries one call.

import type {
  Actor, EventOf, EventSpec, Instant, KindId, NodeKind, NodeState, Outcome, Parsed, RegisteredKind, StepCtx,
} from "../../platform/graph/machine.ts";
import { describe, step } from "../../platform/graph/machine.ts";

/** The six states of a loop. */
export type LoopState = "asking" | "calling" | "feeding" | "done" | "out-of-budget" | "stopped";
export const LOOP_STATES: readonly LoopState[] = ["asking", "calling", "feeding", "done", "out-of-budget", "stopped"];
/** The ends. A loop that reaches one never leaves it. */
export const LOOP_ENDS: ReadonlySet<LoopState> = new Set<LoopState>(["done", "out-of-budget", "stopped"]);

/** What the router said about one tool call. A read and a failed call are answers too, and all of them go back. */
export type ToolOutcome = "written" | "held" | "refused" | "read" | "failed";
export const TOOL_OUTCOMES: readonly ToolOutcome[] = ["written", "held", "refused", "read", "failed"];

/** What a loop's own events leave behind. */
export interface LoopData {
  /** The model calls this loop may make. */
  readonly budget: number;
  /** The model calls it has made. */
  readonly calls: number;
  /** The answer of the tool call at the router, which the next `feed` must carry. Null when nothing is pending. */
  readonly pending: ToolOutcome | null;
  /** How many answers went back to the model. */
  readonly fed: number;
  /** How many final outputs did not pass the step's output schema. */
  readonly invalid: number;
  /** Why the loop ended, for an end that is not `done`. */
  readonly why: string | null;
}

export type LoopEvents = {
  "call-tool": { readonly tool: string; readonly route: string };
  "router-answers": { readonly outcome: ToolOutcome; readonly why?: string };
  feed: { readonly outcome: ToolOutcome };
  answer: { readonly valid: boolean; readonly why?: string };
  "budget-out": { readonly why?: string };
  stop: { readonly by: string };
};
export type LoopEvent = keyof LoopEvents;

/** The payload is built by the program, never read from a file, so it is taken as it stands. */
const asIs = <P,>(): ((raw: unknown) => Parsed<P>) => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
/** What the program reports: it already happened, so nobody may refuse it. */
const react = <P,>(why: string): EventSpec<P> =>
  ({ class: "reaction", by: { who: "system", id: "runner" }, agent: "refuse", refuse_rule: "wrong-party", why, parse: asIs<P>() });

const payloadOf = (raw: unknown): Record<string, unknown> => (raw !== null && typeof raw === "object" ? raw as Record<string, unknown> : {});
const outcomeOf = (raw: unknown): ToolOutcome | null => {
  const o = payloadOf(raw)["outcome"];
  return typeof o === "string" && (TOOL_OUTCOMES as readonly string[]).includes(o) ? o as ToolOutcome : null;
};

export const reasoningLoopKind: NodeKind<LoopState, LoopData, LoopEvents> = {
  id: "reasoning-loop" as KindId,
  source: "events",
  states: {
    asking: { stage: "open" },
    calling: { stage: "open" },
    feeding: { stage: "open" },
    done: { stage: "done", absorbing: true },
    "out-of-budget": { stage: "gone", absorbing: true },
    stopped: { stage: "gone", absorbing: true },
  },
  initial: { s: "asking", data: { budget: 0, calls: 0, pending: null, fed: 0, invalid: 0, why: null } },
  events: {
    "call-tool": react("the model's reply called a tool, which the program takes to the router"),
    "router-answers": react("the router wrote, held, read, refused or failed the call"),
    feed: react("the router's answer goes back to the model as its next input"),
    answer: react("the model gave a final output, which is read against the step's output schema"),
    "budget-out": react("the step's call budget is spent, which fails the step"),
    stop: { class: "act", by: { who: "person" }, agent: "refuse", refuse_rule: "person-originates", why: "only a person stops a loop; a held stop would leave it running", parse: asIs() },
  },
  moves: [
    { from: "asking", on: "call-tool", to: "calling", when: ["within-budget"] },
    { from: "calling", on: "router-answers", to: "feeding", when: ["says-what-happened"] },
    { from: "feeding", on: "feed", to: "asking", when: ["carries-the-answer"] },
    { from: "asking", on: "answer", to: "done", when: ["within-budget", "nothing-pending", "output-valid"] },
    { from: "asking", on: "answer", to: "same", when: ["within-budget"] },
    { from: "asking", on: "budget-out", to: "out-of-budget", when: ["budget-spent", "nothing-pending"] },
    { from: ["asking", "calling", "feeding"], on: "stop", to: "stopped", when: ["names-who"] },
  ],
  guards: {
    "within-budget": ({ state }) => (state.data.calls < state.data.budget ? null : `the step's budget of ${state.data.budget} model call${state.data.budget === 1 ? "" : "s"} is spent`),
    "budget-spent": ({ state }) => (state.data.calls >= state.data.budget ? null : `the loop has ${state.data.budget - state.data.calls} model call(s) left, so it is not out of budget`),
    "nothing-pending": ({ state }) => (state.data.pending === null ? null : `a tool call is still at the router (${state.data.pending}), so the loop cannot end here`),
    "says-what-happened": ({ payload }) => (outcomeOf(payload) ? null : `the router's answer is one of ${TOOL_OUTCOMES.join(", ")}`),
    "carries-the-answer": ({ state, payload }) => {
      const carried = outcomeOf(payload);
      if (state.data.pending === null) return "nothing is pending at the router, so there is no answer to feed back";
      return carried === state.data.pending ? null : `the router said ${state.data.pending} and the model is told ${carried ?? "nothing"}: every answer goes back as it is`;
    },
    "output-valid": ({ payload }) => (payloadOf(payload)["valid"] === true ? null : "the final output did not pass the step's output schema"),
    "names-who": ({ payload }) => {
      const by = payloadOf(payload)["by"];
      return typeof by === "string" && by.trim().length > 0 ? null : "a stop names the person who stopped the loop";
    },
  },
  reduce: (data, event): LoopData => {
    switch (event.kind) {
      case "call-tool": return { ...data, calls: data.calls + 1 };
      case "router-answers": return { ...data, pending: event.payload.outcome };
      case "feed": return { ...data, pending: null, fed: data.fed + 1 };
      case "answer": return event.payload.valid
        ? { ...data, calls: data.calls + 1, why: null }
        : { ...data, calls: data.calls + 1, invalid: data.invalid + 1, why: event.payload.why ?? "the final output did not pass the step's output schema" };
      case "budget-out": return { ...data, why: event.payload.why ?? `the step's budget of ${data.budget} model calls is spent` };
      case "stop": return { ...data, why: `${event.payload.by} stopped the loop` };
      default: return data;
    }
  },
};

/** The reasoning-loop kind as the Lean generator and `kindProblems` read it. */
export const REASONING_LOOP: RegisteredKind = describe(reasoningLoopKind);
/** The kinds this module offers the Lean generator, described. */
export const REGISTERED = [REASONING_LOOP] as const;

/** The program that fires a loop's events: the runner, the one system this kind hears. */
export const LOOP_RUNNER: Actor = { kind: "system", id: "runner" };
/** The clock the guards never read: nothing in this table is timed. */
const NO_CLOCK = "" as Instant;

/** A loop at its start, with the step's budget of model calls. Pure. */
export const loopStart = (budget: number): NodeState<LoopState, LoopData> =>
  ({ s: "asking", data: { ...reasoningLoopKind.initial.data, budget }, causes: [] });

/**
 * One event through the machine. Total: an event the table refuses leaves the loop as it was, with the machine's
 * reason, which the program feeds back or reports. Pure.
 */
export function fireLoop(state: NodeState<LoopState, LoopData>, event: EventOf<LoopEvents>, actor: Actor = LOOP_RUNNER): Outcome<LoopState, LoopData> {
  const ctx: StepCtx = { actor, at: NO_CLOCK, depends: () => [], override: null, party: () => false, admitted: false };
  return step(reasoningLoopKind, state, event, ctx);
}
