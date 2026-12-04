// Checks the audience catalog (EE-303), packages/naive/src/functions/audiences.json, against the one
// audience enum in packages/naive/src/records/audience.schema.json.
//
//   node packages/naive/src/checks/check-audience.ts
//
// It fails when:
//   - the catalog does not match audience-catalog.schema.json;
//   - a catalog id is not in the enum, or an enum value is not in the catalog (the two files agree both ways);
//   - an audience is listed twice;
//   - an audience's function is not a departments.json id and is not null;
//   - an audience's source is not a reference id in some layer's references.json.
// A venture directory on the command line is accepted. The catalog lives in the framework, so the directory
// does not change this check. Findings exit 1. A file that cannot be read exits 2.

import { join } from "node:path";
import { Effect } from "effect";
import { CannotRun } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import { validateValue } from "../records/validate.ts";
import type { AudienceCatalog } from "../records/types/records.d.ts";

// EE_ROOT points the check at another copy of the repository (used by check-audience-test.ts).
const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;
export const CATALOG = "packages/naive/src/functions/audiences.json";
export const ENUM_SCHEMA = "packages/naive/src/records/audience.schema.json";
export const DEPARTMENTS = "packages/naive/src/functions/departments.json";
export const LAYERS = "packages/naive/src/records/layers";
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

/** Reads the catalog and the files it is held to, checks the schema, and when that passes, the two sets. */
export const checkAudience = Effect.gen(function* () {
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
  return { errors: catalogErrors(cat, known).map((e) => `${CATALOG}: ${e}`), count: cat.audiences.length };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  await runMain(Effect.map(checkAudience, ({ errors, count }) => {
    for (const e of errors) console.error(`FAIL  ${e}`);
    if (errors.length) { process.exitCode = 1; return; }
    console.log(`ok  ${count} audiences, and the catalog and the audience enum agree`);
  }));
}
