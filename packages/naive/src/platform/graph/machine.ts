// The one machine every stateful node of a venture runs (EE-300, the venture graph). A venture is one graph of
// stateful objects driven by one event stream, and this file is the interpreter: one table of rows per kind, one
// `step` over any of them, and one `replay` that folds a node's logged events into its own state. Pure: no I/O, no
// clock, no model, so the Lean model in packages/naive/lean/Naive/Graph/Machine.lean can be the same machine and
// `scripts/graph-lean.ts` can check the two against each other case by case.
//
//   const c = describe(conformance);                                   // the table, its sha and its raw step
//   c.stepRaw({ s: "proposed", data, causes: [] }, "start", {}, ctx)    // { to, moved, held, refused }
//   replay(conformance, occurrences, "2026-12-03T00:00:00Z")           // { state, next_timer, anomalies }
//   kindProblems(new Map([[c.id, c]]))                                 // every rule the tables are held to
//
// Three classes of event settle most of the hard questions. An act is what an actor does and may be refused or held.
// An observation is what happened and is never refused when the system named in its `by` fires it, because it
// already happened. A timer is the clock reaching a time the state itself names, and is never logged. A reaction is
// an event one node's logged line implies for another, fired during replay and never logged either.
//
// What this file is not. It holds no node's own kind: those are layer B, one file per kind under
// packages/naive/src/engine/kinds/, and nothing here imports them. It reads and writes nothing. The door that
// admits a write is packages/naive/src/platform/graph/admit.ts. The timeline is timeline.ts, propagation over edges
// is propagate.ts, and the replay over every node with its checkpoint cache is checkpoints.ts, all beside this one.
// `describe` is the pure half every test and generator uses. `register` and `kinds()` hold the kinds the door reads.
//
// Correspondence with the Lean model, which the generated cases check: `Table` is `MachineTable`, `Act` is the part
// of an actor authority reads (its principal, the system it is, whether it is the party a field names and whether it
// carries a person's override), and `g : String -> Bool` is the guards of the node's state read by name. Lean models
// the control: the status it reaches and whether the event moved, was held or was refused. It does not model `data`,
// `reduce`, `raises` or the refusal text.

import { createHash } from "node:crypto";

declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };

/** A node kind's id: `worker`, `goal`, `element`. One kind, one table. */
export type KindId = Brand<string, "KindId">;
/** `<kind>/<key>`, or `<kind>/<key>#<part>` for a node inside a record. Never a path, never a content hash. */
export type NodeId = Brand<string, "NodeId">;
/** The sha256 of some bytes: a version or a table, never an identity. */
export type Sha = Brand<string, "Sha">;
/** An instant as ISO 8601, compared as a string, which orders ISO 8601 the way time runs. */
export type Instant = Brand<string, "Instant">;
/**
 * One grammar for a field of a record: `a.b`, `a[].b` for every item, `a[key].b` for one item. The parser is the one
 * `packages/naive/src/engine/documents.ts` and the element homes read (the first unit of the venture graph's build);
 * the machine needs the type alone, so it holds no second parser.
 */
export type FieldPath = Brand<string, "FieldPath">;

/** A node's id. `kind` and `key` may not hold the separators; a part may not hold `#`. */
export function nodeId(kind: KindId, key: string, part?: string): NodeId {
  if (kind === "" || kind.includes("/") || kind.includes("#")) throw new Error(`a kind id is not empty and holds no / or #: ${JSON.stringify(kind)}`);
  if (key === "" || key.includes("#")) throw new Error(`a node key is not empty and holds no #: ${JSON.stringify(key)}`);
  if (part !== undefined && (part === "" || part.includes("#"))) throw new Error(`a part is not empty and holds no #: ${JSON.stringify(part)}`);
  return `${kind}/${key}${part === undefined ? "" : `#${part}`}` as NodeId;
}

/** A node id read back, or null when the text is not one. */
export function parseNodeId(raw: string): { readonly kind: KindId; readonly key: string; readonly part: string | null } | null {
  const hash = raw.indexOf("#");
  if (hash !== raw.lastIndexOf("#")) return null;
  const head = hash === -1 ? raw : raw.slice(0, hash);
  const part = hash === -1 ? null : raw.slice(hash + 1);
  const slash = head.indexOf("/");
  if (slash <= 0 || slash === head.length - 1) return null;
  if (part !== null && part === "") return null;
  return { kind: head.slice(0, slash) as KindId, key: head.slice(slash + 1), part };
}

/** The systems that fire events of their own. No system is a person, and none holds a grant. */
export type SystemId = "clock" | "projector" | "evidence" | "evaluator" | "monitor" | "release" | "sync" | "judge" | "runner";
/** Who fired an event. One shape replaces every scattered test of whether a person or an agent is acting. */
export type Actor =
  | { readonly kind: "person"; readonly id: string; readonly verified: boolean }
  | { readonly kind: "agent"; readonly id: string; readonly session: string | null }
  | { readonly kind: "worker"; readonly id: string; readonly role: string; readonly token: string | null }
  | { readonly kind: "system"; readonly id: SystemId };
/** The three principals authority is written in. A worker is an agent. */
export type Principal = "person" | "agent" | "system";
export const principalOf = (a: Actor): Principal => (a.kind === "worker" ? "agent" : a.kind);

/** Where a node is in its own life. Its own events give it, and every surface reads these five words. */
export type Stage = "absent" | "proposed" | "open" | "done" | "gone";
/** How bad a cause is. */
export type Weight = "note" | "impaired" | "down";
/** What a node's edges bring. Propagation gives it; `sound` is no cause at all. */
export type Standing = "sound" | Weight;
/** The reasons a node is not sound, named once for every kind. */
export type CauseKind =
  | "run-failed" | "overdue" | "expired" | "stale" | "upstream" | "blocked" | "undecided"
  | "orphaned" | "unsupported" | "hole" | "deprecated" | "unowned" | "period-closed" | "anomaly" | "held";
/** A cause's key: its kind and what it is about, so one reason is held once. */
export type CauseKey = Brand<string, "CauseKey">;
/** One reason a node is not sound. `roots` are the nodes whose own state started it. */
export interface Cause {
  readonly key: CauseKey;
  readonly kind: CauseKind;
  readonly about: string;
  readonly weight: Weight;
  readonly roots: readonly NodeId[];
}
/** A cause as an event raises it, before the key is computed. */
export interface CauseSeed {
  readonly kind: CauseKind;
  readonly about: string;
  readonly weight: Weight;
  readonly roots?: readonly NodeId[];
}
export const causeKey = (kind: CauseKind, about: string): CauseKey => `${kind}:${about}` as CauseKey;
const seedCause = (seed: CauseSeed): Cause => ({ key: causeKey(seed.kind, seed.about), kind: seed.kind, about: seed.about, weight: seed.weight, roots: seed.roots ?? [] });

/**
 * A cause list with one entry per key, sorted by key. The sort is what makes the key unique and the list a value:
 * two replays that raise the same reasons in a different order give the same list, so a checkpoint compares equal.
 * `packages/naive/lean/Naive/Graph/Causes.lean` models these two and proves the order and the uniqueness.
 */
export function raiseCauses(causes: readonly Cause[], seeds: readonly CauseSeed[]): readonly Cause[] {
  let out = causes;
  for (const seed of seeds) out = insertCause(seedCause(seed), out);
  return out;
}
/** One cause into a sorted list: before the first greater key, replacing an equal one. */
function insertCause(c: Cause, causes: readonly Cause[]): readonly Cause[] {
  const at = causes.findIndex((x) => x.key >= c.key);
  if (at === -1) return [...causes, c];
  return causes[at]!.key === c.key ? [...causes.slice(0, at), c, ...causes.slice(at + 1)] : [...causes.slice(0, at), c, ...causes.slice(at)];
}
/** The causes whose keys are not named, in the order they were in. */
export const clearCauses = (causes: readonly Cause[], keys: readonly CauseKey[]): readonly Cause[] => causes.filter((c) => !keys.includes(c.key));
/** The heaviest weight a cause list carries, `sound` for none. */
export const standingOf = (causes: readonly Cause[]): Standing =>
  causes.some((c) => c.weight === "down") ? "down" : causes.some((c) => c.weight === "impaired") ? "impaired" : causes.length ? "note" : "sound";

/** A node's own state: its status, its data and the causes its own events raised. Replay gives it. */
export interface NodeState<S extends string, D> { readonly s: S; readonly data: D; readonly causes: readonly Cause[] }
/** A node's effective state: its own state and what its edges bring. `propagate.ts` gives it. */
export interface Effective<S extends string = string, D = unknown> {
  readonly id: NodeId;
  readonly own: NodeState<S, D>;
  readonly stage: Stage;
  readonly causes: readonly Cause[];
  readonly standing: Standing;
  readonly level: number | null;
  readonly capped_by: readonly NodeId[];
}

/**
 * The edges of the graph. `dependent` depends on `on`, and harm flows from `on` to the dependent, whatever the kind.
 * The rules over them, and propagation itself, are `propagate.ts`; the machine names the kinds because a guard
 * reads what its node depends on.
 */
export type EdgeKind =
  | "contains" | "instance-of" | "feeds" | "requires" | "derives" | "cites" | "binds"
  | "decides" | "follows" | "supersedes" | "accountable" | "on" | "relates";

export type EventClass = "act" | "observation" | "timer" | "reaction";
/** Who may fire an event. */
export type Authority =
  | { readonly who: "anyone" }
  | { readonly who: "person" }
  /** The actor a field of the node's data names: a handoff's requester or claimant, a signal's producer. */
  | { readonly who: "party"; readonly field: FieldPath }
  | { readonly who: "system"; readonly id: SystemId };
/** Why an agent's attempt is refused rather than held. The four reasons of the design's section 3.6. */
export type RefuseRule = "door-elsewhere" | "person-originates" | "grants-reach" | "wrong-party";
export type Parsed<P> = { readonly ok: true; readonly value: P } | { readonly ok: false; readonly why: string };

export interface EventSpec<P> {
  readonly class: EventClass;
  readonly by: Authority;
  /** What an actor who may not fire it gets. Read only when `by` is not `anyone`. */
  readonly agent: "hold" | "refuse";
  readonly refuse_rule: RefuseRule | null;
  /** The rule in one sentence, rendered in refusals and in the authority table. */
  readonly why: string;
  /** A person may pass a failed guard with a reason, which the stamp keeps. Never on an absorbing move. */
  readonly overridable?: true;
  /** An admitted event of this kind starts the relate loop for the node. Not built. */
  readonly relate?: true;
  readonly parse: (raw: unknown) => Parsed<P>;
}
/** One of a kind's events, with the payload its spec parses. */
export type EventOf<M> = { readonly [K in keyof M & string]: { readonly kind: K; readonly payload: M[K] } }[keyof M & string];

export interface StateSpec { readonly stage: Stage; readonly absorbing?: true }
/**
 * One row of the table. The first row from this state on this event whose guards all hold wins. `to: "same"` keeps
 * the status and still runs `reduce`, `raises` and `clears`, which is how a goal's amend and an element's observed
 * run are the same shape as a move.
 */
export interface Move<S extends string, M> {
  readonly from: S | readonly S[];
  readonly on: keyof M & string;
  readonly to: S | "same";
  readonly when?: readonly string[];
}
export interface GuardCtx<S extends string, D> {
  readonly state: NodeState<S, D>;
  readonly payload: unknown;
  readonly actor: Actor;
  readonly at: Instant;
  /** The effective state of what this node depends on over one edge kind, as of the event. */
  readonly depends: (edge: EdgeKind) => readonly Effective[];
}
/** Null when the guard holds, else the reason in one sentence. Pure. */
export type Guard<S extends string, D> = (ctx: GuardCtx<S, D>) => string | null;
/** An event the clock owes this state. */
export interface Timer<M> { readonly at: Instant; readonly fire: EventOf<M> }
export interface FieldRules {
  readonly frozen?: readonly FieldPath[];
  readonly append_only?: readonly FieldPath[];
  readonly person_only?: { readonly fields: readonly FieldPath[]; readonly agent: "hold" | "refuse"; readonly refuse_rule: RefuseRule | null };
  readonly never_widens?: readonly FieldPath[];
}
/** How a node shows in a record. The record is a projection of the node and never its authority. */
export interface Stored<S extends string, D, M> {
  readonly record: string;
  /** For nodes that are parts of a record: the field path of the list they sit in, keyed by id. */
  readonly parts?: FieldPath;
  /** The state a record's bytes claim, or null when they claim none. It parses: the bytes are untrusted. */
  readonly read: (record: unknown) => { readonly s: S; readonly data: D } | null;
  /**
   * The events a write is. `named` is what the command said, which the diff then verifies. Default: the one act
   * between the two statuses, then `amend` for every other changed field. Two candidate acts and no name is a
   * refusal that asks for the event by name.
   */
  readonly intents?: (before: unknown | null, after: unknown, named: readonly string[]) => readonly EventOf<M>[] | { readonly refuse: string };
  /** The fields the projection owns, written after an admitted event: status, who, when. */
  readonly write: (state: NodeState<S, D>, by: { readonly at: Instant; readonly actor: Actor }) => Readonly<Record<string, unknown>>;
}

/** A node kind whose state is replayed from its own events. */
export interface NodeKind<S extends string, D, M extends Record<string, unknown>> {
  readonly id: KindId;
  readonly source: "events";
  readonly states: Readonly<Record<S, StateSpec>>;
  readonly initial: { readonly s: S; readonly data: D };
  readonly events: { readonly [K in keyof M & string]: EventSpec<M[K]> };
  readonly moves: readonly Move<S, M>[];
  readonly guards?: Readonly<Record<string, Guard<S, D>>>;
  /** The data after an admitted event. Pure. Never changes the status. */
  readonly reduce?: (data: D, event: EventOf<M>, to: S) => D;
  readonly raises?: (event: EventOf<M>, to: S) => readonly CauseSeed[];
  readonly clears?: (event: EventOf<M>, to: S) => readonly CauseKey[];
  /** The clock's events this state is waiting for. Pure in the state. */
  readonly timers?: (state: NodeState<S, D>) => readonly Timer<M>[];
  readonly fields?: Partial<Readonly<Record<S, FieldRules>>>;
  readonly stored?: Stored<S, D, M>;
  readonly level?: (state: NodeState<S, D>) => number;
}
/**
 * A node kind with no events of its own: its state is a pure function of what it depends on. `after` orders the
 * derived pass, and `kindProblems` fails on a cycle among derived kinds, so that pass is one walk and never a loop.
 */
export interface DerivedKind<S extends string, D> {
  readonly id: KindId;
  readonly source: "edges";
  readonly states: Readonly<Record<S, StateSpec>>;
  readonly reads: readonly EdgeKind[];
  readonly after: readonly KindId[];
  readonly derive: (depends: (edge: EdgeKind) => readonly Effective[], on: Instant) => { readonly s: S; readonly data: D };
}

/** Why an event did not move a node. `rule` is the machine's own reason, not a gate rule. */
export interface Refusal {
  readonly rule: "no-event" | "no-row" | "guard" | "authority";
  readonly why: string;
  readonly refuse_rule: RefuseRule | null;
}
/**
 * What one event did. Exactly one of the three holds: `moved` (the row fired, so the status is `to.s`, the data is
 * reduced and the causes are raised), `held` (the actor may not fire it and the event waits for a person's accept)
 * and `refused`. A held or refused event leaves the state as it was.
 */
export interface Outcome<S extends string, D> {
  readonly to: NodeState<S, D>;
  readonly moved: boolean;
  readonly held: boolean;
  readonly refused: Refusal | null;
}
export interface StepCtx {
  readonly actor: Actor;
  readonly at: Instant;
  /** The effective state of what the node depends on, read by the guards. */
  readonly depends: (edge: EdgeKind) => readonly Effective[];
  /** A person's reason for passing a failed guard on an overridable event. */
  readonly override: string | null;
  /** Whether the actor is the party the field names. The door answers this; the machine only asks. */
  readonly party: (field: FieldPath) => boolean;
  /**
   * True when the event is already on the timeline. Replay does not judge authority again, because a logged event
   * was admitted when it was written, so only the door passes false.
   */
  readonly admitted: boolean;
}

const stay = <S extends string, D>(state: NodeState<S, D>, refusal: Refusal): Outcome<S, D> => ({ to: state, moved: false, held: false, refused: refusal });
const froms = <S extends string, M>(m: Move<S, M>): readonly S[] => (Array.isArray(m.from) ? m.from : [m.from as S]);

/** Whether an actor may fire an event of this authority. */
export function mayFire(by: Authority, ctx: Pick<StepCtx, "actor" | "party">): boolean {
  switch (by.who) {
    case "anyone": return true;
    case "person": return ctx.actor.kind === "person";
    case "party": return ctx.party(by.field);
    case "system": return ctx.actor.kind === "system" && ctx.actor.id === by.id;
  }
}

/**
 * One step of any kind's machine. Total: every state, event and actor gives a state. In order, which is the design's
 * three rules: the kind has the event; the state has a row for it; the row's guards hold, or the event is
 * overridable and a person gave a reason; the actor may fire it, else the event's `agent` column holds or refuses it.
 * A row with no match is refused for a person too, because nobody breaks a machine.
 */
export function step<S extends string, D, M extends Record<string, unknown>>(
  kind: NodeKind<S, D, M>, state: NodeState<S, D>, event: EventOf<M>, ctx: StepCtx,
): Outcome<S, D> {
  // Every kind takes baseline, the observation for a record written before its events were logged. It is not a row
  // of the table: the record's own bytes are the state, and a kind that defines its own baseline event uses that row.
  if (event.kind === "baseline" && kind.stored && kind.events[event.kind as keyof M & string] === undefined) {
    const read = kind.stored.read(event.payload);
    if (!read) return stay(state, { rule: "no-event", why: `${kind.id} cannot read what the record claims`, refuse_rule: null });
    return { to: { s: read.s, data: read.data, causes: [] }, moved: true, held: false, refused: null };
  }
  const spec: EventSpec<unknown> | undefined = kind.events[event.kind];
  if (!spec) return stay(state, { rule: "no-event", why: `${kind.id} has no event ${event.kind}`, refuse_rule: null });
  const rows = kind.moves.filter((m) => froms(m).includes(state.s) && m.on === event.kind);
  if (!rows.length) return stay(state, { rule: "no-row", why: `a ${state.s} ${kind.id} has no ${event.kind}`, refuse_rule: null });
  const guardCtx: GuardCtx<S, D> = { state, payload: event.payload, actor: ctx.actor, at: ctx.at, depends: ctx.depends };
  const failed = (m: Move<S, M>): string | null => {
    for (const name of m.when ?? []) {
      const guard = kind.guards?.[name];
      if (!guard) return `${kind.id} has no guard ${name}`;
      const why = guard(guardCtx);
      if (why !== null) return why;
    }
    return null;
  };
  let row = rows.find((m) => failed(m) === null);
  if (!row) {
    const overridden = spec.overridable === true && ctx.override !== null && ctx.actor.kind === "person";
    if (!overridden) return stay(state, { rule: "guard", why: failed(rows[0]!) ?? "a guard failed", refuse_rule: null });
    row = rows[0]!;
  }
  if (!ctx.admitted && !mayFire(spec.by, ctx)) {
    if (spec.agent === "hold") return { to: state, moved: false, held: true, refused: null };
    return stay(state, { rule: "authority", why: spec.why, refuse_rule: spec.refuse_rule });
  }
  const to = row.to === "same" ? state.s : row.to;
  const data = kind.reduce ? kind.reduce(state.data, event, to) : state.data;
  const causes = raiseCauses(clearCauses(state.causes, kind.clears?.(event, to) ?? []), kind.raises?.(event, to) ?? []);
  return { to: { s: to, data, causes }, moved: true, held: false, refused: null };
}

/** One logged event of one node, as the machine needs it. The timeline's stamp is timeline.ts; occurrenceOf adapts one. */
export interface Occurrence {
  readonly node: NodeId;
  readonly kind: string;
  readonly payload: unknown;
  readonly actor: Actor;
  /** Transaction time: when Naive recorded it. Replay runs in this order, always. */
  readonly at: Instant;
  readonly override: string | null;
}
export interface Replayed<S extends string, D> {
  readonly state: NodeState<S, D>;
  /** The earliest timer the state still waits for. The state is good for every clock before it. */
  readonly next_timer: Instant | null;
  /**
   * The earliest timer any state along the fold still owed when the clock stopped it, the final state's
   * included. A later clock at or past it fires a timer this fold did not, so it is the top of the interval a
   * checkpoint of this fold may be read in: `owed` is at or before `next_timer`, and `checkpoints.ts` keys by it.
   */
  readonly owed: Instant | null;
  /** Logged events the table has no row for. Replay keeps going and reports them. */
  readonly anomalies: readonly { readonly at: Instant; readonly kind: string; readonly refusal: Refusal }[];
}
/** How many timers one point of a replay may fire before the machine calls it an anomaly. */
const TIMER_BOUND = 1000;

/**
 * The state after a node's logged events in timeline order, with the clock at `on`. Before each event the timers due
 * by the earlier of the event's time and `on` fire, earliest first, and after the last event the timers due by `on`.
 * Replay does not judge authority again: a logged event was admitted when it was written.
 */
export function replay<S extends string, D, M extends Record<string, unknown>>(
  kind: NodeKind<S, D, M>, events: readonly Occurrence[], on: Instant, from?: NodeState<S, D>,
): Replayed<S, D> {
  let state: NodeState<S, D> = from ?? { s: kind.initial.s, data: kind.initial.data, causes: [] };
  const anomalies: { at: Instant; kind: string; refusal: Refusal }[] = [];
  const ctx = (actor: Actor, at: Instant, override: string | null): StepCtx =>
    ({ actor, at, depends: () => [], override, party: () => false, admitted: true });
  const clock: Actor = { kind: "system", id: "clock" };
  let owed: Instant | null = null;
  /** Every timer this state names that no clock at `on` fires: what bounds a checkpoint of this fold. */
  const note = (timers: readonly { readonly at: Instant }[]): void => {
    for (const t of timers) if (t.at > on && (owed === null || t.at < owed)) owed = t.at;
  };
  /** Fires every timer the state names that is due by `bound`, earliest first. */
  const fireTimers = (bound: Instant): void => {
    for (let i = 0; i < TIMER_BOUND; i++) {
      const timers = kind.timers?.(state) ?? [];
      note(timers);
      const due = timers.filter((t) => t.at <= bound).sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : 0));
      const next = due[0];
      if (!next) return;
      const out = step(kind, state, next.fire, ctx(clock, next.at, null));
      if (!out.moved) { anomalies.push({ at: next.at, kind: next.fire.kind, refusal: out.refused ?? { rule: "no-row", why: "a timer was held", refuse_rule: null } }); return; }
      state = out.to;
    }
    anomalies.push({ at: bound, kind: "timer", refusal: { rule: "no-row", why: `${kind.id} fired ${TIMER_BOUND} timers at one point: a timer the state keeps naming`, refuse_rule: null } });
  };
  for (const e of events) {
    fireTimers(e.at < on ? e.at : on);
    const out = step(kind, state, { kind: e.kind, payload: e.payload } as EventOf<M>, ctx(e.actor, e.at, e.override));
    if (out.moved) state = out.to;
    else if (out.refused) anomalies.push({ at: e.at, kind: e.kind, refusal: out.refused });
  }
  fireTimers(on);
  const waiting = (kind.timers?.(state) ?? []).map((t) => t.at).sort();
  return { state, next_timer: waiting[0] ?? null, owed, anomalies };
}

/** The table as data: what the authority table prints and what the Lean generator reads. One row per `from`. */
export interface MachineTable {
  readonly states: readonly { readonly s: string; readonly stage: Stage; readonly absorbing: boolean }[];
  readonly events: readonly {
    readonly kind: string; readonly class: EventClass; readonly by: Authority;
    readonly agent: "hold" | "refuse"; readonly refuse_rule: RefuseRule | null; readonly overridable: boolean;
    /** The rule in one sentence. The door fills `{name}` from the event's payload when it refuses. */
    readonly why: string;
  }[];
  readonly moves: readonly { readonly from: string; readonly on: string; readonly to: string; readonly when: readonly string[] }[];
  /** The guards the kind defines, sorted. A row naming one it does not define is a `kindProblems` sentence. */
  readonly guards: readonly string[];
}
export interface RegisteredKind {
  readonly id: KindId;
  readonly source: "events" | "edges";
  /** The sha256 of the kind's table as canonical JSON. A checkpoint under another table is not read. */
  readonly machine: Sha;
  readonly stageOf: (s: string) => Stage;
  /** `step` with the types erased, so one registry holds every kind. A derived kind refuses every event. */
  readonly stepRaw: (state: NodeState<string, unknown>, kind: string, payload: unknown, ctx: StepCtx) => Outcome<string, unknown>;
  /**
   * `stepRaw` with the kind's own guards replaced by the names in `holds`, which is the `g : String -> Bool` the Lean
   * model reads, and with `reduce`, `raises`, `clears` and `timers` left out, which it does not model. The generated
   * cases drive each guard either way through this, so one generator covers every kind whatever its real guards
   * read: the state, the payload or what the node depends on. Only the control is the same machine in both.
   */
  readonly stepByGuards: (holds: readonly string[]) => (state: NodeState<string, unknown>, kind: string, payload: unknown, ctx: StepCtx) => Outcome<string, unknown>;
  readonly table: MachineTable;
  /** The state a node of this kind is in before its first event. A derived kind has none. */
  readonly initial: NodeState<string, unknown> | null;
  /**
   * `replay` with the types erased, so one pass folds every node of every kind. Null for a derived kind, whose
   * state comes from `derive` once the kinds before it have settled.
   */
  readonly replayRaw:
    | ((events: readonly Occurrence[], on: Instant, from?: NodeState<string, unknown>) => Replayed<string, unknown>)
    | null;
  /** The kinds whose derived pass runs before this one. Empty for a kind with events. */
  readonly after: readonly KindId[];
  /** The edge kinds a derived kind reads. Empty for a kind with events. */
  readonly reads: readonly EdgeKind[];
  /**
   * A derived kind's own state from what it depends on, with the types erased, so the derived pass runs any of
   * them. Null for a kind with events, whose state comes from `replay`.
   */
  readonly derive: ((depends: (edge: EdgeKind) => readonly Effective[], on: Instant) => NodeState<string, unknown>) | null;
  readonly stored: { readonly record: string; readonly parts: FieldPath | null; readonly names_events: boolean } | null;
}

/** The value with every object's keys sorted, at every level: the rule the provenance log hashes a line by. */
const sortedKeys = (x: unknown): unknown => Array.isArray(x)
  ? x.map(sortedKeys)
  : x !== null && typeof x === "object"
    ? Object.fromEntries(Object.keys(x).sort().map((k) => [k, sortedKeys((x as Record<string, unknown>)[k])]))
    : x;
const shaOf = (x: unknown): Sha => createHash("sha256").update(JSON.stringify(sortedKeys(x))).digest("hex") as Sha;

/** A kind as data, with its table, its sha and its raw step. Pure: it records nothing. */
export function describe<S extends string, D, M extends Record<string, unknown>>(kind: NodeKind<S, D, M> | DerivedKind<S, D>): RegisteredKind {
  const states = (Object.keys(kind.states) as S[]).map((s) => ({ s: s as string, stage: kind.states[s].stage, absorbing: kind.states[s].absorbing === true }));
  const events = kind.source === "events"
    ? (Object.keys(kind.events) as (keyof M & string)[]).map((k) => {
      const spec = kind.events[k];
      return { kind: k as string, class: spec.class, by: spec.by, agent: spec.agent, refuse_rule: spec.refuse_rule, overridable: spec.overridable === true, why: spec.why };
    })
    : [];
  const moves = kind.source === "events"
    ? kind.moves.flatMap((m) => froms(m).map((f) => ({ from: f as string, on: m.on as string, to: m.to as string, when: [...(m.when ?? [])] })))
    : [];
  const guards = kind.source === "events" ? Object.keys(kind.guards ?? {}).sort() : [];
  const table: MachineTable = { states, events, moves, guards };
  /** Every guard name the driven step answers: the ones the kind defines and the ones its rows name. */
  const named = [...new Set([...guards, ...moves.flatMap((m) => m.when)])];
  const stageOf = (s: string): Stage => {
    const hit = states.find((x) => x.s === s);
    if (!hit) throw new Error(`${kind.id} has no state ${JSON.stringify(s)}`);
    return hit.stage;
  };
  const derivedStep = (state: NodeState<string, unknown>, k: string): Outcome<string, unknown> =>
    stay(state, { rule: "no-event", why: `${kind.id} is derived from its edges and has no event ${k}`, refuse_rule: null });
  const stepRaw = kind.source === "events"
    ? (state: NodeState<string, unknown>, k: string, payload: unknown, ctx: StepCtx): Outcome<string, unknown> =>
      step(kind as NodeKind<string, unknown, Record<string, unknown>>, state, { kind: k, payload }, ctx) as Outcome<string, unknown>
    : derivedStep;
  const stepByGuards = kind.source === "events"
    ? (holds: readonly string[]) => {
      // The control alone: the same states, events and rows, the guards read by name, and no `reduce`, `raises`,
      // `clears` or `timers`, which the Lean model does not model and which would read a payload no case gives.
      const driven: NodeKind<S, D, M> = {
        id: kind.id, source: "events", states: kind.states, initial: kind.initial, events: kind.events, moves: kind.moves,
        guards: Object.fromEntries(named.map((g) => [g, (): string | null => (holds.includes(g) ? null : `${g} does not hold`)])),
      };
      return (state: NodeState<string, unknown>, k: string, payload: unknown, ctx: StepCtx): Outcome<string, unknown> =>
        step(driven as NodeKind<string, unknown, Record<string, unknown>>, state, { kind: k, payload }, ctx) as Outcome<string, unknown>;
    }
    : () => derivedStep;
  const stored = kind.source === "events" && kind.stored
    ? { record: kind.stored.record, parts: kind.stored.parts ?? null, names_events: kind.stored.intents !== undefined }
    : null;
  const derive = kind.source === "edges"
    ? (depends: (edge: EdgeKind) => readonly Effective[], on: Instant): NodeState<string, unknown> => {
      const out = kind.derive(depends, on);
      return { s: out.s as string, data: out.data as unknown, causes: [] };
    }
    : null;
  const initial: NodeState<string, unknown> | null = kind.source === "events"
    ? { s: kind.initial.s as string, data: kind.initial.data as unknown, causes: [] }
    : null;
  const replayRaw = kind.source === "events"
    ? (events: readonly Occurrence[], on: Instant, from?: NodeState<string, unknown>): Replayed<string, unknown> =>
      replay(
        kind as NodeKind<string, unknown, Record<string, unknown>>, events, on,
        from as NodeState<string, unknown> | undefined,
      )
    : null;
  return {
    id: kind.id, source: kind.source, machine: shaOf(table), stageOf, stepRaw, stepByGuards, table, initial, replayRaw,
    after: kind.source === "edges" ? kind.after : [], reads: kind.source === "edges" ? kind.reads : [], derive, stored,
  };
}

const REGISTRY = new Map<KindId, RegisteredKind>();
/** `describe`, and the kind in the one registry every reader shares. Registering an id twice is a mistake. */
export function register<S extends string, D, M extends Record<string, unknown>>(kind: NodeKind<S, D, M> | DerivedKind<S, D>): RegisteredKind {
  if (REGISTRY.has(kind.id)) throw new Error(`the kind ${kind.id} is registered already`);
  const out = describe(kind);
  REGISTRY.set(out.id, out);
  return out;
}
/** Every registered kind. Layer B registers them, one file per kind; none is registered yet. */
export const kinds = (): ReadonlyMap<KindId, RegisteredKind> => new Map(REGISTRY);

const STAGES: readonly Stage[] = ["absent", "proposed", "open", "done", "gone"];

/**
 * Every rule the tables are held to, as one list of sentences, empty when they all hold. A table that breaks one of
 * these is a bug in the kind, not in a venture, so a check on it belongs in the test suite and in the generator.
 *
 * Not built: a timer whose event has no row in the state that names it. A timer's due instant comes from the node's
 * data, so which state names it is not in the table; this checks only that every timer event has a row somewhere.
 */
export function kindProblems(all: ReadonlyMap<KindId, RegisteredKind>): readonly string[] {
  const out: string[] = [];
  for (const [id, k] of all) {
    if (k.id !== id) out.push(`${id}: the registry holds it under another id, ${k.id}`);
    const { states, events, moves } = k.table;
    if (!states.length) out.push(`${id}: a kind has at least one state`);
    const names = new Set(states.map((s) => s.s));
    const absorbing = new Set(states.filter((s) => s.absorbing).map((s) => s.s));
    const kinds_ = new Map(events.map((e) => [e.kind, e]));
    for (const s of states) if (!STAGES.includes(s.stage)) out.push(`${id}: the state ${s.s} has no stage, it has ${JSON.stringify(s.stage)}`);
    for (const m of moves) {
      if (!names.has(m.from)) out.push(`${id}: the row ${m.from} on ${m.on} comes from a state the kind lacks`);
      if (m.to !== "same" && !names.has(m.to)) out.push(`${id}: the row ${m.from} on ${m.on} goes to a state the kind lacks, ${m.to}`);
      if (!kinds_.has(m.on)) out.push(`${id}: the row ${m.from} on ${m.on} names an event the kind lacks`);
      if (absorbing.has(m.from)) out.push(`${id}: the row ${m.from} on ${m.on} leaves ${m.from}, which is absorbing: nothing leaves an absorbing state`);
      if (m.to !== "same" && absorbing.has(m.to) && kinds_.get(m.on)?.overridable) out.push(`${id}: ${m.on} is overridable and reaches the absorbing state ${m.to}: a person never overrides a guard on a one-way move`);
      for (const g of m.when) if (!k.table.guards.includes(g)) out.push(`${id}: the row ${m.from} on ${m.on} names a guard the kind does not define, ${g}`);
    }
    for (const e of events) {
      if (!moves.some((m) => m.on === e.kind)) out.push(`${id}: the event ${e.kind} has no row: a dead event`);
      if (e.by.who !== "anyone" && e.agent === "refuse" && e.refuse_rule === null) out.push(`${id}: ${e.kind} refuses and names no refuse rule: every refusal says which of the four reasons applies`);
      if (e.agent === "hold" && e.refuse_rule !== null) out.push(`${id}: ${e.kind} holds and names a refuse rule, ${e.refuse_rule}`);
      if (e.by.who === "anyone" && e.refuse_rule !== null) out.push(`${id}: ${e.kind} is anyone's and names a refuse rule, ${e.refuse_rule}`);
    }
    for (const g of k.table.guards) if (!moves.some((m) => m.when.includes(g))) out.push(`${id}: the guard ${g} is named by no row: a dead guard`);
    // Injectivity, over the acts a record write can carry alone. A timer and a reaction never arrive in a write, so
    // they cannot make a diff ambiguous, which is why a worker's `end` against its `expire` is sound.
    if (k.stored && !k.stored.names_events) {
      const pairs = new Map<string, string[]>();
      for (const m of moves) {
        if (kinds_.get(m.on)?.class !== "act") continue;
        const key = `${m.from} -> ${m.to}`;
        const at = pairs.get(key) ?? [];
        if (!at.includes(m.on)) at.push(m.on);
        pairs.set(key, at);
      }
      for (const [pair, acts] of pairs) if (acts.length > 1) out.push(`${id}: ${acts.join(" and ")} both carry ${pair} and the kind names no events for a write: give its stored.intents the command's name`);
    }
    for (const a of k.after) if (!all.has(a)) out.push(`${id}: it runs after ${a}, which is not registered`);
  }
  for (const id of derivedCycles(all)) out.push(`${id}: the derived kinds run in a cycle, so the derived pass would loop`);
  return out;
}

/** The derived kinds that sit on a cycle of `after`. Empty when the derived pass is one walk. */
function derivedCycles(all: ReadonlyMap<KindId, RegisteredKind>): readonly KindId[] {
  const out: KindId[] = [];
  const done = new Set<KindId>();
  const open = new Set<KindId>();
  const walk = (id: KindId): void => {
    if (done.has(id)) return;
    if (open.has(id)) { if (!out.includes(id)) out.push(id); return; }
    open.add(id);
    for (const a of all.get(id)?.after ?? []) if (all.has(a)) walk(a);
    open.delete(id);
    done.add(id);
  };
  for (const [id, k] of all) if (k.source === "edges") walk(id);
  return out;
}
