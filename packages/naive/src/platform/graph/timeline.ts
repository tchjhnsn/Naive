// The venture's one timeline (EE-300, row 6). Every journal takes its sequence number from one counter,
// `.naive/timeline.json`, under one lock, `.naive/timeline.lock`. `appendLine` takes the next number, chains the
// line in its own journal, then moves the counter. A crash between the two leaves a line the counter has not
// passed, and the next append repairs the counter from the journals' tails, so doing it again converges.
// `reserve` takes a block and releases the lock before the bodies are written, so a judge call does not wait
// behind a record write.
//
// A line written before the counter has no `seq`. It is ordered by its time, then the journal's rank, then its
// line number, and it sits before every counted line. A provenance line with no `events` is decoded from the
// blob it names, or from the record itself when that blob was never stored: the observation is `baseline`.
//
// Signals are not a journal. A signal is content-addressed, and the pull's provenance line is the moment the
// business took it in. Provenance `record` writes through the port this module registers as `appendLine`.
// `recordRun` calls `appendLine` directly. A detector's ledger and a recipe's experiment log are each one file
// of a ledger journal, named `{ journal, name }`: the router's append action reserves a detection line's number,
// and the recipe route appends an experiment line through `appendLine`. Not built: the definitions ledger.

import { createHash } from "node:crypto";
import { Effect } from "effect";
import "../../core/provenance.ts";
import { nowIso } from "../clock.ts";
import { ParseError, type IoError } from "../../core/effect/errors.ts";
import type { Refused } from "../../core/effect/errors.ts";
import {
  appendJournal, ChainBroken, journalFile, journalOf, JOURNALS, LEDGERS, ledgerPath, repairedNext, reserveJournal,
  type JournalId, type JournalRef, type JournalWrite, type LedgerRef,
} from "../../core/timeline-port.ts";
import { registerTimelineAppend } from "../../core/timeline-registry.ts";
import { VentureFs } from "../../core/effect/fs.ts";
import { nodeId, type Actor, type Instant, type KindId, type NodeId, type Occurrence, type Parsed, type Sha } from "./machine.ts";

export { ChainBroken, journalFile, JOURNALS, LEDGERS, ledgerPath, repairedNext, type JournalId, type JournalRef, type LedgerRef };

declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };
/** The position of a counted line on the venture's one timeline. */
export type Seq = Brand<number, "Seq">;

/** One place on the timeline. `seq` is null on a line written before the counter. */
export interface Stamp {
  readonly journal: JournalId;
  readonly seq: Seq | null;
  readonly index: number;
  readonly at: Instant;
  readonly effective: Instant;
  readonly hash: Sha | null;
  readonly actor: Actor;
  readonly cause: Sha | null;
  readonly version: Sha | null;
  readonly override: { readonly by: string; readonly why: string } | null;
}
/** One logged event of one node, with the stamp the machine does not store. */
export interface TimelineEvent { readonly stamp: Stamp; readonly node: NodeId; readonly kind: string; readonly payload: unknown }
/** What `appendLine` wrote, and what a retry with the same key returns. */
export interface Appended { readonly seq: Seq; readonly text: string; readonly line: Readonly<Record<string, unknown>>; readonly events: readonly TimelineEvent[] }
/** The counter as `.naive/timeline.json` holds it. `next` is the next sequence number to give out. */
export interface CounterFile { readonly next: number; readonly counted_from: string | null }

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const asSeq = (n: number): Seq => n as Seq;
const asSha = (s: string): Sha => s as Sha;
const asInstant = (s: string): Instant => s as Instant;

/** The journal's rank. A line with no sequence number is ordered by this after its time. */
export const journalRank = (id: JournalId): number => JOURNALS.indexOf(id);

/** An actor read off a provenance agent block. Anything else is the projector, which is a system. */
export function actorOf(agent: unknown): Actor {
  if (!isRecord(agent)) return { kind: "system", id: "projector" };
  const id = typeof agent.id === "string" ? agent.id : "";
  if (agent.kind === "person") return { kind: "person", id, verified: true };
  if (agent.kind === "unverified") return { kind: "person", id, verified: false };
  if (agent.kind === "agent") return { kind: "agent", id, session: typeof agent.session === "string" ? agent.session : null };
  if (agent.kind === "worker") {
    const role = typeof agent.role === "string" ? agent.role : id;
    const token = typeof agent.token === "string" ? agent.token : null;
    return { kind: "worker", id, role, token };
  }
  return { kind: "system", id: "projector" };
}

const overrideOf = (v: unknown): Stamp["override"] =>
  (isRecord(v) && typeof v.by === "string" && typeof v.why === "string" ? { by: v.by, why: v.why } : null);

/** One event a line decoded to, before it has a stamp. */
export interface RawEvent { readonly node: NodeId; readonly kind: string; readonly payload: unknown }

/**
 * The events one provenance line is. A line that already carries `events` is read as those. A line that does not
 * is one observation: `baseline` when the activity says so or the blob cannot be read, otherwise the activity.
 * `live` is the record as it stands, used when the blob the line names was never stored.
 */
export function decodeProvenance(line: unknown, blobs: (_sha: Sha) => unknown | null, live?: unknown): Parsed<readonly RawEvent[]> {
  if (!isRecord(line) || typeof line.entity !== "string" || line.entity === "") return { ok: false, why: "a provenance line names no entity" };
  let node: NodeId;
  try { node = nodeId("record" as KindId, line.entity); }
  catch (e) { return { ok: false, why: e instanceof Error ? e.message : String(e) }; }
  if (Array.isArray(line.events)) {
    const out: RawEvent[] = [];
    for (const ev of line.events) {
      if (!isRecord(ev) || typeof ev.node !== "string" || typeof ev.kind !== "string") return { ok: false, why: "an event names a node and a kind" };
      out.push({ node: ev.node as NodeId, kind: ev.kind, payload: ev.payload });
    }
    return { ok: true, value: out };
  }
  const sha = typeof line.sha256 === "string" ? line.sha256 : null;
  const after = sha ? blobs(asSha(sha)) : null;
  const activity = typeof line.activity === "string" ? line.activity : "write";
  const payload = after ?? live ?? { sha256: sha, entity: line.entity };
  const kind = activity === "baseline" || after === null ? "baseline" : activity;
  return { ok: true, value: [{ node, kind, payload }] };
}

/** A stamp for one decoded event of a line. `seq` is null when the line was written before the counter. */
export function stampOf(journal: JournalId, line: Record<string, unknown>, index: number): Stamp {
  const at = typeof line.at === "string" ? line.at : "1970-01-01T00:00:00.000Z";
  const effective = typeof line.effective === "string" ? line.effective : at;
  const seq = typeof line.seq === "number" && Number.isInteger(line.seq) ? asSeq(line.seq) : null;
  const hash = typeof line.hash === "string" ? asSha(line.hash) : null;
  const version = typeof line.sha256 === "string" ? asSha(line.sha256) : null;
  return {
    journal, seq, index, at: asInstant(at), effective: asInstant(effective), hash,
    actor: actorOf(line.agent), cause: null, version, override: overrideOf(line.override),
  };
}

/** The machine's occurrence for one timeline event. Replay keeps reading occurrences. */
export function occurrenceOf(event: TimelineEvent): Occurrence {
  return {
    node: event.node, kind: event.kind, payload: event.payload, actor: event.stamp.actor,
    at: event.stamp.at, override: event.stamp.override?.why ?? null,
  };
}

/** Where one line sits, for the total order. Counted lines follow every line that has no sequence number. */
export interface Place { readonly journal: JournalId; readonly line: number; readonly at: string; readonly seq: number | null; readonly index: number }

/** Compare two places. Lines written before the counter come first, by time, journal rank and line number. */
export function comparePlaces(a: Place, b: Place): number {
  if (a.seq === null || b.seq === null) {
    if (a.seq !== b.seq) return a.seq === null ? -1 : 1;
    if (a.at !== b.at) return a.at < b.at ? -1 : 1;
    if (a.journal !== b.journal) return journalRank(a.journal) - journalRank(b.journal);
    if (a.line !== b.line) return a.line - b.line;
    return a.index - b.index;
  }
  if (a.seq !== b.seq) return a.seq - b.seq;
  return a.index - b.index;
}

const eventsOf = (journal: JournalId, line: Record<string, unknown>, raw: readonly RawEvent[]): TimelineEvent[] =>
  raw.map((ev, index) => ({ stamp: stampOf(journal, line, index), ...ev }));

const fromLine = (journal: JournalId, line: Record<string, unknown>, text: string): Appended => {
  const seq = typeof line.seq === "number" ? asSeq(line.seq) : asSeq(0);
  const decoded = Array.isArray(line.events) ? decodeProvenance({ entity: "line", events: line.events }, () => null) : { ok: true as const, value: [] as readonly RawEvent[] };
  return { seq, text, line, events: decoded.ok ? eventsOf(journal, line, decoded.value) : [] };
};

const decorate = (journal: JournalId, written: JournalWrite): Appended => fromLine(journal, written.line, written.text);

/**
 * Appends one line under the one lock. The bytes are written by `appendJournal` in core, which provenance's
 * `record` reaches through the port this module registers. A missing `at` is business time.
 */
export const appendLine = (
  dir: string, journal: JournalRef, line: Readonly<Record<string, unknown>>, events: readonly RawEvent[], key: string, seq?: number,
): Effect.Effect<Appended, IoError | ParseError | ChainBroken | Refused, "naive/VentureFs"> => {
  const stamped = typeof line.at === "string" ? line : { ...line, at: nowIso() };
  return appendJournal(dir, journal, stamped, events, key, seq).pipe(Effect.map((w) => decorate(journalOf(journal), w)));
};

/** Takes `n` sequence numbers under the lock and releases it before any body is written. */
export const reserve = (dir: string, journal: JournalId, n: number): Effect.Effect<readonly Seq[], IoError | ParseError | Refused, "naive/VentureFs"> =>
  reserveJournal(dir, journal, n).pipe(Effect.map((seqs) => seqs.map(asSeq)));

/** One line as it was read, with where it sits and what it decoded to. */
export interface TimelineLine {
  readonly place: Place;
  readonly line: Readonly<Record<string, unknown>>;
  readonly events: readonly TimelineEvent[];
  /** Why the line decoded to nothing, for a reader that reports it. Null when it decoded. */
  readonly undecoded: string | null;
}
/** The whole timeline as one ordered stream, with the head a checkpoint is keyed by. */
export interface Timeline {
  readonly lines: readonly TimelineLine[];
  readonly events: readonly TimelineEvent[];
}

/**
 * The chain head of a prefix: one hash over, for each journal in turn, how many of its lines the prefix holds
 * and the hash of its last one. A chained line's hash covers every line before it in its journal, so a line
 * rewritten anywhere inside the prefix changes its journal's last hash and so this. A line written before the
 * chain carries no hash, and its time and place stand in, which is as far as a log with no chain can be held.
 */
export function headOf(lines: readonly TimelineLine[]): Sha {
  const parts = JOURNALS.map((id) => {
    const mine = lines.filter((l) => l.place.journal === id);
    const last = mine[mine.length - 1];
    const tail = last ? (last.place.seq !== null && isRecord(last.line) && typeof last.line.hash === "string"
      ? last.line.hash
      : `${last.place.at}|${last.place.line}`) : "";
    return `${id}:${mine.length}:${tail}`;
  });
  return createHash("sha256").update(parts.join("\n")).digest("hex") as Sha;
}

const readJournal = Effect.fnUntraced(function* (
  dir: string, journal: JournalId, blobs: (_sha: Sha) => unknown | null,
): Effect.fn.Return<readonly TimelineLine[], IoError | ParseError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const path = journalFile(dir, journal);
  if (!path || !(yield* fs.exists(path))) return [];
  const text = yield* fs.readText(path).pipe(Effect.catchTag("NotFound", () => Effect.succeed("")));
  const raw = yield* Effect.try({
    try: () => text.split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as unknown),
    catch: (cause) => new ParseError({ path, cause }),
  });
  const out: TimelineLine[] = [];
  for (const [i, value] of raw.entries()) {
    if (!isRecord(value)) continue;
    const place: Place = {
      journal, line: i, at: typeof value.at === "string" ? value.at : "1970-01-01T00:00:00.000Z",
      seq: typeof value.seq === "number" && Number.isInteger(value.seq) ? value.seq : null, index: 0,
    };
    const decoded = decodeProvenance(value, blobs);
    if (decoded.ok === false) out.push({ place, line: value, events: [], undecoded: decoded.why });
    else out.push({ place, line: value, events: eventsOf(journal, value, decoded.value), undecoded: null });
  }
  return out;
});

/**
 * Every journal of a venture as one ordered stream: the total order is `comparePlaces`, so a counted line
 * follows every line written before the counter, and two events of one line keep the order the line wrote them
 * in. Reading is an Effect over `VentureFs`; the order and the head are pure over what it read.
 *
 * `blobs` gives the bytes a provenance line names, so a line with no `events` decodes to the one observation it
 * is. A reader with no blob store passes `() => null`, and such a line decodes as `baseline`.
 */
export const readTimeline = Effect.fnUntraced(function* (
  dir: string, blobs: (_sha: Sha) => unknown | null,
): Effect.fn.Return<Timeline, IoError | ParseError, "naive/VentureFs"> {
  const lines: TimelineLine[] = [];
  for (const journal of JOURNALS) lines.push(...(yield* readJournal(dir, journal, blobs)));
  lines.sort((a, b) => comparePlaces(a.place, b.place));
  const events = lines.flatMap((l) => l.events);
  return { lines, events };
});

registerTimelineAppend((dir, journal, line, events, key, seq) =>
  appendLine(dir, journal, line, events.map((ev) => ({ node: ev.node as NodeId, kind: ev.kind, payload: ev.payload })), key, seq));
