// The gap kind (EE-269, EE-300): the lifecycle of a gap between one part of a target architecture and its baseline,
// on the one machine every node kind runs (packages/naive/src/platform/graph/machine.ts). This file is the table and
// nothing else: the baseline rules are in packages/naive/src/engine/gap-state.ts and the reading of a venture is
// packages/naive/src/engine/gap.ts.
//
//   gapStateOf({ reading: "differs", decision: null, at })              // { s: "open", data: { differed: 1 } }
//   gapStateOf({ reading: "differs", decision: decided, id, at })       // { s: "changing_thing", differed: 2 }
//
// Five states. A gap is `unread` until a baseline is read against it, `met` when the reading matches, `open` when it
// does not and nobody has decided, `changing_thing` once a person chose to bring what was made to the target, and
// `target_changed` once a person changed the target instead, which is absorbing: the old part is superseded and a
// gap on the new part starts again.
//
// Two classes of event. Evidence arrives as a reaction, which the evidence reader fires and nobody may refuse,
// because a reading already happened; the two choices are acts only a person may fire, and an agent is refused
// rather than held, because the choice is made elsewhere, on the gap's own decision record (`door-elsewhere`).
//
// How a reading becomes events. Nothing stores a gap: the baseline is read on every call and the gap's decision
// record is read beside it, so `gapStateOf` admits the events that reading implies, in the order they happened. A
// decision that is filed and not withdrawn says the gap was open when it was filed, so it is one `evidence-differs`;
// a decided one adds the person's choice; and the reading now is the last event. The events are admitted and not
// replayed, because they are not on the timeline yet (EE-300, the timeline unit), so the machine judges authority:
// an agent's choice does not move the gap, which is the rule `stateOf` held before. A reading that is unknown is an
// `evidence-differs` too, because nothing evidenced equals the target, so `differed` counts the readings that did
// not match and not the ones that contradicted.

import type {
  Actor, EventOf, EventSpec, Instant, KindId, NodeKind, NodeState, Parsed, RefuseRule, StepCtx,
} from "../../platform/graph/machine.ts";
import { describe, step } from "../../platform/graph/machine.ts";
import { CHANGE_THE_TARGET, CHANGE_THE_THING, hasReason, type GapDecision, type Reading } from "../gap-state.ts";

/** The five states of a gap. `unread` is the state before any baseline was read against the part. */
export type GapState = "unread" | "met" | "open" | "changing_thing" | "target_changed";
/** What a gap's own events leave behind: the decision a person answered, their reason, and the readings that did not match. */
export interface GapData {
  readonly decision: string | null;
  readonly reason: string | null;
  readonly differed: number;
}
export type GapEvents = {
  "evidence-matches": { readonly why: string };
  "evidence-differs": { readonly why: string };
  "change-the-thing": { readonly decision: string };
  "change-the-target": { readonly decision: string; readonly reason: string };
};

/** The payload a caller hands in is taken as it stands: these events are built here, never read from a file. */
const asIs = <P,>(): ((raw: unknown) => Parsed<P>) => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
/** A reading the evidence reader fires. An observation of the world is never refused: it already happened. */
const react = <P,>(why: string): EventSpec<P> =>
  ({ class: "reaction", by: { who: "system", id: "evidence" }, agent: "refuse", refuse_rule: "wrong-party", why, parse: asIs<P>() });
/** A choice only a person makes, on the gap's own decision record. */
const choice = <P,>(why: string, rule: RefuseRule): EventSpec<P> =>
  ({ class: "act", by: { who: "person" }, agent: "refuse", refuse_rule: rule, why, parse: asIs<P>() });

export const gap: NodeKind<GapState, GapData, GapEvents> = {
  id: "gap" as KindId,
  source: "events",
  states: {
    unread: { stage: "absent" },
    met: { stage: "done" },
    open: { stage: "open" },
    changing_thing: { stage: "open" },
    target_changed: { stage: "gone", absorbing: true },
  },
  initial: { s: "unread", data: { decision: null, reason: null, differed: 0 } },
  events: {
    "evidence-matches": react("the cited baseline equals the accepted part"),
    "evidence-differs": react("the cited baseline does not equal the accepted part"),
    "change-the-thing": choice("a person chooses change-the-thing on the gap's decision", "door-elsewhere"),
    "change-the-target": choice("a person chooses change-the-target on the gap's decision, with a reason", "door-elsewhere"),
  },
  moves: [
    { from: ["unread", "changing_thing"], on: "evidence-matches", to: "met" },
    { from: ["unread", "met"], on: "evidence-differs", to: "open" },
    { from: ["open", "changing_thing"], on: "evidence-differs", to: "same" },
    { from: "open", on: "change-the-thing", to: "changing_thing" },
    { from: "open", on: "change-the-target", to: "target_changed", when: ["has-reason"] },
  ],
  guards: {
    "has-reason": (ctx) => {
      const reason = (ctx.payload as { reason?: unknown } | null)?.reason;
      return hasReason(typeof reason === "string" ? reason : null) ? null : "changing the target needs a reason";
    },
  },
  reduce: (data, event): GapData => {
    switch (event.kind) {
      case "evidence-differs": return { ...data, differed: data.differed + 1 };
      case "change-the-thing": return { ...data, decision: event.payload.decision };
      case "change-the-target": return { ...data, decision: event.payload.decision, reason: event.payload.reason };
      default: return data;
    }
  },
};

/** The gap kind as the Lean generator and `kindProblems` read it. */
export const GAP = describe(gap);

/** Whether a gap in this state holds a gated part back: it is open, or a person chose to change the thing and the evidence does not match yet. `unread` holds nothing, and no reading leaves a gap there. */
export const holds = (s: GapState): boolean => s === "open" || s === "changing_thing";

const EVIDENCE: Actor = { kind: "system", id: "evidence" };
const agent: Actor = { kind: "agent", id: "an agent", session: null };
const personNamed = (id: string | null): Actor => ({ kind: "person", id: id ?? "a person", verified: true });

/** One event of a gap with the actor who fired it. */
type Fired = { readonly event: EventOf<GapEvents>; readonly actor: Actor };

/** What a reading of a baseline, and the gap's decision beside it, say happened. Pure, and in the order it happened. */
export function gapEvents(reading: Reading, decision: GapDecision | null, id: string): readonly Fired[] {
  const out: Fired[] = [];
  const filed = decision !== null && decision.status !== "withdrawn";
  if (filed) out.push({ event: { kind: "evidence-differs", payload: { why: `${id} was filed, so the gap was open then` } }, actor: EVIDENCE });
  if (filed && decision.status === "decided" && decision.by) {
    const actor = decision.by === "person" ? personNamed(decision.who) : agent;
    if (decision.answer === CHANGE_THE_THING) out.push({ event: { kind: "change-the-thing", payload: { decision: id } }, actor });
    else if (decision.answer === CHANGE_THE_TARGET) out.push({ event: { kind: "change-the-target", payload: { decision: id, reason: decision.reason ?? "" } }, actor });
  }
  const why = reading === "matches" ? "the baseline read now equals the target" : reading === "differs" ? "the baseline read now differs from the target" : "nothing evidenced says what the baseline is, so it does not equal the target";
  out.push({ event: { kind: reading === "matches" ? "evidence-matches" : "evidence-differs", payload: { why } }, actor: EVIDENCE });
  return out;
}

/** A gap's own state now: the events a reading and a decision imply, admitted one by one through the machine. Pure. */
export function gapStateOf(opts: { reading: Reading; decision: GapDecision | null; id: string; at: Instant }): NodeState<GapState, GapData> {
  let state: NodeState<GapState, GapData> = { s: gap.initial.s, data: gap.initial.data, causes: [] };
  for (const { event, actor } of gapEvents(opts.reading, opts.decision, opts.id)) {
    const ctx: StepCtx = { actor, at: opts.at, depends: () => [], override: null, party: () => false, admitted: false };
    state = step(gap, state, event, ctx).to;
  }
  return state;
}
