// Checks each function's document elements, packages/naive/src/functions/<function>/elements.json (EE-283): the
// essential documents of a function and the elements they are made of, each element with exactly one home.
//
//   node packages/naive/src/checks/check-elements.ts [--json]
//
// It fails when:
//   - a registry does not match document-elements.schema.json;
//   - its function is not the folder it sits in, or not an id in packages/naive/src/functions/departments.json;
//   - its apqc is not that function's APQC category;
//   - a document or an element id is listed twice;
//   - an element's home is not a record type in the data model, or names a field its schema does not have;
//   - one field of one record type is the home of two elements (an element has exactly one home); for an element held as
//     financial facts (a home with concepts and scenarios, EE-290) one home is a field, a concept and a scenario, so two
//     elements may share financial-facts.facts but never a concept in the same scenario;
//   - an element names a dimension packages/naive/src/functions/dimensions.json lacks, or a home names a concept
//     packages/naive/src/functions/finance/concepts.json lacks (EE-290);
//   - a document names an element the registry lacks, or a kind packages/naive/src/functions/documents.json lacks;
//   - an element no document uses.
// --json prints each registry's documents and elements with their homes.
//
// It reads files through VentureFs (EE-125). Findings exit 1; a file that cannot be read exits 2.

import { join } from "node:path";
import { Effect } from "effect";
import { CannotRun } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import { recordsIn } from "../records/index.ts";
import { validateValue } from "../records/validate.ts";
import type { DataModel, DocumentElements } from "../records/types/records.d.ts";

// EE_ROOT points the check at another copy of the repository (used by check-elements-test.ts).
const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;
const FUNCTIONS = "packages/naive/src/functions";
export const registryPath = (fn: string) => `${FUNCTIONS}/${fn}/elements.json`;

/** The part of a JSON Schema a field path is resolved against. */
type Node = { properties?: Record<string, Node>; items?: Node; $ref?: string };
/** What the pure check needs to know about the rest of the repository. */
export type Context = {
  functions: Map<string, string>; // function id to its APQC category
  schemas: Map<string, Node>; // record type id to its schema
  kinds: Set<string>; // document kind ids in the catalog
  dimensions: Set<string>; // dimension ids in packages/naive/src/functions/dimensions.json (EE-290)
  concepts: Set<string>; // concept QNames in packages/naive/src/functions/finance/concepts.json (EE-290)
};

/** Whether a dotted field path names a property of the schema, walking into objects and the items of arrays. A step
 *  into a $ref'd part is accepted, because a referenced part's fields are that part's own business. */
export function hasField(schema: Node, path: string): boolean {
  let node: Node | undefined = schema;
  for (const step of path.split(".")) {
    while (node?.items) node = node.items;
    if (node?.$ref) return true;
    node = node?.properties?.[step];
    if (!node) return false;
  }
  return true;
}

const schemaErrors = (value: unknown): string[] => {
  const v = validateValue("document-elements.schema.json", value);
  return v.status === 0 ? [] : (v.stdout + v.stderr).trim().split("\n").filter((l: string) => l && !/checked against/.test(l));
};

/** Every finding for one registry that already matches its schema, sitting in the folder of function `folder`. Pure,
 *  so the test can call it on copies. */
export function elementErrors(reg: DocumentElements, folder: string, ctx: Context): string[] {
  const out: string[] = [];
  if (reg.function !== folder) out.push(`function ${reg.function} is not the folder it sits in (${folder})`);
  if (!ctx.functions.has(reg.function)) out.push(`function ${reg.function} is not in departments.json`);
  else if (reg.apqc && reg.apqc !== ctx.functions.get(reg.function)) out.push(`apqc ${reg.apqc} is not ${reg.function}'s APQC category (${ctx.functions.get(reg.function)})`);
  const twice = (ids: string[]) => ids.filter((id, i) => ids.indexOf(id) !== i);
  for (const id of new Set(twice(reg.documents.map((d) => d.id)))) out.push(`document ${id} is listed twice`);
  for (const id of new Set(twice(reg.elements.map((e) => e.id)))) out.push(`element ${id} is listed twice`);
  const homeOf = new Map<string, string>();
  for (const e of reg.elements) {
    const schema = ctx.schemas.get(e.home.record);
    if (!schema) { out.push(`element ${e.id} (${e.name}): ${e.home.record} is not a record type with a schema`); continue; }
    for (const d of e.dimensions ?? []) if (!ctx.dimensions.has(d)) out.push(`element ${e.id} (${e.name}): dimension ${d} is not in packages/naive/src/functions/dimensions.json`);
    for (const c of e.home.concepts ?? []) if (!ctx.concepts.has(c)) out.push(`element ${e.id} (${e.name}): concept ${c} is not in packages/naive/src/functions/finance/concepts.json`);
    const cells = e.home.concepts ? e.home.concepts.flatMap((c) => (e.home.scenarios ?? []).map((sc) => `#${c}@${sc}`)) : [""];
    for (const f of e.home.fields) {
      if (!hasField(schema, f)) out.push(`element ${e.id} (${e.name}): ${e.home.record} has no field ${f}`);
      for (const cell of cells) {
        const key = `${e.home.record}.${f}${cell}`, other = homeOf.get(key);
        if (other) out.push(`${key} is the home of both ${other} and ${e.id}: an element has exactly one home`);
        else homeOf.set(key, e.id);
      }
    }
  }
  const ids = new Set(reg.elements.map((e) => e.id)), used = new Set<string>();
  for (const d of reg.documents) {
    if (d.kind && !ctx.kinds.has(d.kind)) out.push(`document ${d.id} (${d.name}): kind ${d.kind} is not in documents.json`);
    for (const e of d.elements) { used.add(e); if (!ids.has(e)) out.push(`document ${d.id} (${d.name}) names ${e}, which the registry lacks`); }
  }
  for (const e of reg.elements) if (!used.has(e.id)) out.push(`element ${e.id} (${e.name}) is used by no document`);
  return out;
}

const read = (file: string) => readJson(join(root, file)).pipe(Effect.mapError((e) => new CannotRun({ message: `${file}: ${describe(e)}`, cause: e })));

/** Reads every function's registry and the files it is checked against, and checks each. */
export const checkElements = Effect.gen(function* () {
  const fs = yield* VentureFs;
  const departments = (yield* read(`${FUNCTIONS}/departments.json`)) as { departments: { id: string; apqc: { id: string } }[] };
  const records = recordsIn(root), model: DataModel = records.readDataModel();
  const catalog = (yield* read(`${FUNCTIONS}/documents.json`)) as { kinds: { id: string }[] };
  const functions = new Map(departments.departments.map((d) => [d.id, d.apqc.id]));
  const schemas = new Map<string, Node>();
  for (const r of model.records) if (r.schema) schemas.set(r.id, (yield* readJson(records.recordPath(r.schema)).pipe(Effect.mapError((e) => new CannotRun({ message: `${r.schema}: ${describe(e)}`, cause: e })))) as Node);
  const dimensionCatalog = (yield* read(`${FUNCTIONS}/dimensions.json`)) as { dimensions: { id: string }[] };
  const conceptCatalog = (yield* read(`${FUNCTIONS}/finance/concepts.json`)) as { concepts: { qname: string }[] };
  const ctx: Context = { functions, schemas, kinds: new Set(catalog.kinds.map((k) => k.id)),
    dimensions: new Set(dimensionCatalog.dimensions.map((d) => d.id)), concepts: new Set(conceptCatalog.concepts.map((c) => c.qname)) };
  const errors: string[] = [], registries: DocumentElements[] = [];
  for (const fn of functions.keys()) {
    const file = registryPath(fn);
    if (!(yield* fs.exists(join(root, file)))) continue;
    const raw = yield* read(file);
    const bad = schemaErrors(raw);
    if (bad.length) { errors.push(...bad.map((e) => `${file}: ${e}`)); continue; }
    registries.push(raw as DocumentElements);
    errors.push(...elementErrors(raw as DocumentElements, fn, ctx).map((e) => `${file}: ${e}`));
  }
  return { errors, registries };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const json = process.argv.includes("--json");
  await runMain(Effect.map(checkElements, ({ errors, registries }) => {
    if (json) console.log(JSON.stringify({ ok: !errors.length, errors, registries }, null, 2));
    if (errors.length) { if (!json) for (const e of errors) console.error(`FAIL  ${e}`); process.exitCode = 1; return; }
    if (json) return;
    for (const r of registries) console.log(`${r.function}: ${r.documents.length} documents, ${r.elements.length} elements, each with one home.`);
  }));
}
