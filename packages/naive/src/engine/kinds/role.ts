// The role as a node kind (EE-229, EE-235, EE-300): a role is a stateful node of the venture graph, on the one
// machine of packages/naive/src/platform/graph/machine.ts, beside the worker that is an instance of it.
//
//   transition("temporary", "promote", "person")   // { to: "durable", refused: null }
//   transition("temporary", "promote", "agent")    // { to: "temporary", refused: "only a person makes a role durable: ..." }
//   roleAdmission(stored, input, actor)            // pass, or refuse with the sentence the table gives
//
// Four statuses a role record holds. A lead or a person proposes a role for one business, and adopts it there as
// temporary (`naive workers role` does both in one write, so absent goes straight to temporary). Only a person
// makes a temporary role durable, by accepting the promote-role-<id> decision (`naive workers promote`), and only a
// person retires a temporary or durable role, or drops a proposal. Retired is absorbing. A library role starts
// durable: a record that names no status reads as durable, which is the schema's default, so no event made it so.
// A person may also write a durable role for the business outright, which is promote from absent.
//
// An agent's promote, retire or drop is refused, not held. Promote is door-elsewhere, because the promote-role
// decision and `naive workers promote` are the doors that make a role durable. Retire and drop are
// person-originates: no other door does them, and a person is who decides a role is no longer wanted.
//
// The model this table follows is docs/design/statecharts/plugin-setup/role/Role.tla, checked with TLC: its two
// rules are DurableNeedsPerson (a durable role was promoted by a person or came from the library) and RetiredStays.
//
// Not built: a command that retires a role or drops a proposal, so only a write a person makes does it; a guard that
// adopt is a lead's or a person's, which `rolePlan` in packages/naive/src/engine/agents/workers.ts still decides; and
// refusing a worker deployed as a retired role.

import type {
  Actor as GraphActor, EventSpec, Instant, KindId, Move, NodeKind, NodeState, Parsed, Principal,
  RegisteredKind, StepCtx,
} from "../../platform/graph/machine.ts";
import { describe, nodeId } from "../../platform/graph/machine.ts";
import type { Admission } from "../../platform/graph/admit.ts";
import { admit } from "../../platform/graph/admit.ts";

const id = (s: string): KindId => s as KindId;

/** The statuses a role record holds. A record with none is durable. */
export const STATUSES = ["proposed", "temporary", "durable", "retired"] as const;
export type RoleStatus = typeof STATUSES[number];
/** A state of the machine: a status, or absent before the role is written for the business. */
export type Phase = "absent" | RoleStatus;
export const PHASES: readonly Phase[] = ["absent", ...STATUSES];
export const EVENTS = ["propose", "adopt", "promote", "retire", "drop"] as const;
export type RoleEvent = typeof EVENTS[number];
/** Who causes an event, as the role commands know it. */
export type Actor = Exclude<Principal, "system">;
export const ACTORS: readonly Actor[] = ["person", "agent"];

interface RoleData { readonly id: string }
type RoleEvents = {
  propose: { readonly id: string };
  adopt: { readonly id: string };
  promote: { readonly id: string };
  retire: { readonly id: string };
  drop: { readonly id: string };
};

const asIs = <P,>(): ((_raw: unknown) => Parsed<P>) => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
const act = <P,>(spec: Omit<EventSpec<P>, "class" | "parse">): EventSpec<P> => ({ class: "act", parse: asIs<P>(), ...spec });

const promoteWhy = "only a person makes a role durable: a lead proposes it with naive workers promotions --propose, and a person accepts it with naive workers promote {id} --by <person>";
const retireWhy = "only a person retires a role ({id}): a retired role stays retired";
const dropWhy = "only a person drops a proposed role ({id})";

/** The status a role record's bytes claim, or null when they claim none the kind knows. No status is durable. */
export function statusOf(record: unknown): RoleStatus | null {
  if (record === null || typeof record !== "object") return null;
  const s = (record as Record<string, unknown>)["status"];
  if (s === undefined) return "durable";
  return typeof s === "string" && (STATUSES as readonly string[]).includes(s) ? s as RoleStatus : null;
}

export const role: NodeKind<Phase, RoleData, RoleEvents> = {
  id: id("role"),
  source: "events",
  states: {
    absent: { stage: "absent" },
    proposed: { stage: "proposed" },
    temporary: { stage: "open" },
    durable: { stage: "open" },
    retired: { stage: "gone", absorbing: true },
  },
  initial: { s: "absent", data: { id: "" } },
  events: {
    propose: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "a lead or a person proposes a role for one business" }),
    adopt: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "a lead or a person adopts a role for one business as temporary" }),
    promote: act({ by: { who: "person" }, agent: "refuse", refuse_rule: "door-elsewhere", why: promoteWhy }),
    retire: act({ by: { who: "person" }, agent: "refuse", refuse_rule: "person-originates", why: retireWhy }),
    drop: act({ by: { who: "person" }, agent: "refuse", refuse_rule: "person-originates", why: dropWhy }),
  },
  moves: [
    { from: "absent", on: "propose", to: "proposed" },
    { from: ["absent", "proposed"], on: "adopt", to: "temporary" },
    { from: ["absent", "temporary"], on: "promote", to: "durable" },
    { from: ["temporary", "durable"], on: "retire", to: "retired" },
    { from: "proposed", on: "drop", to: "retired" },
  ],
  stored: {
    record: "role",
    read: (record: unknown): { s: Phase; data: RoleData } | null => {
      const s = statusOf(record);
      if (!s) return null;
      const rid = (record as Record<string, unknown>)["id"];
      return { s, data: { id: typeof rid === "string" ? rid : "" } };
    },
    // The status is the one field the machine decides. A durable role is written with its status named.
    write: (state: NodeState<Phase, RoleData>): Readonly<Record<string, unknown>> => ({ status: state.s }),
  },
};

const described: RegisteredKind = describe(role);
/** The kind described, for the Lean generator, the authority page and the door. */
export const REGISTERED: readonly RegisteredKind[] = [described];
const KINDS = new Map(REGISTERED.map((k) => [k.id, k]));

/** No guard of this kind reads the clock. */
const NO_CLOCK = "" as Instant;
const asGraphActor = (by: Actor): GraphActor =>
  (by === "person" ? { kind: "person", id: "a person", verified: true } : { kind: "agent", id: "an agent", session: null });
const ctxOf = (by: Actor): StepCtx => ({ actor: asGraphActor(by), at: NO_CLOCK, depends: () => [], override: null, party: () => false, admitted: false });

/** One step of the machine as the role commands ask it: total, and a refused move leaves the status with the reason. */
export function transition(from: Phase, event: RoleEvent, by: Actor): { to: Phase; refused: string | null } {
  const out = described.stepRaw({ s: from, data: role.initial.data, causes: [] }, event, { id: "{id}" }, ctxOf(by));
  if (out.moved) return { to: out.to.s as Phase, refused: null };
  if (from === "retired") return { to: from, refused: "a retired role stays retired: write a new role" };
  return { to: from, refused: out.refused?.why ?? role.events[event].why };
}

const froms = (m: Move<Phase, RoleEvents>): readonly Phase[] => (Array.isArray(m.from) ? m.from : [m.from as Phase]);

/** The event that moves a role from one status to another, or null when no row does. */
export function eventBetween(from: Phase, to: Phase): RoleEvent | null {
  const hit = role.moves.find((m) => froms(m).includes(from) && (m.to === "same" ? from : m.to) === to);
  return hit ? hit.on : null;
}

const refuse = (rule: string, why: string): Admission => ({ then: "refuse", rule, why, run: null });

/**
 * What the door says about a write of a business's role record (governance/roles/<id>/role.json). The status moves
 * only along the table: a status change is one event, admitted for the acting actor, and a write that keeps the
 * status passes. The actor is read by `admit`, not here.
 */
export function roleAdmission(stored: unknown, input: unknown, actor: GraphActor): Admission {
  const from: Phase | null = stored === null || stored === undefined ? "absent" : statusOf(stored);
  const to = statusOf(input);
  if (from === null) return refuse("no-row", "the stored role names a status the role kind does not know, so the write is refused: fix the file first");
  if (to === null) return refuse("no-row", `a role's status is one of ${STATUSES.join(", ")}`);
  const key = input && typeof input === "object" && typeof (input as Record<string, unknown>)["id"] === "string" ? (input as { id: string }).id : "";
  if (from === "retired" && to !== "retired") return refuse("no-row", `${key || "the role"} is retired and stays retired: write a new role`);
  if (from === to) return { then: "pass", events: [] };
  const event = eventBetween(from, to);
  if (!event) return refuse("no-row", `a role does not go from ${from} to ${to}`);
  const node = nodeId(role.id, key || "role");
  return admit({
    intents: [{ node, kind: event, payload: { id: key || "the role" } }],
    states: new Map([[node, { s: from, data: {}, causes: [] }]]),
    actor, at: NO_CLOCK, override: null, unverified_counts: true,
  }, KINDS);
}
