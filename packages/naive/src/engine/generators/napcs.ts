// Record generator for the NAPCS reference (EE-293), packages/naive/src/functions/napcs.json. Its codes are the US Census
// Bureau's, so the generator never adds one by hand: draft takes one NAPCS version's codes and titles, as
// scripts/import-napcs.ts reads them from Census's own file, sets each code's level from the code
// (packages/naive/src/engine/napcs.ts), lists the levels it holds, sorts the codes and refuses a code listed twice or a
// string that is no NAPCS code. format writes one code per line, so the same codes always give the same bytes.
// packages/naive/src/checks/check-napcs.ts checks the result across codes (levels and parents).
import { cli, questions, schemaOf, validate } from "./generate.ts";
import { levelOf } from "../napcs.ts";
import type { Napcs } from "../../records/types/records.d.ts";

export const record = "napcs";
export const FILE = "packages/naive/src/functions/napcs.json";
export const SOURCE = "census-napcs-2022-trilateral-concordance";
export const NOTE = "The North American Product Classification System as the US Census Bureau publishes it (EE-293): every 2022 NAPCS trilateral product, the 11-digit level at which NAPCS names a product, with its title verbatim from Census, and none of its definitions or examples. Read from Census's concordance of trilateral products to the 2022 Economic Census collection codes, the one Census file this repository could fetch, so a trilateral product with no 2022 collection line is not here, if one exists. The section to subgroup levels, whose titles Census publishes only on its NAPCS web pages, are not built. packages/naive/src/engine/napcs.ts gives a code's parent, ancestors and children. NAPCS is a work of the US government and in the public domain. Written by scripts/import-napcs.ts and checked by packages/naive/src/checks/check-napcs.ts.";
type Pair = { code: string; title: string };

export const describe = () => ({ record, ask: [{ field: "version", required: true, type: "string", says: "The NAPCS version, such as 2022" }, ...questions(schemaOf(record).properties.codes.items, "codes[].").filter((q) => q.field !== "codes[].level")],
  derived: { level: "the level the code's number of digits stands for (2, 3, 5, 7, 9 or 11 digits)", levels: "the levels the codes hold, ascending", order: "codes sorted as strings, a parent before its children" } });

const byString = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function draft(a: { version?: string; codes?: Pair[] }) {
  if (!a.version) return { ok: false, record, errors: ["the reference needs the NAPCS version it was imported from, such as 2022"] };
  const seen = new Set<string>();
  const errors: string[] = [];
  const codes: Napcs["codes"] = [];
  for (const { code, title } of a.codes ?? []) {
    if (seen.has(code)) errors.push(`code ${code} is listed twice`);
    seen.add(code);
    const level = levelOf(code);
    if (level === null) errors.push(`${code} is no NAPCS code: a code has 2, 3, 5, 7, 9 or 11 digits`);
    else codes.push({ code, title, level });
  }
  codes.sort((x, y) => byString(x.code, y.code));
  const levels = [...new Set(codes.map((c) => c.level))].sort();
  const rec: Napcs = { version: a.version, source: SOURCE, note: NOTE, levels, codes };
  const v = validate(record, rec);
  return { ok: v.ok && !errors.length, record, file: FILE, draft: rec, errors: [...v.errors, ...errors] };
}

/** The file's bytes: the header as indented JSON with levels on one line, then one code per line, in the order given. */
export function format(rec: Napcs): string {
  const { codes, levels, ...header } = rec;
  const head = JSON.stringify(header, null, 2).slice(0, -2);
  const line = (c: Napcs["codes"][number]) => `    {"code": ${JSON.stringify(c.code)}, "title": ${JSON.stringify(c.title)}, "level": ${c.level}}`;
  return `${head},\n  "levels": ${JSON.stringify(levels)},\n  "codes": [\n${codes.map(line).join(",\n")}\n  ]\n}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
