// Tests scripts/import-language-subtags.ts (EE-295) on a tiny registry file written in the test, never a download: it
// writes exactly the expected entries, sorted and one per line, the same bytes on a rerun and from its records in
// another order; a continued line is folded, a redundant tag is left out unless it is deprecated, and Description and
// the other fields are dropped. A file with no File-Date, a record with no Subtag and a Type the registry does not
// define are refused. The committed packages/naive/src/functions/language-subtags.json is checked against its schema by
// packages/naive/src/records/validate.ts.
//
//   node scripts/import-language-subtags-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import type { LanguageSubtags } from "../packages/naive/src/records/types/records.d.ts";

const repo = new URL("..", import.meta.url).pathname;
const SCRIPT = join(repo, "scripts/import-language-subtags.ts");
const FILE = "packages/naive/src/functions/language-subtags.json";
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "import-language-subtags-test-"));
let n = 0;

const RECORDS = [
  "Type: language\nSubtag: en\nDescription: English\nAdded: 2005-10-16\nSuppress-Script: Latn",
  "Type: language\nSubtag: aa\nDescription: Afar\nAdded: 2005-10-16",
  "Type: language\nSubtag: iw\nDescription: Hebrew\nAdded: 2005-10-16\nDeprecated: 1989-01-01\nPreferred-Value: he",
  "Type: language\nSubtag: qaa..qtz\nDescription: Private use\nAdded: 2005-10-16",
  "Type: extlang\nSubtag: yue\nDescription: Yue Chinese\nPrefix: zh\nAdded: 2009-07-29",
  "Type: script\nSubtag: Latn\nDescription: Latin\nAdded: 2005-10-16",
  "Type: region\nSubtag: US\nDescription: United States\nAdded: 2005-10-16",
  "Type: region\nSubtag: BU\nDescription: Burma\nAdded: 2005-10-16\nDeprecated: 1989-12-05\nPreferred-Value: MM",
  "Type: variant\nSubtag: 1901\nDescription: Traditional German orthography\nAdded: 2005-10-16\nPrefix: de\nComments: a comment that runs\n  onto a second line",
  "Type: grandfathered\nTag: i-klingon\nDescription: Klingon\nAdded: 1999-05-26\nDeprecated: 2004-02-24\nPreferred-Value: tlh",
  "Type: redundant\nTag: zh-Hant\nDescription: traditional Chinese\nAdded: 2003-07-09\nDeprecated: 2009-07-29",
  "Type: redundant\nTag: en-Latn\nDescription: not deprecated, so left out\nAdded: 2003-07-09",
];
const registry = (records: string[], date = "File-Date: 2026-11-30") => `${date}\n%%\n${records.join("\n%%\n")}\n`;

function run(text: string) {
  const root = join(tmp, `r-${++n}`), file = join(root, "language-subtag-registry");
  mkdirSync(dirname(join(root, FILE)), { recursive: true });
  writeFileSync(file, text);
  const go = () => spawnSync(process.execPath, [SCRIPT, file, "--root", root], { encoding: "utf8" });
  const r = go();
  return { status: r.status, out: r.stdout + r.stderr, again: go, written: () => readFileSync(join(root, FILE), "utf8") };
}

try {
  const a = run(registry(RECORDS));
  t("a registry file is imported", a.status === 0, a.out);
  const rec = JSON.parse(a.written()) as LanguageSubtags;
  t("each type's subtags are kept, sorted", rec.language.join() === "aa,en,iw,qaa..qtz" && rec.extlang.join() === "yue" && rec.script.join() === "Latn" && rec.region.join() === "BU,US" && rec.variant.join() === "1901" && rec.grandfathered.join() === "i-klingon", rec);
  t("the File-Date and the reference are kept", rec.file_date === "2026-11-30" && rec.source === "iana-language-subtag-registry", rec);
  t("deprecated entries keep their preferred value, a deprecated redundant tag included, sorted by type",
    JSON.stringify(rec.deprecated) === JSON.stringify([{ type: "grandfathered", subtag: "i-klingon", preferred: "tlh" }, { type: "language", subtag: "iw", preferred: "he" }, { type: "redundant", subtag: "zh-Hant" }, { type: "region", subtag: "BU", preferred: "MM" }]), rec.deprecated);
  t("no description, comment or prefix is kept", !/English|Burma|Traditional German|second line|2005-10-16/.test(a.written()), a.written());
  t("one entry per line", a.written().split("\n").includes('    "en",'), a.written());
  const first = a.written();
  a.again();
  t("a rerun writes the same bytes", a.written() === first, "");
  const b = run(registry([...RECORDS].reverse()));
  t("records in another order write the same bytes", b.status === 0 && b.written() === first, b.out);

  const noDate = run(registry(RECORDS, "Something: else"));
  t("a file with no File-Date is refused", noDate.status === 1 && /no File-Date/.test(noDate.out), noDate.out);
  const noSubtag = run(registry([...RECORDS, "Type: language\nDescription: nameless"]));
  t("a record with no Subtag is refused", noSubtag.status === 1 && /no Type, or no Subtag/.test(noSubtag.out), noSubtag.out);
  const badType = run(registry([...RECORDS, "Type: dialect\nSubtag: xx"]));
  t("a Type the registry does not define is refused", badType.status === 1 && /Type dialect/.test(badType.out), badType.out);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log(failed ? `${failed} failed` : "all passed");
process.exitCode = failed ? 1 : 0;
