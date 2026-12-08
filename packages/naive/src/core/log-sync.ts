// Syncing an append-only log between working copies of one business (F-sync, 2026-12-08,
// docs/design/OFFLINE_SYNC_2026-11-25.md "Logs", checked by docs/design/models/sync/SyncPosition.tla, NoDuplicateRun).
//
// A record merges field by field; a log line never merges, it is appended once and never changed. Each working copy's
// log is a hash chain of its own, so a line from another copy cannot be appended as it is: its prev names a line this
// log does not have. The rule is the provenance rule of rechain.ts, written once more for a journal line that also
// carries the timeline's `seq` and `timeline_key`: a line is written again on top of the other chain, and keeps what
// it was in one block,
//
//   rechained_from: { hash, prev, working_copy, seq?, timeline_key? }
//
// so its original hash is checkable from the line alone (`originalLineHash`). The host re-chains a pushed line onto
// its own log (`rechainLines`); a pull appends a line it does not hold yet onto the copy's log through the timeline
// (`importableLines`), keeping the block as the host wrote it. A copy never imports a line it wrote itself, and never
// imports one line twice: the block's hash names the line wherever it travels.
//
// Which logs sync is `SYNCED_LOGS`: the run log alone. The provenance log goes up with a push and is re-chained by the
// host (rechain.ts), and never comes down, because a pull writes a line of its own for every record it writes, so the
// copy's history of a record is what happened in this copy. Every other log of a business (judge answers, lint
// findings, detector trials, telemetry) is what one copy observed, and stays in that copy.
//
// Pure: no I/O, no clock, no model.

import { lineHash } from "./line-hash.ts";

/** A log that syncs: its logical path and the timeline journal a pull appends to. */
export type SyncedLog = { readonly path: string; readonly journal: "runs" };
export const SYNCED_LOGS: readonly SyncedLog[] = [{ path: ".naive/workflow-runs.jsonl", journal: "runs" }];
export const isSyncedLog = (path: string): boolean => SYNCED_LOGS.some((l) => l.path === path);

/** A journal line as a log holds it. */
export type LogLine = Record<string, unknown> & { prev?: unknown; hash?: unknown; seq?: unknown; timeline_key?: unknown; rechained_from?: unknown };
/** Where a re-chained line came from. */
export type LineOrigin = { hash: string; prev: string; working_copy: string; seq?: number; timeline_key?: string };

const HASH = /^[0-9a-f]{64}$/;
const isPoint = (v: unknown): v is string => typeof v === "string" && (HASH.test(v) || v === "genesis");
const PLACE = ["prev", "hash", "seq", "timeline_key"] as const;

/** The line's own fields, without its place in a chain. */
const body = (line: LogLine): Record<string, unknown> => Object.fromEntries(Object.entries(line).filter(([k]) => !(PLACE as readonly string[]).includes(k)));

/** The block a re-chained line carries, read and checked, or null when the line carries none or a broken one. */
export function originOf(line: LogLine): LineOrigin | null {
  const b = line.rechained_from;
  if (b === null || typeof b !== "object" || Array.isArray(b)) return null;
  const { hash, prev, working_copy: wc, seq, timeline_key: key } = b as Record<string, unknown>;
  if (typeof hash !== "string" || !HASH.test(hash) || !isPoint(prev) || typeof wc !== "string" || !wc.trim()) return null;
  return { hash, prev, working_copy: wc, ...(typeof seq === "number" ? { seq } : {}), ...(typeof key === "string" ? { timeline_key: key } : {}) };
}

/** The hash the line carried in the log it was first written to, recomputed from the line itself. */
export function originalLineHash(line: LogLine, origin: LineOrigin): string {
  const { rechained_from: _block, ...rest } = body(line);
  const fields: Record<string, unknown> = { ...rest, prev: origin.prev };
  if (origin.seq !== undefined) fields.seq = origin.seq;
  if (origin.timeline_key !== undefined) fields.timeline_key = origin.timeline_key;
  return lineHash(origin.prev, fields);
}

/** What is wrong with a line's block, or null: a line with no block, or one whose block names the line it was. */
export function lineOriginProblem(line: LogLine): string | null {
  if (line.rechained_from === undefined) return null;
  const origin = originOf(line);
  if (!origin) return "rechained_from does not name an original hash, prev and working copy";
  return originalLineHash(line, origin) === origin.hash ? null : "rechained_from's hash is not this line as its working copy wrote it, so the line or the block was edited";
}

/** The lines of a copy's own log after the line with hash `after`, that the copy wrote itself (no block). */
export function ownLinesAfter(lines: readonly LogLine[], after: string | undefined): LogLine[] {
  const from = after ? lines.findIndex((l) => l.hash === after) : -1;
  return lines.slice(from >= 0 ? from + 1 : 0).filter((l) => l.rechained_from === undefined && typeof l.hash === "string");
}

/** What re-chaining answers: the lines written again, or why the batch was refused whole. */
export type Rechained = { ok: true; lines: LogLine[] } | { ok: false; error: string };

/**
 * The host's half: a working copy's own lines written again on top of the host log's tip, oldest first. A line whose
 * hash does not hold over its own prev, or one already re-chained, refuses the whole batch, as rechain.ts refuses one.
 */
export function rechainLines(tip: string, lines: readonly LogLine[], workingCopy: string): Rechained {
  if (!workingCopy.trim()) return { ok: false, error: "re-chaining names the working copy the lines came from" };
  if (!isPoint(tip)) return { ok: false, error: `the log's tip is a line hash or genesis, not ${JSON.stringify(tip)}` };
  let prev = tip;
  const out: LogLine[] = [];
  for (const [i, line] of lines.entries()) {
    if (line.rechained_from !== undefined) return { ok: false, error: `line ${i + 1} was already written again from another working copy, and is not re-chained twice` };
    if (typeof line.hash !== "string" || !HASH.test(line.hash) || !isPoint(line.prev)) return { ok: false, error: `line ${i + 1} does not carry its own hash and prev` };
    const { hash: _h, ...unhashed } = line;
    if (lineHash(line.prev, unhashed) !== line.hash) return { ok: false, error: `line ${i + 1}'s hash does not match its content, so the working copy's log was edited` };
    const origin: LineOrigin = { hash: line.hash, prev: line.prev, working_copy: workingCopy,
      ...(typeof line.seq === "number" ? { seq: line.seq } : {}), ...(typeof line.timeline_key === "string" ? { timeline_key: line.timeline_key } : {}) };
    const fields = { ...body(line), prev, rechained_from: origin };
    const hash = lineHash(prev, fields);
    out.push({ ...fields, hash });
    prev = hash;
  }
  return { ok: true, lines: out };
}

/** What a pull does with the lines the host sent for one log. */
export type Imported = { append: Record<string, unknown>[]; keys: string[]; mine: number; held: number; refused: { line: number; why: string }[] };

/**
 * The copy's half: of the lines the host sent, the ones to append to this copy's log, in the host's order, each
 * without its place in the host's chain (the timeline gives it this log's prev, hash and seq) and with its block.
 * A line this copy wrote is left out, a line whose origin this log already holds is left out, and a line with no
 * block or a broken one is refused, because nothing could prove what it was. `keys` is each appended line's
 * timeline key, derived from its origin, so appending the same line twice takes the same key.
 */
export function importableLines(local: readonly LogLine[], incoming: readonly LogLine[], workingCopy: string): Imported {
  const seen = new Set<string>();
  for (const l of local) {
    if (typeof l.hash === "string") seen.add(l.hash);
    const o = originOf(l);
    if (o) seen.add(o.hash);
  }
  const out: Imported = { append: [], keys: [], mine: 0, held: 0, refused: [] };
  incoming.forEach((line, i) => {
    const origin = originOf(line);
    if (!origin) { out.refused.push({ line: i + 1, why: "the line names no working copy it came from" }); return; }
    const problem = lineOriginProblem(line);
    if (problem) { out.refused.push({ line: i + 1, why: problem }); return; }
    if (origin.working_copy === workingCopy) { out.mine++; return; }
    if (seen.has(origin.hash)) { out.held++; return; }
    seen.add(origin.hash);
    out.append.push(body(line));
    out.keys.push(`sync:${origin.hash}`);
  });
  return out;
}
