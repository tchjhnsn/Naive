// Tests scripts/import-napcs.ts (EE-293) on small workbooks written in the test in the shape of the Census concordance,
// never a download: a notes sheet before the data sheet, codes out of order, a product listed on two rows (PT), a row
// whose code is NA, a title in rich text runs, an escaped character and a title with spaces at its end write exactly
// the expected bytes, and the same bytes on a rerun; the committed packages/naive/src/functions/napcs.json is what the
// script writes from its own codes; and a workbook the script cannot use is refused.
//
//   node scripts/import-napcs-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { crc32, deflateRawSync } from "node:zlib";
import type { Napcs } from "../packages/naive/src/records/types/records.d.ts";

const repo = new URL("..", import.meta.url).pathname;
const SCRIPT = join(repo, "scripts/import-napcs.ts");
const FILE = "packages/naive/src/functions/napcs.json";
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "import-napcs-test-"));

/** A zip of deflated entries, as Excel writes an xlsx. */
function zip(entries: Record<string, string>): Buffer {
  const locals: Buffer[] = [], central: Buffer[] = [];
  let offset = 0;
  for (const [name, body] of Object.entries(entries)) {
    const raw = Buffer.from(body, "utf8"), data = deflateRawSync(raw), n = Buffer.from(name, "utf8");
    const head = Buffer.alloc(30);
    head.writeUInt32LE(0x04034b50, 0); head.writeUInt16LE(20, 4); head.writeUInt16LE(8, 8); head.writeUInt32LE(crc32(raw), 14);
    head.writeUInt32LE(data.length, 18); head.writeUInt32LE(raw.length, 22); head.writeUInt16LE(n.length, 26);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0); dir.writeUInt16LE(20, 4); dir.writeUInt16LE(20, 6); dir.writeUInt16LE(8, 10); dir.writeUInt32LE(crc32(raw), 16);
    dir.writeUInt32LE(data.length, 20); dir.writeUInt32LE(raw.length, 24); dir.writeUInt16LE(n.length, 28); dir.writeUInt32LE(offset, 42);
    locals.push(head, n, data); central.push(dir, n);
    offset += 30 + n.length + data.length;
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22);
  const count = Object.keys(entries).length;
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(count, 8); end.writeUInt16LE(count, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
type Row = { code: string; title: string; pt?: boolean; rich?: boolean; line: string };
const HEADER = ["2022 NAPCS Trilateral Product Code", "2022 Part (PT) Indicator", "2022 NAPCS Trilateral Product Description", "2022 NAPCS- Based Collection Code", "2022 NAPCS- Based Collection Code Description"];
/** A workbook in the Census concordance's shape: a notes sheet, then a data sheet with the header row and one row per collection line. */
function workbook(rows: Row[], header = HEADER): Buffer {
  const strings: string[] = [];
  const s = (xml: string) => { strings.push(xml); return strings.length - 1; };
  const plain = (v: string) => s(`<t${v !== v.trim() ? " xml:space=\"preserve\"" : ""}>${esc(v)}</t>`);
  const cell = (ref: string, v: string) => `<c r="${ref}" t="s"><v>${plain(v)}</v></c>`;
  const notes = `<row r="1">${cell("A1", "Concordance: 2022 NAPCS Trilateral Product Codes to NAPCS-Based Collection Codes")}</row>`;
  const data = [`<row r="1">${header.map((h, i) => cell(`${"ABCDE"[i]}1`, h)).join("")}</row>`];
  rows.forEach((r, i) => {
    const n = i + 2, title = r.rich ? s(`<r><t>${esc(r.title)}</t></r><r><rPr><sz val="10"/></rPr><t xml:space="preserve"> </t></r>`) : plain(r.title);
    const code = /^\d+$/.test(r.code) ? `<c r="A${n}"><v>${r.code}</v></c>` : cell(`A${n}`, r.code);
    data.push(`<row r="${n}">${code}${r.pt ? cell(`B${n}`, "PT") : ""}<c r="C${n}" t="s"><v>${title}</v></c><c r="D${n}"><v>${r.line}</v></c>${cell(`E${n}`, "A collection line")}</row>`);
  });
  const sheet = (body: string) => `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${body}</sheetData></worksheet>`;
  return zip({
    "xl/sharedStrings.xml": `<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${strings.map((x) => `<si>${x}</si>`).join("")}</sst>`,
    "xl/worksheets/sheet1.xml": sheet(notes),
    "xl/worksheets/sheet2.xml": sheet(data.join("")),
  });
}

let n = 0;
const run = (input: Buffer) => {
  const root = join(tmp, `r-${++n}`);
  mkdirSync(dirname(join(root, FILE)), { recursive: true });
  const file = join(root, "concordance.xlsx");
  writeFileSync(file, input);
  const r = spawnSync(process.execPath, [SCRIPT, file, "--root", root], { encoding: "utf8" });
  return { status: r.status, out: r.stdout + r.stderr, root, file, written: () => readFileSync(join(root, FILE), "utf8") };
};

const small: Row[] = [
  { code: "51301010102", title: "Published applications software ", line: "5000050000" },
  { code: "11101010203", title: "Poultry and fowl", pt: true, line: "2000225000" },
  { code: "NA", title: "NA", line: "8000025000" },
  { code: "11101010101", title: "Beef and veal, fresh and frozen whole carcass and half carcass", rich: true, line: "2000025000" },
  { code: "11101010203", title: "Poultry and fowl", pt: true, line: "2000250000" },
  { code: "47104010401", title: "Engineering consulting services & advice", line: "6000025000" },
];
const header = JSON.stringify({ version: "2022", source: "census-napcs-2022-trilateral-concordance", note: (JSON.parse(readFileSync(join(repo, FILE), "utf8")) as Napcs).note }, null, 2).slice(0, -2);
const expected = `${header},
  "levels": [6],
  "codes": [
    {"code": "11101010101", "title": "Beef and veal, fresh and frozen whole carcass and half carcass", "level": 6},
    {"code": "11101010203", "title": "Poultry and fowl", "level": 6},
    {"code": "47104010401", "title": "Engineering consulting services & advice", "level": 6},
    {"code": "51301010102", "title": "Published applications software", "level": 6}
  ]
}
`;

const first = run(workbook(small));
t("a small workbook out of order writes the expected bytes: notes sheet passed, NA skipped, PT rows kept once, titles trimmed, rich text and escapes read", first.status === 0 && first.written() === expected, { r: first, got: first.status === 0 ? first.written() : "" });
const again = spawnSync(process.execPath, [SCRIPT, first.file, "--root", first.root], { encoding: "utf8" });
t("a rerun on the same workbook writes the same bytes", again.status === 0 && first.written() === expected, again.stderr);
const reversed = run(workbook([...small].reverse()));
t("the same rows in another order write the same bytes", reversed.status === 0 && reversed.written() === expected, reversed);

const committed = readFileSync(join(repo, FILE), "utf8");
const napcs = JSON.parse(committed) as Napcs;
const own = run(workbook([...napcs.codes].reverse().map((c, i) => ({ code: c.code, title: c.title, line: String(1000000000 + i) }))));
t(`the committed ${FILE} is what the script writes from its own codes, byte for byte`, own.status === 0 && own.written() === committed, own.out);

const notZip = run(Buffer.from("Code,Title\n"));
t("a file that is not an xlsx is refused", notZip.status === 1 && /not an xlsx file/.test(notZip.out), notZip);
const noSheet = run(zip({ "xl/sharedStrings.xml": "<sst/>" }));
t("a workbook with no worksheet is refused", noSheet.status === 1 && /has no worksheet/.test(noSheet.out), noSheet);
const noHeader = run(workbook(small, ["Code", "PT", "Title", "Line", "Line title"]));
t("a workbook with no Census header row is refused", noHeader.status === 1 && /no header row/.test(noHeader.out), noHeader);
const twoTitles = run(workbook([...small, { code: "11101010101", title: "Beef, another title", line: "2000050000" }]));
t("a code given two titles is refused", twoTitles.status === 1 && /code 11101010101 has two titles/.test(twoTitles.out), twoTitles);
const short = run(workbook([...small, { code: "1110", title: "Four digits", line: "2000075000" }]));
t("a string that is no NAPCS code is refused", short.status === 1 && /1110 is no NAPCS code/.test(short.out), short);

rmSync(tmp, { recursive: true, force: true });
if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("import-napcs: the same Census workbook always writes the same bytes, and the committed file is its output");
