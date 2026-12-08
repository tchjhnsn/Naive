// The permission configuration as a node kind (EE-308, EE-300): one record per role, on the one machine of
// packages/naive/src/platform/graph/machine.ts, beside the role it governs and the worker that is an instance of it.
//
//   transition("drafted", "activate", "person")       // { to: "active", refused: null }
//   transition("drafted", "activate", "agent")        // { to: "drafted", refused: "only a person activates ..." }
//   permissionAdmission(stored, input, actor, ceiling) // pass, hold, or refuse with the sentence the table gives
//
// Four statuses. A record is drafted while anyone writes it, active once a person activates it, widening while a
// security-loosening decision asks a person for more than it has, and superseded when a new version replaces it.
// Only an active record gives a role its reach, which is why activating one, and allowing a widening, are a person's
// acts and an agent's attempt is refused rather than held: both grant reach (`grants-reach`), as activating a worker
// does. Tightening is a plain write anyone may make, and so is asking to widen, because asking grants nothing.
//
// The widening rule is the one this kind exists for. While a record is active its writes never widen: the door
// refuses a wider write and names the way on, which is to ask. Asking moves the record to widening and files the
// security-loosening decision; the record keeps its own writes meanwhile, so nothing is wider while a person is
// asked. A person's answer then allows (the writes move to what was asked for) or denies (they stay as they were),
// and both leave the record active, which is why the two are told apart by the writes and not by the status.
//
// Who may write the file at all is the data model's own rule, not the table's: the record type is `writer: "function"`,
// so only `it-agent` or a person writes one (`writerRule` in ../gate.ts), because the it function owns identity and
// access. The authority column below is about the events, which is why `draft` and `tighten` read `anyone`.
//
// The ceiling is passed in, never read here: this file is pure and imports only the machine and the door, and it
// holds no glob arithmetic of its own. A caller measures the write with `reachCheck` in ../permissions.ts and gives
// `wider`, the globs the input asks for that the role's own reach and the business's delegation do not cover,
// `added`, the globs this write adds to the ones the stored record already covered, and `unknown` when it could not
// work the ceiling out. Both activate and allow carry the `within-ceiling` guard, so a record wider than the
// delegation is refused at the door and an unknown ceiling fails closed.
//
// The model this table follows is Permission.tla of the plugin setup design, checked with TLC; it is not a file of
// this repository. Its two invariants are WithinCeiling (the reach never passes the ceiling) and OnlyWhatWasGranted
// (the reach is never more than was granted).
//
// The decision rights the record carries are read through `rightsOf` in ../permissions.ts (EE-309) and are not the
// table's: they are data this kind carries from one status to the next, and only an active record's are in force,
// which is the same rule `reachOf` below applies to the write globs.
//
// The tooling the record carries is reach too (EE-311): `tooling.connections` names which of the business's
// connections the role may use, and it is in the same `never_widens`, so one more tool goes through a person as one
// more glob does. Its cap, that a connection fills a cluster the role's own tools name, is measured by the caller
// like the write ceiling and arrives in `tooling`, and it is refused in every status, a widening included: the
// ceiling is the role's own declaration, so a business narrows what a role reaches and never hands it a tool the
// role never said it needed, and no person's answer makes one admissible.
//
// Not built: `stored.intents`, so a write is decoded into one event by the statuses and the writes and not by the
// table (the tenth unit of the venture graph owns it); a widening that asks for decision rights or tooling rather
// than write globs through its own block, since `widening.writes` is what the reach the record keeps is compared
// with; and a command that drafts, activates or widens one, so a write a person makes does it.

import type {
  Actor as GraphActor, EventOf, EventSpec, FieldPath, Instant, KindId, Move, NodeKind, NodeState, Parsed, Principal,
  RegisteredKind, StepCtx,
} from "../../platform/graph/machine.ts";
import { describe, nodeId } from "../../platform/graph/machine.ts";
import type { Admission } from "../../platform/graph/admit.ts";
import { admit } from "../../platform/graph/admit.ts";

const id = (s: string): KindId => s as KindId;
const f = (s: string): FieldPath => s as FieldPath;

/** The statuses a permission record holds. */
export const STATUSES = ["drafted", "active", "widening", "superseded"] as const;
export type PermissionStatus = typeof STATUSES[number];
/** A state of the machine: a status, or absent before the record is written. */
export type Phase = "absent" | PermissionStatus;
export const PHASES: readonly Phase[] = ["absent", ...STATUSES];
export const EVENTS = ["draft", "activate", "tighten", "ask-to-widen", "allow", "deny", "supersede"] as const;
export type PermissionEvent = typeof EVENTS[number];
/** Who causes an event, as the permission commands know it. */
export type Actor = Exclude<Principal, "system">;
export const ACTORS: readonly Actor[] = ["person", "agent"];

/** What a permission's events leave behind: the role governed and the decision a widening waits on. */
export interface PermissionData {
  readonly role: string;
  readonly decision: string | null;
}
export type PermissionEvents = {
  draft: { readonly role: string };
  activate: { readonly role: string };
  tighten: { readonly role: string };
  "ask-to-widen": { readonly role: string; readonly decision: string };
  allow: { readonly role: string; readonly decision: string };
  deny: { readonly role: string; readonly decision: string };
  supersede: { readonly role: string };
};

/** The payload a caller hands in is taken as it stands: nothing parses one yet. */
const asIs = <P,>(): ((_raw: unknown) => Parsed<P>) => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
const act = <P,>(spec: Omit<EventSpec<P>, "class" | "parse">): EventSpec<P> => ({ class: "act", parse: asIs<P>(), ...spec });

const activateWhy = "only a person activates a permission configuration ({role}): an active record is what gives the role its reach, so a person puts it in place with mentura it/permissions/{role} write --as person";
const allowWhy = "only a person allows a role more than it has: answer the security-loosening decision {decision}, and mentura merge writes the wider reach";
const denyWhy = "only a person answers the security-loosening decision {decision} for {role}";

/** The fields a permission record may never widen while it is active: the write reach, the decision rights (EE-309)
 *  and the tooling it may reach (EE-311). Each of the three is reach, so each goes through a person to widen. */
const ACTIVE_FIELDS = { never_widens: [f("writes"), f("decision_rights"), f("tooling.connections")] };

export const permission: NodeKind<Phase, PermissionData, PermissionEvents> = {
  id: id("permission"),
  source: "events",
  states: {
    absent: { stage: "absent" },
    drafted: { stage: "proposed" },
    active: { stage: "open" },
    widening: { stage: "open" },
    superseded: { stage: "gone", absorbing: true },
  },
  initial: { s: "absent", data: { role: "", decision: null } },
  events: {
    draft: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "it-agent or a person drafts a permission configuration for a role; a drafted record grants nothing, so the event itself asks for no person" }),
    activate: act({ by: { who: "person" }, agent: "refuse", refuse_rule: "grants-reach", why: activateWhy }),
    tighten: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "it-agent or a person narrows a role's reach; tightening a permission configuration is a plain write" }),
    "ask-to-widen": act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "IT asks for a role to have more than it has, which files a security-loosening decision; the record keeps its own reach until a person answers" }),
    allow: act({ by: { who: "person" }, agent: "refuse", refuse_rule: "grants-reach", why: allowWhy }),
    deny: act({ by: { who: "person" }, agent: "refuse", refuse_rule: "person-originates", why: denyWhy }),
    supersede: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "it-agent or a person replaces a role's permissions with a new version" }),
  },
  moves: [
    { from: "absent", on: "draft", to: "drafted" },
    { from: "drafted", on: "activate", to: "active", when: ["within-ceiling"] },
    { from: "active", on: "tighten", to: "same" },
    { from: "active", on: "ask-to-widen", to: "widening" },
    { from: "widening", on: "allow", to: "active", when: ["within-ceiling"] },
    { from: "widening", on: "deny", to: "active" },
    { from: "active", on: "supersede", to: "superseded" },
  ],
  guards: {
    // The ceiling the caller worked out, carried on the payload: the globs the input asks for that the role's own
    // reach does not cover, whatever else the delegation does not back, and whether the ceiling could be read at
    // all. Fails closed: a ceiling nobody could read activates nothing.
    "within-ceiling": (ctx) => {
      const p = (ctx.payload ?? {}) as { wider?: unknown; beyond?: unknown; unknown?: unknown; why?: unknown };
      const texts = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
      if (p.unknown === true) return typeof p.why === "string" && p.why ? p.why : "the ceiling this record sits under could not be read, so it is not activated";
      const wider = texts(p.wider), beyond = texts(p.beyond);
      if (wider.length) return `${wider.join(", ")} is outside the reach the role derives, and the delegation is the ceiling`;
      return beyond.length ? beyond.join("; ") : null;
    },
  },
  reduce: (data, event): PermissionData => ({
    role: event.payload.role || data.role,
    decision: event.kind === "ask-to-widen" ? event.payload.decision : event.kind === "allow" || event.kind === "deny" ? null : data.decision,
  }),
  fields: { active: ACTIVE_FIELDS },
  stored: {
    record: "permission",
    intents: (before, after, named) => storedIntents(before, after, named),
    read: (record: unknown): { s: Phase; data: PermissionData } | null => readStored(record),
    // The status is the one field the machine decides. Who activated a record and when are the write's own stamps
    // until the tenth unit of the venture graph moves them here.
    write: (state: NodeState<Phase, PermissionData>): Readonly<Record<string, unknown>> => ({ status: state.s }),
  },
};

const described: RegisteredKind = describe(permission);
/** The kind described, for the Lean generator, the authority page and the door. */
export const REGISTERED: readonly RegisteredKind[] = [described];
const KINDS = new Map(REGISTERED.map((k) => [k.id, k]));

/** No guard of this kind reads the clock. */
const NO_CLOCK = "" as Instant;
const asGraphActor = (by: Actor): GraphActor =>
  (by === "person" ? { kind: "person", id: "a person", verified: true } : { kind: "agent", id: "an agent", session: null });
const ctxOf = (by: Actor): StepCtx => ({ actor: asGraphActor(by), at: NO_CLOCK, depends: () => [], override: null, party: () => false, admitted: false });

/**
 * One step of the machine as the permission commands ask it: total, and a refused move leaves the status with the
 * reason. The ceiling guard is driven by the payload, so a step that names no ceiling is inside it.
 */
export function transition(from: Phase, event: PermissionEvent, by: Actor): { to: Phase; refused: string | null } {
  const out = described.stepRaw({ s: from, data: permission.initial.data, causes: [] }, event, { role: "{role}", decision: "{decision}" }, ctxOf(by));
  if (out.moved) return { to: out.to.s as Phase, refused: null };
  if (from === "superseded") return { to: from, refused: "a superseded permission configuration stays superseded: write the record that replaced it" };
  return { to: from, refused: out.refused?.why ?? permission.events[event].why };
}

const froms = (m: Move<Phase, PermissionEvents>): readonly Phase[] => (Array.isArray(m.from) ? m.from : [m.from as Phase]);

/** The event that moves a record from one status to another, or null when no row does. A pair with two rows is null. */
export function eventBetween(from: Phase, to: Phase): PermissionEvent | null {
  const hits = permission.moves.filter((m) => froms(m).includes(from) && (m.to === "same" ? from : m.to) === to);
  return hits.length === 1 ? hits[0]!.on : null;
}

/** The status a permission record's bytes claim, or null when they claim none the kind knows. */
export function statusOf(record: unknown): PermissionStatus | null {
  const read = readStored(record);
  return read ? read.s as PermissionStatus : null;
}
const readStored = (record: unknown): { s: Phase; data: PermissionData } | null => {
  if (record === null || typeof record !== "object") return null;
  const r = record as Record<string, unknown>;
  const s = r["status"];
  if (typeof s !== "string" || !(STATUSES as readonly string[]).includes(s)) return null;
  const w = r["widening"];
  const decision = w !== null && typeof w === "object" && typeof (w as Record<string, unknown>)["decision"] === "string" ? (w as { decision: string }).decision : null;
  return { s: s as Phase, data: { role: typeof r["role"] === "string" ? r["role"] : "", decision } };
};

const globs = (record: unknown): readonly string[] => {
  const w = record !== null && typeof record === "object" ? (record as Record<string, unknown>)["writes"] : null;
  return Array.isArray(w) ? w.filter((x): x is string => typeof x === "string") : [];
};
const sameGlobs = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && [...a].sort().join("\u0000") === [...b].sort().join("\u0000");

/**
 * The decision-right levels from least authority to most (EE-309), which is what makes one right wider than another.
 * This is the kind's own rule, as `never_widens` is: no glob arithmetic and no file is read for it.
 */
const AUTHORITY: readonly string[] = ["escalate", "recommend-approve", "decide-inform", "decide"];
type StoredRight = { readonly class: string; readonly level: string; readonly approver: string | null };
const rights = (record: unknown): StoredRight[] => {
  const r = record !== null && typeof record === "object" ? (record as Record<string, unknown>)["decision_rights"] : null;
  if (!Array.isArray(r)) return [];
  return r.flatMap((x) => {
    if (x === null || typeof x !== "object") return [];
    const o = x as Record<string, unknown>;
    return typeof o["class"] === "string" && typeof o["level"] === "string"
      ? [{ class: o["class"], level: o["level"], approver: typeof o["approver"] === "string" ? o["approver"] : null }] : [];
  });
};
const stamp = (r: StoredRight): string => `${r.class}\u0000${r.level}\u0000${r.approver ?? ""}`;
/**
 * How much authority a level carries. A class the record did not name sits at the floor, where escalate sits,
 * because escalate is the role raising the question rather than answering it, so naming a class at escalate gives
 * the role nothing it did not have. A level the order does not hold ranks above every level, so an unreadable
 * write fails closed.
 */
const authority = (level: string | null): number =>
  level === null ? 0 : AUTHORITY.indexOf(level) < 0 ? AUTHORITY.length : AUTHORITY.indexOf(level);

/**
 * The decision rights this write gives the role that the stored record did not: a class it held at a level with less
 * authority, or one it held none over at a level above escalate. A right taken away, lowered, or handed to another
 * approver is not added, so a business may tighten or re-point one in place; the approver is still held to a live
 * grant of the class at rest.
 */
export const rightsAdded = (before: unknown, after: unknown): string[] => {
  const was = new Map(rights(before).map((r) => [r.class, r] as const));
  return rights(after)
    .filter((r) => authority(r.level) > authority(was.get(r.class)?.level ?? null))
    .map((r) => `${r.class} at ${r.level}`);
};
/** Whether two records name the same decision rights, class, level and approver alike. */
export const sameRights = (before: unknown, after: unknown): boolean => {
  const a = rights(before).map(stamp).sort(), b = rights(after).map(stamp).sort();
  return a.length === b.length && a.join("\u0001") === b.join("\u0001");
};

const connections = (record: unknown): readonly string[] => {
  const t = record !== null && typeof record === "object" ? (record as Record<string, unknown>)["tooling"] : null;
  const c = t !== null && typeof t === "object" ? (t as Record<string, unknown>)["connections"] : null;
  return Array.isArray(c) ? c.filter((x): x is string => typeof x === "string") : [];
};
/**
 * The connections this write lets the role reach that the stored record did not (EE-311). A record that named no
 * tooling at all reached every connected connection its function owned, so a write that starts naming them narrows
 * rather than widens and adds nothing; from then on each new id is one more tool and goes through a person.
 */
export const toolingAdded = (before: unknown, after: unknown): string[] => {
  const t = before !== null && typeof before === "object" ? (before as Record<string, unknown>)["tooling"] : null;
  const named = t !== null && typeof t === "object" && Array.isArray((t as Record<string, unknown>)["connections"]);
  if (!named) return [];
  const was = new Set(connections(before));
  return connections(after).filter((id) => !was.has(id));
};
/** Whether two records let the role reach the same connections, a record that names none included. */
export const sameTooling = (before: unknown, after: unknown): boolean => {
  const a = [...connections(before)].sort(), b = [...connections(after)].sort();
  return a.length === b.length && a.join("\u0000") === b.join("\u0000");
};

/**
 * The events one write of a permission record is. The statuses give the row, except for the one pair two acts
 * carry: a person's answer to a widening is `allow` when the write lists a glob or a decision right the stored
 * record did not, and `deny` when it lists none, which is how the model tells PersonAllows from PersonDenies. A
 * caller may name the event instead, and a name the pair does not hold is refused. The comparison is over the globs
 * as written, so a narrower glob inside one the record already held still reads as `allow`; both are a person's act
 * under the ceiling guard, so nothing is granted either way without a person. A write that leaves an active record's
 * status alone and changes either field is `tighten`, and the door has already refused it if it widened.
 */
export function storedIntents(before: unknown, after: unknown, named: readonly string[] = []): readonly EventOf<PermissionEvents>[] | { readonly refuse: string } {
  // The payload is the same shape for every event of this kind, so one cast names the event the row fired.
  const fire = (kind: PermissionEvent, payload: { role: string; decision: string }): EventOf<PermissionEvents> => ({ kind, payload }) as EventOf<PermissionEvents>;
  const from: Phase | null = before === null || before === undefined ? "absent" : readStored(before)?.s ?? null;
  const read = readStored(after);
  if (from === null) return { refuse: "the stored permission configuration names a status the permission kind does not know, so the write is refused: fix the file first" };
  if (!read) return { refuse: `a permission configuration's status is one of ${STATUSES.join(", ")}` };
  const to = read.s;
  const role = read.data.role || "the role";
  const decision = read.data.decision ?? readStored(before)?.data.decision ?? "the security-loosening decision";
  const payload = { role, decision };
  if (from === "widening" && to === "active") {
    const pair: readonly PermissionEvent[] = ["allow", "deny"];
    const name = named.find((n) => (pair as readonly string[]).includes(n)) as PermissionEvent | undefined;
    if (named.length && !name) return { refuse: `a write that leaves widening is ${pair.join(" or ")}, not ${named.join(", ")}` };
    const asks = globs(after).some((g) => !globs(before).includes(g)) || rightsAdded(before, after).length > 0
      || toolingAdded(before, after).length > 0;
    return [fire(name ?? (asks ? "allow" : "deny"), payload)];
  }
  if (from === to) {
    if (from !== "active" || (sameGlobs(globs(before), globs(after)) && sameRights(before, after) && sameTooling(before, after))) return [];
    return [fire("tighten", payload)];
  }
  const event = eventBetween(from, to);
  if (!event) return { refuse: `a permission configuration does not go from ${from} to ${to}` };
  if (named.length && !named.includes(event)) return { refuse: `a write that goes from ${from} to ${to} is ${event}, not ${named.join(", ")}` };
  return [fire(event, payload)];
}

/** The globs a role may write from one record: its own while it is active, and none in any other status. */
export const reachOf = (phase: Phase, writes: readonly string[]): string[] => (phase === "active" ? [...writes] : []);

/** The field rules a permission record is held to in a status, or none. The door reads them; they are declared once. */
export const fieldRules = (phase: Phase): NonNullable<NodeKind<Phase, PermissionData, PermissionEvents>["fields"]>[Phase] => permission.fields?.[phase];
/** Whether the write reach may not widen in place in this status, which is what makes a widening go through a person. */
export const holdsReach = (phase: Phase): boolean => (fieldRules(phase)?.never_widens ?? []).includes(f("writes"));
/** Whether the decision rights may not widen in place in this status (EE-309), so more authority goes through a person too. */
export const holdsRights = (phase: Phase): boolean => (fieldRules(phase)?.never_widens ?? []).includes(f("decision_rights"));
/** Whether the tooling may not widen in place in this status (EE-311), so one more tool goes through a person too. */
export const holdsTooling = (phase: Phase): boolean => (fieldRules(phase)?.never_widens ?? []).includes(f("tooling.connections"));

/**
 * What a caller measured about one write of a permission record. `wider` is what the role's own reach and the
 * business's delegation do not cover, `added` is what this write adds to the globs the stored record already
 * covered, and `unknown` says the ceiling could not be read, which fails closed. `reachCheck` in ../permissions.ts
 * is the one measurement, so the glob arithmetic lives beside the reach and not in two places.
 */
export interface ReachCheck {
  readonly wider: readonly string[];
  readonly added: readonly string[];
  /** Whatever else the delegation does not back, each already a sentence: a decision class, an expiry, a scope. */
  readonly beyond?: readonly string[];
  /** What the role's own tools do not cover (EE-311), each already a sentence. Refused in every status. */
  readonly tooling?: readonly string[];
  readonly unknown: boolean;
  readonly why: string | null;
}
/** A write that adds nothing and sits inside its ceiling, for a caller with nothing to measure. */
export const WITHIN: ReachCheck = { wider: [], added: [], beyond: [], tooling: [], unknown: false, why: null };

const refuse = (rule: string, why: string): Admission => ({ then: "refuse", rule, why, run: null });

/**
 * What the door says about a write of a business's permission record (it/permissions/<role>.json). `storedIntents`
 * says which event the write is, and `admit` says who may fire it; the reach the caller measured rides on the
 * payload, where the `within-ceiling` guard reads it. A write that keeps the status, the globs and the decision
 * rights is no event and passes; one that narrows either while the record is active is `tighten`; one that adds to
 * either in place is refused, naming the way on, which is to ask. The decision rights are measured here, because
 * what counts as more authority is the kind's own rule and needs no file (EE-309). A tool outside the role's own
 * declaration is refused first, in every status, because that ceiling is not a business's to loosen (EE-311).
 */
export function permissionAdmission(stored: unknown, input: unknown, actor: GraphActor, reach: ReachCheck = WITHIN): Admission {
  const from: Phase | null = stored === null || stored === undefined ? "absent" : statusOf(stored);
  const role = (input !== null && typeof input === "object" && typeof (input as Record<string, unknown>)["role"] === "string"
    ? (input as { role: string }).role : "") || "the role";
  if (from === "superseded") return refuse("no-row", `${role}'s permission configuration is superseded and stays superseded: write the record that replaced it`);
  // The tooling cap (EE-311), before anything else: the role's own tools are the ceiling, so a connection outside
  // them is refused in every status and by a person too, and asking does not make it admissible.
  if (reach.tooling?.length) return refuse("beyond-ceiling", `${role}: ${reach.tooling.join("; ")}`);
  // The reach never widens in place: an active record that is handed more globs, more authority or one more tool is
  // refused whoever writes it, and the way on is to ask. The rule is the kind's own `never_widens`, read from the
  // table and not restated here.
  if (from === "active" && statusOf(input) === "active" && reach.added.length && holdsReach(from)) {
    return refuse("never-widens", `${role}'s reach never widens in place: ${reach.added.join(", ")} is new, so write the record with status widening and the security-loosening decision that asks for it, and a person allows it`);
  }
  const moreRights = from === "active" && statusOf(input) === "active" && holdsRights(from) ? rightsAdded(stored, input) : [];
  if (moreRights.length) {
    return refuse("never-widens", `${role}'s decision rights never widen in place: ${moreRights.join(", ")} is new, so write the record with status widening and the security-loosening decision that asks for it, and a person allows it`);
  }
  const moreTools = from === "active" && statusOf(input) === "active" && holdsTooling(from) ? toolingAdded(stored, input) : [];
  if (moreTools.length) {
    return refuse("never-widens", `${role}'s tooling never widens in place: connection ${moreTools.join(", ")} is new, so write the record with status widening and the security-loosening decision that asks for it, and a person allows it`);
  }
  const decoded = storedIntents(stored, input);
  if ("refuse" in decoded) return refuse("no-row", decoded.refuse);
  if (!decoded.length) return { then: "pass", events: [] };
  const node = nodeId(permission.id, role === "the role" ? "permission" : role);
  return admit({
    intents: decoded.map((e) => ({ node, kind: e.kind, payload: { ...e.payload, wider: reach.wider, beyond: reach.beyond ?? [], unknown: reach.unknown, why: reach.why } })),
    states: new Map([[node, { s: from ?? "absent", data: {}, causes: [] }]]),
    actor, at: NO_CLOCK, override: null, unverified_counts: true,
  }, KINDS);
}
