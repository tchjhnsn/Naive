// Record generator for the IANA language subtags (EE-295), packages/naive/src/functions/language-subtags.json. The
// subtags are IANA's, so the generator never adds one by hand: draft takes one registry file's subtags by type, its
// grandfathered tags and its deprecated entries, as scripts/import-language-subtags.ts reads them from the file IANA
// publishes. It sorts and dedupes each list and refuses a deprecated entry the registry does not list. format writes one
// entry per line, so the same registry file always gives the same bytes and a newer one gives a diff a person can read.
import { cli, questions, schemaOf, validate } from "./generate.ts";
import type { LanguageSubtags } from "../../records/types/records.d.ts";

export const record = "language-subtags";
export const FILE = "packages/naive/src/functions/language-subtags.json";
export const SOURCE = "iana-language-subtag-registry";
export const NOTE = "The subtags of one IANA Language Subtag Registry file (EE-295): every language, extlang, script, region and variant subtag, the grandfathered tags, and each deprecated entry with its preferred value. It holds no description, comment, prefix or other registry field. packages/naive/src/engine/language-tag.ts validates a BCP 47 language tag against it, and packages/naive/src/checks/check-language.ts fails a tag naming a subtag that is not here. Written by scripts/import-language-subtags.ts.";

export const TYPES = ["language", "extlang", "script", "region", "variant", "grandfathered"] as const;
type Lists = { [K in (typeof TYPES)[number]]?: string[] };
type Deprecated = LanguageSubtags["deprecated"][number];

export const describe = () => ({ record, ask: questions(schemaOf(record)).filter((q) => !["source", "note"].includes(q.field)),
  derived: { source: "the reference id for the IANA Language Subtag Registry", note: "what the file holds and what it does not", order: "every list sorted, each entry once" } });

const byString = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);
const sorted = (ids: readonly string[] = []) => [...new Set(ids)].sort(byString);

export function draft(a: Lists & { file_date?: string, deprecated?: Deprecated[] }) {
  if (!a.file_date) return { ok: false, record, errors: ["the subtags need the registry File-Date they were imported from, such as 2026-11-30"] };
  const lists = Object.fromEntries(TYPES.map((t) => [t, sorted(a[t])])) as Required<Lists>;
  const known = (d: Deprecated) => d.type === "redundant" || lists[d.type].includes(d.subtag);
  const seen = new Set<string>();
  const deprecated = (a.deprecated ?? []).filter((d) => !seen.has(`${d.type}:${d.subtag}`) && seen.add(`${d.type}:${d.subtag}`))
    .sort((x, y) => byString(x.type, y.type) || byString(x.subtag, y.subtag));
  const errors = deprecated.filter((d) => !known(d)).map((d) => `${d.subtag} is marked deprecated but is not one of the registry's ${d.type} entries`);
  const rec: LanguageSubtags = { file_date: a.file_date, source: SOURCE, note: NOTE, ...lists, deprecated };
  const v = validate(record, rec);
  return { ok: v.ok && !errors.length, record, file: FILE, draft: rec, errors: [...v.errors, ...errors] };
}

/** The file's bytes: the header as indented JSON, then one entry per line, in the order given. */
export function format(rec: LanguageSubtags): string {
  const { deprecated, ...rest } = rec;
  const header = { file_date: rest.file_date, source: rest.source, ...(rest.note ? { note: rest.note } : {}) };
  const head = JSON.stringify(header, null, 2).slice(0, -2);
  const list = (items: readonly unknown[]) => (items.length ? `[\n${items.map((x) => `    ${JSON.stringify(x)}`).join(",\n")}\n  ]` : "[]");
  return `${head},\n${TYPES.map((t) => `  ${JSON.stringify(t)}: ${list(rest[t])}`).join(",\n")},\n  "deprecated": ${list(deprecated)}\n}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
