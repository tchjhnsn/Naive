// Checks the pattern library (EE-268): every catalog in packages/naive/library/patterns/.
//
//   node packages/naive/src/checks/check-patterns.ts [--json]
//
// It fails when:
//   - a catalog does not match pattern-catalog.schema.json, or its id is not its file name;
//   - a block id is listed twice in one catalog;
//   - a block's requires or conflicts names itself or a block the same catalog lacks;
//   - a conflict is one-sided: when a conflicts with b, b must conflict with a;
//   - a block requires a block it conflicts with;
//   - a slot's submatrix is not a sub-matrix id of the Venture Anatomy Matrix
//     (packages/naive/src/functions/strategy/venture-anatomy.json);
//   - the catalog's source, its standard's ref, a pointer's ref or an instance's ref is not a reference id in
//     packages/naive/src/records/layers/<layer>/references/references.json;
//   - the business model vocabulary (packages/naive/src/records/vocab/business-models.json) names a catalog that is
//     not in the library, or one of its extras repeats a block id of that catalog, since the St. Gallen 55 are written
//     once, as the catalog's block ids.
// --json prints each catalog's block count with the findings.
//
// It reads files through VentureFs (EE-125). Findings exit 1; a file that cannot be read exits 2.

import { join } from "node:path";
import { Effect } from "effect";
import { CannotRun } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import { validateValue } from "../records/validate.ts";
import type { PatternCatalog } from "../records/types/records.d.ts";
import { referenceIds } from "./check-activities.ts";

// EE_ROOT points the check at another copy of the repository (used by check-patterns-test.ts).
const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;
export const LIBRARY = "packages/naive/library/patterns";
const ANATOMY = "packages/naive/src/functions/strategy/venture-anatomy.json";
const VOCAB = "packages/naive/src/records/vocab/business-models.json";

/** What a catalog is checked against: the matrix's sub-matrix ids and every reference id. */
export type Known = { submatrices: Set<string>; references: Set<string> };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const schemaErrors = (value: unknown): string[] => {
  const v = validateValue("pattern-catalog.schema.json", value);
  return v.status === 0 ? [] : (v.stdout + v.stderr).trim().split("\n").filter((l: string) => l && !/checked against/.test(l));
};

/** Every finding for a catalog that already matches its schema. Pure, so the test can call it on copies. */
export function catalogErrors(cat: PatternCatalog, known: Known): string[] {
  const out: string[] = [];
  const ref = (where: string, id: string) => { if (!known.references.has(id)) out.push(`${where} ${id} is not a reference id in packages/naive/src/records/layers/<layer>/references/references.json`); };
  ref("source", cat.source);
  ref("standard ref", cat.standard.ref);
  const blocks = new Map<string, PatternCatalog["blocks"][number]>();
  for (const b of cat.blocks) { if (blocks.has(b.id)) out.push(`block ${b.id} is listed twice`); blocks.set(b.id, b); }
  for (const b of cat.blocks) {
    for (const [field, ids] of [["requires", b.requires], ["conflicts", b.conflicts]] as const) for (const id of ids) {
      if (id === b.id) out.push(`${b.id} ${field} itself`);
      else if (!blocks.has(id)) out.push(`${b.id} ${field} ${id}, which is not a block in this catalog`);
    }
    for (const id of b.conflicts) if (blocks.get(id) && !blocks.get(id)?.conflicts.includes(b.id)) out.push(`${b.id} conflicts with ${id}, but ${id} does not conflict with ${b.id}: conflicts are symmetric`);
    for (const id of b.requires) if (b.conflicts.includes(id)) out.push(`${b.id} requires ${id}, which it conflicts with`);
    if (!known.submatrices.has(b.slot.submatrix)) out.push(`${b.id} fills ${b.slot.submatrix}, which is not a sub-matrix of the Venture Anatomy Matrix (${ANATOMY})`);
    ref(`${b.id} pointer ref`, b.pointer.ref);
    for (const i of b.instances) if (i.ref !== undefined) ref(`${b.id} instance ${i.name} ref`, i.ref);
  }
  return out;
}

/** Findings for the business model vocabulary against the library's catalogs. Pure. */
export function vocabularyErrors(vocab: unknown, catalogs: Map<string, PatternCatalog>): string[] {
  if (!isObject(vocab) || typeof vocab.catalog !== "string") return [`${VOCAB}: names no catalog; its St. Gallen ids come from the pattern library`];
  const id = vocab.catalog.match(new RegExp(`^${LIBRARY}/([a-z0-9-]+)\\.json$`))?.[1];
  const cat = id ? catalogs.get(id) : undefined;
  if (!cat) return [`${VOCAB}: catalog ${vocab.catalog} is not a catalog in ${LIBRARY}`];
  const blocks = new Set(cat.blocks.map((b) => b.id));
  const extras = Array.isArray(vocab.extras) ? vocab.extras.filter(isObject) : [];
  return extras.filter((e) => typeof e.id === "string" && blocks.has(e.id)).map((e) => `${VOCAB}: extra ${String(e.id)} repeats a block id of ${vocab.catalog}`);
}

const read = (file: string) => readJson(join(root, file)).pipe(Effect.mapError((e) => new CannotRun({ message: `${file}: ${describe(e)}`, cause: e })));

/** Reads every catalog, the matrix, the references and the vocabulary, and checks them. */
export const checkPatterns = Effect.gen(function* () {
  const fs = yield* VentureFs;
  const files = (yield* fs.list(join(root, LIBRARY)).pipe(Effect.mapError((e) => new CannotRun({ message: `${LIBRARY}: ${describe(e)}`, cause: e })))).filter((f) => f.endsWith(".json")).sort();
  const anatomy = yield* read(ANATOMY);
  const submatrices = new Set((isObject(anatomy) && Array.isArray(anatomy.submatrices) ? anatomy.submatrices : []).filter(isObject).map((s) => String(s.id)));
  const known: Known = { submatrices, references: yield* referenceIds };
  const errors: string[] = [];
  const catalogs = new Map<string, PatternCatalog>();
  for (const f of files) {
    const file = `${LIBRARY}/${f}`, raw = yield* read(file);
    const bad = schemaErrors(raw);
    if (bad.length) { errors.push(...bad.map((e) => `${file}: ${e}`)); continue; }
    const cat = raw as PatternCatalog;
    if (`${cat.id}.json` !== f) errors.push(`${file}: id ${cat.id} is not the file's name`);
    errors.push(...catalogErrors(cat, known).map((e) => `${file}: ${e}`));
    catalogs.set(f.replace(/\.json$/, ""), cat);
  }
  errors.push(...vocabularyErrors(yield* read(VOCAB), catalogs));
  return { errors, catalogs };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const json = process.argv.includes("--json");
  await runMain(Effect.map(checkPatterns, ({ errors, catalogs }) => {
    const counts = [...catalogs].map(([id, c]) => ({ id, blocks: c.blocks.length }));
    if (json) console.log(JSON.stringify({ ok: !errors.length, errors, catalogs: counts }, null, 2));
    if (errors.length) { if (!json) for (const e of errors) console.error(`FAIL  ${e}`); process.exitCode = 1; return; }
    if (!json) console.log(`pattern library: ${counts.map((c) => `${c.id} (${c.blocks} blocks)`).join(", ")}; every catalog holds together and the business model vocabulary agrees.`);
  }));
}
