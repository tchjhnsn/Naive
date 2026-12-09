// As-of reads (everything-ecosystem docs/design/AUTORESEARCH_RECORDS_2026-11-06.md, "As-of reads (Naive)", build plan
// item 2): a record as it was at transaction time t, from the provenance log and the blob store.
//
// readAsOf(dir, routeOrPath, t) takes the last provenance line for that path whose `at` is at or before t, and
// returns the blob its sha256 names. It never reads the record's current file, so nothing written after t can
// leak into the answer. It answers null when:
//   - no line for the path is at or before t (the record did not exist yet, as far as the log knows);
//   - that line has no blob: it was written before the blob store existed (nothing is backfilled), or by a
//     caller that stores none (a log route's append, a publish; packages/naive/src/core/provenance.ts record);
//   - a move line at or before t moved the path away and nothing wrote it again.
// Draft lines are skipped: a held draft is not the record until a person accepts it, and a draft pull request to
// another source is not in that source until it is merged.
//
// pathsAsOf(dir, t) lists every path readAsOf would answer for at t.
//
// Both are plain functions over the plain `entries`, `readBlob` and `hasBlob`, which are the edge adapters
// core/provenance.ts and core/blobs.ts keep beside their Effects. Every reader of an as-of record is a plain
// function in the engine today, so a pair of Effects here would be run at once by every one of them; the pair
// arrives when those readers do (the recipes' eval set and render, the weekly judges). What does belong here now
// is that a time the module cannot read is a tagged error and not a bare one: `whenOf` is the rule, pure and
// total, and the two functions throw the CannotRun it names (EE-125).

import { CannotRun } from "../core/effect/errors.ts";
import { entries, type Entry } from "../core/provenance.ts";
import { hasBlob, readBlob } from "../core/blobs.ts";

/** A provenance line, as far as an as-of read needs it. */
type Line = Pick<Entry, "at" | "entity" | "route" | "activity" | "sha256" | "derived_from">;
/** A transaction time: a Date, an ISO 8601 string or a number of milliseconds. */
export type AsOf = Date | string | number;
/** A record as it was at a transaction time. */
export type AsOfRecord = { entity: string; at: string; activity: string; sha256: string; content: string };

/** Milliseconds since the epoch for t, or null when t is no time at all. Pure and total. */
export function whenOf(t: AsOf): number | null {
  const ms = t instanceof Date ? t.getTime() : typeof t === "number" ? t : Date.parse(t);
  return Number.isFinite(ms) ? ms : null;
}

/** Milliseconds since the epoch for t: a Date, an ISO 8601 string or a number of milliseconds. */
function cutOf(t: AsOf): number {
  const ms = whenOf(t);
  if (ms === null) throw new CannotRun({ message: `${String(t)} is not a time: pass a Date, an ISO 8601 string or milliseconds` });
  return ms;
}

/** The lines at or before the cut, in log order, without drafts. */
function linesTo(dir: string, cut: number): Line[] {
  return entries(dir).filter((l) => l.activity !== "draft" && Date.parse(l.at) <= cut);
}

/** The path a route or path names as of the cut: the path itself when a line names it, else the entity of the last line through that route. */
function entityOf(lines: Line[], routeOrPath: string): string {
  const p = String(routeOrPath).replace(/^\.\//, "");
  if (lines.some((l) => l.entity === p)) return p;
  return lines.findLast((l) => l.route === p && !l.entity.includes("#"))?.entity ?? p;
}

/** The line that holds a path's version at the end of these lines, or null when there is none or it was moved away. */
function versionOf(lines: Line[], entity: string): Line | null {
  let found: Line | null = null;
  for (const l of lines) {
    if (l.entity === entity) found = l;
    else if (l.activity === "move" && (l.derived_from ?? []).includes(entity)) found = null;
  }
  return found;
}

/**
 * A record's content as of transaction time t, or null (see the header for when). `dir` is the venture folder, and
 * `routeOrPath` a logical path (foundation/problem.json), an address in another source (<source>://<path>), or a
 * concrete route the record was written through (validation/solution, products/teapot).
 */
export function readAsOf(dir: string, routeOrPath: string, t: AsOf): AsOfRecord | null {
  const lines = linesTo(dir, cutOf(t));
  const entity = entityOf(lines, routeOrPath);
  const line = versionOf(lines, entity);
  if (!line) return null;
  const bytes = readBlob(dir, line.sha256);
  return bytes ? { entity, at: line.at, activity: line.activity, sha256: line.sha256, content: bytes.toString("utf8") } : null;
}

/** Every path readAsOf answers for at transaction time t, sorted. */
export function pathsAsOf(dir: string, t: AsOf): string[] {
  const at = new Map<string, Line>();
  for (const l of linesTo(dir, cutOf(t))) {
    if (l.activity === "move") for (const from of l.derived_from ?? []) at.delete(from);
    at.set(l.entity, l);
  }
  return [...at].filter(([, l]) => hasBlob(dir, l.sha256)).map(([e]) => e).sort();
}
