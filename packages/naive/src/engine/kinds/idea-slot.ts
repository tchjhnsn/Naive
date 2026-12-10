// One slot of an idea profile as a node kind (EE-279, EE-300; docs/design/IDEA_GENERATOR_2026-11-30.md, plan item 5).
// A person says what they want to do in their own words, a model or an agent reads the idea generator's slots out of
// what they said, and the person confirms them. Each of the ten slots of people/<person-id>/ideas/<id>.profile.json
// (industry, offering, customer, problem, revenue, place, team, practice, resources, ambition) is its own node,
// `idea-slot/<idea>/<slot>`, because one sentence can settle several slots at different strengths.
//
//   transition("empty", "read", "agent", { source: "inferred", confidence: 0.8, words: "..." })  // { to: "unconfirmed" }
//   transition("unconfirmed", "confirm", "agent")                                               // refused: person-originates
//   transition("confirmed", "read", "agent", {...})                                             // refused: a reading never overwrites it
//   slotStatus(profile.slots.industry)                                                          // what the record says
//
// Three states. `empty` is a slot nobody filled, which the record leaves out rather than guessing. `unconfirmed` is a
// slot that holds a reading nobody has confirmed: one a model inferred, or one an agent wrote down as the person's own
// words (source person), which is certain but still not the person's say. `confirmed` is a slot the person stands
// behind. The design's form-first statechart (empty, suggested, picked, implied) became these three when EE-279 made
// onboarding conversation-first: a suggestion is a reading, and picking is confirming.
//
// Four events. `read` is anyone's: a reading lands, from the judge, an agent or a person typing it in. Its two guards
// are the schema's and the confidence line's: an inferred reading quotes the words it was read from (`quoted`), and a
// reading below the judge's no line is too unsure to keep, so the slot stays empty and the person is asked instead
// (`sure-enough`). A confirmed slot has no `read` row, so a reading never overwrites what a person stood behind; that
// is the design's "implied never overwrites picked". `set`, `confirm` and `clear` are a person's acts: the person
// states a value (which confirms it), confirms the reading as it stands, or clears the slot. An agent is refused, not
// held, because the router serves no workspace-level record and so there is no gate to hold a draft at, and because
// the person's say is the whole point of the act (person-originates).
//
// Not built. Nothing logs a slot's events, so `slotStatus` reads the state back from the profile's bytes, and the
// door does not admit a profile write through this kind: `packages/naive/src/engine/idea.ts` asks `transition` before
// every write it makes, which is the only writer of a profile besides a person's editor.

import type { Actor, EventSpec, Instant, KindId, NodeId, NodeKind, Parsed, RegisteredKind, StepCtx } from "../../platform/graph/machine.ts";
import { describe, nodeId } from "../../platform/graph/machine.ts";

const KIND = "idea-slot" as KindId;
/** No guard of this kind reads the clock, so one step of it answers the same at every instant. */
const NO_CLOCK = "" as Instant;

/** The three states of one slot. */
export const STATUSES = ["empty", "unconfirmed", "confirmed"] as const;
export type SlotStatus = typeof STATUSES[number];
/** The four events. */
export const EVENTS = ["read", "set", "confirm", "clear"] as const;
export type SlotEvent = typeof EVENTS[number];

/**
 * The judge's two lines (Typesafe's defaults, which every judge site in Naive uses unless it gives a reason): a reading
 * at or above `yes` is sure enough to ask the person to confirm as it stands, one at or above `no` is kept but asked
 * about again in the person's words, and one below `no` is not kept at all.
 */
export const LINES = { yes: 0.7, no: 0.3 } as const;

/** What a reading carries: where it came from, how sure it is, and the words behind it. */
export interface ReadPayload { readonly source: "inferred" | "person"; readonly confidence: number; readonly words?: string }
type Empty = Record<string, never>;
export type SlotEvents = { read: ReadPayload; set: Empty; confirm: Empty; clear: Empty };

const asIs = <P,>(): ((_raw: unknown) => Parsed<P>) => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
const anyone = <P,>(why: string): EventSpec<P> => ({ class: "act", by: { who: "anyone" }, agent: "hold", refuse_rule: null, why, parse: asIs<P>() });
const persons = <P,>(why: string): EventSpec<P> => ({ class: "act", by: { who: "person" }, agent: "refuse", refuse_rule: "person-originates", why, parse: asIs<P>() });

/** The sentence a reading over a confirmed slot hears. */
export const CONFIRMED_STANDS = "the person confirmed this slot, so a reading never overwrites it: the person changes it (naive idea set) or clears it (naive idea clear)";

export const ideaSlot: NodeKind<SlotStatus, Empty, SlotEvents> = {
  id: KIND,
  source: "events",
  states: {
    empty: { stage: "absent" },
    unconfirmed: { stage: "proposed" },
    confirmed: { stage: "done" },
  },
  initial: { s: "empty", data: {} },
  events: {
    read: anyone("anyone may write down a reading of what the person said, which waits for the person to confirm it"),
    set: persons("only a person states a slot's value as theirs, which confirms it"),
    confirm: persons("only a person confirms a slot: the model or agent that read it never does (EE-058, EE-279)"),
    clear: persons("only a person clears a slot of their idea"),
  },
  moves: [
    { from: "empty", on: "read", to: "unconfirmed", when: ["quoted", "sure-enough"] },
    { from: "unconfirmed", on: "read", to: "same", when: ["quoted", "sure-enough"] },
    { from: ["empty", "unconfirmed", "confirmed"], on: "set", to: "confirmed" },
    { from: "unconfirmed", on: "confirm", to: "confirmed" },
    { from: "confirmed", on: "confirm", to: "same" },
    { from: ["unconfirmed", "confirmed"], on: "clear", to: "empty" },
    { from: "empty", on: "clear", to: "same" },
  ],
  guards: {
    quoted: ({ payload }) => {
      const p = payload as Partial<ReadPayload> | null;
      return p?.source === "person" || (typeof p?.words === "string" && p.words.trim() !== "") ? null : "an inferred reading quotes the person's words it was read from (--words), so no reading rests on the model alone";
    },
    "sure-enough": ({ payload }) => {
      const p = payload as Partial<ReadPayload> | null;
      if (p?.source === "person") return null;
      const c = p?.confidence;
      return typeof c === "number" && c >= LINES.no && c <= 1 ? null : `a reading below ${LINES.no} is too unsure to keep, so the slot stays empty: ask the person instead`;
    },
  },
};

/** The kind described, for the Lean generator, the registry and `transition`. */
const described: RegisteredKind = describe(ideaSlot);
export const REGISTERED: readonly RegisteredKind[] = [described];

/** The node of one slot of one idea: `idea-slot/<idea>/<slot>`. */
export const slotNode = (idea: string, slot: string): NodeId => nodeId(KIND, `${idea}/${slot}`);

/** What the profile's bytes say a slot is. Absent is empty, confirmed true is confirmed, anything else holds a reading. Pure. */
export const slotStatus = (slot: { readonly confirmed?: boolean } | undefined): SlotStatus =>
  slot === undefined ? "empty" : slot.confirmed === true ? "confirmed" : "unconfirmed";

const actorOf = (by: "person" | "agent", id: string): Actor => (by === "person" ? { kind: "person", id, verified: true } : { kind: "agent", id, session: null });
const ctxOf = (actor: Actor): StepCtx => ({ actor, at: NO_CLOCK, depends: () => [], override: null, party: () => false, admitted: false });

/**
 * One step of the machine as the idea engine asks it. Total: a move the table lacks leaves the state as it was with
 * the reason, and a reading over a confirmed slot names the two commands that do move it.
 */
export function transition(from: SlotStatus, event: SlotEvent, by: "person" | "agent", payload: Partial<ReadPayload> = {}, id: string = by):
  { to: SlotStatus; refused: { rule: string; refuse_rule: string | null; why: string } | null } {
  const out = described.stepRaw({ s: from, data: {}, causes: [] }, event, payload, ctxOf(actorOf(by, id)));
  if (out.moved) return { to: out.to.s as SlotStatus, refused: null };
  // An agent's `read` is anyone's and never held; a held outcome here would mean the table changed, so it is a refusal.
  const r = out.refused ?? { rule: "authority", why: ideaSlot.events[event].why, refuse_rule: null };
  const why = r.rule === "no-row" && event === "read" && from === "confirmed" ? CONFIRMED_STANDS : r.why;
  return { to: from, refused: { rule: r.rule, refuse_rule: r.refuse_rule, why } };
}
