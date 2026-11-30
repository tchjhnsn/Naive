// Tests scripts/import-naics.ts (EE-278) on small workbooks written in the test in the shape of the Census file, never a
// download: codes out of order, a ranged sector, a title in rich text runs, an escaped character, a title with the
// spaces Census leaves at its end and one with a trailing T marker write exactly the expected bytes, and the same bytes
// on a rerun; the committed packages/naive/src/functions/naics.json is what the script writes from its own codes; and a
// workbook the script cannot use is refused.
//
//   node scripts/import-naics-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { crc32, deflateRawSync } from "node:zlib";
import type { Naics } from "../packages/naive/src/records/types/records.d.ts";

const repo = new URL("..", import.meta.url).pathname;
const SCRIPT = join(repo, "scripts/import-naics.ts");
const FILE = "packages/naive/src/functions/naics.json";
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "import-naics-test-"));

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
/** A workbook in the Census file's shape: the header row, a blank row, then each code as a number and its title as a shared string. */
function workbook(rows: { code: string; title: string; rich?: boolean }[], header = ["Seq. No.", "2022 NAICS US   Code", "2022 NAICS US Title"]): Buffer {
  const strings: string[] = [];
  const s = (xml: string) => { strings.push(xml); return strings.length - 1; };
  const plain = (v: string) => s(`<t${v !== v.trim() ? " xml:space=\"preserve\"" : ""}>${esc(v)}</t>`);
  const cells = [`<row r="1">${header.map((h, i) => `<c r="${"ABC"[i]}1" t="s"><v>${plain(h)}</v></c>`).join("")}</row>`, `<row r="2"><c r="A2" s="4"/><c r="B2" s="5"/></row>`];
  rows.forEach((r, i) => {
    const n = i + 3, title = r.rich ? s(`<r><t>${esc(r.title)}</t></r><r><rPr><sz val="10"/></rPr><t xml:space="preserve"> </t></r>`) : plain(r.title);
    const code = /^\d+$/.test(r.code) ? `<c r="B${n}"><v>${r.code}</v></c>` : `<c r="B${n}" t="s"><v>${plain(r.code)}</v></c>`;
    cells.push(`<row r="${n}"><c r="A${n}"><v>${i + 1}</v></c>${code}<c r="C${n}" t="s"><v>${title}</v></c></row>`);
  });
  return zip({
    "xl/sharedStrings.xml": `<?xml version="1.0" encoding="UTF-8"?><sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${strings.map((x) => `<si>${x}</si>`).join("")}</sst>`,
    "xl/worksheets/sheet1.xml": `<?xml version="1.0" encoding="UTF-8"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${cells.join("")}</sheetData></worksheet>`,
  });
}

let n = 0;
const run = (input: Buffer) => {
  const root = join(tmp, `r-${++n}`);
  mkdirSync(dirname(join(root, FILE)), { recursive: true });
  const file = join(root, "codes.xlsx");
  writeFileSync(file, input);
  const r = spawnSync(process.execPath, [SCRIPT, file, "--root", root], { encoding: "utf8" });
  return { status: r.status, out: r.stdout + r.stderr, root, file, written: () => readFileSync(join(root, FILE), "utf8") };
};

const small = [
  { code: "311", title: "Food Manufacturing" },
  { code: "11", title: "Agriculture, Forestry, Fishing and Hunting " },
  { code: "31-33", title: "Manufacturing" },
  { code: "111", title: "Crop Production", rich: true },
  { code: "1113", title: "Fruit & Tree Nut Farming" },
  { code: "11133", title: "Noncitrus Fruit and Tree Nut Farming T" },
];
const header = JSON.stringify({ version: "2022", source: "census-naics-2022-codes", note: (JSON.parse(readFileSync(join(repo, FILE), "utf8")) as Naics).note }, null, 2).slice(0, -2);
const expected = `${header},
  "codes": [
    {"code": "11", "title": "Agriculture, Forestry, Fishing and Hunting", "level": 2},
    {"code": "111", "title": "Crop Production", "level": 3},
    {"code": "1113", "title": "Fruit & Tree Nut Farming", "level": 4},
    {"code": "11133", "title": "Noncitrus Fruit and Tree Nut Farming", "level": 5},
    {"code": "31-33", "title": "Manufacturing", "level": 2},
    {"code": "311", "title": "Food Manufacturing", "level": 3}
  ]
}
`;

const first = run(workbook(small));
t("a small workbook out of order writes the expected bytes: sorted, levels set, titles trimmed, rich text and escapes read", first.status === 0 && first.written() === expected, { r: first, got: first.status === 0 ? first.written() : "" });
const again = spawnSync(process.execPath, [SCRIPT, first.file, "--root", first.root], { encoding: "utf8" });
t("a rerun on the same workbook writes the same bytes", again.status === 0 && first.written() === expected, again.stderr);
const reversed = run(workbook([...small].reverse()));
t("the same codes in another order write the same bytes", reversed.status === 0 && reversed.written() === expected, reversed);

const committed = readFileSync(join(repo, FILE), "utf8");
const naics = JSON.parse(committed) as Naics;
const own = run(workbook([...naics.codes].reverse()));
t(`the committed ${FILE} is what the script writes from its own codes, byte for byte`, own.status === 0 && own.written() === committed, own.out);

const notZip = run(Buffer.from("Seq. No.,Code,Title\n"));
t("a file that is not an xlsx is refused", notZip.status === 1 && /not an xlsx file/.test(notZip.out), notZip);
const noSheet = run(zip({ "xl/sharedStrings.xml": "<sst/>" }));
t("a workbook with no first sheet is refused", noSheet.status === 1 && /has no xl\/worksheets\/sheet1\.xml/.test(noSheet.out), noSheet);
const noHeader = run(workbook(small, ["Seq. No.", "Code", "Title"]));
t("a sheet with no Census header row is refused", noHeader.status === 1 && /no header row/.test(noHeader.out), noHeader);
const twice = run(workbook([...small, { code: "111", title: "Crop Production again" }]));
t("a code listed twice is refused", twice.status === 1 && /code 111 is listed twice/.test(twice.out), twice);
const short = run(workbook([...small, { code: "1", title: "One digit" }]));
t("a one-digit code fails the schema", short.status === 1 && /code: .*does not match/.test(short.out), short);

rmSync(tmp, { recursive: true, force: true });
if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("import-naics: the same Census workbook always writes the same bytes, and the committed file is its output");
