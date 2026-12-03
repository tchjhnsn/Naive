// Tests check-financial-facts (EE-290). The pure rules run on records built in the test, each case breaking one rule
// and expecting the finding that names it; the shipped catalogs and the coaching example pass through the command; and
// the schemas refuse an extension element with no anchor and a fact with a unit that is neither ISO 4217 nor UCUM.
//
//   node packages/naive/src/checks/check-financial-facts-test.ts

import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { validateValue } from "../records/validate.ts";
import { allowedDimensions, catalogProblems, CONCEPTS, DIMENSIONS, factProblems, taxonomyProblems, type Shared } from "./check-financial-facts.ts";
import type { ConceptCatalog, DimensionCatalog, DocumentElements, ExtensionTaxonomy, FinancialFacts } from "../records/types/records.d.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
const CHECK = join(repo, "packages/naive/src/checks/check-financial-facts.ts");
const COACHING = join(repo, "packages/naive/src/records/examples/coaching");
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const json = <T>(file: string): T => JSON.parse(readFileSync(join(repo, file), "utf8")) as T;

const concepts = json<ConceptCatalog>(CONCEPTS), dimensions = json<DimensionCatalog>(DIMENSIONS);
const finance = json<DocumentElements>("packages/naive/src/functions/finance/elements.json");
const strategy = json<DocumentElements>("packages/naive/src/functions/strategy/elements.json");
const refs = new Set(concepts.taxonomies.map((x) => x.source));
const shared: Shared = {
  concepts: new Map(concepts.concepts.map((c) => [c.qname, c as { qname: string; period_type: "instant" | "duration"; data_type: string; anchor?: string }])),
  dimensions: new Map(dimensions.dimensions.map((d) => [d.id, d])),
  allowed: allowedDimensions([finance, strategy]),
  naics: new Set(["611620", "6116"]),
};

// The catalogs.
t("the shipped catalogs hold together", catalogProblems(concepts, dimensions, refs).length === 0, catalogProblems(concepts, dimensions, refs));
t("the catalog covers the finance registry's 29 elements and 28 dimensions", finance.elements.length === 29 && dimensions.dimensions.length === 28);
t("every concept a finance home names is in the catalog", finance.elements.flatMap((e) => e.home.concepts ?? []).every((c) => shared.concepts.has(c)));
const cat = (change: (_c: ConceptCatalog, _d: DimensionCatalog) => void) => { const c = structuredClone(concepts), d = structuredClone(dimensions); change(c, d); return catalogProblems(c, d, refs).join("\n"); };
const catFails = (name: string, change: (_c: ConceptCatalog, _d: DimensionCatalog) => void, says: RegExp) => { const out = cat(change); t(name, says.test(out), out); };
catFails("a taxonomy source no layer holds", (c) => { c.taxonomies[0].source = "made-up"; }, /names source made-up, which is not a reference id/);
catFails("a concept listed twice", (c) => { c.concepts.push(c.concepts[0]); }, /is listed twice/);
catFails("a prefix no taxonomy gives", (c) => { c.concepts.push({ ...c.concepts[0], qname: "xyz:Thing" }); }, /prefix xyz, which no listed taxonomy gives/);
catFails("a naive concept anchored to a concept the catalog lacks", (c) => { const x = c.concepts.find((y) => y.qname === "naive:GrossMargin"); if (x) x.anchor = "us-gaap:NoSuchThing"; }, /anchored to us-gaap:NoSuchThing, which is not in the catalog/);
catFails("a naive concept anchored to another extension", (c) => { const x = c.concepts.find((y) => y.qname === "naive:GrossMargin"); if (x) x.anchor = "naive:NetMargin"; }, /which is itself an extension/);
catFails("two dimensions on one XBRL axis", (_c, d) => { const a = d.dimensions.find((x) => x.id === "product"), b = d.dimensions.find((x) => x.id === "segment"); if (a && b) a.xbrl_axis = b.xbrl_axis; }, /are both on/);
catFails("an ASC 606 map with no categories", (_c, d) => { const a = d.dimensions.find((x) => x.id === "channel"); if (a) delete a.codes; }, /maps to ASC 606 but lists no categories/);

// The extension taxonomy.
const tax: ExtensionTaxonomy = {
  namespace: "acme",
  members: [
    { dimension: "geography", id: "us", label: "United States", standard_map: { system: "iso-3166", code: "US" }, source: "test" },
    { dimension: "geography", id: "west", label: "West", parent: "us", standard_map: null, source: "test" },
    { dimension: "product", id: "widgets", label: "Widgets", standard_map: null, source: "test" },
    { dimension: "channel", id: "direct", label: "Direct", standard_map: { system: "asc-606", code: "direct-to-consumer" }, source: "test" },
    { dimension: "industry", id: "coaching", label: "Coaching", standard_map: { system: "naics", code: "611620" }, source: "test" },
  ],
  elements: [{ qname: "acme:WidgetRevenue", label: "Widget revenue", anchor: "us-gaap:Revenues", period_type: "duration", balance: "credit", data_type: "xbrli:monetaryItemType", source: "test" }],
};
t("a sound extension taxonomy passes", taxonomyProblems(tax, shared, "t").length === 0, taxonomyProblems(tax, shared, "t"));
const taxFails = (name: string, change: (_x: ExtensionTaxonomy) => void, says: RegExp) => { const x = structuredClone(tax); change(x); const out = taxonomyProblems(x, shared, "t").join("\n"); t(name, says.test(out), out); };
taxFails("a member under a dimension the catalog lacks", (x) => { x.members.push({ dimension: "flavour", id: "mint", label: "Mint", standard_map: null, source: "test" }); }, /member mint is under dimension flavour, which .* lacks/);
taxFails("a member of period, which a fact carries in its own field", (x) => { x.members.push({ dimension: "period", id: "q1", label: "Q1", standard_map: null, source: "test" }); }, /carries in its own field/);
taxFails("a member listed twice in one dimension", (x) => { x.members.push(x.members[2]); }, /widgets is listed twice under product/);
taxFails("a parent that is not a member of the same dimension", (x) => { x.members[1].parent = "widgets"; }, /parent widgets, which is not a member of geography/);
taxFails("a parent that loops", (x) => { x.members[0].parent = "west"; }, /is its own ancestor/);
taxFails("a standard the dimension does not map to", (x) => { x.members[2].standard_map = { system: "naics", code: "611620" }; }, /maps to naics, but product maps to no standard/);
taxFails("a NAICS code the reference lacks", (x) => { x.members[4].standard_map = { system: "naics", code: "999999" }; }, /NAICS 999999, which .* lacks/);
taxFails("an ISO 3166 code of the wrong shape", (x) => { x.members[0].standard_map = { system: "iso-3166", code: "USA" }; }, /ISO 3166 USA, which is not an alpha-2/);
taxFails("an ASC 606 category the dimension does not list", (x) => { x.members[3].standard_map = { system: "asc-606", code: "online" }; }, /ASC 606 category online, which is not one of/);
taxFails("a shared namespace", (x) => { x.namespace = "us-gaap"; }, /namespace us-gaap is a shared prefix/);
taxFails("an extension outside the namespace", (x) => { x.elements[0].qname = "other:WidgetRevenue"; }, /is not in the business's namespace acme/);
taxFails("an extension listed twice", (x) => { x.elements.push(x.elements[0]); }, /acme:WidgetRevenue is listed twice/);
taxFails("an extension anchored to a concept the catalog lacks", (x) => { x.elements[0].anchor = "us-gaap:NoSuchThing"; }, /anchored to us-gaap:NoSuchThing, which is not in/);
const noAnchor = structuredClone(tax) as { elements: Record<string, unknown>[] };
delete noAnchor.elements[0].anchor;
t("the schema refuses an extension element with no anchor", validateValue("extension-taxonomy.schema.json", noAnchor).status !== 0);

// The facts.
const facts: FinancialFacts = {
  id: "q3", title: "Q3",
  assumptions: [{ id: "growth", statement: "Growth holds.", source: "test" }],
  facts: [
    { id: "rev", concept: "us-gaap:Revenues", value: 100, unit: "iso4217:USD", decimals: 0, period: { start: "2026-07-01", end: "2026-09-30" }, dimensions: { product: "widgets", geography: "west" }, scenario: "actual", source: { kind: "system-of-record", cite: "money/operating" } },
    { id: "widget-rev", concept: "acme:WidgetRevenue", value: 60, unit: "iso4217:USD", decimals: 0, period: { start: "2026-07-01", end: "2026-09-30" }, dimensions: { product: "widgets" }, scenario: "actual", source: { kind: "system-of-record", cite: "money/operating" } },
    { id: "cash", concept: "us-gaap:CashAndCashEquivalentsAtCarryingValue", value: 50, unit: "iso4217:USD", decimals: 0, period: { instant: "2026-09-30" }, scenario: "actual", source: { kind: "system-of-record", cite: "money/operating" } },
    { id: "margin", concept: "naive:GrossMargin", value: 0.4, unit: "ucum:1", decimals: 2, period: { start: "2026-07-01", end: "2026-09-30" }, scenario: "actual", source: { kind: "system-of-record", cite: "money/operating" } },
    { id: "rev-fc", concept: "us-gaap:Revenues", value: 150, unit: "iso4217:USD", decimals: -1, period: { start: "2026-10-01", end: "2026-12-31" }, scenario: "forecast", assumptions: ["growth"], source: { kind: "narrative", cite: "finance/budget/x" } },
  ],
};
const sound = factProblems(facts, shared, tax, "f");
t("sound facts pass with no warning", sound.errors.length === 0 && sound.warnings.length === 0, sound);
const fact = (x: FinancialFacts, id: string) => { const f = x.facts.find((y) => y.id === id); if (!f) throw new Error(id); return f; };
const factRun = (change: (_x: FinancialFacts) => void, taxonomy: ExtensionTaxonomy | null = tax) => { const x = structuredClone(facts); change(x); return factProblems(x, shared, taxonomy, "f"); };
const factFails = (name: string, change: (_x: FinancialFacts) => void, says: RegExp, taxonomy: ExtensionTaxonomy | null = tax) => { const out = factRun(change, taxonomy).errors.join("\n"); t(name, says.test(out), out); };
factFails("a concept in neither the catalog nor the extensions", (x) => { fact(x, "rev").concept = "us-gaap:NoSuchThing"; }, /concept us-gaap:NoSuchThing is in neither/);
factFails("an extension concept with no taxonomy to hold it", () => {}, /concept acme:WidgetRevenue is in neither/, null);
factFails("a duration concept given an instant", (x) => { fact(x, "rev").period = { instant: "2026-09-30" }; }, /is a duration concept, so its period is a start and an end/);
factFails("an instant concept given a duration", (x) => { fact(x, "cash").period = { start: "2026-07-01", end: "2026-09-30" }; }, /is an instant concept, so its period is an instant/);
factFails("a period that ends before it starts", (x) => { fact(x, "rev").period = { start: "2026-09-30", end: "2026-07-01" }; }, /ends \(2026-07-01\) before it starts/);
factFails("money in a UCUM unit", (x) => { fact(x, "rev").unit = "ucum:1"; }, /its unit is money, in iso4217/);
factFails("a ratio in a currency", (x) => { fact(x, "margin").unit = "iso4217:USD"; }, /its unit is a ratio, in ucum:1 or ucum:%/);
factFails("a dimension the catalog lacks", (x) => { fact(x, "rev").dimensions = { flavour: "mint" }; }, /dimension flavour is not in/);
factFails("scenario as a dimension key", (x) => { fact(x, "rev").dimensions = { scenario: "base" }; }, /scenario is a field of the fact/);
factFails("a dimension the concept's elements do not declare", (x) => { fact(x, "cash").dimensions = { product: "widgets" }; }, /is reported by .* not product/);
factFails("an extension read through its anchor's dimensions", (x) => { fact(x, "widget-rev").dimensions = { asset_class: "widgets" }; }, /us-gaap:Revenues is reported by .* not asset_class/);
factFails("a member the business lacks", (x) => { fact(x, "rev").dimensions = { product: "gadgets" }; }, /gadgets is not a member of product/);
factFails("an assumption the file lacks", (x) => { fact(x, "rev-fc").assumptions = ["luck"]; }, /assumption luck is not in the file's assumptions/);
factFails("an id repeated in the file", (x) => { x.facts.push({ ...fact(x, "cash"), value: 50, period: { instant: "2026-06-30" } }); }, /cash repeats an id/);
factFails("the same fact twice with different values", (x) => { x.facts.push({ ...fact(x, "cash"), id: "cash-2", value: 51 }); }, /cash-2 is the same fact as cash .* with a different value \(51, not 50\)/);
const dup = factRun((x) => { x.facts.push({ ...fact(x, "cash"), id: "cash-2" }); });
t("the same fact twice with one value only warns", dup.errors.length === 0 && /cash-2 repeats cash with the same value/.test(dup.warnings.join("\n")), dup);
const bare = factRun((x) => { delete fact(x, "rev-fc").assumptions; });
t("a forecast with no assumption only warns", bare.errors.length === 0 && /a forecast that names no assumption/.test(bare.warnings.join("\n")), bare);
const budget = factRun((x) => { fact(x, "rev-fc").scenario = "budget"; fact(x, "rev-fc").dimensions = { product: "widgets" }; });
t("a budget fact by a dimension an element declares passes", budget.errors.length === 0, budget);
t("the schema refuses a unit that is neither ISO 4217 nor UCUM", validateValue("financial-facts.schema.json", { ...facts, facts: [{ ...facts.facts[0], unit: "USD" }] }).status !== 0);
t("the schema refuses a scenario outside the five", validateValue("financial-facts.schema.json", { ...facts, facts: [{ ...facts.facts[0], scenario: "base" }] }).status !== 0);

// The command.
const run = (args: string[]) => { const r = spawnSync(process.execPath, [CHECK, ...args], { encoding: "utf8" }); return { status: r.status, out: r.stdout + r.stderr }; };
const clean = run([]);
t("the command passes on the shipped catalogs", clean.status === 0 && /53 concepts .* and 28 dimensions hold together/.test(clean.out), clean);
const example = run([COACHING, "--json"]);
const report = example.status === 0 ? JSON.parse(example.out) as { ok: boolean; facts: number; members: number; extensions: number } : null;
t("the coaching example's facts pass", report?.ok === true && report.facts === 7 && report.members === 7 && report.extensions === 1, example);

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passed");
