// Checks the audience vocabulary (EE-303).
//
//   node packages/naive/src/checks/check-audience.ts [<venture dir>...]
//
// With no directory it checks the framework. With venture directories it also checks that venture's artifacts.
// It fails when:
//   - the catalog does not match audience-catalog.schema.json;
//   - a catalog id is not in the enum, or an enum value is not in the catalog (the two files agree both ways);
//   - an audience is listed twice;
//   - an audience's function is not a departments.json id and is not null;
//   - an audience's source is not a reference id in some layer's references.json;
//   - a document kind written for anyone outside the team reads a record or field marked private or sensitive;
//   - an artifact's audience, when set, is not a subset of its document kind's audience;
//   - an artifact written for the public has no publication policy or no approved_by.
// An artifact with no document kind is not held to a kind. Findings exit 1. A file that cannot be read exits 2.

import { join } from "node:path";
import { Effect } from "effect";
import { CannotRun } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import { EACH, fieldPathText, joinPaths, type PathStep } from "../core/field-path.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { recordPaths, recordTypesOf, type RecordPaths } from "../engine/document-sources.ts";
import { validateValue } from "../records/validate.ts";
import type { AudienceCatalog, DataModel, DocumentCatalog } from "../records/types/records.d.ts";
import { publicArtifactGaps } from "./check-publication.ts";

// EE_ROOT points the check at another copy of the repository (used by check-audience-test.ts).
const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;
export const CATALOG = "packages/naive/src/functions/audiences.json";
export const ENUM_SCHEMA = "packages/naive/src/records/audience.schema.json";
export const DEPARTMENTS = "packages/naive/src/functions/departments.json";
export const LAYERS = "packages/naive/src/records/layers";
export const DOCUMENTS = "packages/naive/src/functions/documents.json";
export const DATA_MODEL = "packages/naive/src/records/data-model.json";
const SCHEMA = "audience-catalog.schema.json";

/** What the catalog is checked against: the enum, the department ids, and every reference id. */
export type Known = { enumIds: ReadonlySet<string>; functions: ReadonlySet<string>; references: ReadonlySet<string> };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The schema's findings for the catalog, or a cannot-run when the schema itself cannot be read. */
export function schemaErrors(value: unknown): { errors: string[]; cannotRun: string | null } {
  const v = validateValue(SCHEMA, value);
  if (v.status === 2) return { errors: [], cannotRun: (v.stderr || v.stdout).trim() || `no schema ${SCHEMA}` };
  if (v.status === 0) return { errors: [], cannotRun: null };
  return { errors: (v.stdout + v.stderr).trim().split("\n").filter((l) => l && !/checked against/.test(l)), cannotRun: null };
}

/** The ids of audience.schema.json, in the file's order. An unreadable shape is an empty list. */
export function enumIds(schema: unknown): string[] {
  return isObject(schema) && Array.isArray(schema.enum) ? schema.enum.filter((x): x is string => typeof x === "string") : [];
}

/**
 * Every finding for a catalog that already matches its schema. Pure, so the test can call it on copies.
 * The enum, the departments and the reference ids are passed in.
 */
export function catalogErrors(cat: AudienceCatalog, known: Known): string[] {
  const out: string[] = [];
  const seen = new Set<string>();
  for (const a of cat.audiences) {
    if (seen.has(a.id)) out.push(`audience ${a.id} is listed twice`);
    seen.add(a.id);
    if (!known.enumIds.has(a.id)) out.push(`audience ${a.id} is in the catalog and not in the audience enum`);
    if (a.function !== null && !known.functions.has(a.function)) out.push(`audience ${a.id}: function ${a.function} is not a departments.json id`);
    for (const s of a.sources) if (!known.references.has(s)) out.push(`audience ${a.id}: source ${s} is not a reference id in ${LAYERS}/<layer>/references/references.json`);
  }
  for (const id of known.enumIds) if (!seen.has(id)) out.push(`audience ${id} is in the audience enum and not in the catalog`);
  return out;
}

type Kind = DocumentCatalog["kinds"][number];
type Section = Kind["sections"][number];

const markedRecord = (schema: unknown): "private" | "sensitive" | null => {
  if (!isObject(schema) || !isObject(schema.properties)) return null;
  if (isObject(schema.properties.private) && schema.properties.private.const === true) return "private";
  if (isObject(schema.properties.sensitive) && schema.properties.sensitive.const === true) return "sensitive";
  return null;
};

const listedPrivate = (schema: unknown): string[] => {
  if (!isObject(schema) || !isObject(schema.properties) || !isObject(schema.properties.private_fields)) return [];
  const values = schema.properties.private_fields.const;
  return Array.isArray(values) ? values.filter((x): x is string => typeof x === "string") : [];
};

/** The schema node a field path names, or undefined when the path leaves the schema. A $ref is not followed. */
function schemaAt(schema: unknown, steps: readonly PathStep[]): unknown {
  let at: unknown = schema;
  for (const s of steps) {
    if (!isObject(at) || typeof at.$ref === "string") return undefined;
    if (s.k === "field") {
      if (!isObject(at.properties) || !(s.name in at.properties)) return undefined;
      at = at.properties[s.name];
      continue;
    }
    if (!("items" in at)) return undefined;
    at = at.items;
  }
  return at;
}

const markedNode = (node: unknown): "private" | "sensitive" | null =>
  isObject(node) && node.private === true ? "private" : isObject(node) && node.sensitive === true ? "sensitive" : null;

/** The fields one section reads, as the raw token and the field path from the record root. */
function readFields(s: Section): { raw: string; steps: readonly PathStep[] | null }[] {
  const as = s.as ?? "text";
  const within = (f: string): readonly PathStep[] | null =>
    f.startsWith("^") ? joinPaths(f.slice(1)) : s.items !== undefined ? joinPaths(s.items, EACH, f) : joinPaths(f);
  const out: { raw: string; steps: readonly PathStep[] | null }[] = [];
  if (s.items !== undefined) out.push({ raw: s.items, steps: joinPaths(s.items) });
  if (s.field !== undefined && as !== "table") out.push({ raw: s.field, steps: as === "list" ? within(s.field) : joinPaths(s.field) });
  for (const c of s.columns ?? []) out.push({ raw: c.field, steps: within(c.field) });
  return out;
}

/**
 * A kind written for anyone whose max visibility is not team may not read a private or sensitive record or field.
 * A kind whose audiences are all team may. Pure.
 */
export function privateFieldErrors(catalog: DocumentCatalog, audiences: AudienceCatalog, types: readonly RecordPaths[], schemas: ReadonlyMap<string, unknown>): string[] {
  const vis = new Map(audiences.audiences.map((a) => [a.id, a.max_visibility]));
  const out: string[] = [];
  for (const k of catalog.kinds) {
    const outside = k.audience.filter((id) => vis.get(id) !== "team");
    if (!outside.length) continue;
    const who = outside.join(", ");
    for (const s of k.sections) {
      if (s.from === undefined) continue;
      for (const id of recordTypesOf(s.from, types)) {
        const schema = schemas.get(id);
        if (schema === undefined) continue;
        const record = markedRecord(schema);
        if (record) out.push(`kind ${k.id} is written for ${who}, and section ${s.id} reads ${id}, which is marked ${record}`);
        const listed = listedPrivate(schema);
        for (const field of readFields(s)) {
          const path = field.steps ? fieldPathText(field.steps) : field.raw;
          const byList = listed.includes(field.raw) || listed.includes(path);
          const byNode = markedNode(field.steps ? schemaAt(schema, field.steps) : undefined);
          const mark = byList ? "private" : byNode;
          if (mark) out.push(`kind ${k.id} is written for ${who}, and section ${s.id} reads ${path}, which is marked ${mark} on ${id}`);
        }
      }
    }
  }
  return out;
}

/** An artifact's audience, when set, is a subset of its document kind's. No document kind, no subset rule. */
export function subsetErrors(file: string, body: unknown, catalog: DocumentCatalog): string[] {
  if (!isObject(body) || typeof body.document_kind !== "string") return [];
  const kind = catalog.kinds.find((k) => k.id === body.document_kind);
  if (!kind || !Array.isArray(body.audience)) return [];
  return body.audience.filter((id): id is string => typeof id === "string" && !kind.audience.some((a) => a === id))
    .map((id) => `${file}: audience ${id} is outside ${kind.id}, which is written for ${kind.audience.join(", ")}`);
}

/** An artifact written for the public needs the publication policy and a person's approval. The gaps come from check-publication. */
export function publicAudienceErrors(dir: string, file: string, body: unknown): string[] {
  if (!isObject(body) || !Array.isArray(body.audience) || !body.audience.includes("public")) return [];
  const approved = typeof body.approved_by === "string" ? body.approved_by : undefined;
  return publicArtifactGaps(dir, approved).map((gap) => `${file}: written for public, and ${gap}`);
}

const read = (file: string) => readJson(join(root, file)).pipe(Effect.mapError((e) => new CannotRun({ message: `${file}: ${describe(e)}`, cause: e })));

/** The department ids in departments.json. */
const functionsOf = (value: unknown): Set<string> => new Set(
  isObject(value) && Array.isArray(value.departments)
    ? value.departments.flatMap((d) => (isObject(d) && typeof d.id === "string" ? [d.id] : []))
    : [],
);

/** Every reference id in some layer's references.json. */
const referenceIds = Effect.gen(function* () {
  const fs = yield* VentureFs;
  const ids = new Set<string>();
  const layers = yield* fs.list(join(root, LAYERS)).pipe(Effect.mapError((e) => new CannotRun({ message: `${LAYERS}: ${describe(e)}`, cause: e })));
  for (const layer of layers) {
    const file = `${LAYERS}/${layer}/references/references.json`;
    if (!(yield* fs.exists(join(root, file)))) continue;
    const body = yield* read(file);
    if (!isObject(body) || !Array.isArray(body.references)) continue;
    for (const r of body.references) if (isObject(r) && typeof r.id === "string") ids.add(r.id);
  }
  return ids;
});

/** The schema of each record type a document section reads, from the path the data model gives it. A missing file is skipped. */
const sectionSchemas = Effect.fnUntraced(function* (docs: DocumentCatalog, model: DataModel) {
  const fs = yield* VentureFs;
  const types = recordPaths(model.records ?? []);
  const out = new Map<string, unknown>();
  const wanted = new Set(docs.kinds.flatMap((k) => k.sections.flatMap((s) => (s.from === undefined ? [] : recordTypesOf(s.from, types)))));
  for (const r of model.records ?? []) {
    if (typeof r.schema !== "string" || !wanted.has(r.id)) continue;
    const file = join(root, r.schema);
    if (!(yield* fs.exists(file))) continue;
    out.set(r.id, yield* read(r.schema));
  }
  return { types, schemas: out };
});

const artifactsIn = Effect.fnUntraced(function* (dir: string) {
  const fs = yield* VentureFs;
  const folder = ventureFile(dir, "artifacts");
  if (!(yield* fs.exists(folder))) return [] as { file: string; body: unknown }[];
  const out: { file: string; body: unknown }[] = [];
  for (const name of (yield* fs.list(folder)).filter((n) => n.endsWith(".json")).sort()) {
    const file = `artifacts/${name}`;
    out.push({ file, body: yield* readJson(join(folder, name)).pipe(Effect.mapError((e) => new CannotRun({ message: `${dir}/${file}: ${describe(e)}`, cause: e }))) });
  }
  return out;
});

/** Reads the catalog and the files it is held to, then each venture's artifacts. */
export const checkAudience = Effect.fn("checkAudience")(function* (ventures: string[] = []) {
  const raw = yield* read(CATALOG);
  const schema = schemaErrors(raw);
  if (schema.cannotRun) return yield* Effect.fail(new CannotRun({ message: schema.cannotRun }));
  if (schema.errors.length) return { errors: schema.errors.map((e) => `${CATALOG}: ${e}`), count: 0 };
  const known: Known = {
    enumIds: new Set(enumIds(yield* read(ENUM_SCHEMA))),
    functions: functionsOf(yield* read(DEPARTMENTS)),
    references: yield* referenceIds,
  };
  const cat = raw as AudienceCatalog;
  const errors = catalogErrors(cat, known).map((e) => `${CATALOG}: ${e}`);
  const docs = (yield* read(DOCUMENTS)) as DocumentCatalog;
  const loaded = yield* sectionSchemas(docs, (yield* read(DATA_MODEL)) as DataModel);
  errors.push(...privateFieldErrors(docs, cat, loaded.types, loaded.schemas).map((e) => `${DOCUMENTS}: ${e}`));
  for (const dir of ventures) {
    for (const a of yield* artifactsIn(dir)) {
      errors.push(...subsetErrors(`${dir}/${a.file}`, a.body, docs));
      errors.push(...publicAudienceErrors(dir, `${dir}/${a.file}`, a.body));
    }
  }
  return { errors, count: cat.audiences.length };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const ventures = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  await runMain(Effect.map(checkAudience(ventures), ({ errors, count }) => {
    for (const e of errors) console.error(`FAIL  ${e}`);
    if (errors.length) { process.exitCode = 1; return; }
    console.log(`ok  ${count} audiences, and the catalog and the audience enum agree`);
  }));
}
