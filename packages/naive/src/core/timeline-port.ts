// The one timeline counter, in core so the provenance log can append without importing platform (EE-300).
// Platform registers `appendLine` as the port (`registerTimelineAppend`). Until that module loads, the port is
// this file's own `appendJournal`, which is the function `appendLine` calls, so either way there is one counter
// and one lock. A crash between the line and the counter is repaired from the journals' tails.
//
// A new line gains `seq` and `timeline_key`, and the provenance log also gains `events` when the writer passes
// them. `prev` and `hash` are still the chain. A line already in a log is not rewritten.
//
// A ledger journal is one file per ledger: `detection` is one detector's trials and `experiments` is one recipe's
// experiment log, so an append names the journal and the ledger (`{ journal, name }`). Its counter moves before its
// line is written, so a crash leaves a gap and never a number the counter has not passed, and the repair never has
// to find every ledger. The definitions ledger is not built, so `definitions` names no file.

import { createHash } from "node:crypto";
import { Data, Effect } from "effect";
import { IoError, ParseError, Refused } from "./effect/errors.ts";
import { VentureFs } from "./effect/fs.ts";
import { chainLine, chainTip, checkRunChain, type RunLine } from "./run-chain.ts";
import { registerTimelineAppend } from "./timeline-registry.ts";
import { ventureFile } from "./venture-paths.ts";

/** The journals the counter numbers, in rank order. */
export const JOURNALS = ["provenance", "workspace", "runs", "judge", "detection", "experiments", "definitions"] as const;
export type JournalId = (typeof JOURNALS)[number];
/** The journals kept as one file per ledger. */
export const LEDGERS = ["detection", "experiments"] as const;
export type LedgerJournal = (typeof LEDGERS)[number];
/** One ledger of a ledger journal: a detector's id, or a recipe's pattern. */
export interface LedgerRef { readonly journal: LedgerJournal; readonly name: string }
/** What an append names: a journal that is one file, or one ledger of a ledger journal. */
export type JournalRef = JournalId | LedgerRef;

/** The journal a reference is in. */
export const journalOf = (ref: JournalRef): JournalId => (typeof ref === "string" ? ref : ref.journal);

/** Where the counter and its lock live. Both are under `.naive/`, so no route serves them. */
export const COUNTER = ".naive/timeline.json";
export const LOCK = ".naive/timeline.lock";

export class ChainBroken extends Data.TaggedError("ChainBroken")<{ journal: string; at: number; message: string }> {
  constructor(fields: { journal: string; at: number; why: string }) {
    super({ journal: fields.journal, at: fields.at, message: `${fields.journal} chain breaks at line ${fields.at}: ${fields.why}` });
  }
}

/** One event a writer puts on a line. */
export interface TimelineEventIn { readonly node: string; readonly kind: string; readonly payload: unknown }
/** What an append wrote. */
export interface JournalWrite { readonly seq: number; readonly text: string; readonly line: Record<string, unknown> }
/** The counter file. `next` is the next sequence number to give out. */
export interface CounterFile { readonly next: number; readonly counted_from: string | null }

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The next sequence number. A counter left behind a written line moves to one past it. A counter already ahead stays. */
export function repairedNext(next: number, seqs: readonly number[]): number {
  const floor = Number.isInteger(next) && next >= 1 ? next : 1;
  const top = seqs.reduce((m, s) => (Number.isInteger(s) && s > m ? s : m), 0);
  return Math.max(floor, top + 1);
}

const FILE: Partial<Record<JournalId, string>> = {
  provenance: "provenance.jsonl",
  runs: ".naive/workflow-runs.jsonl",
  judge: ".naive/judge-answers.jsonl",
};

/** A detector id, as detector-trial.schema.json has it. */
const DETECTOR = /^[a-z0-9-]+$/;
/** A recipe pattern, as eval-plan.schema.json has it: segments of lowercase words, or a literal [id]. */
const PATTERN = /^[a-z0-9][a-z0-9-]*(\/([a-z0-9][a-z0-9-]*|\[id\]))*$/;

/** The file one ledger appends to, relative to the venture, or null when the name is not one the ledger takes. */
export function ledgerPath(ref: LedgerRef): string | null {
  if (ref.journal === "detection") return DETECTOR.test(ref.name) ? `governance/detectors/${ref.name}.trials.jsonl` : null;
  return PATTERN.test(ref.name) ? `${ref.name}.experiments.jsonl` : null;
}

/**
 * The one file an append writes, or null when the reference names no file: the definitions ledger, which is not
 * built, a ledger journal named with no ledger, and a ledger name the journal does not take.
 */
export function journalFile(dir: string, ref: JournalRef): string | null {
  if (typeof ref !== "string") {
    const rel = ledgerPath(ref);
    return rel ? ventureFile(dir, rel) : null;
  }
  const id = ref;
  if (id === "workspace") {
    const own = `${dir}/meta/provenance.jsonl`;
    return ventureFile(dir, "provenance.jsonl") === own ? null : own;
  }
  const rel = FILE[id];
  return rel ? ventureFile(dir, rel) : null;
}

const parseJsonl = (path: string, text: string): Effect.Effect<unknown[], ParseError> => Effect.try({
  try: () => text.split("\n").filter((l) => l.trim()).map((l) => JSON.parse(l) as unknown),
  catch: (cause) => new ParseError({ path, cause }),
});

const readCounter = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<CounterFile, IoError, "naive/VentureFs"> {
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

const tailSeqs = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<number[], IoError | ParseError, "naive/VentureFs"> {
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

const writeCounter = Effect.fnUntraced(function* (dir: string, counter: CounterFile): Effect.fn.Return<void, IoError, "naive/VentureFs"> {
  yield* (yield* VentureFs).writeText(ventureFile(dir, COUNTER), `${JSON.stringify(counter)}\n`);
});

const refusal = (ref: JournalRef): Refused => {
  if (typeof ref !== "string") return new Refused({ rule: "journal", message: `${JSON.stringify(ref.name)} is not a ledger of ${ref.journal}`, hint: ref.journal === "detection" ? "a detector id" : "a recipe pattern" });
  if ((LEDGERS as readonly string[]).includes(ref)) return new Refused({ rule: "journal", message: `${ref} is one file per ledger`, hint: `name the ledger: { journal: "${ref}", name }` });
  return new Refused({ rule: "journal", message: `${ref} is not one file`, hint: "not built" });
};

/**
 * Appends one line. The same key returns the line already written and does not take another number. A journal that
 * is one file writes its line and then the counter; a ledger moves the counter first, so its line is never past it.
 */
export const appendJournal = (dir: string, ref: JournalRef, line: Readonly<Record<string, unknown>>, events: readonly TimelineEventIn[], key: string, seq?: number): Effect.Effect<JournalWrite, IoError | ParseError | ChainBroken | Refused, "naive/VentureFs"> => {
  const path = journalFile(dir, ref);
  if (!path) return Effect.fail(refusal(ref));
  const journal = typeof ref === "string" ? ref : `${ref.journal} ${ref.name}`;
  const ledger = typeof ref !== "string";
  if (key === "") return Effect.fail(new Refused({ rule: "timeline-key", message: "an append names a key" }));
  return lockOrFail(dir)(ventureFile(dir, LOCK), Effect.gen(function* () {
    const fs = yield* VentureFs;
    const stored = yield* readCounter(dir);
    const next = repairedNext(stored.next, yield* tailSeqs(dir));
    const text = (yield* fs.exists(path)) ? yield* fs.readText(path).pipe(Effect.catchTag("NotFound", () => Effect.succeed(""))) : "";
    const rawLines = text.split("\n").filter((l) => l.trim());
    const records = (yield* parseJsonl(path, text)).filter(isRecord);
    const priorAt = records.findIndex((l) => l.timeline_key === key);
    const prior = priorAt >= 0 ? records[priorAt] : undefined;
    if (prior) return { seq: typeof prior.seq === "number" ? prior.seq : 0, text: rawLines[priorAt] ?? JSON.stringify(prior), line: prior };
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
    const at = typeof line.at === "string" ? line.at : new Date().toISOString();
    const body: Record<string, unknown> = { ...line, at, seq: use, timeline_key: key };
    if (events.length) body.events = events.map((ev) => ({ node: ev.node, kind: ev.kind, payload: ev.payload }));
    for (const [k, v] of Object.entries(body)) if (v === undefined) delete body[k];
    const chained = chainLine(chainTip(records as RunLine[]), body);
    const written = JSON.stringify(chained);
    const counter = { next: Math.max(next, use + 1), counted_from: stored.counted_from ?? at };
    if (ledger) yield* writeCounter(dir, counter);
    yield* fs.append(path, `${written}\n`);
    if (!ledger) yield* writeCounter(dir, counter);
    return { seq: use, text: written, line: chained };
  }));
};

/**
 * Takes `n` sequence numbers under the lock and releases it before any body is written.
 * `appendJournal` with one of them fills it in.
 */
export const reserveJournal = (dir: string, journal: JournalId, n: number): Effect.Effect<readonly number[], IoError | ParseError | Refused, "naive/VentureFs"> => {
  if (!(JOURNALS as readonly string[]).includes(journal)) return Effect.fail(new Refused({ rule: "journal", message: `${journal} is not a journal` }));
  if (!Number.isInteger(n) || n < 1) return Effect.fail(new Refused({ rule: "seq", message: "a reservation is at least one number" }));
  return lockOrFail(dir)(ventureFile(dir, LOCK), Effect.gen(function* () {
    const stored = yield* readCounter(dir);
    const start = repairedNext(stored.next, yield* tailSeqs(dir));
    const seqs: number[] = [];
    for (let i = 0; i < n; i++) seqs.push(start + i);
    yield* writeCounter(dir, { next: start + n, counted_from: stored.counted_from });
    return seqs;
  }));
};

/** A key that is different for every call, so two writes never collapse into one line. */
export function freshKey(seed: string): string {
  return createHash("sha256").update(`${seed}\0${Date.now()}\0${Math.random()}`).digest("hex");
}

type Locker = <A, E>(_lock: string, _use: Effect.Effect<A, E, "naive/VentureFs">) => Effect.Effect<A, E | IoError, "naive/VentureFs">;
let lockWith: Locker | null = null;

/** Provenance registers its lock here. The counter does not import provenance, so the two do not cycle. */
export function registerTimelineLock(fn: Locker): void {
  lockWith = fn;
}

const lockOrFail = (dir: string): Locker => {
  if (lockWith) return lockWith;
  const missing: Locker = () => Effect.fail(new IoError({ path: ventureFile(dir, LOCK), op: "lock", cause: "the timeline lock is not registered" }));
  return missing;
};

registerTimelineAppend(appendJournal);
