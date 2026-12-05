// The hash a journal line carries. `prev` is the previous line's hash and the body is the line's other fields,
// keys sorted, so two writers hash the same line to the same bytes. Provenance re-exports this.

import { createHash } from "node:crypto";

export const sha256 = (s: string | Buffer): string => createHash("sha256").update(s).digest("hex");

export const sorted = (x: unknown): unknown => Array.isArray(x) ? x.map(sorted) : x && typeof x === "object" ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([k, v]) => [k, sorted(v)])) : x;

/** The hash of one line. A `hash` field on the entry is left out, so hashing the line again matches. */
export const lineHash = (prev: string, entry: Record<string, unknown>): string => {
  const rest = { ...entry };
  delete rest.hash;
  return sha256(prev + JSON.stringify(sorted(rest)));
};
