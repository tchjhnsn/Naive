// One replay over every node of a venture, and the checkpoint cache that must equal it (EE-300 section 10).
//
//   stateOf(dir, node, { on })     one node's own state: from its checkpoint when the keys hold, else replayed
//   ownViews(dir, { on })          every node the timeline names, replayed: the first stratum of a read
//   graphOf(dir, { on, edges })    the three strata as one map, propagation included
//   checkState(dir, { full })      every node where the cached read and a full replay differ. Empty is the rule
//
// Replay is a left fold, so the fold of a prefix is a checkpoint and a read from it folds the suffix alone
// (`replay_append` and `checkpoint_sound` in packages/naive/lean/Naive/Graph/Machine.lean, for every table).
// Three things besides the prefix can change the answer, and each is a key:
//
//   head      the chain head of the prefix. A line rewritten anywhere in it changes the hash of its journal's
//             last line, so a sync that rechains a suffix drops exactly the checkpoints it changed.
//   machine   the sha of the kind's table. A kind rebuilt answers differently from the same lines.
//   clock     a checkpoint is good from the clock it was folded at until the earliest timer the fold declined
//             to fire, `next_timer`. The read's own last firing is done by both paths, so it is not a key.
//
// docs/design/models/graph-propagation/Cache.tla checks that in TLC over every interleaving of writes, syncs,
// rebuilds and ticks, at every clock a read may name and not only the clock now: with all three keys a cached
// read is a full replay, and `NoHead.cfg`, `NoMachine.cfg` and `NoClock.cfg` each give the bug path that
// dropping one costs. Those three paths are regression tests in checkpoints-test.ts.
//
// Not built: the router does not move a touched node's checkpoint forward inside the append's lock, so the
// cache is filled by the reads that use it; there are no periodic checkpoints every 500 lines, so an as-of read
// before the newest checkpoint replays from the first line; effective state is not cached, only own state, so
// propagation runs on every read; and `stateOf` does not replay one node in a thousand from the first line to
// catch itself, which `checkState` does on demand instead.

import { Effect } from "effect";
import { ventureFile } from "../../core/venture-paths.ts";
import { VentureFs } from "../../core/effect/fs.ts";
import { readBlobEffect } from "../../core/blobs.ts";
import type { IoError, ParseError } from "../../core/effect/errors.ts";
import {
  parseNodeId, type Effective, type Instant, type KindId, type NodeId, type NodeState,
  type Occurrence, type RegisteredKind, type Sha,
} from "./machine.ts";
import { headOf, occurrenceOf, readTimeline, type Timeline, type TimelineEvent, type TimelineLine } from "./timeline.ts";
import { EDGE_RULES, graphStates, type Edge, type EdgeRule, type OwnView } from "./propagate.ts";

/** Where the cache sits: a derived file under `.naive/`, never routed, never synced, safe to delete. */
export const CHECKPOINTS = ".naive/graph/checkpoints.json";

/** The fold of a prefix of one node's events, with the three keys it is read under. */
export interface Checkpoint {
  readonly node: NodeId;
  readonly machine: Sha;
  /** How many of the node's logged events the fold covered. `last_seq` is where that sits on the timeline. */
  readonly upto: number;
  readonly last_seq: number | null;
  readonly head: Sha;
  readonly clock: Instant;
  /** The earliest timer the fold declined to fire. The checkpoint is good for every clock before it. */
  readonly next_timer: Instant | null;
  readonly state: NodeState<string, unknown>;
}

/** What a read of one node gives, and whether the cache answered it. */
export interface Read {
  readonly node: NodeId;
  readonly kind: KindId;
  readonly state: NodeState<string, unknown>;
  readonly next_timer: Instant | null;
  readonly anomalies: readonly { readonly at: Instant; readonly kind: string; readonly why: string }[];
  readonly from: "cache" | "replay" | "unknown-kind";
}

/** What every read of a venture's graph needs: when it is read, and the kinds it may run. */
export interface AsOf {
  readonly on: Instant;
  readonly kinds: ReadonlyMap<KindId, RegisteredKind>;
  /** The timeline, when the caller has read it already. One read serves every node. */
  readonly timeline?: Timeline;
  /** Whether a read may write the checkpoints it computed. False leaves the cache as it was. */
  readonly write?: boolean;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const byId = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
/** A blob is named by a SHA-256 in lowercase hex. A line whose `sha256` is anything else names no blob. */
const HEX = /^[0-9a-f]{64}$/;

/**
 * The timeline with the blobs its lines name. A line written before `events` is one observation whose payload
 * is the bytes it wrote, so the log is read once to learn which blobs that needs, those are read, and the log
 * is read again through them. `decodeProvenance` wants a reader it can call in the fold, so the blobs cannot be
 * read as it goes.
 */
export const timelineOf = Effect.fnUntraced(function* (
  dir: string,
): Effect.fn.Return<Timeline, IoError | ParseError, "naive/VentureFs"> {
  const first = yield* readTimeline(dir, () => null);
  const shas = [...new Set(first.lines
    .filter((l) => !Array.isArray(l.line.events) && typeof l.line.sha256 === "string" && HEX.test(l.line.sha256))
    .map((l) => l.line.sha256 as string))];
  const held = new Map<string, unknown>();
  for (const sha of shas) {
    const bytes = yield* readBlobEffect(dir, sha).pipe(Effect.catch(() => Effect.succeed(null)));
    if (bytes === null) continue;
    try { held.set(sha, JSON.parse(bytes.toString("utf8")) as unknown); } catch { /* not JSON: no payload */ }
  }
  return held.size === 0 ? first : yield* readTimeline(dir, (sha: Sha) => held.get(sha) ?? null);
});

/** One node's logged events in timeline order, and the lines they came from. */
export interface NodeLines { readonly events: readonly TimelineEvent[]; readonly lines: readonly TimelineLine[] }

/** Every node the timeline names, with its events in order. Pure over a timeline that was already read. */
export function nodesOf(timeline: Timeline): ReadonlyMap<NodeId, NodeLines> {
  const out = new Map<NodeId, { events: TimelineEvent[]; lines: TimelineLine[] }>();
  for (const line of timeline.lines) {
    for (const ev of line.events) {
      const held = out.get(ev.node) ?? { events: [], lines: [] };
      held.events.push(ev);
      if (held.lines[held.lines.length - 1] !== line) held.lines.push(line);
      out.set(ev.node, held);
    }
  }
  return new Map([...out].sort((a, b) => byId(a[0], b[0])));
}

/** Whether a checkpoint may answer a read: the three keys of the model, each on its own. */
export function valid(cp: Checkpoint, kind: RegisteredKind, prefix: readonly TimelineLine[], on: Instant): boolean {
  if (cp.machine !== kind.machine) return false;
  if (cp.head !== headOf(prefix)) return false;
  if (cp.clock > on) return false;
  return cp.next_timer === null || on < cp.next_timer;
}

const foldFrom = (
  kind: RegisteredKind, events: readonly Occurrence[], on: Instant, from: NodeState<string, unknown> | undefined,
): { state: NodeState<string, unknown>; next_timer: Instant | null; owed: Instant | null; anomalies: Read["anomalies"] } => {
  const out = (kind.replayRaw as NonNullable<RegisteredKind["replayRaw"]>)(events, on, from);
  return {
    state: out.state, next_timer: out.next_timer, owed: out.owed,
    anomalies: out.anomalies.map((a) => ({ at: a.at, kind: a.kind, why: a.refusal.why })),
  };
};

/** The lines of a node's first `n` events: what the checkpoint's head is taken over. */
const prefixLines = (node: NodeLines, n: number): readonly TimelineLine[] => {
  const kept = new Set(node.events.slice(0, n).map((e) => e.stamp));
  return node.lines.filter((l) => l.events.some((e) => kept.has(e.stamp)));
};

/** One node read from its checkpoint when the keys hold, else from the first line. */
export function readNode(
  node: NodeId, lines: NodeLines, kind: RegisteredKind, cp: Checkpoint | undefined, on: Instant,
): { readonly read: Read; readonly checkpoint: Checkpoint } {
  const seen = lines.events.filter((e) => e.stamp.at <= on);
  const usable = cp && cp.upto <= seen.length && valid(cp, kind, prefixLines(lines, cp.upto), on) ? cp : undefined;
  const from = usable ? seen.slice(usable.upto) : seen;
  const start = usable ? usable.state : undefined;
  const folded = foldFrom(kind, from.map(occurrenceOf), on, start);
  const last = seen[seen.length - 1];
  return {
    read: {
      node, kind: kind.id, state: folded.state, next_timer: folded.next_timer, anomalies: folded.anomalies,
      from: usable ? "cache" : "replay",
    },
    checkpoint: {
      node, machine: kind.machine, upto: seen.length, last_seq: last?.stamp.seq ?? null,
      head: headOf(prefixLines(lines, seen.length)), clock: on,
      // A checkpoint written from a cached read owes the earlier of what each half of the fold declined.
      next_timer: earliest(usable?.next_timer ?? null, folded.owed),
      state: folded.state,
    },
  };
}

const earliest = (a: Instant | null, b: Instant | null): Instant | null =>
  (a === null ? b : b === null ? a : a < b ? a : b);

const readCache = Effect.fnUntraced(function* (
  dir: string,
): Effect.fn.Return<Map<NodeId, Checkpoint>, never, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const path = ventureFile(dir, CHECKPOINTS);
  const out = new Map<NodeId, Checkpoint>();
  if (!(yield* fs.exists(path))) return out;
  const text = yield* fs.readText(path).pipe(Effect.catch(() => Effect.succeed("")));
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { return out; }
  if (!isRecord(parsed) || !Array.isArray(parsed.checkpoints)) return out;
  for (const cp of parsed.checkpoints) {
    if (isRecord(cp) && typeof cp.node === "string" && isRecord(cp.state)) out.set(cp.node as NodeId, cp as unknown as Checkpoint);
  }
  return out;
});

const writeCache = Effect.fnUntraced(function* (
  dir: string, cps: ReadonlyMap<NodeId, Checkpoint>,
): Effect.fn.Return<void, IoError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const body = { checkpoints: [...cps.values()].sort((a, b) => byId(a.node, b.node)) };
  yield* fs.writeText(ventureFile(dir, CHECKPOINTS), `${JSON.stringify(body, null, 2)}\n`);
});

/** Every node of the venture read at `on`, from the cache where it holds. The cache is filled unless told not to. */
export const readAll = Effect.fnUntraced(function* (
  dir: string, asOf: AsOf,
): Effect.fn.Return<ReadonlyMap<NodeId, Read>, IoError | ParseError, "naive/VentureFs"> {
  const timeline = asOf.timeline ?? (yield* timelineOf(dir));
  const cache = yield* readCache(dir);
  const out = new Map<NodeId, Read>();
  const next = new Map<NodeId, Checkpoint>(cache);
  for (const [node, lines] of nodesOf(timeline)) {
    const kindId = parseNodeId(node)?.kind;
    const kind = kindId ? asOf.kinds.get(kindId) : undefined;
    if (!kind || kind.replayRaw === null) {
      out.set(node, {
        node, kind: (kindId ?? "") as KindId, state: { s: "absent", data: null, causes: [] },
        next_timer: null, anomalies: [], from: "unknown-kind",
      });
      continue;
    }
    const got = readNode(node, lines, kind, cache.get(node), asOf.on);
    out.set(node, got.read);
    next.set(node, got.checkpoint);
  }
  if (asOf.write !== false) yield* writeCache(dir, next);
  return out;
});

/** One node's own state at `on`. A node the timeline does not name has no events and replays to its initial state. */
export const stateOf = Effect.fnUntraced(function* (
  dir: string, node: NodeId, asOf: AsOf,
): Effect.fn.Return<Read, IoError | ParseError, "naive/VentureFs"> {
  const all = yield* readAll(dir, asOf);
  const held = all.get(node);
  if (held) return held;
  const kindId = parseNodeId(node)?.kind;
  const kind = kindId ? asOf.kinds.get(kindId) : undefined;
  if (!kind || kind.replayRaw === null) {
    return {
      node, kind: (kindId ?? "") as KindId, state: { s: "absent", data: null, causes: [] },
      next_timer: null, anomalies: [], from: "unknown-kind",
    };
  }
  const folded = foldFrom(kind, [], asOf.on, undefined);
  return { node, kind: kind.id, state: folded.state, next_timer: folded.next_timer, anomalies: folded.anomalies, from: "replay" };
});

/** A read's own view, which propagation starts from. The version is the bytes the node's last line wrote. */
const ownViewOf = (read: Read, lines: NodeLines | undefined, kind: RegisteredKind): OwnView => {
  const last = lines?.events[lines.events.length - 1];
  return {
    id: read.node, own: read.state, stage: kind.stageOf(read.state.s), level: null,
    version: last?.stamp.version ?? null,
  };
};

/** What `graphOf` is given beyond a read: the edges of the graph, and the rules over them. */
export interface GraphAsOf extends AsOf {
  readonly edges: readonly Edge[];
  readonly rules?: Readonly<Record<string, EdgeRule>>;
}

/**
 * The three strata as one read: every node's own state by replay, the derived kinds in `after` order, then
 * causes and levels to their least fixpoint. Edges are handed in: reading them out of the records, the
 * workflows and the catalogs is the unit after this one, and nothing here invents one.
 */
export const graphOf = Effect.fnUntraced(function* (
  dir: string, asOf: GraphAsOf,
): Effect.fn.Return<ReadonlyMap<NodeId, Effective>, IoError | ParseError, "naive/VentureFs"> {
  const timeline = asOf.timeline ?? (yield* timelineOf(dir));
  const reads = yield* readAll(dir, { ...asOf, timeline });
  const lines = nodesOf(timeline);
  const own: OwnView[] = [];
  for (const read of reads.values()) {
    const kind = asOf.kinds.get(read.kind);
    if (kind) own.push(ownViewOf(read, lines.get(read.node), kind));
  }
  return graphStates({
    own, edges: asOf.edges, kinds: asOf.kinds, on: asOf.on,
    rules: (asOf.rules ?? EDGE_RULES) as typeof EDGE_RULES,
  });
});

/** One node where the cache and a replay disagree. The rule is that there are none. */
export interface Difference {
  readonly node: NodeId;
  readonly cached: unknown;
  readonly replayed: unknown;
}

/**
 * Every node where the cached read differs from a replay: from each checkpoint's `upto` with `full` false, and
 * from the first line with `full` true. It writes nothing, so a venture's cache is what it was afterwards.
 */
export const checkState = Effect.fnUntraced(function* (
  dir: string, asOf: AsOf & { readonly full: boolean },
): Effect.fn.Return<readonly Difference[], IoError | ParseError, "naive/VentureFs"> {
  const timeline = asOf.timeline ?? (yield* timelineOf(dir));
  const cache = yield* readCache(dir);
  const out: Difference[] = [];
  for (const [node, lines] of nodesOf(timeline)) {
    const kindId = parseNodeId(node)?.kind;
    const kind = kindId ? asOf.kinds.get(kindId) : undefined;
    if (!kind || kind.replayRaw === null) continue;
    const cached = readNode(node, lines, kind, asOf.full ? undefined : cache.get(node), asOf.on).read;
    const replayed = readNode(node, lines, kind, undefined, asOf.on).read;
    const a = JSON.stringify(cached.state);
    const b = JSON.stringify(replayed.state);
    if (a !== b) out.push({ node, cached: cached.state, replayed: replayed.state });
  }
  return out;
});
