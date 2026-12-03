#!/usr/bin/env node
// Checks the sustainability catalog and the disclosures a business points at it (EE-297).
//
//   node packages/naive/src/checks/check-sustainability.ts [<workspace or venture dir>] [--json]
//
// With no folder it checks the catalog alone, packages/naive/src/functions/capabilities/sustainability-disclosures.json.
// It fails when:
//   - the catalog does not match sustainability-catalog.schema.json;
//   - a framework's source is not an id in any packages/naive/src/records/layers/<layer>/references/references.json;
//   - a framework or an entry id is listed twice;
//   - an entry names a framework the catalog does not have;
//   - an entry's parent is not an earlier entry of the same framework.
// With a folder it also reads every venture at or below it, and each capabilities/sustainability/<id>.json, and fails when:
//   - the record does not match sustainability-disclosure.schema.json, or its id is not its file's name;
//   - its disclosure names no catalog entry;
//   - its period ends before it starts;
//   - a cited route or path is no record the venture holds.
// --json prints the findings and the counts per framework.
//
// The rules are pure (catalogErrors, disclosureErrors); reading is an Effect through VentureFs (EE-125). Findings exit 1;
// a catalog or a references file that cannot be read exits 2. It calls no model and writes nothing.

import { join } from "node:path";
import { Effect } from "effect";
import { CannotRun, type NaiveError } from "../core/effect/errors.ts";
import { VentureFs, readJson } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { fileOf } from "../engine/citations.ts";
import { validateValue } from "../records/validate.ts";
import type { SustainabilityCatalog, SustainabilityDisclosure } from "../records/types/records.d.ts";
import { referenceIds } from "./check-activities.ts";
import { venturesIn } from "./check-goals.ts";

// EE_ROOT points the check at another copy of the repository (used by check-sustainability-test.ts).
const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;
export const CATALOG = "packages/naive/src/functions/capabilities/sustainability-disclosures.json";
export const FOLDER = "capabilities/sustainability";

const schemaErrors = (schema: string, value: unknown): string[] => {
  const v = validateValue(schema, value);
  return v.status === 0 ? [] : (v.stdout + v.stderr).trim().split("\n").filter((l: string) => l && !/checked against/.test(l));
};

/** Every finding for a catalog that already matches its schema. Pure. */
export function catalogErrors(catalog: SustainabilityCatalog, references: ReadonlySet<string>): string[] {
  const out: string[] = [];
  const frameworks = new Set<string>();
  for (const f of catalog.frameworks) {
    if (frameworks.has(f.id)) out.push(`framework ${f.id} is listed twice`);
    frameworks.add(f.id);
    if (!references.has(f.source)) out.push(`framework ${f.id}: source ${f.source} is not a reference id in packages/naive/src/records/layers/<layer>/references/references.json`);
  }
  const seen = new Map<string, string>();
  for (const e of catalog.entries) {
    if (seen.has(e.id)) out.push(`entry ${e.id} is listed twice`);
    if (!frameworks.has(e.framework)) out.push(`entry ${e.id} names framework ${e.framework}, which the catalog does not have`);
    if (e.parent !== undefined && seen.get(e.parent) !== e.framework) {
      out.push(seen.has(e.parent) ? `entry ${e.id}: parent ${e.parent} belongs to another framework` : `entry ${e.id}: parent ${e.parent} is not an earlier entry`);
    }
    seen.set(e.id, e.framework);
  }
  return out;
}

/** Every finding for one disclosure record that already matches its schema. `holds` says whether a cite names a
 *  record the venture holds. Pure. */
export function disclosureErrors(file: string, rec: SustainabilityDisclosure, entries: ReadonlySet<string>, holds: (ref: string) => boolean): string[] {
  const out: string[] = [];
  const name = file.replace(/^.*\//, "").replace(/\.json$/, "");
  if (rec.id !== name) out.push(`id ${rec.id} is not the file's name, ${name}`);
  if (!entries.has(rec.disclosure)) out.push(`disclosure ${rec.disclosure} is no entry of ${CATALOG}`);
  if (rec.period.end < rec.period.start) out.push(`the period ends on ${rec.period.end}, before it starts on ${rec.period.start}`);
  for (const ref of rec.cites) if (!holds(ref)) out.push(`cites ${ref}, which is no record this venture holds`);
  return out;
}

/** The number of entries per framework. */
export const counts = (catalog: SustainabilityCatalog): Record<string, number> =>
  Object.fromEntries(catalog.frameworks.map((f) => [f.id, catalog.entries.filter((e) => e.framework === f.id).length]));

const read = (file: string) => readJson(join(root, file)).pipe(Effect.mapError((e) => new CannotRun({ message: `${file}: ${describe(e)}`, cause: e })));

/** Reads the catalog and the references, and checks the catalog. */
export const checkCatalog = Effect.gen(function* () {
  const raw = yield* read(CATALOG);
  const references = yield* referenceIds;
  const bad = schemaErrors("sustainability-catalog.schema.json", raw);
  if (bad.length) return { errors: bad.map((e) => `${CATALOG}: ${e}`), catalog: null };
  const catalog = raw as SustainabilityCatalog;
  return { errors: catalogErrors(catalog, references).map((e) => `${CATALOG}: ${e}`), catalog };
});

/** Reads one venture's disclosures and checks each against the catalog's entries. */
export const checkVenture = (dir: string, label: string, entries: ReadonlySet<string>): Effect.Effect<{ errors: string[], records: number }, NaiveError, "naive/VentureFs"> =>
  Effect.gen(function* () {
    const fs = yield* VentureFs;
    const folder = ventureFile(dir, FOLDER);
    if (!(yield* fs.isDirectory(folder))) return { errors: [], records: 0 };
    const errors: string[] = [];
    const names = (yield* fs.list(folder)).filter((n) => n.endsWith(".json")).sort();
    for (const n of names) {
      const file = `${FOLDER}/${n}`;
      const at = `${label}/${file}`;
      const body = yield* readJson(join(folder, n)).pipe(Effect.orElseSucceed(() => undefined));
      if (body === undefined) { errors.push(`${at}: not JSON`); continue; }
      const bad = schemaErrors("sustainability-disclosure.schema.json", body);
      if (bad.length) { errors.push(...bad.map((e) => `${at}: ${e}`)); continue; }
      errors.push(...disclosureErrors(file, body as SustainabilityDisclosure, entries, (ref) => fileOf(dir, ref) !== null).map((e) => `${at}: ${e}`));
    }
    return { errors, records: names.length };
  });

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const [dir] = args.filter((a) => !a.startsWith("--"));
  const json = args.includes("--json");
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    const { errors, catalog } = yield* checkCatalog;
    let ventures = 0, records = 0;
    if (dir && catalog) {
      const roots = yield* venturesIn(dir);
      if (!roots.length) return yield* new CannotRun({ message: `no venture.json in ${dir} or below it` });
      const entries = new Set(catalog.entries.map((e) => e.id));
      for (const v of roots) {
        const r = yield* checkVenture(v, v.slice(dir.length).replace(/^\/+/, "") || ".", entries);
        errors.push(...r.errors);
        records += r.records;
      }
      ventures = roots.length;
    }
    if (json) {
      console.log(JSON.stringify({ ok: !errors.length, errors, ...(catalog ? { version: catalog.version, entries: counts(catalog) } : {}), ventures, disclosures: records }, null, 2));
      if (errors.length) process.exitCode = 1;
      return;
    }
    if (errors.length) { for (const e of errors) console.error(`FAIL  ${e}`); process.exitCode = 1; return; }
    if (!catalog) return;
    const c = counts(catalog);
    const line = `ok  sustainability catalog ${catalog.version}: ${Object.entries(c).map(([f, n]) => `${n} ${f}`).join(", ")} entries, each with a framework, a reference source and its parent.`;
    console.log(dir ? `${line} ${records} ${records === 1 ? "disclosure" : "disclosures"} in ${ventures} ${ventures === 1 ? "venture" : "ventures"}: each names a catalog entry and cites records the venture holds.` : line);
  });
  await runMain(program);
}
