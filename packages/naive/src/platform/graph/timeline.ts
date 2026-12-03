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
// business took it in. Not built: moving `record` and `recordRun` onto this lock (core cannot import platform,
// and a run line already has its own chain), walking detector ledgers and experiment logs as one file, and
// the definitions ledger.

import { Data, Effect } from "effect";
import { nowIso } from "../clock.ts";
import { ParseError, Refused, type IoError } from "../../core/effect/errors.ts";
import { VentureFs } from "../../core/effect/fs.ts";
import { withLockFileEffect } from "../../core/provenance.ts";
import { ventureFile } from "../../core/venture-paths.ts";
import { chainLine, chainTip, checkRunChain, type RunLine } from "../run-chain.ts";
import { nodeId, type Actor, type Instant, type KindId, type NodeId, type Occurrence, type Parsed, type Sha } from "./machine.ts";

declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };
/** The position of a counted line on the venture's one timeline. */
export type Seq = Brand<number, "Seq">;

/** The journals the counter numbers. The order is the rank of a line that has no sequence number. */
export const JOURNALS = ["provenance", "workspace", "runs", "judge", "detection", "experiments", "definitions"] as const;
export type JournalId = (typeof JOURNALS)[number];

/** Where the counter and its lock live. Both are under `.naive/`, so no route serves them. */
export const COUNTER = ".naive/timeline.json";
export const LOCK = ".naive/timeline.lock";

export class ChainBroken extends Data.TaggedError("ChainBroken")<{ journal: string; at: number; message: string }> {
  constructor(fields: { journal: string; at: number; why: string }) {
    super({ journal: fields.journal, at: fields.at, message: `${fields.journal} chain breaks at line ${fields.at}: ${fields.why}` });
  }
}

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

/**
 * The next sequence number, given the counter and every sequence number already on a line. A counter left behind
 * a line that was written moves forward to one past that line. A counter already ahead, because `reserve` took
 * numbers the bodies have not used, stays where it is.
 */
export function repairedNext(next: number, seqs: readonly number[]): number {
  const floor = Number.isInteger(next) && next >= 1 ? next : 1;
  const top = seqs.reduce((m, s) => (Number.isInteger(s) && s > m ? s : m), 0);
  return Math.max(floor, top + 1);
}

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

const FILE: Partial<Record<JournalId, string>> = {
  provenance: "provenance.jsonl",
  runs: ".naive/workflow-runs.jsonl",
  judge: ".naive/judge-answers.jsonl",
};

/** The one file a journal appends to, or null when that journal is not one file yet. */
export function journalFile(dir: string, id: JournalId): string | null {
  if (id === "workspace") {
    const own = `${dir}/meta/provenance.jsonl`;
    // A structured venture already keeps its provenance log at meta/provenance.jsonl. That file is the
    // provenance journal. The workspace journal is a different file only when this folder is not that venture.
    return ventureFile(dir, "provenance.jsonl") === own ? null : own;
  }
  const rel = FILE[id];
  return rel ? ventureFile(dir, rel) : null;
}

const parseJsonl = (path: string, text: string): Effect.Effect<unknown[], ParseError> => Effect.try({
  try: () => text.split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as unknown),
  catch: (cause) => new ParseError({ path, cause }),
});

const readCounter = (dir: string): Effect.Effect<CounterFile, IoError | ParseError, "naive/VentureFs"> => Effect.gen(function* () {
  const fs = yield* VentureFs;
  const path = ventureFile(dir, COUNTER);
  if (!(yield* fs.exists(path))) return { next: 1, counted_from: null };
  const text = yield* fs.readText(path).pipe(Effect.catchTag("NotFound", () => Effect.succeed("")));
  let parsed: unknown;
  try { parsed = JSON.parse(text); }
  catch { return { next: 1, counted_from: null }; }
  if (!isRecord(parsed) || typeof parsed.next !== "number") return { next: 1, counted_from: null };
  return { next: parsed.next, counted_from: typeof parsed.counted_from === "string" ? parsed.counted_from : null };
});

/** Every sequence number already written on a file journal. A journal that is not one file contributes none. */
const tailSeqs = (dir: string): Effect.Effect<number[], IoError | ParseError, "naive/VentureFs"> => Effect.gen(function* () {
  const fs = yield* VentureFs;
  const seqs: number[] = [];
  for (const id of JOURNALS) {
    const path = journalFile(dir, id);
    if (!path || !(yield* fs.exists(path))) continue;
    const lines = yield* parseJsonl(path, yield* fs.readText(path).pipe(Effect.catchTag("NotFound", () => Effect.succeed(""))));
    for (const line of lines) if (isRecord(line) && typeof line.seq === "number") seqs.push(line.seq);
  }
  return seqs;
});

const eventsOf = (journal: JournalId, line: Record<string, unknown>, raw: readonly RawEvent[]): TimelineEvent[] =>
  raw.map((ev, index) => ({ stamp: stampOf(journal, line, index), ...ev }));

const fromLine = (journal: JournalId, line: Record<string, unknown>, text: string): Appended => {
  const seq = typeof line.seq === "number" ? asSeq(line.seq) : asSeq(0);
  const decoded = Array.isArray(line.events) ? decodeProvenance({ entity: "line", events: line.events }, () => null) : { ok: true as const, value: [] as readonly RawEvent[] };
  return { seq, text, line, events: decoded.ok ? eventsOf(journal, line, decoded.value) : [] };
};

const writeCounter = (dir: string, counter: CounterFile): Effect.Effect<void, IoError, "naive/VentureFs"> =>
  Effect.gen(function* () {
    yield* (yield* VentureFs).writeText(ventureFile(dir, COUNTER), `${JSON.stringify(counter)}\n`);
  });

/**
 * Appends one line to a journal under the one lock. Takes the next sequence number, or `seq` when it was reserved
 * and no line has it yet, chains the line, then moves the counter. The same key returns the line already written.
 */
export const appendLine = (
  dir: string, journal: JournalId, line: Readonly<Record<string, unknown>>, events: readonly RawEvent[], key: string, seq?: number,
): Effect.Effect<Appended, IoError | ParseError | ChainBroken | Refused, "naive/VentureFs"> => {
  const path = journalFile(dir, journal);
  if (!path) return Effect.fail(new Refused({ rule: "journal", message: `${journal} is not one file`, hint: "not built" }));
  if (key === "") return Effect.fail(new Refused({ rule: "timeline-key", message: "an append names a key" }));
  return withLockFileEffect(ventureFile(dir, LOCK), Effect.gen(function* () {
    const fs = yield* VentureFs;
    const stored = yield* readCounter(dir);
    const next = repairedNext(stored.next, yield* tailSeqs(dir));
    const text = (yield* fs.exists(path)) ? yield* fs.readText(path).pipe(Effect.catchTag("NotFound", () => Effect.succeed(""))) : "";
    const rawLines = text.split("\n").filter((l) => l.trim());
    const records = (yield* parseJsonl(path, text)).filter(isRecord);
    const priorAt = records.findIndex((l) => l.timeline_key === key);
    if (priorAt >= 0 && records[priorAt]) return fromLine(journal, records[priorAt], rawLines[priorAt] ?? JSON.stringify(records[priorAt]));
    const verdict = checkRunChain(records as RunLine[]);
    if (!verdict.ok) {
      const br = verdict.breaks[0];
      return yield* new ChainBroken({ journal, at: br?.line ?? 0, why: br?.why ?? "broken" });
    }
    let use = next;
    if (seq !== undefined) {
      if (!Number.isInteger(seq) || seq < 1) return yield* new Refused({ rule: "seq", message: `${seq} is not a sequence number` });
      if (seq > next) return yield* new Refused({ rule: "seq", message: `${seq} is past the counter at ${next}` });
      if (records.some((l) => l.seq === seq)) return yield* new Refused({ rule: "seq", message: `${journal} already holds sequence ${seq}` });
      use = seq;
    }
    const at = typeof line.at === "string" ? line.at : nowIso();
    const body: Record<string, unknown> = { ...line, at, seq: use, timeline_key: key };
    if (events.length) body.events = events.map((ev) => ({ node: ev.node, kind: ev.kind, payload: ev.payload }));
    for (const [k, v] of Object.entries(body)) if (v === undefined) delete body[k];
    const chained = chainLine(chainTip(records as RunLine[]), body);
    const written = JSON.stringify(chained);
    yield* fs.append(path, `${written}\n`);
    yield* writeCounter(dir, { next: Math.max(next, use + 1), counted_from: stored.counted_from ?? at });
    return fromLine(journal, chained, written);
  }));
};

/**
 * Takes `n` sequence numbers under the lock and releases it before any body is written. The numbers are past
 * every line already written. `appendLine` with one of them fills it in, and does not take a new number.
 */
export const reserve = (dir: string, journal: JournalId, n: number): Effect.Effect<readonly Seq[], IoError | ParseError | Refused, "naive/VentureFs"> => {
  if (!(JOURNALS as readonly string[]).includes(journal)) return Effect.fail(new Refused({ rule: "journal", message: `${journal} is not a journal` }));
  if (!Number.isInteger(n) || n < 1) return Effect.fail(new Refused({ rule: "seq", message: "a reservation is at least one number" }));
  return withLockFileEffect(ventureFile(dir, LOCK), Effect.gen(function* () {
    const stored = yield* readCounter(dir);
    const start = repairedNext(stored.next, yield* tailSeqs(dir));
    const seqs: Seq[] = [];
    for (let i = 0; i < n; i++) seqs.push(asSeq(start + i));
    yield* writeCounter(dir, { next: start + n, counted_from: stored.counted_from });
    return seqs;
  }));
};
