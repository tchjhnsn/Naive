// Record generator for the concept catalog (EE-290), packages/naive/src/functions/finance/concepts.json: the financial
// reporting concepts Naive's finance records use. A published concept's label, period type, balance and data type are
// the taxonomy's, so the generator never writes one by hand: draft takes the taxonomies and the concepts as
// scripts/import-us-gaap.ts reads them from the published files, sorts the concepts by QName and refuses a QName listed
// twice. format writes one concept per line, so the same concepts always give the same bytes.
// packages/naive/src/checks/check-financial-facts.ts checks the result across files (anchors, IFRS equivalents, sources).
import { cli, questions, schemaOf, validate } from "./generate.ts";
import type { ConceptCatalog } from "../../records/types/records.d.ts";

export const record = "concept-catalog";
export const FILE = "packages/naive/src/functions/finance/concepts.json";
export const NOTE = "The financial reporting concepts Naive's finance records use (EE-290). Each us-gaap, srt or dei concept carries its standard label, period type, balance and data type as the taxonomy publishes them, read by scripts/import-us-gaap.ts, and the IFRS Accounting Taxonomy concept that is its clear equivalent with the same period type, or null. A naive concept is Naive's own, for a value no published taxonomy has, and names its anchor, the published concept it narrows (SEC Inline XBRL anchoring). The catalog holds names and attributes only, and no definition, reference or documentation text. Checked by packages/naive/src/checks/check-financial-facts.ts.";
export type Concept = ConceptCatalog["concepts"][number];

export const describe = () => ({ record, ask: questions(schemaOf(record).properties.concepts.items, "concepts[]."),
  derived: { order: "concepts sorted by QName", published: "label, period_type, balance and data_type of a us-gaap, srt or dei concept come from the taxonomy files" } });

const byString = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function draft(a: { taxonomies?: ConceptCatalog["taxonomies"]; concepts?: Concept[] }) {
  if (!a.taxonomies?.length || !a.concepts?.length) return { ok: false, record, errors: ["the catalog needs the taxonomy releases it was read from and its concepts"] };
  const seen = new Set<string>(), errors: string[] = [];
  for (const c of a.concepts) { if (seen.has(c.qname)) errors.push(`concept ${c.qname} is listed twice`); seen.add(c.qname); }
  const rec: ConceptCatalog = { taxonomies: [...a.taxonomies].sort((x, y) => byString(x.prefix, y.prefix)), note: NOTE, concepts: [...a.concepts].sort((x, y) => byString(x.qname, y.qname)) };
  const v = validate(record, rec);
  return { ok: v.ok && !errors.length, record, file: FILE, draft: rec, errors: [...v.errors, ...errors] };
}

/** The file's bytes: the header as indented JSON, then one concept per line with its keys in schema order. */
export function format(rec: ConceptCatalog): string {
  const { concepts, ...header } = rec;
  const head = JSON.stringify(header, null, 2).slice(0, -2);
  const keys = ["qname", "label", "period_type", "balance", "data_type", "ifrs", "anchor", "says"] as const;
  const line = (c: Concept) => `    {${keys.filter((k) => c[k] !== undefined).map((k) => `${JSON.stringify(k)}: ${JSON.stringify(c[k])}`).join(", ")}}`;
  return `${head},\n  "concepts": [\n${concepts.map(line).join(",\n")}\n  ]\n}\n`;
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
