// The decision as a node kind (EE-058, EE-211, EE-300, EE-306). A decision record's status was moved by four
// doors that each held their own copy of the rules: approve, withdraw and reopen in packages/naive/src/engine/decisions.ts
// and the router's write path. This file is the one table they read now.
//
//   transition("open", "decide", "person")                        // { to: "decided", held: false, refused: null }
//   transition("open", "decide", "agent")                         // { to: "open", held: true, ... }: a draft for a person
//   transition("decided", "reopen", "person", { late: true })     // refused: past Validation, with no override
//   transition("decided", "reopen", "person", { late: true }, "The market moved")   // { to: "open" }
//
// Five states. A decision is `absent` before anyone proposes it, `open` while it asks its question, `deferred` when it
// is set aside, `decided` once a person approved an answer, and `withdrawn` once a person took the question off the
// table, which is absorbing: nothing reopens a withdrawn question, so a new question is a new decision.
//
// Only a person decides, revises a decided answer, withdraws or reopens. An agent's attempt at any of the four is held
// as a draft for a person to accept, never refused, which is how the router already treated an agent's write that
// settles a decision. Reopening is the one guarded move: in Discovery and Validation a person reopens as a matter of
// course, and past Validation, or for a one-way door in any phase, the guard fails and only a person's override with
// a reason passes it. The engine's reopen keeps its own two checks beside the table, that a one-way door is reopened
// only by a founder and that the person is on the roster.
//
// The reference model is docs/design/statecharts/plugin-setup/decision/Decision.tla (OnlyPersonDecides). Not built:
// `stored.intents`, so `intentsOf` below is the decoder, and replay of a decision from the timeline, because a
// decision's events are not logged as events yet.

import type { Actor, EventSpec, Instant, KindId, NodeKind, NodeState, Parsed, RegisteredKind, StepCtx } from "../../platform/graph/machine.ts";
import { describe, nodeId } from "../../platform/graph/machine.ts";
import type { Admission, Intent } from "../../platform/graph/admit.ts";
import { actorFromCall, admit } from "../../platform/graph/admit.ts";

/** The four statuses a decision record holds. */
export const STATUSES = ["open", "deferred", "decided", "withdrawn"] as const;
export type DecisionStatus = typeof STATUSES[number];
/** A state of the machine: a status, or absent before the decision is proposed. */
export type Phase = "absent" | DecisionStatus;
export const PHASES: readonly Phase[] = ["absent", ...STATUSES];

/** What a reopen carries: whether it comes late, past Validation or on a one-way door, which the guard reads. */
export interface ReopenPayload { readonly late: boolean }
type Empty = Record<string, never>;
export type DecisionEvents = {
  propose: Empty;
  amend: Empty;
  defer: Empty;
  resume: Empty;
  decide: Empty;
  revise: Empty;
  withdraw: Empty;
  reopen: ReopenPayload;
};
export type DecisionEvent = keyof DecisionEvents;
export const EVENTS = ["propose", "amend", "defer", "resume", "decide", "revise", "withdraw", "reopen"] as const satisfies readonly DecisionEvent[];

const asIs = <P,>(): ((raw: unknown) => Parsed<P>) => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
const anyone = <P,>(why: string): EventSpec<P> => ({ class: "act", by: { who: "anyone" }, agent: "hold", refuse_rule: null, why, parse: asIs<P>() });
const person = <P,>(why: string): EventSpec<P> => ({ class: "act", by: { who: "person" }, agent: "hold", refuse_rule: null, why, parse: asIs<P>() });

/** The sentence a reopen that comes late hears. The engine names the phase in its own message. */
export const LATE = "work has been built on this decision, past Validation or as a one-way door: reopen it with the override and a reason";

export const decision: NodeKind<Phase, Empty, DecisionEvents> = {
  id: "decision" as KindId,
  source: "events",
  states: {
    absent: { stage: "absent" },
    open: { stage: "open" },
    deferred: { stage: "open" },
    decided: { stage: "done" },
    withdrawn: { stage: "gone", absorbing: true },
  },
  initial: { s: "absent", data: {} },
  events: {
    propose: anyone("anyone proposes a decision; an agent's wording waits for a person to approve it"),
    amend: anyone("anyone rewords an open decision or adds an idea to it"),
    defer: anyone("anyone sets an open decision aside"),
    resume: anyone("anyone brings a deferred decision back"),
    decide: person("only a person decides a decision"),
    revise: person("only a person changes a decided answer, as its next version"),
    withdraw: person("only a person withdraws a decision"),
    reopen: { ...person<ReopenPayload>("only a person reopens a decided decision"), overridable: true },
  },
  moves: [
    { from: "absent", on: "propose", to: "open" },
    { from: ["open", "deferred"], on: "amend", to: "same" },
    { from: "open", on: "defer", to: "deferred" },
    { from: "deferred", on: "resume", to: "open" },
    { from: ["open", "deferred"], on: "decide", to: "decided" },
    { from: "decided", on: "revise", to: "same" },
    { from: ["open", "deferred"], on: "withdraw", to: "withdrawn" },
    { from: "decided", on: "reopen", to: "open", when: ["fluid"] },
  ],
  guards: {
    fluid: ({ payload }) => ((payload as Partial<ReopenPayload> | null)?.late === true ? LATE : null),
  },
  stored: {
    record: "decision-record",
    read: (record: unknown): { s: Phase; data: Empty } | null => {
      const s = record !== null && typeof record === "object" ? (record as Record<string, unknown>)["status"] : null;
      return typeof s === "string" && (STATUSES as readonly string[]).includes(s) ? { s: s as Phase, data: {} } : null;
    },
    write: (state: NodeState<Phase, Empty>): Readonly<Record<string, unknown>> => ({ status: state.s }),
  },
};

/** The kind described, for the Lean generator, the door and `transition`. */
const described: RegisteredKind = describe(decision);
export const REGISTERED: readonly RegisteredKind[] = [described];
const KINDS = new Map(REGISTERED.map((k) => [k.id, k]));

const NO_CLOCK = "" as Instant;
const actorOfPrincipal = (by: "person" | "agent"): Actor =>
  (by === "person" ? { kind: "person", id: "a person", verified: true } : { kind: "agent", id: "an agent", session: null });

/**
 * One step of the machine as the engine's doors ask it. Total: a move the table lacks leaves the status as it was
 * with the reason, an agent's attempt at a person's move is held, and a late reopen passes only with an override.
 */
export function transition(from: Phase, event: DecisionEvent, by: "person" | "agent", payload: Partial<ReopenPayload> = {}, override: string | null = null):
  { to: Phase; held: boolean; refused: { rule: string; why: string } | null } {
  const ctx: StepCtx = { actor: actorOfPrincipal(by), at: NO_CLOCK, depends: () => [], override, party: () => false, admitted: false };
  const out = described.stepRaw({ s: from, data: {}, causes: [] }, event, payload, ctx);
  if (out.moved) return { to: out.to.s as Phase, held: false, refused: null };
  if (out.held) return { to: from, held: true, refused: null };
  if (from === "withdrawn") return { to: from, held: false, refused: { rule: "no-row", why: "a withdrawn decision stays withdrawn: ask the question again as a new decision" } };
  return { to: from, held: false, refused: { rule: out.refused?.rule ?? "no-row", why: out.refused?.why ?? decision.events[event].why } };
}

type Rec = Record<string, unknown>;
const statusOf = (r: Rec | null): Phase => {
  const s = r?.["status"];
  return typeof s === "string" && (STATUSES as readonly string[]).includes(s) ? s as Phase : (r ? "open" : "absent");
};
const approver = (r: Rec | null): unknown => {
  const pv = r?.["provenance"];
  return r?.["approved_by"] ?? (pv !== null && typeof pv === "object" ? (pv as Rec)["approved_by"] : undefined) ?? null;
};
const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

/** The event that moves a decision between two statuses, or null when the status stays and nothing else does. */
const BETWEEN: Readonly<Record<string, DecisionEvent>> = {
  "open>deferred": "defer", "deferred>open": "resume",
  "open>decided": "decide", "deferred>decided": "decide",
  "open>withdrawn": "withdraw", "deferred>withdrawn": "withdraw",
  "decided>open": "reopen",
};

/**
 * The events one write of a decision record is, in order. A new record is proposed first, then moved to the status
 * it claims. A changed status is the one event between the two, and a pair the table has no event for is still
 * asked, as `reopen` from withdrawn say, so the machine refuses it. An unchanged status with other changes is an
 * amendment, a revision when the decision was decided, and a decision when the write names an approver it did not.
 */
export function intentsOf(before: unknown, after: unknown, late: boolean): { event: DecisionEvent; payload: unknown; from: Phase }[] {
  const b = before !== null && typeof before === "object" ? before as Rec : null;
  const a = after !== null && typeof after === "object" ? after as Rec : null;
  if (!a) return [];
  const out: { event: DecisionEvent; payload: unknown; from: Phase }[] = [];
  let from = statusOf(b);
  if (from === "absent") { out.push({ event: "propose", payload: {}, from }); from = "open"; }
  const to = statusOf(a);
  const named = approver(a) !== null && !same(approver(a), approver(b));
  if (to !== from) out.push({ event: BETWEEN[`${from}>${to}`] ?? (to === "open" ? "reopen" : to === "decided" ? "decide" : to === "withdrawn" ? "withdraw" : "defer"), payload: { late }, from });
  else if (from === "decided" && b && !same(a, b)) out.push({ event: "revise", payload: {}, from });
  else if (named && (from === "open" || from === "deferred")) out.push({ event: "decide", payload: {}, from });
  else if (b && !same(a, b)) out.push({ event: "amend", payload: {}, from });
  return out;
}

/**
 * Admits one write of a decision record at the one door. `late` is whether a reopen would come late (past
 * Validation, or a one-way door); `override` is a person's reason for passing that. A hold is the router's draft.
 */
export function decisionAdmission(before: unknown, after: unknown, call: { readonly actor: string; readonly acting: boolean; readonly id: string | null }, { late, override }: { late: boolean; override: string | null }): Admission {
  const key = (after !== null && typeof after === "object" && typeof (after as Rec)["id"] === "string" ? (after as Rec)["id"] : "decision") as string;
  const node = nodeId(decision.id, key);
  const built = intentsOf(before, after, late);
  // Each event is judged from the status the one before it reached, so a new record is proposed and then decided.
  const results: Admission[] = [];
  for (const [i, b] of built.entries()) {
    const intent: Intent = { node, kind: b.event, payload: b.payload };
    const states = new Map([[node, { s: built[i]!.from, data: {}, causes: [] }]]);
    const one = admit({ intents: [intent], states, actor: actorFromCall(call.actor, call.acting, call.id), at: NO_CLOCK, override, unverified_counts: true }, KINDS);
    if (one.then === "refuse") return one;
    results.push(one);
  }
  const held = results.find((r) => r.then === "hold");
  if (held) return held;
  return { then: "pass", events: results.flatMap((r) => (r.then === "pass" ? r.events : [])) };
}
