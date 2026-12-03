// Record generator for the sustainability disclosure catalog (EE-297),
// packages/naive/src/functions/capabilities/sustainability-disclosures.json. draft takes the catalog's version, its
// frameworks and its entries, keeps a parent before its children by refusing an entry whose parent comes later or is
// missing, refuses an id listed twice, and validates the result. format writes one entry per line, so the same catalog
// always gives the same bytes. packages/naive/src/checks/check-sustainability.ts checks the result against the references.
import { cli, questions, schemaOf, validate } from "./generate.ts";
import type { SustainabilityCatalog } from "../../records/types/records.d.ts";

export const record = "sustainability-catalog";
export const FILE = "packages/naive/src/functions/capabilities/sustainability-disclosures.json";

export const describe = () => ({ record, ask: [{ field: "version", required: true, type: "string", says: "The date the catalog was last read against the frameworks" },
  ...questions(schemaOf(record).properties.frameworks.items, "frameworks[]."), ...questions(schemaOf(record).properties.entries.items, "entries[].")] });

export function draft(a: Partial<SustainabilityCatalog>) {
  if (!a.version || !a.frameworks?.length || !a.entries?.length) return { ok: false, record, errors: ["the catalog needs a version, at least one framework and at least one entry"] };
  const seen = new Set<string>();
  const errors: string[] = [];
  for (const e of a.entries) {
    if (seen.has(e.id)) errors.push(`entry ${e.id} is listed twice`);
    if (e.parent !== undefined && !seen.has(e.parent)) errors.push(`entry ${e.id}: its parent ${e.parent} must come before it`);
    seen.add(e.id);
  }
  const rec: SustainabilityCatalog = { version: a.version, ...(a.note ? { note: a.note } : {}), frameworks: a.frameworks, entries: a.entries };
  const v = validate(record, rec);
  return { ok: v.ok && !errors.length, record, file: FILE, draft: rec, errors: [...v.errors, ...errors] };
}

/** The file's bytes: the header and frameworks as indented JSON, then one entry per line, in the order given. */
export function format(rec: SustainabilityCatalog): string {
  const { entries, ...header } = rec;
  const head = JSON.stringify(header, null, 2).slice(0, -2);
  return `${head},\n  "entries": [\n${entries.map((e) => `    ${JSON.stringify(e)}`).join(",\n")}\n  ]\n}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
