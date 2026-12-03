// Writes the NAPCS reference into packages/naive/src/functions/napcs.json (EE-293).
//
//   node scripts/import-napcs.ts <concordance.xlsx> [--root <dir>]
//
// The input is the US Census Bureau's concordance of 2022 NAPCS trilateral products to the 2022 Economic Census
// collection codes, as published (https://www2.census.gov/programs-surveys/economic-census/technical-documentation/napcs/
// 2022_NAPCS_Trilateral_Product_Code_to_NAPCS-Based_Collection_Code_FINAL_050.xlsx, public domain). It is the one Census
// file that lists the trilateral products with their titles that this repository could fetch: the NAPCS structure pages
// at census.gov/naics/napcs, which give the section to subgroup titles, refused the fetch. The file is not kept in this
// repository. An xlsx file is a zip of XML parts, so the script reads it with Node's zlib and no dependency: the shared
// strings and every sheet. It finds the header row by its cells, "<year> NAPCS Trilateral Product Code" and "<year> NAPCS
// Trilateral Product Description" in any columns of any sheet, takes the version from that year, and reads every row
// below with a code and a title. A row whose code is NA (a collection line with no trilateral product) is skipped, and a
// product Census lists on several rows (one per collection line, marked PT) is kept once. A title is kept verbatim from
// Census, trimmed of spaces at its ends. The generator sets each level, sorts the codes and writes one per line, so a
// rerun on the same file writes the same bytes. It refuses a file that is not such a workbook, a workbook with no header
// row, a code given two titles, a string that is no NAPCS code and a result that fails napcs.schema.json.
// packages/naive/src/checks/check-napcs.ts checks the written file across codes. --root writes into another copy of
// the repository (used by scripts/import-napcs-test.ts).

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import { draft, FILE, format } from "../packages/naive/src/engine/generators/napcs.ts";

const args = process.argv.slice(2);
const at = args.indexOf("--root");
const root = at >= 0 ? args[at + 1] : new URL("..", import.meta.url).pathname;
const input = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--root");
const fail = (msg: string, code = 1): never => { console.error(msg); process.exit(code); };
if (!input || !root) fail("usage: node scripts/import-napcs.ts <concordance.xlsx> [--root <dir>]", 2);

/** Every entry of a zip file by name, read from its central directory. Stored and deflated entries only. */
function unzip(buf: Buffer): Map<string, Buffer> {
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) fail(`${input}: not an xlsx file (no zip directory)`);
  const out = new Map<string, Buffer>();
  let at = buf.readUInt32LE(end + 16);
  for (let n = buf.readUInt16LE(end + 10); n > 0; n--) {
    if (buf.readUInt32LE(at) !== 0x02014b50) fail(`${input}: a broken zip directory`);
    const method = buf.readUInt16LE(at + 10), size = buf.readUInt32LE(at + 20), nameLength = buf.readUInt16LE(at + 28);
    const name = buf.toString("utf8", at + 46, at + 46 + nameLength), local = buf.readUInt32LE(at + 42);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + size);
    if (method === 0) out.set(name, data);
    else if (method === 8) out.set(name, inflateRawSync(data));
    at += 46 + nameLength + buf.readUInt16LE(at + 30) + buf.readUInt16LE(at + 32);
  }
  return out;
}

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'" };
const text = (xml: string) => xml.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
  e[0] === "#" ? String.fromCodePoint(Number(e[1].toLowerCase() === "x" ? `0${e.slice(1)}` : e.slice(1))) : ENTITIES[e] ?? m);
/** The text of every <t> in a string item or an inline string, rich text runs joined. */
const runs = (xml: string) => [...xml.matchAll(/<t(?:\s[^>]*)?>([^<]*)<\/t>/g)].map((m) => text(m[1])).join("");

const parts = unzip(readFileSync(input as string));
const shared = [...(parts.get("xl/sharedStrings.xml")?.toString("utf8") ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => runs(m[1]));
/** One sheet's rows, each its cells by column letter. */
const rowsOf = (xml: string) => [...xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((row) => {
  const cells: Record<string, string> = {};
  for (const c of row[1].matchAll(/<c\b([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
    const col = /\br="([A-Z]+)\d+"/.exec(c[1])?.[1], type = /\bt="(\w+)"/.exec(c[1])?.[1], body = c[2] ?? "";
    const v = /<v>([^<]*)<\/v>/.exec(body)?.[1];
    if (!col) continue;
    if (type === "s" && v !== undefined) cells[col] = shared[Number(v)] ?? "";
    else if (type === "inlineStr") cells[col] = runs(body);
    else if (v !== undefined) cells[col] = text(v);
  }
  return cells;
});

const sheets = [...parts.keys()].filter((n) => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => Number(/\d+/.exec(a)?.[0]) - Number(/\d+/.exec(b)?.[0]));
if (!sheets.length) fail(`${input}: has no worksheet; it must be the Census trilateral product concordance workbook`);
const columnOf = (row: Record<string, string>, pattern: RegExp) => Object.keys(row).find((col) => pattern.test((row[col] ?? "").trim()));
const CODE = /^\d{4} NAPCS Trilateral Product Code$/, TITLE = /^\d{4} NAPCS Trilateral Product Description$/;
const found = sheets.map((s) => rowsOf(parts.get(s)?.toString("utf8") ?? "")).flatMap((rows) => {
  const head = rows.findIndex((r) => columnOf(r, CODE) && columnOf(r, TITLE));
  return head < 0 ? [] : [{ rows, head }];
})[0] ?? fail(`${input}: no header row with "<year> NAPCS Trilateral Product Code" and "<year> NAPCS Trilateral Product Description"`);
const { rows, head } = found;
const codeCol = columnOf(rows[head], CODE) as string, titleCol = columnOf(rows[head], TITLE) as string;
const version = (rows[head][codeCol] ?? "").trim().slice(0, 4);

const titles = new Map<string, string>();
for (const r of rows.slice(head + 1)) {
  const code = (r[codeCol] ?? "").trim(), title = (r[titleCol] ?? "").trim();
  if (!code || !title || code === "NA") continue;
  const known = titles.get(code);
  if (known !== undefined && known !== title) fail(`${input}: code ${code} has two titles, "${known}" and "${title}"`);
  titles.set(code, title);
}

const d = draft({ version, codes: [...titles].map(([code, title]) => ({ code, title })) });
if (!d.ok || !("draft" in d) || !d.draft) {
  for (const e of d.errors) console.error(`FAIL  ${e}`);
  process.exit(1);
}
writeFileSync(join(root as string, FILE), format(d.draft));
console.log(`wrote ${FILE}: NAPCS ${version}, ${d.draft.codes.length} codes`);
