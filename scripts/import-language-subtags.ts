// Writes the IANA Language Subtag Registry's subtags into packages/naive/src/functions/language-subtags.json (EE-295).
//
//   node scripts/import-language-subtags.ts <language-subtag-registry> [--root <dir>]
//
// <language-subtag-registry> is the registry file as IANA publishes it, at
// https://www.iana.org/assignments/language-subtag-registry/language-subtag-registry. The file is not kept in this
// repository. It is a record-jar (RFC 5646 section 3.1.1): records separated by a line holding %%, each a set of
// Field: value lines, with a value continued on a line that starts with white space. The first record holds the
// File-Date. The script keeps, from every other record, its Type, its Subtag (or Tag), and Deprecated with
// Preferred-Value, and nothing else (no description, comment, prefix, scope or macrolanguage). It leaves out redundant
// tags, which are valid by their subtags, but keeps a deprecated redundant tag in the deprecated list. It sorts every
// list and writes one entry per line, so a rerun on the same file writes the same bytes. It refuses a file with no
// File-Date, a record with no Type or no Subtag or Tag, a Type the registry does not define, and a result that fails
// language-subtags.schema.json. --root writes into another copy of the repository (used by
// scripts/import-language-subtags-test.ts).

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { draft, FILE, format, TYPES } from "../packages/naive/src/engine/generators/language-subtags.ts";

const args = process.argv.slice(2);
const opt = (n: string) => { const i = args.indexOf(`--${n}`); return i < 0 ? undefined : args[i + 1]; };
const root = opt("root") ?? new URL("..", import.meta.url).pathname;
const file = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--root");
const fail = (msg: string, code = 1): never => { console.error(msg); process.exit(code); };
if (!file) fail("usage: node scripts/import-language-subtags.ts <language-subtag-registry> [--root <dir>]", 2);
if (!existsSync(file as string)) fail(`${file}: missing`);

/** Each record of the record-jar as its fields, a continuation line folded into the field before it. */
const records = readFileSync(file as string, "utf8").replace(/\r\n/g, "\n").split(/^%%[^\n]*\n/m).map((block) => {
  const fields = new Map<string, string>();
  let last: string | undefined;
  for (const line of block.split("\n")) {
    if (/^\s/.test(line) && last) { fields.set(last, `${fields.get(last)} ${line.trim()}`); continue; }
    const m = /^([A-Za-z-]+):\s*(.*)$/.exec(line);
    // A field may repeat (Description, Prefix); only Type, Subtag, Tag, Deprecated and Preferred-Value are kept, and none of them repeats.
    if (m) { last = m[1]; if (!fields.has(m[1])) fields.set(m[1], m[2].trim()); }
  }
  return fields;
});

const fileDate = records[0]?.get("File-Date");
if (!fileDate) fail(`${file}: the first record has no File-Date; is this the IANA language subtag registry?`);
const lists = Object.fromEntries(TYPES.map((t) => [t, [] as string[]])) as Record<(typeof TYPES)[number], string[]>;
const deprecated: { type: (typeof TYPES)[number] | "redundant", subtag: string, preferred?: string }[] = [];
for (const [i, r] of records.slice(1).entries()) {
  if (!r.size) continue;
  const type = r.get("Type");
  const subtag = r.get("Subtag") ?? r.get("Tag");
  if (!type || !subtag) fail(`${file}: record ${i + 1} has no Type, or no Subtag or Tag`);
  if (type !== "redundant" && !(TYPES as readonly string[]).includes(type as string)) fail(`${file}: record ${i + 1} has Type ${type}, which the registry does not define`);
  if (type !== "redundant") lists[type as (typeof TYPES)[number]].push(subtag as string);
  if (r.has("Deprecated")) {
    const preferred = r.get("Preferred-Value");
    deprecated.push({ type: type as (typeof TYPES)[number] | "redundant", subtag: subtag as string, ...(preferred ? { preferred } : {}) });
  }
}

const d = draft({ file_date: fileDate, ...lists, deprecated });
if (!d.ok || !("draft" in d) || !d.draft) {
  for (const e of d.errors) console.error(`FAIL  ${e}`);
  process.exit(1);
}
writeFileSync(join(root, FILE), format(d.draft));
console.log(`wrote ${FILE}: IANA Language Subtag Registry of ${d.draft.file_date}, ${TYPES.map((t) => `${d.draft[t].length} ${t}`).join(", ")}, ${d.draft.deprecated.length} deprecated`);
