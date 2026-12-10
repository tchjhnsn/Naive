// Checks the element anatomy records (EE-302): one file per element at
// packages/naive/src/functions/<function>/anatomy/<element>.json, record type element-anatomy.
//
//   node packages/naive/src/checks/check-element-anatomy.ts [--json]
//
// It fails when a file does not match element-anatomy.schema.json, or when the record's element,
// name, function, skills, practices, external links, controls or provenance disagree with the
// catalogs, when one of its seven cells does not read built, or when a function's APQC category or
// one of its process groups has no record. Findings exit 1; a file that cannot be read exits 2.

import { Effect } from "effect";
import { loadAnatomy, missingRecords, recordErrors } from "../engine/element-anatomy.ts";
import { runMain } from "../core/effect/run.ts";
import { validateValue } from "../records/validate.ts";
import type { ElementAnatomy } from "../records/types/records.d.ts";

/** The schema's findings for one value, or none. */
export const schemaErrors = (value: unknown): string[] => {
  const v = validateValue("element-anatomy.schema.json", value);
  return v.status === 0 ? [] : (v.stdout + v.stderr).trim().split("\n").filter((l) => l && !/checked against/.test(l));
};

/** Reads the shipped records, checks each schema, then the catalogs and the seven cells. */
export const checkElementAnatomy = Effect.gen(function* () {
  const loaded = yield* loadAnatomy;
  const errors: string[] = [];
  const rows: { path: string; record: ElementAnatomy }[] = [];
  for (const row of loaded.rows) {
    const bad = schemaErrors(row.record);
    if (bad.length) errors.push(...bad.map((e) => `${row.path}: ${e}`));
    else rows.push(row);
  }
  errors.push(...recordErrors(rows, loaded.pcf, loaded.departments, loaded.world));
  errors.push(...missingRecords(loaded.rows, loaded.pcf, loaded.departments));
  return errors;
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const json = process.argv.includes("--json");
  await runMain(Effect.map(checkElementAnatomy, (errors) => {
    if (json) console.log(JSON.stringify({ ok: !errors.length, errors }, null, 2));
    if (errors.length) { if (!json) for (const e of errors) console.error(`FAIL  ${e}`); process.exitCode = 1; return; }
    if (!json) console.log("element anatomy records: every function's category and process groups have a record, and every record's seven cells read built.");
  }));
}
