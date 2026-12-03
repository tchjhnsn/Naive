// The machine's conformance kind (EE-300, the venture graph). It is one node kind whose only job is to exercise
// every feature of the interface in `machine.ts`: an act anyone may fire and an act only a person may, an act only
// the party a field names may fire, an observation, a timer, an overridable act, a guard, a self move (`to: "same"`),
// an absorbing state, a cause raised and cleared, a reduce, and a field rule that never widens.
//
//   node scripts/graph-lean.ts            writes the Lean table and every case of this kind
//   node scripts/graph-lean.ts --check    exit 1 when the committed Lean files differ from a fresh run
//
// It is a fixture and no venture has one: it holds no `stored`, so no record projects it, and no route serves it.
// It is shipped rather than kept in a test because the generated Lean cases are checked by `lake build`, and a case
// file is only worth building when the table it came from is the committed one. Each real kind lands on the same
// interface, one file per kind under packages/naive/src/engine/kinds/, from the fourth unit of the build onward.
//
// Its two guards read the event's payload rather than the node's state, which a real kind would not do, so that
// machine-test.ts can drive each guard either way through the real kind. The generated cases read the guards by
// name instead, through `stepByGuards`, which is what the Lean model reads.

import type { CauseKey, CauseSeed, EventOf, FieldPath, Instant, KindId, NodeKind, NodeState, Parsed, RegisteredKind, Timer } from "./machine.ts";
import { causeKey, describe } from "./machine.ts";

const id = (s: string): KindId => s as KindId;
const f = (s: string): FieldPath => s as FieldPath;

/** The flags every payload carries, one per guard, so a case can drive the guards. */
export interface Flags { readonly named?: boolean; readonly ready?: boolean }
const flag = (payload: unknown, name: keyof Flags): boolean =>
  payload !== null && typeof payload === "object" && (payload as Record<string, unknown>)[name] === true;

export type ConformanceState = "absent" | "proposed" | "running" | "settled" | "closed";
export interface ConformanceData {
  /** What the node may write. A start narrows it and nothing widens it, which is the `never_widens` rule. */
  readonly writes: readonly string[];
  /** The party a `handover` is the act of. */
  readonly owner: string | null;
  readonly expires: Instant | null;
  readonly observed: number;
}
export type ConformanceEvents = {
  propose: Flags & { readonly writes: readonly string[]; readonly owner: string; readonly expires: Instant | null };
  start: Flags & { readonly writes: readonly string[] };
  handover: Flags & { readonly to: string };
  observe: Flags & { readonly note: string };
  lapse: Flags;
  settle: Flags;
  close: Flags & { readonly why: string };
};

/** Nothing is parsed yet: the payload a caller hands in is taken as it stands, so a parse never refuses. */
const asIs = <P,>(): ((raw: unknown) => Parsed<P>) => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
const EXPIRED: CauseKey = causeKey("expired", "the conformance node");

export const conformance: NodeKind<ConformanceState, ConformanceData, ConformanceEvents> = {
  id: id("conformance"),
  source: "events",
  states: {
    absent: { stage: "absent" },
    proposed: { stage: "proposed" },
    running: { stage: "open" },
    settled: { stage: "done" },
    closed: { stage: "gone", absorbing: true },
  },
  initial: { s: "absent", data: { writes: [], owner: null, expires: null, observed: 0 } },
  events: {
    propose: { class: "act", by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone proposes a conformance node", parse: asIs() },
    start: { class: "act", by: { who: "person" }, agent: "refuse", refuse_rule: "grants-reach", why: "only a person starts it, because starting grants it reach", parse: asIs() },
    handover: { class: "act", by: { who: "party", field: f("owner") }, agent: "refuse", refuse_rule: "wrong-party", why: "only the owner hands it over", parse: asIs() },
    observe: { class: "observation", by: { who: "system", id: "evidence" }, agent: "refuse", refuse_rule: "wrong-party", why: "the evidence reader says this happened", parse: asIs() },
    lapse: { class: "timer", by: { who: "system", id: "clock" }, agent: "refuse", refuse_rule: "wrong-party", why: "it lapses when business time passes its expires field", parse: asIs() },
    settle: { class: "act", by: { who: "person" }, agent: "hold", refuse_rule: null, why: "a person settles it once it is ready", overridable: true, parse: asIs() },
    close: { class: "act", by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone closes it, with a reason", parse: asIs() },
  },
  moves: [
    { from: "absent", on: "propose", to: "proposed", when: ["named"] },
    { from: "proposed", on: "start", to: "running" },
    { from: "running", on: "handover", to: "same" },
    { from: ["proposed", "running"], on: "observe", to: "same" },
    { from: ["proposed", "running"], on: "lapse", to: "closed" },
    { from: "running", on: "settle", to: "settled", when: ["ready"] },
    { from: ["proposed", "running", "settled"], on: "close", to: "closed" },
  ],
  guards: {
    named: (ctx) => (flag(ctx.payload, "named") ? null : "a conformance node is proposed with a name"),
    ready: (ctx) => (flag(ctx.payload, "ready") ? null : "it is settled once it is ready"),
  },
  reduce: (data, event): ConformanceData => {
    switch (event.kind) {
      case "propose": return { ...data, writes: [...event.payload.writes], owner: event.payload.owner, expires: event.payload.expires };
      case "start": return { ...data, writes: data.writes.filter((w) => event.payload.writes.includes(w)) };
      case "handover": return { ...data, owner: event.payload.to };
      case "observe": return { ...data, observed: data.observed + 1 };
      default: return data;
    }
  },
  raises: (event): readonly CauseSeed[] => (event.kind === "lapse" ? [{ kind: "expired", about: "the conformance node", weight: "down" }] : []),
  clears: (event): readonly CauseKey[] => (event.kind === "observe" ? [EXPIRED] : []),
  timers: (state: NodeState<ConformanceState, ConformanceData>): readonly Timer<ConformanceEvents>[] =>
    state.data.expires !== null && (state.s === "proposed" || state.s === "running")
      ? [{ at: state.data.expires, fire: { kind: "lapse", payload: {} } as EventOf<ConformanceEvents> }]
      : [],
  fields: {
    proposed: { frozen: [f("owner")], never_widens: [f("writes")] },
    running: { never_widens: [f("writes")] },
  },
};

/** The kinds this module offers the Lean generator, described. One entry per kind, as every kind module will have. */
export const REGISTERED: readonly RegisteredKind[] = [describe(conformance)];
