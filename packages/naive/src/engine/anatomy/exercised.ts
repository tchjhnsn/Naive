// What code exercises among the element graph's nodes (EE-302), so a framework cell can read verified
// and not stop at built. A node the graph holds is built. It is verified only when something in this
// repository runs it and would fail if it broke, and only two such things exist today:
//
//   record:<type>          an example venture holds a file the type's paths name, and it passes the type's schema.
//                          check-records and the example tests read those files on every run.
//   workflow:<fn>/<id>     the workflow's module has its own test beside it, workflows/<id>-test.ts.
//
// Every other kind (skill, measure, decision class, tool, document, route, role, practice, control) has
// no such evidence, so it stays built. Nothing here asks a model or reads a claim a record makes about itself.
//
//   exercisedBy({ examples, model, validates, workflowTests })   pure
//   loadExercised()                                              the shipped repository, through VentureFs

import { Effect } from "effect";
import { join } from "node:path";
import { VentureFs, readJson } from "../../core/effect/fs.ts";
import type { NaiveError } from "../../core/effect/errors.ts";
import { globRegExp } from "../../records/index.ts";
import { validateValue } from "../../records/validate.ts";

/** Node keys, `<kind>:<id>`, that code exercises. */
export type Exercised = ReadonlySet<string>;

export type ExampleFile = { readonly path: string, readonly value: unknown };
export type ModelRecord = { readonly id: string, readonly schema?: string, readonly paths: readonly string[] };

/** The examples' own folder. A record type's glob that does not start here names no example. */
export const EXAMPLES = "packages/naive/src/records/examples/";

/**
 * The keys code exercises, from the example files, the data model, a schema check and the workflow tests.
 * `validates(schema, value)` is the record validator. A record type is exercised by one passing example.
 */
export function exercisedBy(input: {
  readonly examples: readonly ExampleFile[],
  readonly model: readonly ModelRecord[],
  readonly validates: (schema: string, value: unknown) => boolean,
  readonly workflowTests: readonly string[],
}): Set<string> {
  const out = new Set<string>();
  for (const r of input.model) {
    if (!r.schema) continue;
    const globs = r.paths.filter((p) => p.startsWith(EXAMPLES)).map(globRegExp);
    if (globs.length === 0) continue;
    const schema = r.schema;
    if (input.examples.some((f) => globs.some((g) => g.test(f.path)) && input.validates(schema, f.value))) out.add(`record:${r.id}`);
  }
  for (const w of input.workflowTests) out.add(`workflow:${w}`);
  return out;
}

const repoRoot = new URL("../../../../../", import.meta.url).pathname;
const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const schemaName = (stored: string): string => stored.slice(stored.lastIndexOf("/") + 1);

const modelOf = (v: unknown): ModelRecord[] => {
  if (!isObject(v) || !Array.isArray(v.records)) return [];
  const out: ModelRecord[] = [];
  for (const r of v.records) {
    if (!isObject(r) || typeof r.id !== "string" || !Array.isArray(r.paths)) continue;
    out.push({ id: r.id, schema: typeof r.schema === "string" ? r.schema : undefined, paths: r.paths.filter((p): p is string => typeof p === "string") });
  }
  return out;
};

/** The shipped repository's evidence: every JSON file under the examples, and every workflow test beside its module. */
export const loadExercised = Effect.fn("loadExercised")(function* (root: string = repoRoot): Effect.fn.Return<Exercised, NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const model = modelOf(yield* readJson(join(root, "packages/naive/src/records/data-model.json")));
  const examples: ExampleFile[] = [];
  for (const rel of yield* fs.listTree(join(root, EXAMPLES))) {
    if (!rel.endsWith(".json") || rel.split("/").some((part) => part.startsWith("."))) continue;
    const value = yield* readJson(join(root, EXAMPLES, rel)).pipe(Effect.orElseSucceed(() => undefined));
    if (value !== undefined) examples.push({ path: EXAMPLES + rel, value });
  }
  const workflowTests: string[] = [];
  const functions = join(root, "packages/naive/src/functions");
  for (const fn of yield* fs.listEntries(functions)) {
    if (!fn.isDirectory) continue;
    const dir = join(functions, fn.name, "workflows");
    if (!(yield* fs.isDirectory(dir))) continue;
    for (const name of yield* fs.list(dir)) {
      if (!name.endsWith("-test.ts")) continue;
      const id = name.slice(0, -"-test.ts".length);
      if (yield* fs.exists(join(dir, `${id}.ts`))) workflowTests.push(`${fn.name}/${id}`);
    }
  }
  return exercisedBy({ examples, model, validates: (schema, value) => validateValue(schemaName(schema), value).status === 0, workflowTests });
});
