// Tests scripts/import-us-gaap.ts (EE-290) on small taxonomy files written in the test in the published shape, never a
// download: a schema with single and double quoted attributes, a label linkbase with a standard and a terse label, a
// deprecated concept, an abstract one and an axis. The catalog it writes holds the concepts a registry names, the ones
// already in it and the anchors of naive concepts, keeps the naive concepts and IFRS equivalents as they were, labels
// each axis, and writes the same bytes on a rerun; each thing it must refuse is refused; and the committed catalogs are
// what the generators write from their own contents.
//
//   node scripts/import-us-gaap-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import * as conceptGen from "../packages/naive/src/engine/generators/concept-catalog.ts";
import * as dimensionGen from "../packages/naive/src/engine/generators/dimension-catalog.ts";
import type { ConceptCatalog, DimensionCatalog } from "../packages/naive/src/records/types/records.d.ts";

const repo = new URL("..", import.meta.url).pathname;
const SCRIPT = join(repo, "scripts/import-us-gaap.ts");
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "import-us-gaap-test-"));
const write = (file: string, body: string) => { mkdirSync(dirname(file), { recursive: true }); writeFileSync(file, body); };

const el = (name: string, extra: string) => `  <xs:element id="x_${name}" name="${name}" ${extra}/>`;
const item = (name: string, type: string, period: string, balance?: string) =>
  el(name, `type="xbrli:${type}" substitutionGroup="xbrli:item" xbrli:periodType="${period}"${balance ? ` xbrli:balance="${balance}"` : ""} nillable="true"`);
const axis = (name: string) => el(name, `type="xbrli:stringItemType" substitutionGroup="xbrldt:dimensionItem" abstract="true" xbrli:periodType="duration"`);
const xsd = (lines: string[]) => `<?xml version="1.0"?>\n<xs:schema xmlns:xs="http://www.w3.org/2001/XMLSchema">\n${lines.join("\n")}\n</xs:schema>\n`;
const lab = (prefix: string, labels: [string, string, string?][]) => `<?xml version="1.0"?>\n<link:linkbase><link:labelLink>\n${labels.map(([name, label, role], i) => [
  `<link:loc xlink:type="locator" xlink:href="${prefix}-2026.xsd#${prefix}_${name}" xlink:label="loc_${i}"/>`,
  `<link:label xlink:type="resource" xlink:label="lab_${i}" xlink:role="http://www.xbrl.org/2003/role/${role ?? "label"}" xml:lang="en-US">${label}</link:label>`,
  `<link:label xlink:type="resource" xlink:label="lab_${i}" xlink:role="http://www.xbrl.org/2003/role/terseLabel" xml:lang="en-US">Short ${name}</link:label>`,
  `<link:labelArc xlink:type="arc" xlink:from="loc_${i}" xlink:to="lab_${i}"/>`,
].join("\n")).join("\n")}\n</link:labelLink></link:linkbase>\n`;

/** A folder of taxonomy files, with lines added to the us-gaap schema and labels. */
function taxonomy(name: string, gaapExtra: string[] = [], labelExtra: [string, string, string?][] = []): string {
  const dir = join(tmp, name);
  write(join(dir, "us-gaap-2026.xsd"), xsd([
    item("Revenues", "monetaryItemType", "duration", "credit"),
    item("GrossProfit", "monetaryItemType", "duration", "credit"),
    item("CashAndCashEquivalentsAtCarryingValue", "monetaryItemType", "instant", "debit"),
    el("IncomeStatementAbstract", `type="xbrli:stringItemType" substitutionGroup="xbrli:item" abstract="true" xbrli:periodType="duration"`),
    item("OldRevenue", "monetaryItemType", "duration", "credit"),
    axis("StatementBusinessSegmentsAxis"),
    ...gaapExtra,
  ]));
  write(join(dir, "us-gaap-lab-2026.xml"), lab("us-gaap", [
    ["Revenues", "Revenues &amp; Sales"], ["GrossProfit", "Gross Profit"], ["CashAndCashEquivalentsAtCarryingValue", "Cash and Cash Equivalents, at Carrying Value"],
    ["IncomeStatementAbstract", "Income Statement [Abstract]"], ["OldRevenue", "Old Revenue"], ["OldRevenue", "Deprecated", "deprecatedLabel"],
    ["StatementBusinessSegmentsAxis", "Segments [Axis]"], ...labelExtra,
  ]));
  write(join(dir, "srt-2026.xsd"), xsd([axis("ProductOrServiceAxis")]));
  write(join(dir, "srt-lab-2026.xml"), lab("srt", [["ProductOrServiceAxis", "Product and Service [Axis]"]]));
  write(join(dir, "dei-2025.xsd"), xsd([]));
  write(join(dir, "dei-2025_lab.xsd"), lab("dei", []));
  write(join(dir, "full_ifrs-cor_2025-03-27.xsd"), `<?xml version="1.0"?>\n<xsd:schema xmlns:xsd="http://www.w3.org/2001/XMLSchema">\n  <xsd:element name="Revenue" id="ifrs-full_Revenue" type="xbrli:monetaryItemType" substitutionGroup="xbrli:item" xbrli:periodType="duration" xbrli:balance="credit"/>\n  <xsd:element name="CashAndCashEquivalents" id="ifrs-full_CashAndCashEquivalents" type="xbrli:monetaryItemType" substitutionGroup="xbrli:item" xbrli:periodType="instant" xbrli:balance="debit"/>\n</xsd:schema>\n`);
  return dir;
}

const real = (file: string) => JSON.parse(readFileSync(join(repo, file), "utf8")) as unknown;
const realDims = real(dimensionGen.FILE) as DimensionCatalog;
const realConcepts = real(conceptGen.FILE) as ConceptCatalog;
const grossMargin = realConcepts.concepts.find((c) => c.qname === "naive:GrossMargin");

/** A small copy of the repository: a catalog, three dimensions and one registry naming the cash concept. */
function root(name: string, concepts: Partial<ConceptCatalog["concepts"][number]>[], registryConcepts = ["us-gaap:CashAndCashEquivalentsAtCarryingValue"]): string {
  const dir = join(tmp, name);
  write(join(dir, conceptGen.FILE), JSON.stringify({ concepts }, null, 2));
  write(join(dir, dimensionGen.FILE), JSON.stringify({ ...realDims, dimensions: realDims.dimensions.filter((d) => ["period", "product", "segment"].includes(d.id)).map(({ axis_label: _a, ...d }) => d) }, null, 2));
  write(join(dir, "packages/naive/src/functions/finance/elements.json"), JSON.stringify({ elements: [{ id: "F6", home: { record: "financial-facts", fields: ["facts"], concepts: registryConcepts, scenarios: ["actual"] } }] }));
  return dir;
}
const run = (dir: string, at: string) => { const r = spawnSync(process.execPath, [SCRIPT, dir, "--root", at], { encoding: "utf8" }); return { status: r.status, out: r.stdout + r.stderr }; };
const read = <T>(at: string, file: string) => JSON.parse(readFileSync(join(at, file), "utf8")) as T;

const good = taxonomy("good");
const seed = [{ qname: "us-gaap:Revenues", ifrs: "ifrs-full:Revenue" }, ...(grossMargin ? [grossMargin] : [])];
const at = root("r-good", seed);
const first = run(good, at);
t("a sound taxonomy writes both files", first.status === 0 && /4 concepts \(3 published, 1 naive\), ifrs-full 2025-03-27, srt 2026, us-gaap 2026/.test(first.out) && /2 of 3 dimensions labelled/.test(first.out), first);
const c = read<ConceptCatalog>(at, conceptGen.FILE), d = read<DimensionCatalog>(at, dimensionGen.FILE);
const q = (qname: string) => c.concepts.find((x) => x.qname === qname);
t("the concepts are sorted by QName", c.concepts.map((x) => x.qname).join(",") === "naive:GrossMargin,us-gaap:CashAndCashEquivalentsAtCarryingValue,us-gaap:GrossProfit,us-gaap:Revenues", c.concepts.map((x) => x.qname));
t("a concept carries the taxonomy's attributes and its standard label, with entities read", JSON.stringify(q("us-gaap:Revenues")) === JSON.stringify({ qname: "us-gaap:Revenues", label: "Revenues & Sales", period_type: "duration", balance: "credit", data_type: "xbrli:monetaryItemType", ifrs: "ifrs-full:Revenue" }), q("us-gaap:Revenues"));
t("a registry's concept is added, with no IFRS equivalent until one is set", q("us-gaap:CashAndCashEquivalentsAtCarryingValue")?.ifrs === null && q("us-gaap:CashAndCashEquivalentsAtCarryingValue")?.period_type === "instant");
t("a naive concept's anchor is added and the naive concept kept as it was", q("us-gaap:GrossProfit")?.label === "Gross Profit" && JSON.stringify(q("naive:GrossMargin")) === JSON.stringify(grossMargin));
t("the taxonomies used, an axis's included, are listed with their source ids", c.taxonomies.map((x) => `${x.prefix} ${x.version} ${x.source}`).join(";") === "ifrs-full 2025-03-27 ifrs-accounting-taxonomy;srt 2026 fasb-srt-taxonomy;us-gaap 2026 fasb-us-gaap-taxonomy", c.taxonomies);
t("each axis gets its standard label and a dimension with no axis none", d.dimensions.find((x) => x.id === "segment")?.axis_label === "Segments [Axis]" && d.dimensions.find((x) => x.id === "product")?.axis_label === "Product and Service [Axis]" && d.dimensions.find((x) => x.id === "period")?.axis_label === undefined, d.dimensions);
const bytes = [readFileSync(join(at, conceptGen.FILE), "utf8"), readFileSync(join(at, dimensionGen.FILE), "utf8")];
const again = run(good, at);
t("a rerun writes the same bytes", again.status === 0 && readFileSync(join(at, conceptGen.FILE), "utf8") === bytes[0] && readFileSync(join(at, dimensionGen.FILE), "utf8") === bytes[1], again);

const refuses = (name: string, dir: string, concepts: Partial<ConceptCatalog["concepts"][number]>[], says: RegExp, registry?: string[]) => {
  const r = run(dir, root(`r-${name.replace(/\W+/g, "-")}`, concepts, registry));
  t(name, r.status === 1 && says.test(r.out), r);
};
refuses("a concept the taxonomy lacks", good, [{ qname: "us-gaap:NoSuchThing", ifrs: null }], /us-gaap:NoSuchThing: the us-gaap 2026 taxonomy has no such element/);
refuses("an abstract concept", good, [{ qname: "us-gaap:IncomeStatementAbstract", ifrs: null }], /IncomeStatementAbstract: not a concept a fact can report/);
refuses("a deprecated concept", good, [{ qname: "us-gaap:OldRevenue", ifrs: null }], /OldRevenue: deprecated in us-gaap 2026/);
refuses("a prefix the catalog does not read", good, [{ qname: "xyz:Thing", ifrs: null }], /xyz is not a taxonomy the catalog reads/);
refuses("an IFRS equivalent the IFRS taxonomy lacks", good, [{ qname: "us-gaap:Revenues", ifrs: "ifrs-full:Turnover" }], /its IFRS equivalent ifrs-full:Turnover is not in the IFRS taxonomy/);
refuses("an IFRS equivalent of another period type", good, [{ qname: "us-gaap:Revenues", ifrs: "ifrs-full:CashAndCashEquivalents" }], /is instant, not duration/);
refuses("a concept a registry names that the taxonomy lacks", good, [{ qname: "us-gaap:Revenues", ifrs: null }], /us-gaap:Missing: the us-gaap 2026 taxonomy has no such element/, ["us-gaap:Missing"]);
const noAxis = taxonomy("no-axis");
writeFileSync(join(noAxis, "srt-2026.xsd"), xsd([item("ProductOrServiceAxis", "stringItemType", "duration")]));
refuses("an axis that is an item, not a dimension item", noAxis, [{ qname: "us-gaap:Revenues", ifrs: null }], /dimension product: srt:ProductOrServiceAxis is not a dimension item/);
const noLab = taxonomy("no-label");
rmSync(join(noLab, "srt-lab-2026.xml"));
const missing = run(noLab, root("r-no-label", [{ qname: "us-gaap:Revenues", ifrs: null }]));
t("a folder missing a label linkbase is refused", missing.status === 1 && /no srt-lab-2026\.xml/.test(missing.out), missing);

t("the committed concept catalog is what the generator writes from it", conceptGen.format(conceptGen.draft(realConcepts).draft as ConceptCatalog) === readFileSync(join(repo, conceptGen.FILE), "utf8"));
const dimDraft = dimensionGen.draft(realDims) as { draft?: DimensionCatalog };
t("the committed dimension catalog is what the generator writes from it", dimDraft.draft !== undefined && dimensionGen.format(dimDraft.draft) === readFileSync(join(repo, dimensionGen.FILE), "utf8"));

rmSync(tmp, { recursive: true, force: true });
if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passed");
