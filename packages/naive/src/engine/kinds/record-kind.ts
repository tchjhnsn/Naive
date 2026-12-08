// A record schema's transitions block as a node kind (EE-300, EE-305), layer B. Most record types are not kinds:
// a status is an enum, any write sets it to any word, and nothing says who may do it. A schema that carries a
// `transitions` block says instead which states its status has, which events move it and who may fire each, and
// this file turns one block into a `NodeKind` the one machine in platform/graph/machine.ts interprets. There is no
// second machine: a generated kind is the same table, the same `step`, the same door and the same Lean theorems.
//
//   resolve(block, catalog, record, schema)   a block with its shared lifecycle merged in
//   blockProblems(resolved, statuses)         what is wrong with it, before it ever reaches the machine
//   kindFrom(resolved)                        the NodeKind
//   recordAdmission(resolved, before, after, actor)   what the door says about one write
//
// The shape of a block is `$defs.block` of packages/naive/src/records/lifecycle-catalog.schema.json and the shared
// lifecycles it extends are packages/naive/src/records/lifecycles.json. The generator that reads every schema and
// writes the resolved blocks is scripts/record-kinds.ts; this file does no I/O, so it holds no catalog of its own.
//
// Two rules of the decoder are worth saying out loud. A record written for the first time may claim a state several
// hops from `absent`, because a business writes down a bug that is already fixed; each hop is admitted on its own,
// so an agent cannot reach a person's state that way. A record that already exists moves exactly one hop, which is
// what keeps a met goal from reaching dropped through active in one write.
//
// Not built: guards, because a guard is a condition code reads and cannot be data; a block that needs one gets a
// hand-written guard beside its generated table, and adding a `when` key to the shape is purely additive. The
// kinds have no `timers`, no `reduce` and no `raises` either, so nothing a block declares raises a cause yet.

import type {
  Actor, EventSpec, FieldPath, Instant, KindId, NodeId, NodeKind, NodeState, Parsed, RefuseRule,
  RegisteredKind, Stage,
} from "../../platform/graph/machine.ts";
import { describe, nodeId } from "../../platform/graph/machine.ts";
import type { Admission, Intent as DoorIntent } from "../../platform/graph/admit.ts";
import { admit } from "../../platform/graph/admit.ts";
import { fieldPathText, parseFieldPath, valueAt, type PathStep } from "../../core/field-path.ts";
import type {
  LifecycleCatalog, LifecycleCatalogBlock, LifecycleCatalogEvent, LifecycleCatalogLifecycle, LifecycleCatalogMove,
  LifecycleCatalogState,
} from "../../records/types/records.d.ts";

export type Block = LifecycleCatalogBlock;
export type Lifecycle = LifecycleCatalogLifecycle;
export type Catalog = LifecycleCatalog;
export type BlockState = LifecycleCatalogState;
export type BlockEvent = LifecycleCatalogEvent;
export type BlockMove = LifecycleCatalogMove;

/** The state every kind starts in, before the record is written. A block never declares it. */
export const ABSENT = "absent";
/** A row's `to` that keeps the status. A block never names a state this. */
export const SAME = "same";

/**
 * One block with its lifecycle merged in and its kind id settled: what the generator writes down and what a kind is
 * built from at import, so nothing reads a schema to build a table.
 */
export interface ResolvedBlock {
  /** The node kind's id. */
  readonly kind: string;
  /** The record type whose schema carries the block. */
  readonly record: string;
  /** The schema file the block came from, which is half the coverage key. */
  readonly schema: string;
  /** The status field, as the block wrote it: `status`, or `agenda[].status` for a part. */
  readonly field: string;
  /** For a part: the field path of the list its items sit in. Null for a record's own status. */
  readonly list: string | null;
  /** The field of the item, or of the record, that holds the status. */
  readonly at: string;
  /** For a part: the field of each item that is its id. */
  readonly part_id: string | null;
  readonly says: string | null;
  /** The state a record claims when the field is absent, or null when a missing status is refused. */
  readonly fallback: string | null;
  readonly states: Readonly<Record<string, BlockState>>;
  readonly events: Readonly<Record<string, BlockEvent>>;
  readonly moves: readonly BlockMove[];
}

const froms = (m: BlockMove): readonly string[] => (Array.isArray(m.from) ? m.from : [m.from]);
const isObj = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === "object" && !Array.isArray(x);

/** The field path split into the list a part sits in and the field inside it. Null when the path is not one. */
export function splitField(field: string): { readonly list: string | null; readonly at: string } | null {
  const steps = parseFieldPath(field);
  if (!steps) return null;
  const each = steps.findIndex((s) => s.k === "each");
  if (steps.some((s) => s.k === "item")) return null;
  if (each === -1) {
    const last = steps[steps.length - 1];
    return last && last.k === "field" && steps.length === 1 ? { list: null, at: last.name } : null;
  }
  if (steps.filter((s) => s.k === "each").length > 1) return null;
  const after = steps.slice(each + 1);
  if (after.length !== 1 || after[0]?.k !== "field") return null;
  const before: readonly PathStep[] = steps.slice(0, each);
  if (!before.length || before.some((s) => s.k !== "field")) return null;
  return { list: fieldPathText(before), at: after[0].name };
}

const renamed = (name: string, map: Readonly<Record<string, string>> | undefined): string => map?.[name] ?? name;

/**
 * One block with its shared lifecycle merged under it. The lifecycle is renamed first, then what the block drops
 * goes with every row that names it, then the block's own states and events replace the lifecycle's of that name.
 * Rows merge per event: a block that gives any row for an event replaces every row the lifecycle gave for that
 * event, and gives none otherwise, so a record tightens or widens one event without restating the rest.
 */
export function resolve(
  block: Block, catalog: Catalog, record: string, schema: string,
): { readonly block: ResolvedBlock } | { readonly error: string } {
  const split = splitField(block.field);
  if (!split) return { error: `${record}: ${JSON.stringify(block.field)} is not a status field path: status, or agenda[].status for a part` };
  const base: Lifecycle | null = block.extends ? catalog.lifecycles[block.extends] ?? null : null;
  if (block.extends && !base) return { error: `${record}: no shared lifecycle ${block.extends}: one of ${Object.keys(catalog.lifecycles).join(", ")}` };
  const dropStates = new Set(block.drop?.states ?? []);
  const dropEvents = new Set(block.drop?.events ?? []);
  const states: Record<string, BlockState> = {};
  const events: Record<string, BlockEvent> = {};
  let moves: BlockMove[] = [];
  if (base) {
    for (const [name, s] of Object.entries(base.states)) if (!dropStates.has(name)) states[renamed(name, block.rename?.states)] = s;
    for (const [name, e] of Object.entries(base.events)) if (!dropEvents.has(name)) events[renamed(name, block.rename?.events)] = e;
    for (const m of base.moves) {
      if (dropEvents.has(m.on)) continue;
      const from = froms(m).filter((f) => f === ABSENT || !dropStates.has(f));
      if (!from.length || (m.to !== SAME && dropStates.has(m.to))) continue;
      moves.push({
        from: from.length === 1 ? renamed(from[0]!, block.rename?.states) : from.map((f) => (f === ABSENT ? f : renamed(f, block.rename?.states))),
        on: renamed(m.on, block.rename?.events),
        to: m.to === SAME ? SAME : renamed(m.to, block.rename?.states),
      });
    }
  }
  for (const [name, s] of Object.entries(block.states ?? {})) states[name] = s;
  for (const [name, e] of Object.entries(block.events ?? {})) events[name] = e;
  const own = block.moves ?? [];
  const replaces = new Set(own.map((m) => m.on));
  moves = [...moves.filter((m) => !replaces.has(m.on)), ...own];
  return {
    block: {
      kind: block.kind ?? (split.list === null ? record : `${record}-${split.list.replace(/\./g, "-")}`),
      record, schema, field: block.field, list: split.list, at: split.at,
      part_id: split.list === null ? null : block.part_id ?? "id",
      says: block.says ?? null,
      fallback: block.default ?? null,
      states, events, moves,
    },
  };
}

/**
 * What is wrong with a resolved block, as sentences, empty when it is sound. These are the rules the machine cannot
 * state: the ones about the record behind the table. `kindProblems` holds the table itself, and the generator runs
 * both. `statuses` is the status field's enum in the schema, or null when the schema declares none.
 */
export function blockProblems(b: ResolvedBlock, statuses: readonly string[] | null): readonly string[] {
  const out: string[] = [];
  const where = `${b.record}#${b.field}`;
  const names = Object.keys(b.states);
  if (!names.length) out.push(`${where}: a block has at least one state`);
  if (!Object.keys(b.events).length) out.push(`${where}: a block has at least one event`);
  if (!b.moves.length) out.push(`${where}: a block has at least one row`);
  if (names.includes(ABSENT)) out.push(`${where}: absent is the state a record not yet written is in, so a block never declares it`);
  if (names.includes(SAME)) out.push(`${where}: same is what a row that keeps the status says, so it is never a state name`);
  if (!/^[a-z][a-z0-9-]*$/.test(b.kind)) out.push(`${where}: ${b.kind} is not a kind id: lower case letters, digits and hyphens`);
  if (b.fallback !== null && !names.includes(b.fallback)) out.push(`${where}: the default ${b.fallback} is not one of its states`);
  if (statuses) {
    for (const s of names) if (!statuses.includes(s)) out.push(`${where}: the state ${s} is not one of the field's enum words: ${statuses.join(", ")}`);
    for (const s of statuses) if (!names.includes(s)) out.push(`${where}: the enum word ${s} is no state of the block, so a record could hold a status the table cannot read`);
  }
  if (!b.moves.some((m) => froms(m).includes(ABSENT))) out.push(`${where}: no row comes from absent, so the record could never be written for the first time`);
  for (const m of b.moves) for (const f of froms(m)) {
    if (f !== ABSENT && !names.includes(f)) out.push(`${where}: the row ${f} on ${m.on} comes from a state the block lacks`);
  }
  return out;
}

/** The coverage key one block answers for, as checks/check-graph-coverage.ts writes it. */
export const coverageKey = (b: ResolvedBlock): string => `schema:${b.schema}#${b.field}`;

interface BlockData { readonly id: string }
type BlockPayload = Record<string, unknown>;
type BlockEvents = Record<string, BlockPayload>;
/** A node kind a transitions block built. Every generated kind has this one shape. */
export type RecordNodeKind = NodeKind<string, BlockData, BlockEvents>;

const asIs = (raw: unknown): Parsed<BlockPayload> => ({ ok: true, value: (isObj(raw) ? raw : {}) as BlockPayload });

const eventSpec = (e: BlockEvent): EventSpec<BlockPayload> => ({
  class: e.class ?? "act",
  by: typeof e.by === "string" ? { who: e.by } : "system" in e.by ? { who: "system", id: e.by.system } : { who: "party", field: e.by.party as FieldPath },
  agent: e.agent ?? "hold",
  refuse_rule: (e.agent ?? "hold") === "refuse" && e.by !== "anyone" ? e.refuse_rule as RefuseRule ?? null : null,
  why: e.why,
  ...(e.overridable ? { overridable: true as const } : {}),
  parse: asIs,
});

/** The status a record's or an item's bytes claim, or null when they claim none the block knows. */
export function statusIn(b: ResolvedBlock, body: unknown): string | null {
  if (!isObj(body)) return null;
  const raw = body[b.at];
  if (raw === undefined || raw === null) return b.fallback;
  return typeof raw === "string" && raw in b.states ? raw : null;
}

/** One resolved block as a node kind on the one machine. Pure. */
export function kindFrom(b: ResolvedBlock): RecordNodeKind {
  const states: Record<string, { stage: Stage; absorbing?: true }> = { [ABSENT]: { stage: "absent" } };
  for (const [name, s] of Object.entries(b.states)) states[name] = s.absorbing ? { stage: s.stage, absorbing: true } : { stage: s.stage };
  const events: Record<string, EventSpec<BlockPayload>> = {};
  for (const [name, e] of Object.entries(b.events)) events[name] = eventSpec(e);
  return {
    id: b.kind as KindId,
    source: "events",
    states,
    initial: { s: ABSENT, data: { id: "" } },
    events,
    moves: b.moves.map((m) => ({ from: Array.isArray(m.from) ? [...m.from] : m.from, on: m.on, to: m.to })),
    stored: {
      record: b.record,
      ...(b.list === null ? {} : { parts: b.list as FieldPath }),
      read: (body: unknown): { s: string; data: BlockData } | null => {
        const s = statusIn(b, body);
        if (s === null) return null;
        const id = isObj(body) ? body[b.part_id ?? "id"] : null;
        return { s, data: { id: typeof id === "string" ? id : "" } };
      },
      write: (state: NodeState<string, BlockData>): Readonly<Record<string, unknown>> => ({ [b.at]: state.s }),
    },
  };
}

/** The events that take a node from one state to another, shortest first, or null when the table has no way. */
export function pathBetween(b: ResolvedBlock, from: string, to: string): readonly string[] | null {
  if (from === to) return [];
  const seen = new Set([from]);
  const queue: { readonly at: string; readonly hops: readonly string[] }[] = [{ at: from, hops: [] }];
  while (queue.length) {
    const here = queue.shift()!;
    for (const m of b.moves) {
      if (!froms(m).includes(here.at)) continue;
      const next = m.to === SAME ? here.at : m.to;
      if (seen.has(next)) continue;
      const hops = [...here.hops, m.on];
      if (next === to) return hops;
      seen.add(next);
      queue.push({ at: next, hops });
    }
  }
  return null;
}

/** The states one row carries a node to from where it is, in the table's own order, each named once. Pure. */
export function targetsFrom(b: ResolvedBlock, from: string): readonly string[] {
  const out: string[] = [];
  for (const m of b.moves) {
    if (!froms(m).includes(from)) continue;
    const to = m.to === SAME ? from : m.to;
    if (to !== from && !out.includes(to)) out.push(to);
  }
  return out;
}

/** The one event a row carries from one state to the next, or null when no row does. */
export function eventBetween(b: ResolvedBlock, from: string, to: string): string | null {
  const hit = b.moves.find((m) => froms(m).includes(from) && (m.to === SAME ? from : m.to) === to);
  return hit ? hit.on : null;
}

/** No guard of a generated kind reads the clock, because a generated kind has no guard. */
const NO_CLOCK = "" as Instant;
const refuse = (rule: string, why: string): Admission => ({ then: "refuse", rule, why, run: null });

/** The record's own string fields, which fill `{name}` in a refusal, with `id` the node's key. */
function payloadOf(body: unknown, key: string): BlockPayload {
  const out: Record<string, unknown> = {};
  if (isObj(body)) for (const [k, v] of Object.entries(body)) if (typeof v === "string") out[k] = v;
  out["id"] = key || "it";
  return out;
}

/** One node's hops admitted in turn, so a two-hop create is judged hop by hop and the first refusal is the write's. */
function admitHops(
  b: ResolvedBlock, kinds: ReadonlyMap<KindId, RegisteredKind>, node: NodeId,
  from: string, hops: readonly string[], payload: BlockPayload, actor: Actor,
): Admission {
  let at = from;
  const got: DoorIntent[] = [];
  for (const hop of hops) {
    const out = admit({
      intents: [{ node, kind: hop, payload }],
      states: new Map([[node, { s: at, data: {}, causes: [] }]]),
      actor, at: NO_CLOCK, override: null, unverified_counts: true,
    }, kinds);
    if (out.then !== "pass") return out;
    got.push({ kind: hop, node, payload });
    const row = b.moves.find((m) => froms(m).includes(at) && m.on === hop);
    at = !row || row.to === SAME ? at : row.to;
  }
  return { then: "pass", events: got };
}

/**
 * What the door says about one write of a record whose schema carries this block. The status moves only along the
 * table: a write that keeps it passes, a move the table has no row for is refused for a person too, and a move only
 * a person may make is held or refused for an agent as the event says. `before` is the record as it stands, null
 * when the file is not there yet.
 */
export function recordAdmission(b: ResolvedBlock, kind: RegisteredKind, before: unknown, after: unknown, actor: Actor): Admission {
  const kinds = new Map([[kind.id, kind]]);
  const key = (isObj(after) && typeof after["id"] === "string" && after["id"]) || (isObj(before) && typeof before["id"] === "string" && before["id"]) || b.record;
  if (b.list !== null) return admitParts(b, kind, kinds, before, after, actor, key);
  const from = before === null || before === undefined ? ABSENT : statusIn(b, before);
  const to = statusIn(b, after);
  if (from === null) return refuse("no-row", `${key} holds a ${b.at} the ${b.record} kind does not know, so the write is refused: fix the file first`);
  if (to === null) return refuse("no-row", `a ${b.record}'s ${b.at} is one of ${Object.keys(b.states).join(", ")}`);
  if (from === to) return { then: "pass", events: [] };
  const hops = from === ABSENT ? pathBetween(b, from, to) : (eventBetween(b, from, to) ? [eventBetween(b, from, to)!] : null);
  if (!hops) return refuse("no-row", `${key} is ${from}: a ${b.record} does not go from ${from} to ${to}`);
  return admitHops(b, kinds, nodeId(kind.id, key), from, hops, payloadOf(after, key), actor);
}

/** Each item of the list is its own node, so one write may move several and the first refusal is the write's. */
function admitParts(
  b: ResolvedBlock, kind: RegisteredKind, kinds: ReadonlyMap<KindId, RegisteredKind>,
  before: unknown, after: unknown, actor: Actor, key: string,
): Admission {
  const idOf = b.part_id ?? "id";
  const items = (body: unknown): readonly Record<string, unknown>[] => {
    const list = valueAt(body, b.list as string);
    return Array.isArray(list) ? list.filter(isObj) : [];
  };
  const was = new Map(items(before).map((i) => [typeof i[idOf] === "string" ? i[idOf] as string : "", i]));
  const out: DoorIntent[] = [];
  for (const item of items(after)) {
    const part = typeof item[idOf] === "string" ? item[idOf] as string : "";
    if (!part) return refuse("no-row", `an item of ${b.list} names no ${idOf}, so its ${b.at} cannot be judged`);
    const stored = was.get(part) ?? null;
    const from = stored === null ? ABSENT : statusIn(b, stored);
    const to = statusIn(b, item);
    if (from === null) return refuse("no-row", `${key} item ${part} holds a ${b.at} the ${b.kind} kind does not know, so the write is refused: fix the file first`);
    if (to === null) return refuse("no-row", `an item's ${b.at} is one of ${Object.keys(b.states).join(", ")}`);
    if (from === to) continue;
    const hops = from === ABSENT ? pathBetween(b, from, to) : (eventBetween(b, from, to) ? [eventBetween(b, from, to)!] : null);
    if (!hops) return refuse("no-row", `${key} item ${part} is ${from}: it does not go from ${from} to ${to}`);
    const node = nodeId(kind.id, key, part);
    const one = admitHops(b, kinds, node, from, hops, payloadOf(item, part), actor);
    if (one.then !== "pass") return one;
    out.push(...one.events);
  }
  return { then: "pass", events: out };
}

/** A resolved block described, which is what the door and the Lean generator read. */
export const describeBlock = (b: ResolvedBlock): RegisteredKind => describe(kindFrom(b));

/** What one record type's door answers about a write. */
export type RecordDoor = (before: unknown, after: unknown, actor: Actor) => Admission;

/**
 * One door per record type, running every block that record's schema carries (a meeting has two: its own status
 * and each agenda item's). A refusal by any block is the write's; else a hold by any block is; else it passes with
 * every block's events. Each kind is described once here, so the door hashes no table at a write. Pure.
 */
export function recordDoors(blocks: readonly ResolvedBlock[]): ReadonlyMap<string, RecordDoor> {
  const by = new Map<string, { readonly block: ResolvedBlock; readonly kind: RegisteredKind }[]>();
  for (const b of blocks) {
    const list = by.get(b.record) ?? [];
    list.push({ block: b, kind: describeBlock(b) });
    by.set(b.record, list);
  }
  const out = new Map<string, RecordDoor>();
  for (const [record, list] of by) {
    out.set(record, (before, after, actor) => {
      const events: DoorIntent[] = [];
      let held: Admission | null = null;
      for (const { block, kind } of list) {
        const one = recordAdmission(block, kind, before, after, actor);
        if (one.then === "refuse") return one;
        if (one.then === "hold") { held ??= one; }
        events.push(...one.events);
      }
      return held ? { ...held, events } : { then: "pass", events };
    });
  }
  return out;
}
