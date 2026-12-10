// The one authority point (EE-300, the venture graph, row 7). A write that touches a node kind is admitted
// here and nowhere else: the table has a row, the guards hold, and the actor may fire the event. One refusal
// refuses the write. One hold holds the whole write. Pure: no I/O, no clock, no model.
//
//   admit(input, kinds)     pass, hold or refuse
//   authorityTable(kinds)   the rows naive authority prints
//   admitWrite(record, …)   the router's entry: who is acting, then admitRecord
//
// The four refuse rules are door-elsewhere, person-originates, grants-reach and wrong-party. A kind names one
// on every event it refuses. The role's retire and drop are the shipped person-originates rows. The document
// rung's publish declares it too (engine/kinds/document.ts), but this door does not admit an artifact write
// yet, and the goal, the bet and the pre-registration are not built.
//
// Field rules and the worker's own-name rule are judged here too. They are not events of the table yet:
// stored.intents, which would decode a write into events, is a later row and is not built. The kind says which
// fields, and this door decides who may change them. Replay does not call this: a logged event was admitted
// when it was written, so step is asked with admitted set.

import { currentSigned } from "../../core/identity.ts";
import type { Actor, Authority, EdgeKind, Effective, Instant, KindId, NodeId, NodeState, RefuseRule, RegisteredKind, StepCtx } from "./machine.ts";
import { parseNodeId } from "./machine.ts";
import type { Effect } from "effect";
import type { IoError, ParseError } from "../../core/effect/errors.ts";

export type { Actor, Authority, Instant };

/** One event a write asks to fire, on one node. */
export interface Intent {
  readonly node: NodeId;
  readonly kind: string;
  readonly payload: unknown;
}
/**
 * A field the kind's `fields` says only a person may change. The door decides. `why` is the sentence a refusal
 * returns, already filled, because the kind knows the record and the door knows the actor.
 */
export interface FieldCheck {
  readonly agent: "hold" | "refuse";
  readonly refuse_rule: RefuseRule | null;
  readonly why: string;
}
/**
 * An agent may do this only when its id is `value`. A person may either way. `{actor}` in `why` is the acting
 * id, or "the acting agent" when the call names nobody.
 */
export interface AgentSelf {
  readonly value: string;
  readonly why: string;
}
/** What the door is asked. `unverified_counts` is on, as today: a person the call names may fire a person's event. */
export interface AdmitInput {
  readonly intents: readonly Intent[];
  readonly states: ReadonlyMap<NodeId, NodeState<string, unknown>>;
  readonly fields?: readonly FieldCheck[];
  readonly agentSelf?: AgentSelf | null;
  readonly depends?: (node: NodeId, edge: EdgeKind) => readonly Effective[];
  readonly actor: Actor;
  readonly at: Instant;
  readonly override: string | null;
  /** When false, a person the call has not verified may not fire a person's event. The setting that turns it off is not built. */
  readonly unverified_counts: boolean;
}
/** One row of the table `naive authority` prints. Derived from the kinds, so a second copy cannot drift. */
export interface AuthorityRow {
  readonly kind: KindId;
  readonly event: string;
  readonly by: Authority;
  readonly agent: "hold" | "refuse";
  readonly refuse_rule: RefuseRule | null;
  readonly overridable: boolean;
  readonly why: string;
}
export type Admission =
  | { readonly then: "pass"; readonly events: readonly Intent[] }
  | { readonly then: "hold"; readonly events: readonly Intent[]; readonly rule: string; readonly why: string }
  | { readonly then: "refuse"; readonly rule: string; readonly why: string; readonly run: string | null };

const EMPTY: NodeState<string, unknown> = { s: "", data: {}, causes: [] };

/** The person-only rows of every kind, in kind order then the kind's own event order. */
export function authorityTable(all: ReadonlyMap<KindId, RegisteredKind>): readonly AuthorityRow[] {
  const rows: AuthorityRow[] = [];
  for (const k of [...all.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0))) {
    for (const e of k.table.events) {
      rows.push({ kind: k.id, event: e.kind, by: e.by, agent: e.agent, refuse_rule: e.refuse_rule, overridable: e.overridable, why: e.why });
    }
  }
  return rows;
}

/** An actor as the worker's commands and the tests name one: a person, or an agent. A blank id is nobody. */
export function actorOf(principal: "person" | "agent", id: string | null): Actor {
  if (principal === "person") {
    // Verified only when the running call was signed by a key this person holds (docs/design/SIGNED_IDENTITY_2026-12-08.md).
    const named = id?.trim() || "a person", signed = currentSigned();
    return { kind: "person", id: named, verified: !!signed && signed.act.holder.kind === "person" && signed.act.holder.id === named };
  }
  return { kind: "agent", id: id?.trim() || "", session: null };
}

/**
 * The actor a router call is. An agent wearing a person's name stays an agent. The comparison lives here, so a
 * write path does not decide who may act by reading the actor itself.
 */
export function actorFromCall(actor: string, acting: boolean, id: string | null): Actor {
  return actorOf(actor === "person" && !acting ? "person" : "agent", id);
}

/** A person the call counts. Unverified counts unless the input says not to. */
function countsAsPerson(actor: Actor, unverifiedCounts: boolean): boolean {
  return actor.kind === "person" && (actor.verified || unverifiedCounts);
}

/** `{name}` in a sentence, filled from the payload's own string fields. A missing name stays as written. */
function fill(why: string, payload: unknown): string {
  if (payload === null || typeof payload !== "object") return why;
  const rec = payload as Record<string, unknown>;
  return why.replace(/\{([a-z_]+)\}/g, (token, name: string) => (typeof rec[name] === "string" ? rec[name] : token));
}

const refused = (rule: string, why: string): Admission => ({ then: "refuse", rule, why, run: null });

/**
 * Admits every intent, then the field checks, then the own-name check. The first refusal or hold is the
 * write's. A field check comes before the events because that is the order the worker's record was already
 * held to: a field only a person may move is refused before the status is.
 */
export function admit(input: AdmitInput, all: ReadonlyMap<KindId, RegisteredKind>): Admission {
  const lookup: NonNullable<AdmitInput["depends"]> = input.depends ?? (() => []);
  const events: Intent[] = [];
  for (const field of input.fields ?? []) {
    if (countsAsPerson(input.actor, input.unverified_counts)) continue;
    if (field.agent === "hold") return { then: "hold", events, rule: field.refuse_rule ?? "hold", why: field.why };
    return refused(field.refuse_rule ?? "authority", field.why);
  }
  for (const intent of input.intents) {
    const parsed = parseNodeId(intent.node);
    const kind = parsed ? all.get(parsed.kind) : undefined;
    if (!parsed || !kind) return refused("no-event", `${intent.node} is not a node this door knows`);
    const ctx: StepCtx = {
      actor: input.actor, at: input.at, override: input.override, party: () => false, admitted: false,
      depends: (edge) => lookup(intent.node, edge),
    };
    const out = kind.stepRaw(input.states.get(intent.node) ?? EMPTY, intent.kind, intent.payload, ctx);
    const why = fill(out.refused?.why ?? kind.table.events.find((e) => e.kind === intent.kind)?.why ?? "", intent.payload);
    if (out.held) return { then: "hold", events: [...events, intent], rule: "hold", why };
    if (out.refused) return refused(out.refused.refuse_rule ?? out.refused.rule, why);
    events.push(intent);
  }
  const self = input.agentSelf;
  if (self && input.actor.kind === "agent" && input.actor.id !== self.value) {
    const id = input.actor.id || "the acting agent";
    return refused("wrong-party", self.why.replaceAll("{actor}", id));
  }
  return { then: "pass", events };
}

/**
 * What a decoder measures a write against, read by the caller so this door does no I/O. `dir` names the business
 * folder the write lands in and `delegation` is that business's governance/delegation.json as the caller read it,
 * null when it keeps none. A decoder that needs neither ignores them, and a caller that has neither passes null.
 * The door never looks inside `delegation`, so it stays unknown here and the decoder that owns the rule reads it.
 * `facts` is what the record type's registered reader returned (`registerReader`), null when it has none: the door
 * never looks inside it either.
 */
export interface Where {
  readonly dir: string | null;
  readonly delegation: unknown;
  readonly facts?: unknown;
}

/**
 * What a decoder needs read from the business before it can measure a write, as an Effect program over VentureFs
 * that the write path runs before it asks the door (EE-125). A kind registers its own, beside its decoder, so the
 * write path reads what the rule needs without knowing the rule, and the door itself still does no I/O. A reader
 * that fails refuses the write: nothing unreadable is read as nothing.
 */
export type RecordReader = (dir: string, before: unknown, after: unknown) => Effect.Effect<unknown, IoError | ParseError, "naive/VentureFs">;
const READERS = new Map<string, RecordReader>();

/** Registers the reader for one record type. Registering twice replaces. */
export function registerReader(record: string, read: RecordReader): void {
  READERS.set(record, read);
}

/** The reader one record type registered, or undefined when it needs nothing read. */
export function readerFor(record: string): RecordReader | undefined {
  return READERS.get(record);
}
/**
 * How one record type becomes the intents the door admits. A kind registers its own. `where` is what the caller
 * read for a decoder whose rule is measured against that business's own records.
 */
export type RecordDecoder = (before: unknown, after: unknown, actor: Actor, where: Where) => Admission;
const DECODERS = new Map<string, RecordDecoder>();

/** Registers the decoder for one record type. The kind's module does this when it loads. Registering twice replaces. */
export function registerDecoder(record: string, decode: RecordDecoder): void {
  DECODERS.set(record, decode);
}

/** The record types a generated kind admits, as against a kind written by hand, which the router names itself. */
const BLOCK_DOORS = new Set<string>();

/**
 * Registers the decoder for one record type whose schema carries a transitions block (EE-305). It is a decoder
 * like any other; the set is what lets the router ask whether a record type has a door at all without naming a
 * kind, since the kinds are layer B and the router is layer A.
 */
export function registerBlockDecoder(record: string, decode: RecordDecoder): void {
  registerDecoder(record, decode);
  BLOCK_DOORS.add(record);
}

/** Whether a record type's door comes from its schema's transitions block. */
export function blockDoor(record: string): boolean {
  return BLOCK_DOORS.has(record);
}

/**
 * Admits one record write, or null when no kind has registered that record type. The router treats null on a
 * record it asked about as a refusal, so a kind that failed to load never becomes a pass.
 */
export function admitRecord(record: string, before: unknown, after: unknown, actor: Actor, where: Where = { dir: null, delegation: null }): Admission | null {
  return DECODERS.get(record)?.(before, after, actor, where) ?? null;
}

/**
 * The router's entry. The write path still reads the stored file, because a worker and a target are read
 * differently and the target names the version it read. This call is the judgment: who is acting, then `admitRecord`.
 * `dir` is the business folder the write lands in and `delegation` is that business's delegation as the write path
 * read it, which a decoder measures its rule against, as the permission configuration's ceiling is.
 */
export function admitWrite(record: string, before: unknown, after: unknown, call: { readonly actor: string; readonly acting: boolean; readonly id: string | null; readonly dir?: string | null; readonly delegation?: unknown; readonly facts?: unknown }): Admission | null {
  return admitRecord(record, before, after, actorFromCall(call.actor, call.acting, call.id), { dir: call.dir ?? null, delegation: call.delegation ?? null, facts: call.facts ?? null });
}
