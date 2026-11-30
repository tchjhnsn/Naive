// Record generator for the NAICS reference (EE-278), packages/naive/src/functions/naics.json. Its codes are the US Census
// Bureau's, so the generator never adds one by hand: draft takes one NAICS version's codes and titles, as
// scripts/import-naics.ts reads them from Census's own file, sets each code's level from the code (packages/naive/src/engine/naics.ts),
// sorts them by code and refuses a code listed twice. format writes one code per line, so the same file always gives
// the same bytes. packages/naive/src/checks/check-naics.ts checks the result across codes (levels and parents).
import { cli, questions, schemaOf, validate } from "./generate.ts";
import { levelOf } from "../naics.ts";
import type { Naics } from "../../records/types/records.d.ts";

export const record = "naics";
export const FILE = "packages/naive/src/functions/naics.json";
export const SOURCE = "census-naics-2022-codes";
export const NOTE = "The North American Industry Classification System as the US Census Bureau publishes it (EE-278): every code from two to six digits with its title verbatim from Census, and none of its descriptions, examples or cross-references. The three sectors Census lists as a range (31-33, 44-45, 48-49) are one code each, the parent of the three-digit codes under them. packages/naive/src/engine/naics.ts gives a code's parent, ancestors and children. NAICS is a work of the US government and in the public domain. Written by scripts/import-naics.ts and checked by packages/naive/src/checks/check-naics.ts.";
type Pair = { code: string; title: string };

export const describe = () => ({ record, ask: [{ field: "version", required: true, type: "string", says: "The NAICS version, such as 2022" }, ...questions(schemaOf(record).properties.codes.items, "codes[].").filter((q) => q.field !== "codes[].level")],
  derived: { level: "the code's number of digits, and 2 for a range such as 31-33", order: "codes sorted as strings, a parent before its children" } });

const byString = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function draft(a: { version?: string; codes?: Pair[] }) {
  if (!a.version) return { ok: false, record, errors: ["the reference needs the NAICS version it was imported from, such as 2022"] };
  const seen = new Set<string>();
  const errors: string[] = [];
  for (const { code } of a.codes ?? []) { if (seen.has(code)) errors.push(`code ${code} is listed twice`); seen.add(code); }
  const codes = (a.codes ?? []).map(({ code, title }) => ({ code, title, level: levelOf(code) as Naics["codes"][number]["level"] })).sort((x, y) => byString(x.code, y.code));
  const rec: Naics = { version: a.version, source: SOURCE, note: NOTE, codes };
  const v = validate(record, rec);
  return { ok: v.ok && !errors.length, record, file: FILE, draft: rec, errors: [...v.errors, ...errors] };
}

/** The file's bytes: the header as indented JSON, then one code per line, in the order given. */
export function format(rec: Naics): string {
  const { codes, ...header } = rec;
  const head = JSON.stringify(header, null, 2).slice(0, -2);
  const line = (c: Naics["codes"][number]) => `    {"code": ${JSON.stringify(c.code)}, "title": ${JSON.stringify(c.title)}, "level": ${c.level}}`;
  return `${head},\n  "codes": [\n${codes.map(line).join(",\n")}\n  ]\n}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
