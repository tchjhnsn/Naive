// The loop's due occurrence of a workflow as a node kind (EE-183, EE-300). The loop (packages/naive/src/engine/loop.ts)
// asked, started and skipped by branches of its own; this file is the one table it reads now.
//
//   nextEvent("due", { mode: "ask", failed: false, answer: null, at, lastRun })          // { event: "ask", to: "asked" }
//   nextEvent("asked", { mode: "ask", failed: false, answer: "start", at, lastRun })     // { event: "start", to: "started" }
//   transition("started", "start", { mode: "auto", failed: true, answer: "start", at, lastRun })   // refused: no-row
//
// One node per occurrence, keyed by `askId` in loop.ts: the workflow and the full time, to the millisecond, of the
// run that last settled or failed, so a new run is always a new node. Five states. An occurrence is `due` when the
// loop has not asked about it, `asked` once its question (the decision run-<function>-<workflow>-<last run or first>)
// is filed, `started` once the loop started the workflow, `failed` when that run failed, and `skipped` once a person's
// skip was recorded. Failed and skipped are absorbing; started has one way out, a failed run.
//
// Four events. The loop fires `ask`, `start` and `skip` as whoever runs the tick, so they are anyone's: the
// authority that matters sits on the question, which is a decision and whose answer only a person gives
// (packages/naive/src/engine/kinds/decision.ts). This kind does not repeat that rule; it reads the decision's answer
// in the payload, and its guards ask whether that answer is start or skip. `run-failed` is the run log's evidence that
// the run the loop started failed, so the evidence reader fires it and nobody else.
//
// The guards carry the loop's mode as the payload names it. Manual moves nothing: the loop starts nothing on its own
// word or on an answer. Ask asks. Auto starts, unless the last run failed, when it asks first. A decided answer wins
// over the mode: auto never starts an occurrence a person answered skip on (guard `not-answered-skip`). A skip lands
// only after the last run (guard `after-last-run`, the model's TheLoopSkips: lastRun = None or t > lastRun), so a
// tick at or before the last run records no skip. Mode changes are a person's and stay in `setMode` in loop.ts,
// because a mode is a setting in naive.config.json, not a node.
//
// The reference model is docs/design/models/loop/Loop.tla with LoopExact.cfg (EachAnswerActsOnce). The table differs
// from it in two ways, both on purpose. The model folds a start and its run's end into one step that ends done or
// failed; here `start` and `run-failed` are two events, because the loop learns the outcome after the start returns.
// And the model's per-key counter `used` is the state itself: started, failed and skipped have no `start` or `skip`
// row, so an answer acts once by the table, and the model's shortest bug path (a second failure under the first
// failure's key) ends in a refused `start`. The model's other half, that each new run is a new key, is `askId`.
//
// The state lasts across ticks: `occurrenceState` reads it from the question and from the run log's lines for this
// occurrence (a line that names its askId, or any line of the workflow written after the run its askId keeps), so
// started, failed and skipped hold at the next tick and a second start or skip under the same answer is refused by
// the table there, whatever --at that tick is given.
//
// Not built: `stored`, because an occurrence has no record of its own (its question is a decision record and its
// runs are lines of .naive/workflow-runs.jsonl), and replay from the timeline, because the loop's events are not
// logged as events yet.

import type { Actor, EventSpec, KindId, NodeKind, Parsed, RegisteredKind, StepCtx, Instant } from "../../platform/graph/machine.ts";
import { describe } from "../../platform/graph/machine.ts";

/** The loop modes, as `loops` in naive.config.json names them. */
export const MODES = ["manual", "ask", "auto"] as const;
export type Mode = typeof MODES[number];
export const STATES = ["due", "asked", "started", "failed", "skipped"] as const;
export type OccurrenceState = typeof STATES[number];

/**
 * What the loop knows when it moves an occurrence: its mode, whether the last run failed, a person's answer on the
 * question when it is decided, the tick's time and the time of the workflow's last run of any outcome, or null.
 */
export interface OccurrencePayload {
  readonly mode: Mode;
  readonly failed: boolean;
  readonly answer: string | null;
  readonly at: string;
  readonly lastRun: string | null;
}
export type OccurrenceEvents = { ask: OccurrencePayload; start: OccurrencePayload; skip: OccurrencePayload; "run-failed": OccurrencePayload };
export type OccurrenceEvent = keyof OccurrenceEvents;
export const EVENTS = ["ask", "start", "skip", "run-failed"] as const satisfies readonly OccurrenceEvent[];

const asIs = <P,>(): ((raw: unknown) => Parsed<P>) => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
const loop = <P,>(why: string): EventSpec<P> => ({ class: "act", by: { who: "anyone" }, agent: "hold", refuse_rule: null, why, parse: asIs<P>() });
const pay = (raw: unknown): Partial<OccurrencePayload> => (raw !== null && typeof raw === "object" ? raw as Partial<OccurrencePayload> : {});

type Empty = Record<string, never>;

export const loopOccurrence: NodeKind<OccurrenceState, Empty, OccurrenceEvents> = {
  id: "loop-occurrence" as KindId,
  source: "events",
  states: {
    due: { stage: "open" },
    asked: { stage: "open" },
    started: { stage: "done" },
    failed: { stage: "done", absorbing: true },
    skipped: { stage: "done", absorbing: true },
  },
  initial: { s: "due", data: {} },
  events: {
    ask: loop("the loop files one question per due occurrence, start it now or skip it"),
    start: loop("the loop starts the workflow as its function agent"),
    skip: loop("the loop records a person's skip, which settles the occurrence"),
    "run-failed": { class: "reaction", by: { who: "system", id: "evidence" }, agent: "refuse", refuse_rule: "wrong-party", why: "the run log says the run the loop started failed", parse: asIs<OccurrencePayload>() },
  },
  moves: [
    { from: "due", on: "ask", to: "asked", when: ["asks"] },
    { from: "asked", on: "start", to: "started", when: ["answered-start"] },
    { from: ["due", "asked"], on: "start", to: "started", when: ["auto", "not-answered-skip"] },
    { from: "asked", on: "skip", to: "skipped", when: ["answered-skip", "after-last-run"] },
    { from: "started", on: "run-failed", to: "failed" },
  ],
  guards: {
    asks: ({ payload }) => {
      const p = pay(payload);
      return p.mode === "ask" || (p.mode === "auto" && p.failed === true) ? null : `in ${p.mode ?? "no"} mode the loop does not ask`;
    },
    auto: ({ payload }) => {
      const p = pay(payload);
      if (p.mode !== "auto") return `in ${p.mode ?? "no"} mode the loop does not start a workflow on its own word`;
      return p.failed === true ? "its last run failed, so the loop asks before it starts it again" : null;
    },
    "answered-start": ({ payload }) => {
      const p = pay(payload);
      return p.mode !== "manual" && p.answer === "start" ? null : "no person has answered start on its question";
    },
    "answered-skip": ({ payload }) => {
      const p = pay(payload);
      return p.mode !== "manual" && p.answer === "skip" ? null : "no person has answered skip on its question";
    },
    "not-answered-skip": ({ payload }) => (pay(payload).answer === "skip" ? "a person answered skip on its question, and a decided answer wins over the mode" : null),
    "after-last-run": ({ payload }) => {
      const p = pay(payload);
      if (!p.lastRun) return null;
      return typeof p.at === "string" && Date.parse(p.at) > Date.parse(p.lastRun) ? null : `a skip at ${p.at ?? "no time"} is not after the last run at ${p.lastRun}`;
    },
  },
};

/** The kind described, for the Lean generator and `transition`. */
const described: RegisteredKind = describe(loopOccurrence);
export const REGISTERED: readonly RegisteredKind[] = [described];

const NO_CLOCK = "" as Instant;
const ACTORS: Record<"loop" | "evidence", Actor> = { loop: { kind: "agent", id: "loop", session: null }, evidence: { kind: "system", id: "evidence" } };

/** One step of the machine as the loop asks it. Total: a move the table lacks, or a guard that fails, leaves the state as it was with the reason. */
export function transition(from: OccurrenceState, event: OccurrenceEvent, payload: OccurrencePayload, by: "loop" | "evidence" = "loop"):
  { to: OccurrenceState; moved: boolean; refused: { rule: string; why: string } | null } {
  const ctx: StepCtx = { actor: ACTORS[by], at: NO_CLOCK, depends: () => [], override: null, party: () => false, admitted: false };
  const out = described.stepRaw({ s: from, data: {}, causes: [] }, event, payload, ctx);
  if (out.moved) return { to: out.to.s as OccurrenceState, moved: true, refused: null };
  return { to: from, moved: false, refused: { rule: out.refused?.rule ?? "no-row", why: out.refused?.why ?? loopOccurrence.events[event].why } };
}

/** The loop's next move on an occurrence: the first of start, skip and ask the table allows, or null when it waits. */
export function nextEvent(from: OccurrenceState, payload: OccurrencePayload): { event: "start" | "skip" | "ask"; to: OccurrenceState } | null {
  for (const event of ["start", "skip", "ask"] as const) {
    const r = transition(from, event, payload);
    if (r.moved) return { event, to: r.to };
  }
  return null;
}

/** A run log line as the occurrence reads it. */
export type OccurrenceRun = { readonly outcome: "done" | "failed" | "skipped"; readonly at: string };

/**
 * Where an occurrence stands. Its latest run line settles it: skipped, failed, or started for a run that finished
 * (the model's done is a started occurrence whose run did not fail). With no line, it is asked when its question
 * exists, in any status, else due.
 */
export function occurrenceState(question: { readonly status: string; readonly answer?: string | null } | undefined, runs: readonly OccurrenceRun[] = []): OccurrenceState {
  const last = runs.reduce<OccurrenceRun | null>((m, r) => (m === null || Date.parse(r.at) >= Date.parse(m.at) ? r : m), null);
  if (last) return last.outcome === "skipped" ? "skipped" : last.outcome === "failed" ? "failed" : "started";
  return question ? "asked" : "due";
}
