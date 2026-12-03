// Checks the document catalog, packages/naive/src/functions/documents.json (EE-218), and a venture's own rendered
// documents against the ladder.
//
//   node packages/naive/src/checks/check-documents.ts [<venture dir>...] [--json]
//
// The catalog fails when:
//   - it does not match document-catalog.schema.json;
//   - a format, rule, rung, kind or a section inside one kind is listed twice;
//   - the ladder is not one chain: no single first rung (after null), an `after` that names no rung, a cycle, or a
//     rung no chain reaches;
//   - a format's rung is not a rung, a rung's format is not a format, or the two disagree about each other;
//   - the first rung has no format Naive renders itself, so a reading copy could not be written in house;
//   - a rule names a format the catalog lacks, or names one in both `then` and `not`;
//   - a kind's function is not in departments.json, its artifact_kind is not one artifact.schema.json lists, its
//     highest_rung is not reachable, or one of its formats sits on a rung off that climb;
//   - a kind's section reads a path no venture record type in the data model matches (a hole section reads nothing);
//   - a bound section names a field, an items path or a column field that the schema of no record type it reads
//     defines, a table names no columns, a list or entries name no field, a ^ column (the parent record) sits in a
//     table with no items, or a written section or a hole says how to show records it does not read (EE-282);
//   - a section shown as a statement names no statement, or one not shown as a statement names a statement or a
//     scenario (EE-299); that the statement exists is packages/naive/src/checks/check-statements.ts;
//   - a kind's style names a brand record type the data model lacks, or a field that record type's schema does not
//     define (EE-230);
//   - a rung requires a record path no record type matches, or a decision class no function's decisions.json has.
//
// A venture fails when a document artifact (one with document_kind) sits on a rung whose rung below is missing or has
// no approved_by: the ladder is fail closed, a printable reading copy a person approved comes before any interactive
// page and the page before the live site. It never fails because a person approved something a rule pointed away
// from: the rules are the catalog's opinion and a person decides.
//
// It reads files through VentureFs (EE-125). Findings exit 1; a file that cannot be read exits 2.

import { join } from "node:path";
import { Effect } from "effect";
import { CannotRun } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import { globRegExp, venturePaths } from "../records/index.ts";
import { validateValue } from "../records/validate.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { climbTo, firstRung } from "../engine/documents.ts";
import type { Artifact, DataModel, DocumentCatalog } from "../records/types/records.d.ts";

// EE_ROOT points the check at another copy of the repository (used by check-documents-test.ts).
const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;
export const CATALOG = "packages/naive/src/functions/documents.json";
export const DEPARTMENTS = "packages/naive/src/functions/departments.json";
export const DATA_MODEL = "packages/naive/src/records/data-model.json";
export const ARTIFACT_SCHEMA = "packages/naive/src/records/artifact.schema.json";
export const FUNCTIONS = "packages/naive/src/functions";

/**
 * What the catalog is checked against: the ids and globs it may name, and the schema of each record type a kind's
 * style names, by record type id.
 */
export type Known = {
  functions: Set<string>; artifactKinds: Set<string>; recordGlobs: RegExp[]; classes: Set<string>; styleSchemas: Map<string, unknown>;
  /** Each venture record type with the globs of its paths, so a section's `from` finds the record types it reads. */
  recordTypes?: { id: string; globs: RegExp[] }[];
  /** The schema of each record type a section reads, by record type id. A type with no schema here is not checked. */
  sectionSchemas?: Map<string, unknown>;
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const matchesARecord = (known: Known, path: string) => known.recordGlobs.some((g) => g.test(path));

/**
 * True when a JSON Schema defines the dotted field: each step is a declared property, after following a local $ref
 * and stepping into a list's items. A key of a free map (a brand's color token names) is not a field.
 */
export function schemaHasField(schema: unknown, dotted: string): boolean {
  const defs = isObject(schema) && isObject(schema.$defs) ? schema.$defs : {};
  const resolve = (s: unknown): unknown => {
    let at = s;
    for (let hops = 0; hops < 8; hops++) {
      if (isObject(at) && typeof at.$ref === "string" && at.$ref.startsWith("#/$defs/")) at = defs[at.$ref.slice("#/$defs/".length)];
      else if (isObject(at) && at.type === "array" && isObject(at.items)) at = at.items;
      else return at;
    }
    return at;
  };
  let at: unknown = schema;
  for (const key of dotted.split(".")) {
    at = resolve(at);
    if (!isObject(at) || !isObject(at.properties) || !(key in at.properties)) return false;
    at = at.properties[key];
  }
  return true;
}

/** Every finding for a catalog that already matches its schema. Pure, so the test can call it on copies. */
export function catalogErrors(c: DocumentCatalog, known: Known): string[] {
  const out: string[] = [];
  const twice = (what: string, xs: string[]) => {
    const seen = new Set<string>();
    for (const x of xs) { if (seen.has(x)) out.push(`${what} ${x} is listed twice`); seen.add(x); }
  };
  twice("format", c.formats.map((f) => f.id));
  twice("rule", c.rules.map((r) => r.id));
  twice("rung", c.ladder.rungs.map((r) => r.id));
  twice("kind", c.kinds.map((k) => k.id));

  const formats = new Set(c.formats.map((f) => f.id));
  const rungs = new Set(c.ladder.rungs.map((r) => r.id));

  // The ladder is one chain: one first rung, every `after` a rung, no cycle, every rung reached.
  const first = firstRung(c);
  if (!first) out.push(`the ladder has ${c.ladder.rungs.filter((r) => r.after === null).length} rungs with no rung below them, not one`);
  for (const r of c.ladder.rungs) {
    if (r.after !== null && !rungs.has(r.after)) out.push(`rung ${r.id} comes after ${r.after}, which is not a rung`);
    else if (!climbTo(c, r.id).length) out.push(`rung ${r.id} does not reach the first rung: the ladder has a cycle or a broken link`);
    for (const f of r.formats) if (!formats.has(f)) out.push(`rung ${r.id} lists the format ${f}, which the catalog lacks`);
    for (const path of r.requires?.records ?? []) if (!matchesARecord(known, path)) out.push(`rung ${r.id} requires the record ${path}, which no venture record type in ${DATA_MODEL} matches`);
    for (const cls of r.requires?.decisions ?? []) if (!known.classes.has(cls)) out.push(`rung ${r.id} requires a decision of class ${cls}, which no function's decisions.json has`);
  }
  for (const f of c.formats) {
    if (!rungs.has(f.rung)) out.push(`format ${f.id} sits on the rung ${f.rung}, which is not a rung`);
    else if (!c.ladder.rungs.find((r) => r.id === f.rung)?.formats.includes(f.id)) out.push(`format ${f.id} says it sits on ${f.rung}, which does not list it`);
  }
  if (first && !c.formats.some((f) => f.rung === first.id && f.renderer === "naive"))
    out.push(`the first rung ${first.id} has no format Naive renders itself, so no reading copy could be written in house`);

  for (const r of c.rules) {
    for (const f of [...r.then, ...(r.not ?? [])]) if (!formats.has(f)) out.push(`rule ${r.id} names the format ${f}, which the catalog lacks`);
    for (const f of r.then) if ((r.not ?? []).includes(f)) out.push(`rule ${r.id} both points to ${f} and rules it out`);
  }

  for (const k of c.kinds) {
    const at = `kind ${k.id}`;
    twice(`${at} section`, k.sections.map((s) => s.id));
    if (!known.functions.has(k.function)) out.push(`${at} belongs to the function ${k.function}, which ${DEPARTMENTS} does not list`);
    if (!known.artifactKinds.has(k.artifact_kind)) out.push(`${at} is an artifact of kind ${k.artifact_kind}, which ${ARTIFACT_SCHEMA} does not list`);
    const climb = climbTo(c, k.highest_rung);
    if (!climb.length) out.push(`${at} climbs to ${k.highest_rung}, which is not a rung the ladder reaches`);
    else {
      const reachable = new Set(climb.map((r) => r.id));
      for (const f of k.formats) {
        const on = c.formats.find((x) => x.id === f)?.rung;
        if (on && !reachable.has(on)) out.push(`${at} is made as ${f}, which sits on ${on}, a rung off its climb to ${k.highest_rung}`);
      }
      if (!k.formats.some((f) => reachable.has(c.formats.find((x) => x.id === f)?.rung ?? "")
        && c.formats.find((x) => x.id === f)?.rung === climb[0].id)) out.push(`${at} has no format on the first rung, so it would skip the reading copy`);
    }
    for (const s of k.sections) {
      if (s.from !== undefined && !matchesARecord(known, s.from)) out.push(`${at} section ${s.id} reads ${s.from}, which no venture record type in ${DATA_MODEL} matches`);
      out.push(...sectionErrors(s, known).map((e) => `${at} section ${s.id} ${e}`));
    }
    for (const st of k.style) {
      const schema = known.styleSchemas.get(st.record_type);
      if (schema === undefined) out.push(`${at} is styled by ${st.record_type}, which no record type in ${DATA_MODEL} names with a schema`);
      else if (!schemaHasField(schema, st.field)) out.push(`${at} is styled by ${st.record_type} ${st.field}, which is not a field of the ${st.record_type} schema`);
    }
  }
  return out;
}

type Section = DocumentCatalog["kinds"][number]["sections"][number];

/**
 * The findings for one section's shape (EE-282): a table names its columns, a list its field, a written section or a
 * hole says nothing about records it does not read, and every field, items path and column field a bound section
 * names is defined by the schema of a record type it reads. A section whose record types have no schema in `known`
 * is not checked for fields. Pure.
 */
export function sectionErrors(s: Section, known: Known): string[] {
  const out: string[] = [];
  const as = s.as ?? "text";
  if (s.write !== undefined || s.hole !== undefined) {
    const what = s.write !== undefined ? "is written" : "is a hole";
    if (s.write !== undefined && s.from !== undefined) out.push(`${what} and also reads ${s.from}: a written section reads no record`);
    for (const key of ["field", "as", "columns", "items", "statement", "scenario"] as const) if (s[key] !== undefined) out.push(`${what} and names ${key}, which only a section that reads records uses`);
    return out;
  }
  if (as === "table" && !s.columns?.length) out.push("is a table with no columns: name each column's title and field");
  if (as !== "table" && s.columns !== undefined) out.push(`names columns but shows its records as ${as}, not a table`);
  if (as === "statement" && !s.statement) out.push("is shown as a statement and names none: name a statement of packages/naive/src/functions/finance/statements.json");
  if (as !== "statement" && (s.statement !== undefined || s.scenario !== undefined)) out.push(`names a statement or a scenario but shows its records as ${as}, not a statement`);
  if (as === "statement" && (s.field !== undefined || s.items !== undefined)) out.push("is shown as a statement and names a field or items: a statement reads the lines of the statement it names");
  if (as === "list" && !s.field) out.push("is a list with no field: name the string or list of strings each bullet reads");
  if (as === "entries" && !s.field) out.push("shows entries with no field: name the map of key to value it reads");
  if (as === "entries" && s.items !== undefined) out.push("shows entries and names items: entries read one map in each record");
  for (const c of s.columns ?? []) if (c.field.startsWith("^") && s.items === undefined) out.push(`has the column ${c.title} reading ${c.field}, but a ^ field reads the record an item sits in and the table names no items`);
  if (s.from === undefined) return out;
  const types = (known.recordTypes ?? []).filter((t) => t.globs.some((g) => g.test(s.from as string))).map((t) => t.id);
  const schemas = types.flatMap((id) => (known.sectionSchemas?.has(id) ? [known.sectionSchemas.get(id)] : []));
  if (!schemas.length) return out;
  const defined = (dotted: string) => schemas.some((schema) => schemaHasField(schema, dotted));
  const within = (f: string) => (f.startsWith("^") ? f.slice(1) : s.items ? `${s.items}.${f}` : f);
  const where = types.join(" or ");
  if (s.items !== undefined && !defined(s.items)) out.push(`reads items at ${s.items}, which is not a field of the ${where} schema`);
  if (s.field !== undefined && as !== "table" && !defined(as === "list" ? within(s.field) : s.field)) out.push(`reads the field ${as === "list" ? within(s.field) : s.field}, which is not a field of the ${where} schema`);
  for (const c of s.columns ?? []) if (!defined(within(c.field))) out.push(`has the column ${c.title} reading ${within(c.field)}, which is not a field of the ${where} schema`);
  return out;
}

/** A document artifact as the ladder check reads it. */
export type Document = { file: string; kind: string; format: string; approved_by?: string };

/**
 * Every finding for one venture's document artifacts: a document on a rung whose rung below is missing or
 * unapproved. Pure, so the test can call it on a list.
 */
export function ladderErrors(c: DocumentCatalog, venture: string, docs: Document[]): string[] {
  return docs.flatMap((d) => documentLadderErrors(c, d, docs).map((e) => `${venture}: ${e}`));
}

/**
 * The ladder findings for one document among the venture's documents, each starting with its file. Pure; the artifact
 * lint (packages/naive/src/checks/artifact-lint.ts, EE-231) calls it per artifact.
 */
export function documentLadderErrors(c: DocumentCatalog, d: Document, docs: Document[]): string[] {
  const out: string[] = [];
  const rungOf = (format: string) => c.formats.find((f) => f.id === format)?.rung ?? null;
  const kind = c.kinds.find((k) => k.id === d.kind);
  if (!kind) return [`${d.file} is a ${d.kind}, which the catalog has no kind for`];
  const on = rungOf(d.format);
  if (!on) return [`${d.file} is a ${d.format}, which the catalog has no format for`];
  const climb = climbTo(c, on);
  for (const below of climb.slice(0, -1)) {
    const under = docs.find((x) => x.kind === d.kind && rungOf(x.format) === below.id);
    if (!under) out.push(`${d.file} sits on ${on} with no ${below.id} of ${d.kind} rendered: ${below.what}`);
    else if (!under.approved_by) out.push(`${d.file} sits on ${on} and ${under.file}, its ${below.id}, has no approved_by: a person approves each rung before the next`);
  }
  return out;
}

const read = (file: string) => readJson(join(root, file)).pipe(Effect.mapError((e) => new CannotRun({ message: `${file}: ${describe(e)}`, cause: e })));

const knownFrom = (departments: unknown, model: unknown, artifactSchema: unknown, classes: Set<string>, styleSchemas: Map<string, unknown>, sectionSchemas: Map<string, unknown>): Known => ({
  functions: new Set(isObject(departments) && Array.isArray(departments.departments)
    ? departments.departments.flatMap((d: unknown) => (isObject(d) && typeof d.id === "string" ? [d.id] : [])) : []),
  artifactKinds: new Set(isObject(artifactSchema) && isObject(artifactSchema.properties) && isObject(artifactSchema.properties.kind)
    && Array.isArray(artifactSchema.properties.kind.enum) ? artifactSchema.properties.kind.enum.map(String) : []),
  recordGlobs: ((model as DataModel).records ?? []).flatMap((r) => venturePaths(r).map(globRegExp)),
  classes,
  styleSchemas,
  recordTypes: ((model as DataModel).records ?? []).map((r) => ({ id: r.id, globs: venturePaths(r).map(globRegExp) })),
  sectionSchemas,
});

/** The schema of each record type a kind's style names, read from the path the data model gives it. */
const styleSchemasFor = (c: DocumentCatalog, model: unknown) => Effect.gen(function* () {
  const out = new Map<string, unknown>();
  for (const id of new Set(c.kinds.flatMap((k) => k.style.map((s) => s.record_type)))) {
    const schema = ((model as DataModel).records ?? []).find((r) => r.id === id)?.schema;
    if (typeof schema === "string") out.set(id, yield* read(schema));
  }
  return out;
});

/** The schema of each venture record type a section's `from` matches, read from the path the data model gives it. */
const sectionSchemasFor = (c: DocumentCatalog, model: unknown) => Effect.gen(function* () {
  const fs = yield* VentureFs;
  const out = new Map<string, unknown>();
  const records = (model as DataModel).records ?? [];
  const froms = c.kinds.flatMap((k) => k.sections.flatMap((s) => (s.from === undefined ? [] : [s.from])));
  for (const r of records) {
    const globs = venturePaths(r).map(globRegExp);
    if (typeof r.schema !== "string" || !froms.some((f) => globs.some((g) => g.test(f)))) continue;
    if (yield* fs.exists(join(root, r.schema))) out.set(r.id, yield* inlineRefs(yield* read(r.schema), r.schema));
  }
  return out;
});

/**
 * A schema with every reference to another schema file (`anatomy-cell.schema.json#/$defs/numberCell`) replaced by the
 * part it names, so schemaHasField can follow a field into it. A reference inside the part it pulls in is resolved
 * against that file. Local references (`#/$defs/x`) are left for schemaHasField; depth is bounded.
 */
const inlineRefs = (schema: unknown, file: string, depth = 0): Effect.Effect<unknown, CannotRun, "naive/VentureFs"> => Effect.gen(function* () {
  if (depth > 6 || schema === null || typeof schema !== "object") return schema;
  if (Array.isArray(schema)) {
    const out: unknown[] = [];
    for (const x of schema) out.push(yield* inlineRefs(x, file, depth));
    return out;
  }
  const o = schema as Record<string, unknown>;
  const ref = o.$ref;
  if (typeof ref === "string" && !ref.startsWith("#")) {
    const [target, pointer = ""] = ref.split("#");
    const other = join(file, "..", target);
    const body = yield* read(other).pipe(Effect.orElseSucceed(() => null));
    let at: unknown = body;
    for (const key of pointer.split("/").filter(Boolean)) at = isObject(at) ? at[key] : undefined;
    const local = (x: unknown, hops = 0): unknown => {
      if (hops > 8) return x;
      if (Array.isArray(x)) return x.map((y) => local(y, hops));
      if (!isObject(x)) return x;
      if (typeof x.$ref === "string" && x.$ref.startsWith("#") && isObject(body)) {
        let t: unknown = body;
        for (const key of x.$ref.slice(1).split("/").filter(Boolean)) t = isObject(t) ? t[key] : undefined;
        return t === undefined ? x : local(t, hops + 1);
      }
      return Object.fromEntries(Object.entries(x).map(([k, v]) => [k, local(v, hops)]));
    };
    return at === undefined ? o : yield* inlineRefs(local(at), other, depth + 1);
  }
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(o)) out[k] = yield* inlineRefs(v, file, depth);
  return out;
});

/** Every decision class any function's decisions.json names. */
const decisionClasses = Effect.gen(function* () {
  const fs = yield* VentureFs;
  const out = new Set<string>();
  for (const fn of yield* fs.list(join(root, FUNCTIONS))) {
    const file = join(root, FUNCTIONS, fn, "decisions.json");
    if (!(yield* fs.exists(file))) continue;
    const body = yield* readJson(file).pipe(Effect.orElseSucceed(() => null));
    if (isObject(body) && Array.isArray(body.rows)) for (const r of body.rows) if (isObject(r) && typeof r.class === "string") out.add(r.class);
  }
  return out;
});

/** The document artifacts in one venture: artifacts/*.json with a document_kind. */
const documentsIn = (dir: string) => Effect.gen(function* () {
  const fs = yield* VentureFs;
  const folder = ventureFile(dir, "artifacts");
  const out: Document[] = [];
  for (const name of (yield* fs.list(folder)).filter((n) => n.endsWith(".json"))) {
    const body = yield* readJson(join(folder, name)).pipe(Effect.orElseSucceed(() => null));
    const a = body as Artifact | null;
    if (a && typeof a.document_kind === "string" && typeof a.format === "string")
      out.push({ file: `artifacts/${name}`, kind: a.document_kind, format: a.format, approved_by: a.approved_by });
  }
  return out;
});

/** Reads the catalog and what it cites, checks it, then checks each venture's documents against the ladder. */
export const checkDocuments = (ventures: string[] = []) => Effect.gen(function* () {
  const raw = yield* read(CATALOG);
  const v = validateValue("document-catalog.schema.json", raw);
  if (v.status !== 0) {
    const errors = (v.stdout + v.stderr).trim().split("\n").filter((l: string) => l && !/checked against/.test(l));
    return { errors: errors.map((e) => `${CATALOG}: ${e}`), kinds: 0, documents: 0 };
  }
  const c = raw as DocumentCatalog;
  const model = yield* read(DATA_MODEL);
  const known = knownFrom(yield* read(DEPARTMENTS), model, yield* read(ARTIFACT_SCHEMA), yield* decisionClasses, yield* styleSchemasFor(c, model), yield* sectionSchemasFor(c, model));
  const errors = catalogErrors(c, known).map((e) => `${CATALOG}: ${e}`);
  let documents = 0;
  for (const dir of ventures) {
    const docs = yield* documentsIn(dir);
    documents += docs.length;
    errors.push(...ladderErrors(c, dir, docs));
  }
  return { errors, kinds: c.kinds.length, documents };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  await runMain(Effect.map(checkDocuments(args.filter((a) => !a.startsWith("--"))), ({ errors, kinds, documents }) => {
    if (json) { console.log(JSON.stringify({ ok: !errors.length, errors, kinds, documents }, null, 2)); process.exitCode = errors.length ? 1 : 0; return; }
    for (const e of errors) console.error(`FAIL  ${e}`);
    if (errors.length) { process.exitCode = 1; return; }
    console.log(`ok  ${kinds} document kinds, ${documents} rendered document${documents === 1 ? "" : "s"} climbing the ladder in order`);
    console.log("The rules are the catalog's opinion; a person decides.");
  }));
}
