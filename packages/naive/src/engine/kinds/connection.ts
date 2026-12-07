// A connection as a node kind (EE-307, EE-300): the lifecycle of one outside system a business connected, on the one
// machine every node kind runs (packages/naive/src/platform/graph/machine.ts). The table is the statechart TLC
// checked in docs/design/models/plugin-setup/connection/Connection.tla, whose one rule is UsedOnlyWhenConnected: a
// worker reaches a tool only while its connection is connected, which packages/naive/src/engine/runtime-policy.ts
// enforces by naming no other state in a sandbox policy.
//
//   connectionAdmission(stored, input, actor)   pass, hold or refuse, the door's decision on one write
//   connectionRefusal({ stored, input, person })  the sentence a refused write gets, or null
//   statusOf("connected")                       "connected"; a word the kind does not know gives null
//
// Four states and an absent one. A connection is `declared` once an agent or a person wrote it for a capability
// cluster and nothing fills it, `connected` once a person connected a tool for it, `failing` while calls to it
// fail, and `revoked` once a person revoked it, which is absorbing: a revoked connection is replaced by a new one,
// never brought back. The credential never enters the record (the schema has no field for one), so nothing here
// reads a secret: the person who connects it is the rule.
//
// Two classes of event. `connect` and `revoke` are acts only a person may fire, and an agent is refused rather than
// held, because connecting grants reach to an outside system (`grants-reach`). `fail` and `recover` are
// observations: calls to the outside system failed or succeeded, so they already happened, and the system named in
// `by` fires them. Naive has no connector system id, so that system is `evidence`, as a baseline reading is.
//
// Not built: a connection's own `timers`, so nothing marks a connection failing on its own; `stored.intents`, so a
// write is decoded into one event by the status pair, as a worker's write is; and the tooling field on the
// permission record, which would narrow a worker to some of its function's connections (K7's other half).

import type { Actor, EventSpec, Instant, KindId, Move, NodeKind, NodeState, Parsed, RefuseRule, RegisteredKind } from "../../platform/graph/machine.ts";
import { describe, nodeId } from "../../platform/graph/machine.ts";
import type { Admission } from "../../platform/graph/admit.ts";
import { actorOf, admit } from "../../platform/graph/admit.ts";

const id = (s: string): KindId => s as KindId;
const KIND = id("connection");
/** No guard of this kind reads the clock, so one step of it answers the same at every instant. */
const NO_CLOCK = "" as Instant;

/** The four statuses a connection record holds. */
export const STATUSES = ["declared", "connected", "failing", "revoked"] as const;
export type ConnectionStatus = typeof STATUSES[number];
/** A state of the machine: a status, or absent before the connection is declared. */
export type ConnectionState = "absent" | ConnectionStatus;
export const STATES: readonly ConnectionState[] = ["absent", ...STATUSES];
/** The five events. */
export const EVENTS = ["declare", "connect", "fail", "recover", "revoke"] as const;
export type ConnectionEvent = typeof EVENTS[number];

/** The status a record's word claims, or null when the kind does not know that word. */
export const statusOf = (word: unknown): ConnectionStatus | null =>
  (typeof word === "string" && (STATUSES as readonly string[]).includes(word) ? word as ConnectionStatus : null);

/** Whether a connection in this state may be reached: connected and nothing else (UsedOnlyWhenConnected). */
export const isConnected = (word: unknown): boolean => statusOf(word) === "connected";

/** What a connection's own events leave behind: the cluster it fills and why calls to it last failed. */
export interface ConnectionData {
  readonly cluster: string;
  readonly failed_why: string | null;
}
export type ConnectionEvents = {
  declare: { readonly id: string; readonly cluster: string };
  connect: { readonly id: string };
  fail: { readonly id: string; readonly why: string };
  recover: { readonly id: string };
  revoke: { readonly id: string };
};

/** The payload a caller hands in is taken as it stands: nothing of a connection's events is parsed yet. */
const asIs = <P,>(): ((raw: unknown) => Parsed<P>) => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
/** An act only a person may fire. An agent is refused, because the act grants or takes reach. */
const personAct = <P,>(why: string, rule: RefuseRule): EventSpec<P> =>
  ({ class: "act", by: { who: "person" }, agent: "refuse", refuse_rule: rule, why, parse: asIs<P>() });
/** What the calls said. An observation of the world is never refused when the system it names fires it. */
const observed = <P,>(why: string): EventSpec<P> =>
  ({ class: "observation", by: { who: "system", id: "evidence" }, agent: "refuse", refuse_rule: "wrong-party", why, parse: asIs<P>() });

const CONNECT = "a person connects it by writing the connection with status connected (mentura it/connections/{id} write --as person)";

/**
 * The state a connection record's bytes claim, and the data its own events carry, or null when the bytes are not a
 * record or claim a word the kind does not know. The bytes are untrusted, so this parses them.
 */
function readState(record: unknown): { s: ConnectionState; data: ConnectionData } | null {
  if (record === null || typeof record !== "object") return null;
  const r = record as Record<string, unknown>;
  // The schema's default is declared, so a record that names no status claims that state.
  const s = r["status"] === undefined ? "declared" : statusOf(r["status"]);
  if (s === null) return null;
  return { s, data: { cluster: typeof r["cluster"] === "string" ? r["cluster"] : "", failed_why: null } };
}

export const connection: NodeKind<ConnectionState, ConnectionData, ConnectionEvents> = {
  id: KIND,
  source: "events",
  states: {
    absent: { stage: "absent" },
    declared: { stage: "proposed" },
    connected: { stage: "done" },
    failing: { stage: "open" },
    revoked: { stage: "gone", absorbing: true },
  },
  initial: { s: "absent", data: { cluster: "", failed_why: null } },
  events: {
    declare: { class: "act", by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone may declare a connection a capability cluster needs; connecting it is a person's act", parse: asIs() },
    connect: personAct(`only a person connects a tool for connection {id}: ${CONNECT}, and the credential stays in the host's secret store`, "grants-reach"),
    fail: observed("a connection is failing once calls to it fail, which whatever called it reports"),
    recover: observed("a failing connection is connected again once calls to it succeed, which whatever called it reports"),
    revoke: personAct("only a person revokes connection {id}, and a revoked connection stays revoked: declare a new one", "grants-reach"),
  },
  moves: [
    { from: "absent", on: "declare", to: "declared" },
    { from: "declared", on: "connect", to: "connected" },
    { from: "connected", on: "fail", to: "failing" },
    { from: "failing", on: "recover", to: "connected" },
    { from: ["connected", "failing"], on: "revoke", to: "revoked" },
  ],
  reduce: (data, event): ConnectionData => {
    switch (event.kind) {
      case "declare": return { ...data, cluster: event.payload.cluster };
      case "fail": return { ...data, failed_why: event.payload.why };
      case "recover": return { ...data, failed_why: null };
      default: return data;
    }
  },
  stored: {
    record: "connection",
    read: (record: unknown) => readState(record),
    // The status is the one field the machine decides. When calls last failed, and who connected or revoked it, are
    // not fields of the record (not built).
    write: (state: NodeState<ConnectionState, ConnectionData>): Readonly<Record<string, unknown>> => ({ status: state.s }),
  },
};

/** The kind described: its table, its sha and its raw step. The Lean generator, the door and the authority page share it. */
export const REGISTERED: readonly RegisteredKind[] = [describe(connection)];
const KINDS = new Map(REGISTERED.map((k) => [k.id, k]));

// `Array.isArray` does not narrow a readonly array out of the union, so the one state is named as one.
const froms = (m: Move<ConnectionState, ConnectionEvents>): readonly ConnectionState[] => (Array.isArray(m.from) ? m.from : [m.from as ConnectionState]);

/** The event that moves a connection from one state to another, or null when no row does. */
export function eventBetween(from: ConnectionState, to: ConnectionState): ConnectionEvent | null {
  const hit = connection.moves.find((m) => froms(m).includes(from) && (m.to === "same" ? from : m.to) === to);
  return hit ? hit.on : null;
}

const refused = (rule: string, why: string): Admission => ({ then: "refuse", rule, why, run: null });

/**
 * Admits one write of a connection record: the state its bytes claimed, the state the write claims, and the one
 * event between them. A write that changes no status changes no state, so it passes; the contract's other fields
 * are the venture's own and checks/check-connections.ts holds them.
 */
export function connectionAdmission(stored: unknown, input: unknown, actor: Actor): Admission {
  const had = stored !== null && stored !== undefined;
  const before = had ? readState(stored) : null;
  const after = readState(input ?? null);
  const named: unknown = input !== null && typeof input === "object" ? (input as Record<string, unknown>)["id"] : null;
  const name = (typeof named === "string" ? named : "") || "connection";
  if (had && before === null) {
    return refused("no-event", `${name} holds a status the connection kind does not know (${STATUSES.join(", ")}): run naive upgrade`);
  }
  if (after === null) return refused("no-event", `${name} claims a status that is not one of ${STATUSES.join(", ")}`);
  const from: ConnectionState = before === null ? "absent" : before.s;
  if (from === "revoked") return refused("no-row", `${name} was revoked and stays revoked: declare a new connection`);
  if (from === after.s) return { then: "pass", events: [] };
  const event = eventBetween(from, after.s);
  if (!event) {
    const hint = from === "absent" ? `: a connection starts declared, and ${CONNECT.replace("{id}", name)}` : "";
    return refused("no-row", `a connection does not go from ${from} to ${after.s}${hint}`);
  }
  const node = nodeId(KIND, name);
  return admit({
    intents: [{ node, kind: event, payload: { id: name, cluster: after.data.cluster, why: "" } }],
    states: new Map([[node, { s: from, data: {}, causes: [] }]]),
    actor, at: NO_CLOCK, override: null, unverified_counts: true,
  }, KINDS);
}

/**
 * The sentence a connection write is refused with, or null when the door admits it. The tests and the router share
 * it, as they share the worker's and the target's. Who may do what is `admit`'s decision.
 */
export function connectionRefusal({ stored, input, person, by }: { stored: unknown; input: unknown; person: boolean; by?: string | null }): string | null {
  const admitted = connectionAdmission(stored, input, actorOf(person ? "person" : "agent", by ?? null));
  return admitted.then === "pass" ? null : admitted.why;
}
