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
//   - an element's home is not a field path, is not a record type in the data model, or names a field its
//     schema does not have;
//   - one field of one record type is the home of two elements (an element has exactly one home);
//   - a document names an element the registry lacks, or a kind packages/naive/src/functions/documents.json lacks;
//   - an element no document uses;
//   - a document's kind has a section that reads a record type the registry homes but a field no element homes, or
//     the whole of such a record with no field (every section names one registry field, so a missing record shows as
//     a hole at once);
//   - an element of a document that no section of the document's kind reads.
// A section that reads a record type no element of the registry homes (a person, a product, a budget) is another
// function's to hold, and is left alone until that function has a registry.
// --json prints each registry's documents and elements with their homes.
//
// It reads files through VentureFs (EE-125). Findings exit 1; a file that cannot be read exits 2.

import { join } from "node:path";
import { Effect } from "effect";
import { CannotRun } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import { isFieldPath, schemaHasPath } from "../core/field-path.ts";
import { recordPaths, recordTypesOf, type Section } from "../engine/document-sources.ts";
import { recordsIn } from "../records/index.ts";
import { validateValue } from "../records/validate.ts";
import type { DataModel, DocumentCatalog, DocumentElements } from "../records/types/records.d.ts";

// EE_ROOT points the check at another copy of the repository (used by check-elements-test.ts).
const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;
const FUNCTIONS = "packages/naive/src/functions";
export const registryPath = (fn: string) => `${FUNCTIONS}/${fn}/elements.json`;

/** What the pure check needs to know about the rest of the repository. */
export type Context = {
  functions: Map<string, string>; // function id to its APQC category
  schemas: Map<string, unknown>; // record type id to its schema
  kinds: Map<string, readonly Section[]>; // each document kind in the catalog, with its sections
  typesOf: (from: string) => string[]; // the record types a section's from reads
};

/** The field paths one bound section reads: each column (under its items when it has items, a ^ column from the record
 *  an item sits in), else its items or its field. Empty for a section that reads a whole record. Pure. */
export function fieldsRead(s: Section): string[] {
  if (s.columns?.length) return s.columns.map((c) => (c.field.startsWith("^") ? c.field.slice(1) : s.items ? `${s.items}[].${c.field}` : c.field));
  const f = s.items ?? s.field;
  return f ? [f] : [];
}

/** Whether field path f sits at or under field path h. Pure. */
const under = (f: string, h: string): boolean => f === h || f.startsWith(`${h}.`) || f.startsWith(`${h}[`);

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
    for (const f of e.home.fields) {
      if (!isFieldPath(f)) out.push(`element ${e.id} (${e.name}): ${f} is not a field path (a.b, a[].b for every item, a[key].b for one)`);
      else if (!schemaHasPath(schema, f)) out.push(`element ${e.id} (${e.name}): ${e.home.record} has no field ${f}`);
      const key = `${e.home.record}.${f}`, other = homeOf.get(key);
      if (other) out.push(`${key} is the home of both ${other} and ${e.id}: an element has exactly one home`);
      else homeOf.set(key, e.id);
    }
  }
  const ids = new Set(reg.elements.map((e) => e.id)), used = new Set<string>();
  for (const d of reg.documents) {
    if (d.kind && !ctx.kinds.has(d.kind)) out.push(`document ${d.id} (${d.name}): kind ${d.kind} is not in documents.json`);
    for (const e of d.elements) { used.add(e); if (!ids.has(e)) out.push(`document ${d.id} (${d.name}) names ${e}, which the registry lacks`); }
  }
  for (const e of reg.elements) if (!used.has(e.id)) out.push(`element ${e.id} (${e.name}) is used by no document`);
  out.push(...sectionErrors(reg, ctx));
  return out;
}

/** Every section of a registry document's kind names one registry field, and every element of the document is read by
 *  a section. Pure. */
export function sectionErrors(reg: DocumentElements, ctx: Context): string[] {
  const out: string[] = [];
  const homed = new Set(reg.elements.map((e) => e.home.record));
  const byId = new Map(reg.elements.map((e) => [e.id, e]));
  for (const d of reg.documents) {
    const sections = d.kind ? ctx.kinds.get(d.kind) : undefined;
    if (!d.kind || !sections) continue;
    const read: { type: string; field: string }[] = [];
    for (const s of sections) {
      if (s.from === undefined) continue;
      for (const type of ctx.typesOf(s.from).filter((t) => homed.has(t))) {
        const fields = fieldsRead(s);
        if (!fields.length) out.push(`${d.kind} section ${s.id} reads the whole of ${type}: name the field an element homes`);
        for (const field of fields) {
          read.push({ type, field });
          if (!reg.elements.some((e) => e.home.record === type && e.home.fields.some((h) => under(field, h))))
            out.push(`${d.kind} section ${s.id} reads ${type} ${field}, which no element of the registry homes`);
        }
      }
    }
    for (const id of d.elements) {
      const e = byId.get(id);
      if (e && !read.some((r) => r.type === e.home.record && e.home.fields.some((h) => under(r.field, h) || under(h, r.field))))
        out.push(`document ${d.id} (${d.name}): no section of ${d.kind} reads element ${e.id} (${e.name}), at ${e.home.record} ${e.home.fields.join(", ")}`);
    }
  }
  return out;
}

const read = (file: string) => readJson(join(root, file)).pipe(Effect.mapError((e) => new CannotRun({ message: `${file}: ${describe(e)}`, cause: e })));

/** Reads every function's registry and the files it is checked against, and checks each. */
export const checkElements = Effect.gen(function* () {
  const fs = yield* VentureFs;
  const departments = (yield* read(`${FUNCTIONS}/departments.json`)) as { departments: { id: string; apqc: { id: string } }[] };
  const records = recordsIn(root), model: DataModel = records.readDataModel();
  const catalog = (yield* read(`${FUNCTIONS}/documents.json`)) as Pick<DocumentCatalog, "kinds">;
  const functions = new Map(departments.departments.map((d) => [d.id, d.apqc.id]));
  const schemas = new Map<string, unknown>();
  for (const r of model.records) if (r.schema) schemas.set(r.id, yield* readJson(records.recordPath(r.schema)).pipe(Effect.mapError((e) => new CannotRun({ message: `${r.schema}: ${describe(e)}`, cause: e }))));
  const types = recordPaths(model.records);
  const ctx: Context = { functions, schemas, kinds: new Map(catalog.kinds.map((k) => [k.id, k.sections])), typesOf: (from) => recordTypesOf(from, types) };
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
