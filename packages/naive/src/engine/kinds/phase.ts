// The business's lifecycle phase as a node kind (EE-126, EE-264, EE-300). The phase is the business root's state, held
// in venture.json's `phase`, and two doors moved it, each with its own copy of the rules: advance and recycle in
// packages/naive/src/engine/lifecycle.ts, and the write in packages/naive/src/engine/freshness.ts's old phase(), now changePhase(). This file is
// the one table both ask now.
//
//   transition("discovery", "advance", "person", { to: "validation", read: "discovery", gate: true })   // { to: "validation" }
//   transition("discovery", "advance", "person", { to: "beachhead", read: "discovery", gate: true })    // refused, guard "skip"
//   transition("beachhead", "recycle", "person", { to: "validation", read: "beachhead", why, decision }) // { to: "validation" }
//   transition("discovery", "advance", "person", { to: "beachhead", read: "validation", gate: true })   // refused, guard "fresh"
//
// Five states, the five phases in order, none absorbing: a recycle leaves even the last. Two events, both a person's,
// and an agent is refused rather than held (`person-originates`), because a phase change is a person's decision that
// an agent can suggest and never make, which is how lifecycle.ts already treated it. `advance` goes forward through the
// gate of the phase being left; `recycle` goes back, Cooper's Stage-Gate recycle outcome, and needs a reason, the name of
// a person of the venture (`named`, from what the door read in people.json), gate items the phase being left has
// (`items`) and a decided recycle decision for exactly that move, which lifecycle.ts records before the move.
//
// A row has a fixed target, and the phase a person names is a payload, so there is one row per pair of phases: an
// advance from each phase to each later one and a recycle from each phase to each earlier one. The guard `to-<phase>`
// picks the row the person aimed at, so exactly one row can fire. Every row starts with `fresh`, which holds only when
// the phase the caller read is the one the business is in now.
//
// The reference is the TLC-checked model docs/design/models/phase/Phase.tla, whose Fixed config is PhaseLock.cfg
// (Lock = TRUE): two people may run commands at once, so each reads the phase, decides, and writes later, and the
// write compares the phase it read with the phase it finds, under freshness.ts's .naive/phase.lock, so the compare and
// the write are one step. Phase.cfg (Lock = FALSE) finds the bug when they are two: two changes read the same phase,
// both pass the compare, and both land. Here that compare is the `fresh` guard, asked at the write. Where the table
// differs from the model, and why:
//
//   - The model's advance goes one phase and its recycle one phase back, so its OneStepMoves holds. Naive has always let
//     a person skip a phase with an override and recycle to any earlier phase, so those rows are here, behind `skip` and
//     behind `reason` and `decided`. They are moves a person chose, never a stale write, which is what OneStepMoves was
//     written to catch.
//   - The model's gate is a flag. Here `gate` reads the gate's verdict from the payload, which lifecycle.ts works out
//     from exit criteria, proof and gaps, or a person's override with a reason. The override is not the machine's
//     `overridable`, because the machine's override passes every guard of the first row, and freshness and the target
//     must hold whatever a person says.
//   - The model's "already in" refusal is a move with no row: no row aims from a phase at itself.
//
// Not built: `stored.intents`, because venture.json is written only by freshness.ts's changePhase(), which asks this table
// with the event it is told, and replay of the phase from the timeline, because the phase events are logged to the
// freshness log and not as machine events yet.

import type { EventSpec, Instant, KindId, Move, NodeKind, NodeState, Parsed, RegisteredKind, StepCtx } from "../../platform/graph/machine.ts";
import { describe } from "../../platform/graph/machine.ts";

/** The five phases in order, as the phase modules (packages/naive/src/phases/<id>/phase.json) and venture.schema.json name them. */
export const PHASE_IDS = ["discovery", "validation", "beachhead", "scale", "platform"] as const;
export type PhaseId = typeof PHASE_IDS[number];
export const isPhaseId = (x: unknown): x is PhaseId => typeof x === "string" && (PHASE_IDS as readonly string[]).includes(x);

/** What a phase change carries. The door fills it from what it read; the guards only read it. */
export interface PhasePayload {
  /** The phase the person named. */
  readonly to: string;
  /** The phase the caller read when the change was decided. */
  readonly read: string;
  /** Whether the gate of the phase being left passed (an advance). */
  readonly gate?: boolean;
  /** A person's reason for passing the gate or skipping a phase (an advance). */
  readonly override?: string;
  /** Why the business goes back (a recycle). */
  readonly why?: string;
  /** The id of the decided recycle decision for exactly this move (a recycle). */
  readonly decision?: string;
  /** The name of the person who decided a recycle, which the decision is recorded in. */
  readonly by?: string;
  /** Why that name is no person of the venture, as the door read people.json, or null when it is one (a recycle). */
  readonly by_refused?: string | null;
  /** The gate items or exit criteria the person named as what motivated a recycle. */
  readonly items?: readonly string[];
  /** The gate items and exit criteria the phase being left has, which `items` must come from (a recycle). */
  readonly known_items?: readonly string[];
}
type Empty = Record<string, never>;
export type PhaseEvents = { advance: PhasePayload; recycle: PhasePayload };
export type PhaseEvent = keyof PhaseEvents;
export const EVENTS = ["advance", "recycle"] as const satisfies readonly PhaseEvent[];

const asIs = <P,>(): ((raw: unknown) => Parsed<P>) => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
const persons = <P,>(why: string): EventSpec<P> =>
  ({ class: "act", by: { who: "person" }, agent: "refuse", refuse_rule: "person-originates", why, parse: asIs<P>() });

const said = (x: unknown): boolean => typeof x === "string" && x.trim().length > 0;
const payloadOf = (raw: unknown): Partial<PhasePayload> => (raw !== null && typeof raw === "object" ? raw as Partial<PhasePayload> : {});
const aim = (p: PhaseId): string => `to-${p}`;

const rows: Move<PhaseId, PhaseEvents>[] = [];
PHASE_IDS.forEach((from, i) => PHASE_IDS.forEach((to, j) => {
  if (j > i) rows.push({ from, on: "advance", to, when: ["fresh", aim(to), j === i + 1 ? "gate" : "skip"] });
  if (j < i) rows.push({ from, on: "recycle", to, when: ["fresh", aim(to), "reason", "named", "items", "decided"] });
}));

export const phase: NodeKind<PhaseId, Empty, PhaseEvents> = {
  id: "phase" as KindId,
  source: "events",
  states: { discovery: { stage: "open" }, validation: { stage: "open" }, beachhead: { stage: "open" }, scale: { stage: "open" }, platform: { stage: "open" } },
  initial: { s: "discovery", data: {} },
  events: {
    advance: persons("a phase change is a person's decision; an agent can suggest it, never make it"),
    recycle: persons("moving a business back a phase is a person's decision; an agent can suggest it, never make it"),
  },
  moves: rows,
  guards: {
    fresh: ({ state, payload }) => {
      const read = payloadOf(payload).read;
      return read === state.s ? null : `the business moved from ${String(read)} to ${state.s} after this change was decided; run it again from ${state.s}`;
    },
    ...Object.fromEntries(PHASE_IDS.map((p) => [aim(p), ({ payload }: { payload: unknown }) => (payloadOf(payload).to === p ? null : `this move goes to ${p}, not ${String(payloadOf(payload).to)}`)])),
    gate: ({ payload }) => (payloadOf(payload).gate === true || said(payloadOf(payload).override) ? null : "the gate of the phase being left is not passed: meet it, or give a person's override with a reason"),
    skip: ({ payload }) => (said(payloadOf(payload).override) ? null : "skipping a phase needs a person's override with a reason"),
    reason: ({ payload }) => (said(payloadOf(payload).why) ? null : "going back a phase is recorded as a decision, so it needs its reason"),
    named: ({ payload }) => {
      const p = payloadOf(payload);
      if (!said(p.by)) return "a recycle is recorded in the name of the person who decided it: give it (--by <person>)";
      return p.by_refused ? `only a person moves a business back a phase: ${p.by_refused}` : null;
    },
    items: ({ payload }) => {
      const p = payloadOf(payload), known = p.known_items ?? [];
      const unknown = (p.items ?? []).filter((i) => !known.includes(i));
      return unknown.length ? `the phase being left has no gate item or exit criterion ${unknown.join(", ")}${known.length ? `; it has ${known.join(", ")}` : ", and none of its own"}` : null;
    },
    decided: ({ payload }) => (said(payloadOf(payload).decision) ? null : "going back a phase needs the decided recycle decision for exactly this move"),
  },
  stored: {
    record: "venture",
    read: (record: unknown): { s: PhaseId; data: Empty } | null => {
      const p = record !== null && typeof record === "object" ? (record as Record<string, unknown>)["phase"] : null;
      return isPhaseId(p) ? { s: p, data: {} } : null;
    },
    write: (state: NodeState<PhaseId, Empty>): Readonly<Record<string, unknown>> => ({ phase: state.s }),
  },
};

/** The kind described, for the Lean generator, the registry and `transition`. */
const described: RegisteredKind = describe(phase);
export const REGISTERED: readonly RegisteredKind[] = [described];

const NO_CLOCK = "" as Instant;
const froms = (m: Move<PhaseId, PhaseEvents>): readonly PhaseId[] => (Array.isArray(m.from) ? m.from : [m.from as PhaseId]);

/** Why a phase change did not move. `guard` names the failing guard of the row the person aimed at, or null. */
export interface PhaseRefusal { readonly rule: string; readonly refuse_rule: string | null; readonly guard: string | null; readonly why: string }

/**
 * The first guard of `names` that fails, read from the table. The machine reports the first row's failure; a door
 * that tells a person what to do wants the failure of the row they aimed at, so this reads that row.
 */
function failing(from: PhaseId, event: PhaseEvent, payload: PhasePayload): { guard: string | null; why: string } {
  const here = phase.moves.filter((m) => froms(m).includes(from) && m.on === event);
  const aimed = here.find((m) => isPhaseId(payload.to) && (m.when ?? []).includes(aim(payload.to)));
  // With no row aimed there, only the guards every row here shares can say more than that no such move exists.
  const names = aimed ? aimed.when ?? [] : (here[0]?.when ?? []).filter((g) => here.every((m) => (m.when ?? []).includes(g)));
  const ctx = { state: { s: from, data: {}, causes: [] }, payload, actor: { kind: "person" as const, id: "a person", verified: true }, at: NO_CLOCK, depends: () => [] };
  for (const g of names) {
    const why = phase.guards?.[g]?.(ctx);
    if (why) return { guard: g, why };
  }
  return { guard: null, why: `a ${event} from ${from} does not go to ${String(payload.to)}` };
}

/**
 * One step of the machine as the doors ask it. Total: a change the table refuses leaves the phase as it was, with the
 * machine's rule and, for a guard, the guard of the row the person aimed at.
 */
export function transition(from: PhaseId, event: PhaseEvent, by: "person" | "agent", payload: PhasePayload): { to: PhaseId; refused: PhaseRefusal | null } {
  const actor = by === "person" ? { kind: "person" as const, id: "a person", verified: true } : { kind: "agent" as const, id: "an agent", session: null };
  const ctx: StepCtx = { actor, at: NO_CLOCK, depends: () => [], override: null, party: () => false, admitted: false };
  const out = described.stepRaw({ s: from, data: {}, causes: [] }, event, payload, ctx);
  if (out.moved) return { to: out.to.s as PhaseId, refused: null };
  const rule = out.refused?.rule ?? "no-row";
  if (rule === "guard") return { to: from, refused: { rule, refuse_rule: null, ...failing(from, event, payload) } };
  return { to: from, refused: { rule, refuse_rule: out.refused?.refuse_rule ?? null, guard: null, why: out.refused?.why ?? `a ${from} business has no ${event}` } };
}
