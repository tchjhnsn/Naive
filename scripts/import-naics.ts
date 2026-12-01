// Writes the NAICS reference into packages/naive/src/functions/naics.json (EE-278).
//
//   node scripts/import-naics.ts <2-6 digit codes.xlsx> [--root <dir>]
//
// The input is the US Census Bureau's file of every NAICS code from two to six digits, as published
// (https://www.census.gov/naics/2022NAICS/2-6%20digit_2022_Codes.xlsx for 2022, public domain). The file is not kept
// in this repository. An xlsx file is a zip of XML parts, so the script reads it with Node's zlib and no dependency:
// the shared strings (xl/sharedStrings.xml) and the first sheet (xl/worksheets/sheet1.xml). It finds the header row by
// its cells, "<year> NAICS US Code" in column B and "<year> NAICS US Title" in column C, takes the version from that
// year, and reads every row below with a code in B and a title in C. A title is kept verbatim from Census, trimmed of
// the spaces Census leaves at its end, and of a trailing T marker (an older Census mark for codes the three countries
// share) when one is there. The generator sets each level, sorts the codes and writes one per line, so a rerun on the
// same file writes the same bytes. It refuses a file that is not such a workbook, a sheet with no header row, a code
// listed twice and a result that fails naics.schema.json. packages/naive/src/checks/check-naics.ts checks the written
// file across codes. --root writes into another copy of the repository (used by scripts/import-naics-test.ts).

import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { inflateRawSync } from "node:zlib";
import { draft, FILE, format } from "../packages/naive/src/engine/generators/naics.ts";

const args = process.argv.slice(2);
const at = args.indexOf("--root");
const root = at >= 0 ? args[at + 1] : new URL("..", import.meta.url).pathname;
const input = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--root");
const fail = (msg: string, code = 1): never => { console.error(msg); process.exit(code); };
if (!input || !root) fail("usage: node scripts/import-naics.ts <2-6 digit codes.xlsx> [--root <dir>]", 2);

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
const part = (name: string) => parts.get(name)?.toString("utf8") ?? fail(`${input}: has no ${name}; it must be the Census 2-6 digit codes workbook`);
const shared = [...(parts.get("xl/sharedStrings.xml")?.toString("utf8") ?? "").matchAll(/<si>([\s\S]*?)<\/si>/g)].map((m) => runs(m[1]));
/** One row's cells by column letter. */
const rows = [...part("xl/worksheets/sheet1.xml").matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/g)].map((row) => {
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

const head = rows.findIndex((r) => /^\d{4} NAICS US\s+Code$/.test((r.B ?? "").trim()) && /^\d{4} NAICS US\s+Title$/.test((r.C ?? "").trim()));
if (head < 0) fail(`${input}: no header row with "<year> NAICS US Code" in column B and "<year> NAICS US Title" in column C`);
const version = (rows[head].B ?? "").trim().slice(0, 4);
const codes = rows.slice(head + 1).filter((r) => (r.B ?? "").trim() && (r.C ?? "").trim())
  .map((r) => ({ code: (r.B ?? "").trim(), title: (r.C ?? "").trim().replace(/\s+T$/, "") }));

const d = draft({ version, codes });
if (!d.ok || !("draft" in d) || !d.draft) {
  for (const e of d.errors) console.error(`FAIL  ${e}`);
  process.exit(1);
}
writeFileSync(join(root as string, FILE), format(d.draft));
console.log(`wrote ${FILE}: NAICS ${version}, ${d.draft.codes.length} codes`);
