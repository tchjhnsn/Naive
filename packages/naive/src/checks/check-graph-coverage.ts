// Checks that everything in Naive with a state is a node kind of the venture graph (EE-305, EE-300), or is listed
// with the reason it is not. The stateful graph is the product, so an object that is not on it is a defect to fix,
// not a choice to make silently.
//
//   node packages/naive/src/checks/check-graph-coverage.ts [--json] [--report]
//
// What it reads:
//   - every node kind of the element graph (NODE_KINDS in ../engine/element-graph.ts), keyed `graph:<kind>`;
//   - every field of a record schema (packages/naive/src/records/*.schema.json) named status, state, stage, lifecycle,
//     phase, outcome, verdict, resolution or firmness, or ending in `_` and one of them (pipeline_stage), that holds an
//     enum, keyed `schema:<file>#<field path>`;
//   - the venture graph's kinds (KINDS in ../engine/kinds/index.ts);
//   - graph-coverage.json beside this file: `covered`, each key with the kind that covers it, and `exceptions`, each
//     key with a reason that starts with its class (not-built, event, payload, reference, grade, classification).
//
// It fails when:
//   - a key is neither covered nor an exception (uncovered), so a new status field or a new element graph node kind
//     cannot land without a kind or a written reason;
//   - a covered key names a kind that is not in KINDS;
//   - a key is both covered and an exception, so building a kind removes its exception in the same change;
//   - a listed key no longer exists (stale), so the exceptions only shrink as their objects go;
//   - a reason is empty or does not start with a known class.
// --report prints the exceptions by class. Findings exit 1; a file that cannot be read exits 2.

import { join } from "node:path";
import { Effect } from "effect";
import { CannotRun } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import { NODE_KINDS } from "../engine/element-graph.ts";
import { KINDS } from "../engine/kinds/index.ts";

const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;
export const COVERAGE = "packages/naive/src/checks/graph-coverage.json";
const RECORDS = "packages/naive/src/records";

/** The field names that hold where a thing stands, alone or as the last word of a snake_case name. */
const STATUS_NAME = /(^|_)(status|state|stage|lifecycle|phase|outcome|verdict|resolution|firmness)$/;
/** Why something with a state may stay off the graph for now. Every exception names one. */
export const CLASSES = ["not-built", "event", "payload", "reference", "grade", "classification"] as const;

export interface Coverage {
  readonly says?: string;
  readonly covered: Readonly<Record<string, string>>;
  readonly exceptions: Readonly<Record<string, string>>;
}
export interface Found { readonly key: string; readonly values: readonly string[] }

const isObject = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === "object" && !Array.isArray(x);

/** Every status-like enum field in one schema, as `schema:<file>#<path>`. Pure. */
export function statusFields(file: string, schema: unknown): Found[] {
  const out: Found[] = [];
  const walk = (node: unknown, path: string): void => {
    if (!isObject(node)) return;
    if (isObject(node["properties"])) for (const [k, v] of Object.entries(node["properties"])) {
      const p = path ? `${path}.${k}` : k;
      const items = isObject(v) && isObject(v["items"]) ? v["items"] : null;
      const values = isObject(v) && Array.isArray(v["enum"]) ? v["enum"] : items && Array.isArray(items["enum"]) ? items["enum"] : null;
      if (STATUS_NAME.test(k) && values) out.push({ key: `schema:${file}#${p}`, values: values.map(String) });
      walk(v, p);
    }
    if (node["items"]) walk(node["items"], `${path}[]`);
    for (const defs of ["$defs", "definitions"]) if (isObject(node[defs])) for (const [k, v] of Object.entries(node[defs])) walk(v, `#${k}`);
    for (const many of ["oneOf", "anyOf", "allOf"]) if (Array.isArray(node[many])) for (const v of node[many]) walk(v, path);
  };
  walk(schema, "");
  return out;
}

/** Every finding, pure, so the test can break each rule on a copy. */
export function coverageErrors(found: readonly string[], kinds: readonly string[], coverage: Coverage): string[] {
  const out: string[] = [];
  const have = new Set(found), known = new Set(kinds);
  for (const key of found) if (!(key in coverage.covered) && !(key in coverage.exceptions)) out.push(`${key}: uncovered. Make it a node kind (engine/kinds/) and list it under covered, or list it under exceptions with the reason it is not one`);
  for (const [key, kind] of Object.entries(coverage.covered)) {
    if (!known.has(kind)) out.push(`${key}: covered by ${kind}, which is not a kind in engine/kinds/index.ts`);
    if (key in coverage.exceptions) out.push(`${key}: both covered and an exception; remove the exception`);
  }
  for (const key of [...Object.keys(coverage.covered), ...Object.keys(coverage.exceptions)]) if (!have.has(key)) out.push(`${key}: listed in ${COVERAGE} but no longer exists; remove it (the exceptions only shrink)`);
  for (const [key, reason] of Object.entries(coverage.exceptions)) {
    const cls = reason.split(":")[0]?.trim() ?? "";
    if (!(CLASSES as readonly string[]).includes(cls) || !reason.slice(cls.length + 1).trim()) out.push(`${key}: its reason must start with one of ${CLASSES.join(", ")}, then a colon and a sentence`);
  }
  return out;
}

/** The keys the repository holds now: the element graph's node kinds and every schema's status fields. */
export const foundKeys = Effect.gen(function* () {
  const fs = yield* VentureFs;
  const files = (yield* fs.list(join(root, RECORDS))).filter((f) => f.endsWith(".schema.json")).sort();
  const keys: string[] = NODE_KINDS.map((k) => `graph:${k}`);
  for (const f of files) {
    const schema = yield* readJson(join(root, RECORDS, f)).pipe(Effect.mapError((e) => new CannotRun({ message: `${RECORDS}/${f}: ${describe(e)}`, cause: e })));
    keys.push(...statusFields(f, schema).map((x) => x.key));
  }
  return keys;
});

export const checkGraphCoverage = Effect.gen(function* () {
  const coverage = (yield* readJson(join(root, COVERAGE)).pipe(Effect.mapError((e) => new CannotRun({ message: `${COVERAGE}: ${describe(e)}`, cause: e })))) as Coverage;
  const found = yield* foundKeys;
  const kinds = KINDS.map((k) => k.id as string);
  return { found, kinds, coverage, errors: coverageErrors(found, kinds, coverage) };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const json = process.argv.includes("--json"), report = process.argv.includes("--report");
  await runMain(Effect.gen(function* () {
    const r = yield* checkGraphCoverage;
    const byClass: Record<string, string[]> = {};
    for (const [key, reason] of Object.entries(r.coverage.exceptions)) (byClass[reason.split(":")[0] ?? ""] ??= []).push(key);
    const covered = Object.keys(r.coverage.covered).length, excepted = Object.keys(r.coverage.exceptions).length;
    if (json) console.log(JSON.stringify({ kinds: r.kinds, found: r.found.length, covered, exceptions: excepted, by_class: Object.fromEntries(Object.entries(byClass).map(([c, k]) => [c, k.length])), errors: r.errors }, null, 2));
    else {
      console.log(`graph coverage: ${r.found.length} stateful things, ${covered} on the venture graph (kinds: ${r.kinds.join(", ")}), ${excepted} listed with a reason`);
      if (report) for (const [c, keys] of Object.entries(byClass)) console.log(`\n${c} (${keys.length})\n  ${keys.join("\n  ")}`);
      for (const e of r.errors) console.log(`  ${e}`);
    }
    if (r.errors.length) process.exitCode = 1;
  }));
}
