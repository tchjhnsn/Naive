// Writes the concept catalog, packages/naive/src/functions/finance/concepts.json, and the axis labels of the dimension
// catalog, packages/naive/src/functions/dimensions.json, from the published taxonomy files (EE-290).
//
//   node scripts/import-us-gaap.ts <taxonomy dir> [--root <dir>]
//
// The folder holds the files as published, which are not kept in this repository:
//   us-gaap-<year>.xsd and us-gaap-lab-<year>.xml   https://xbrl.fasb.org/us-gaap/<year>/elts/
//   srt-<year>.xsd and srt-lab-<year>.xml           https://xbrl.fasb.org/srt/<year>/elts/
//   dei-<year>.xsd and dei-<year>_lab.xsd           https://xbrl.sec.gov/dei/<year>/
//   full_ifrs-cor_<date>.xsd                        https://xbrl.ifrs.org/taxonomy/<date>/full_ifrs/
// Which concepts the catalog holds is Naive's choice, kept in the repository: every concept a function's registry names
// as a home (packages/naive/src/functions/<function>/elements.json, home.concepts), every published concept already in
// the catalog, and every anchor of a naive concept. The IFRS equivalent of each concept and every naive concept are kept
// from the catalog as they are. For each published concept the script reads its period type, balance and data type from
// the schema and its standard label (role label, en-US) from the label linkbase, and for each dimension with an XBRL
// axis it writes the axis's standard label. It refuses a concept or an axis the taxonomy lacks, a concept that is
// abstract, not an item or deprecated (a deprecatedLabel in the linkbase), an axis that is not a dimension item, an IFRS
// equivalent the IFRS taxonomy lacks or whose period type differs, and a result that fails its schema. The generators
// sort and format both files, so a rerun on the same files writes the same bytes. --root writes into another copy of the
// repository (used by scripts/import-us-gaap-test.ts).
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import * as concepts from "../packages/naive/src/engine/generators/concept-catalog.ts";
import * as dimensions from "../packages/naive/src/engine/generators/dimension-catalog.ts";
import type { ConceptCatalog, DimensionCatalog, DocumentElements } from "../packages/naive/src/records/types/records.d.ts";

const args = process.argv.slice(2);
const at = args.indexOf("--root");
const root = at >= 0 ? args[at + 1] : new URL("..", import.meta.url).pathname;
const input = args.find((a, i) => !a.startsWith("--") && args[i - 1] !== "--root");
const fail = (msg: string, code = 1): never => { console.error(msg); process.exit(code); };
if (!input || !root) fail("usage: node scripts/import-us-gaap.ts <taxonomy dir> [--root <dir>]", 2);
const dir = input as string, repo = root as string;

type Element = { name: string; type?: string; periodType?: string; balance?: string; substitutionGroup?: string; abstract?: string };
type Taxonomy = { prefix: string; version: string; elements: Map<string, Element>; labels: Map<string, string>; deprecated: Set<string> };

const files = readdirSync(dir);
const find = (re: RegExp, what: string) => files.map((f) => re.exec(f)).find((m) => m) ?? fail(`${dir}: no ${what}`);
const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: "\"", apos: "'" };
const text = (s: string) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, e: string) =>
  e[0] === "#" ? String.fromCodePoint(Number(e[1].toLowerCase() === "x" ? `0${e.slice(1)}` : e.slice(1))) : ENTITIES[e] ?? m);
const attrs = (s: string) => Object.fromEntries([...s.matchAll(/([\w:.-]+)\s*=\s*(?:'([^']*)'|"([^"]*)")/g)].map((m) => [m[1], text(m[2] ?? m[3])]));

/** Every element of a schema by name, with the attributes the catalog reads. */
function schema(file: string): Map<string, Element> {
  const out = new Map<string, Element>();
  for (const m of readFileSync(join(dir, file), "utf8").matchAll(/<(?:xs|xsd):element\b([^>]*?)\/?>/g)) {
    const a = attrs(m[1]);
    if (a.name) out.set(a.name, { name: a.name, type: a.type, periodType: a["xbrli:periodType"], balance: a["xbrli:balance"], substitutionGroup: a.substitutionGroup, abstract: a.abstract });
  }
  return out;
}

/** The standard label of every concept a label linkbase names, by local name, and the concepts it marks deprecated. */
function labels(file: string, prefix: string) {
  const xml = readFileSync(join(dir, file), "utf8");
  const locs = new Map<string, string>(), resources = new Map<string, { role: string; lang: string; text: string }[]>();
  for (const m of xml.matchAll(/<link:loc\b([^>]*?)\/?>/g)) {
    const a = attrs(m[1]), name = (a["xlink:href"] ?? "").split("#")[1]?.replace(`${prefix}_`, "");
    if (name && a["xlink:label"]) locs.set(a["xlink:label"], name);
  }
  for (const m of xml.matchAll(/<link:label\b([^>]*?)>([\s\S]*?)<\/link:label>/g)) {
    const a = attrs(m[1]), key = a["xlink:label"];
    if (key) resources.set(key, [...(resources.get(key) ?? []), { role: a["xlink:role"] ?? "", lang: a["xml:lang"] ?? "", text: text(m[2]).trim() }]);
  }
  const standard = new Map<string, string>(), deprecated = new Set<string>();
  for (const m of xml.matchAll(/<link:labelArc\b([^>]*?)\/?>/g)) {
    const a = attrs(m[1]), name = locs.get(a["xlink:from"] ?? "");
    if (!name) continue;
    for (const r of resources.get(a["xlink:to"] ?? "") ?? []) {
      if (r.role.endsWith("/role/label") && r.lang.startsWith("en")) standard.set(name, r.text);
      if (/deprecatedLabel$/.test(r.role)) deprecated.add(name);
    }
  }
  return { standard, deprecated };
}

const load = (prefix: string, version: string, xsd: string, lab: string): Taxonomy => {
  const l = labels(lab, prefix);
  return { prefix, version, elements: schema(xsd), labels: l.standard, deprecated: l.deprecated };
};
const gaap = find(/^us-gaap-(\d{4})\.xsd$/, "us-gaap-<year>.xsd"), srt = find(/^srt-(\d{4})\.xsd$/, "srt-<year>.xsd"), dei = find(/^dei-(\d{4})\.xsd$/, "dei-<year>.xsd");
const ifrsFile = find(/^full_ifrs-cor_(\d{4}-\d{2}-\d{2})\.xsd$/, "full_ifrs-cor_<date>.xsd");
const need = (name: string) => (files.includes(name) ? name : fail(`${dir}: no ${name}`));
const taxonomies = new Map<string, Taxonomy>([
  ["us-gaap", load("us-gaap", gaap[1], gaap[0], need(`us-gaap-lab-${gaap[1]}.xml`))],
  ["srt", load("srt", srt[1], srt[0], need(`srt-lab-${srt[1]}.xml`))],
  ["dei", load("dei", dei[1], dei[0], need(`dei-${dei[1]}_lab.xsd`))],
]);
const ifrs = schema(ifrsFile[0]);
const SOURCES: Record<string, { name: string; source: string }> = {
  "us-gaap": { name: "US GAAP Financial Reporting Taxonomy", source: "fasb-us-gaap-taxonomy" },
  srt: { name: "SEC Reporting Taxonomy", source: "fasb-srt-taxonomy" },
  dei: { name: "Document and Entity Information Taxonomy", source: "sec-dei-taxonomy" },
  "ifrs-full": { name: "IFRS Accounting Taxonomy", source: "ifrs-accounting-taxonomy" },
};

const readRepo = <T>(file: string): T => JSON.parse(readFileSync(join(repo, file), "utf8")) as T;
const current = readRepo<{ concepts?: Partial<concepts.Concept>[] }>(concepts.FILE);
const kept = new Map((current.concepts ?? []).filter((c) => c.qname).map((c) => [c.qname as string, c]));
const functions = readdirSync(join(repo, "packages/naive/src/functions"), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
const wanted = new Set<string>([...kept.keys()].filter((q) => !q.startsWith("naive:")));
for (const fn of functions) {
  let reg: DocumentElements;
  try { reg = readRepo<DocumentElements>(`packages/naive/src/functions/${fn}/elements.json`); } catch { continue; }
  for (const e of reg.elements) for (const q of e.home.concepts ?? []) if (!q.startsWith("naive:")) wanted.add(q);
}
const naive = [...kept.values()].filter((c) => c.qname?.startsWith("naive:")) as concepts.Concept[];
for (const c of naive) wanted.add(c.anchor as string);

const errors: string[] = [];
const out: concepts.Concept[] = [...naive];
const used = new Set<string>();
for (const q of [...wanted].sort()) {
  const [prefix, local] = q.split(":");
  const t = taxonomies.get(prefix);
  if (!t) { errors.push(`${q}: ${prefix} is not a taxonomy the catalog reads (us-gaap, srt, dei)`); continue; }
  const e = t.elements.get(local);
  if (!e) { errors.push(`${q}: the ${prefix} ${t.version} taxonomy has no such element`); continue; }
  if (e.abstract === "true" || e.substitutionGroup !== "xbrli:item") { errors.push(`${q}: not a concept a fact can report (abstract or not an item)`); continue; }
  if (t.deprecated.has(local)) { errors.push(`${q}: deprecated in ${prefix} ${t.version}`); continue; }
  const label = t.labels.get(local);
  if (!label) { errors.push(`${q}: no standard label in the ${prefix} label linkbase`); continue; }
  const equivalent = kept.get(q)?.ifrs ?? null;
  if (equivalent) {
    const i = ifrs.get(equivalent.replace(/^ifrs-full:/, ""));
    if (!i) errors.push(`${q}: its IFRS equivalent ${equivalent} is not in the IFRS taxonomy ${ifrsFile[1]}`);
    else if (i.periodType !== e.periodType) errors.push(`${q}: its IFRS equivalent ${equivalent} is ${i.periodType}, not ${e.periodType}`);
    else used.add("ifrs-full");
  }
  used.add(prefix);
  out.push({ qname: q, label, period_type: e.periodType as concepts.Concept["period_type"], balance: (e.balance ?? null) as concepts.Concept["balance"], data_type: e.type as string, ifrs: equivalent });
}

const dims = readRepo<DimensionCatalog>(dimensions.FILE);
const labelled = dims.dimensions.map((d) => {
  const { axis_label: _old, ...rest } = d;
  if (!d.xbrl_axis) return rest;
  const [prefix, local] = d.xbrl_axis.split(":");
  const t = taxonomies.get(prefix), e = t?.elements.get(local);
  if (!t || !e) { errors.push(`dimension ${d.id}: ${d.xbrl_axis} is not in the taxonomies`); return rest; }
  if (e.substitutionGroup !== "xbrldt:dimensionItem") { errors.push(`dimension ${d.id}: ${d.xbrl_axis} is not a dimension item`); return rest; }
  used.add(prefix);
  const label = t.labels.get(local);
  return label ? { ...rest, axis_label: label } : rest;
}) as DimensionCatalog["dimensions"];

if (errors.length) { for (const e of errors) console.error(`FAIL  ${e}`); process.exit(1); }
const versions: Record<string, string> = { "us-gaap": gaap[1], srt: srt[1], dei: dei[1], "ifrs-full": ifrsFile[1] };
const header = [...used].sort().map((prefix) => ({ prefix, name: SOURCES[prefix].name, version: versions[prefix], source: SOURCES[prefix].source }));
const c = concepts.draft({ taxonomies: header, concepts: out });
const d = dimensions.draft({ ...dims, dimensions: labelled });
for (const r of [c, d]) if (!r.ok || !("draft" in r) || !r.draft) { for (const e of r.errors) console.error(`FAIL  ${e}`); process.exit(1); }
writeFileSync(join(repo, concepts.FILE), concepts.format((c as { draft: ConceptCatalog }).draft));
writeFileSync(join(repo, dimensions.FILE), dimensions.format((d as { draft: DimensionCatalog }).draft));
console.log(`wrote ${concepts.FILE}: ${out.length} concepts (${out.length - naive.length} published, ${naive.length} naive), ${header.map((h) => `${h.prefix} ${h.version}`).join(", ")}`);
console.log(`wrote ${dimensions.FILE}: ${labelled.filter((x) => x.axis_label).length} of ${labelled.length} dimensions labelled from their XBRL axis`);
