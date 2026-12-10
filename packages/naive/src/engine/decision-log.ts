// The schema's decision log, composed when it is read.
//
// Each decision is docs/decisions/<id>.json. log.json holds the envelope (log, prefix). Readers used to load
// docs/decisions/decisions.json, which scripts/decisions.ts regenerated from those files, so two pull requests
// that each added a decision both rewrote it. Nothing stores that file now. formatDecisionLog is the bytes it held.

import { Effect } from "effect";
import { join } from "node:path";
import { CannotRun } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { describe } from "../core/effect/run.ts";

/** The folder of one file per decision. */
export const DECISION_DIR = "docs/decisions";
/** The envelope: log and prefix. Not a decision. */
export const DECISION_LOG = "docs/decisions/log.json";
/** The combined file readers used to load. It is not written. */
export const COMBINED_LOG = "docs/decisions/decisions.json";
/** decision.schema.json's property order. A key it does not know is kept, after these. */
const KEYS = ["id", "date", "decision", "why", "status", "supersedes", "related", "affects"];

export type DecisionEntry = { [key: string]: unknown };

const isObject = (v: unknown): v is DecisionEntry => typeof v === "object" && v !== null && !Array.isArray(v);

/** One entry with its keys in the schema's order, so where a key sits never changes the bytes. */
export const orderedEntry = (e: DecisionEntry): DecisionEntry =>
  Object.fromEntries([...KEYS.filter((k) => k in e), ...Object.keys(e).filter((k) => !KEYS.includes(k))].map((k) => [k, e[k]]));

/** The decision files in a directory listing: not the envelope, and not a combined log that is still there. */
export const decisionFileNames = (names: readonly string[]): string[] =>
  names.filter((f) => f.endsWith(".json") && f !== "log.json" && f !== "decisions.json").sort();

/**
 * The bytes docs/decisions/decisions.json held. Entries are sorted by id. The envelope's own keys come first and
 * `decisions` last, which is what `JSON.stringify` of that object writes.
 */
export function formatDecisionLog(envelope: DecisionEntry, entries: readonly DecisionEntry[]): string {
  const sorted = [...entries].sort((a, b) => (String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0));
  return `${JSON.stringify({ ...envelope, decisions: sorted.map(orderedEntry) }, null, 2)}\n`;
}

export type DecisionLog = { readonly envelope: DecisionEntry; readonly entries: DecisionEntry[]; readonly bytes: string };

/** The log, composed from the decision files. A file whose id is not its name, a repeated id, or a file that is not an object fails the read. */
export const readDecisionLog = Effect.fnUntraced(function* (root: string): Effect.fn.Return<DecisionLog, CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const fail = (message: string) => new CannotRun({ message });
  const envelope = yield* readJson(join(root, DECISION_LOG)).pipe(Effect.mapError((e) => new CannotRun({ message: `${DECISION_LOG}: ${describe(e)}`, cause: e })));
  if (!isObject(envelope)) return yield* fail(`${DECISION_LOG} is not a JSON object`);
  const names = decisionFileNames(yield* fs.list(join(root, DECISION_DIR)).pipe(Effect.mapError((e) => new CannotRun({ message: `${DECISION_DIR}: ${describe(e)}`, cause: e }))));
  const entries: DecisionEntry[] = [];
  const where = new Map<string, string[]>();
  const errors: string[] = [];
  for (const name of names) {
    const file = `${DECISION_DIR}/${name}`;
    const row = yield* readJson(join(root, file)).pipe(Effect.mapError((e) => new CannotRun({ message: `${file}: ${describe(e)}`, cause: e })));
    if (!isObject(row)) { errors.push(`${file} is not a JSON object`); continue; }
    const id = name.slice(0, -".json".length);
    if (typeof row.id === "string") where.set(row.id, [...(where.get(row.id) ?? []), file]);
    if (row.id !== id) errors.push(`${file}: its id is ${JSON.stringify(row.id)}, not ${id}; a decision file is named <id>.json`);
    else entries.push(row);
  }
  for (const [id, found] of where) if (found.length > 1) errors.push(`duplicate decision id ${id}: ${found.join(", ")}`);
  if (errors.length) return yield* fail(errors.join("\n"));
  const rest: DecisionEntry = {};
  for (const [key, val] of Object.entries(envelope)) if (key !== "decisions") rest[key] = val;
  return { envelope: rest, entries, bytes: formatDecisionLog(rest, entries) };
});

/** The decision ids in the log. */
export const decisionIds = Effect.fnUntraced(function* (root: string): Effect.fn.Return<Set<string>, CannotRun, "naive/VentureFs"> {
  const log = yield* readDecisionLog(root);
  return new Set(log.entries.flatMap((e) => (typeof e.id === "string" ? [e.id] : [])));
});
