#!/usr/bin/env node
// Checks financial facts in the XBRL model (EE-290): the shared catalogs, each business's extension taxonomy and every
// fact it records. A fact is a concept, a value, a unit, decimals, a period, a member per dimension, a scenario and a
// source; the schemas hold one record's shape, and this checks what crosses files.
//
//   node packages/naive/src/checks/check-financial-facts.ts [<workspace or venture dir>] [--json]
//
// With no folder it checks the catalogs alone. Errors (exit 1):
//   catalog     the concept catalog (packages/naive/src/functions/finance/concepts.json) names a source no layer holds,
//               a QName twice, a prefix it lists no taxonomy for, or a naive concept whose anchor is not a published
//               concept in the catalog; the dimension catalog (packages/naive/src/functions/dimensions.json) puts two
//               dimensions on one XBRL axis, or maps a dimension to ASC 606 with no categories
//   schema      a finance/taxonomy.json or finance/facts/<id>.json that does not match its schema (so an extension
//               element with no anchor is refused here)
//   member      a member under a dimension the catalog lacks or that a fact carries in a field of its own (period,
//               scenario), a member id twice in one dimension, a parent that is not a member of the same dimension or
//               that loops, or a standard category the dimension does not map to, a NAICS code packages/naive/src/functions/naics.json
//               lacks, an ISO 3166 code of the wrong shape or an ASC 606 category the dimension does not list
//   extension   an extension element outside the business's namespace, in a shared namespace, listed twice, or whose
//               anchor is not in the concept catalog
//   fact        a fact whose concept is in neither the catalog nor the business's extensions; whose period is not of
//               the concept's period type or ends before it starts; whose unit does not fit the concept's data type
//               (money in iso4217, shares in ucum:{shares}, a ratio in ucum:1 or ucum:%); whose dimension the catalog
//               lacks, is period or scenario, or is not one the concept's elements declare (packages/naive/src/functions/<function>/elements.json,
//               an extension read through its anchor); whose member the business does not have; whose assumption the
//               file does not hold; whose id the file repeats; or that repeats another fact (same concept, period,
//               members, scenario and unit) with a different value
//
// Warnings: a forecast or projection fact that names no assumption (AICPA guidance asks a prospective statement to
// disclose its assumptions), and a fact repeated with the same value.
//
// The rules are pure (catalogProblems, taxonomyProblems, factProblems), so the test runs them on records with no venture
// on disk. Reading is an Effect through VentureFs (EE-125). It writes nothing and calls no model.

import { Effect } from "effect";
import { join } from "node:path";
import { CannotRun, type NaiveError } from "../core/effect/errors.ts";
import { VentureFs, readJson } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { validateValue } from "../records/validate.ts";
import { referenceIds } from "./check-activities.ts";
import { venturesIn } from "./check-goals.ts";
import type { ConceptCatalog, DimensionCatalog, DocumentElements, ExtensionTaxonomy, FinancialFacts, Naics } from "../records/types/records.d.ts";

export const CONCEPTS = "packages/naive/src/functions/finance/concepts.json";
export const DIMENSIONS = "packages/naive/src/functions/dimensions.json";
const FUNCTIONS = "packages/naive/src/functions";
const NAICS = "packages/naive/src/functions/naics.json";
// EE_ROOT points the check at another copy of the repository (used by check-financial-facts-test.ts).
const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;
/** Prefixes no business may take for its own namespace. */
export const SHARED_PREFIXES = new Set(["us-gaap", "srt", "dei", "ifrs-full", "naive", "xbrli", "iso4217", "ucum"]);

type Concept = { qname: string; period_type: "instant" | "duration"; data_type: string; anchor?: string };
type Fact = FinancialFacts["facts"][number];
export type Problems = { errors: string[]; warnings: string[] };

/** What the venture rules read from the framework. */
export interface Shared {
  readonly concepts: ReadonlyMap<string, Concept>;
  readonly dimensions: ReadonlyMap<string, DimensionCatalog["dimensions"][number]>;
  /** For each concept, the dimensions the elements that name it as a home declare. */
  readonly allowed: ReadonlyMap<string, ReadonlySet<string>>;
  readonly naics: ReadonlySet<string>;
}

/** The dimensions each concept may be reported by: the union over every element whose home names it. */
export function allowedDimensions(registries: readonly DocumentElements[]): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const r of registries) for (const e of r.elements) for (const c of e.home.concepts ?? []) {
    const set = out.get(c) ?? new Set<string>();
    for (const d of e.dimensions ?? []) set.add(d);
    out.set(c, set);
  }
  return out;
}

/** Everything wrong with the two catalogs themselves. Pure. */
export function catalogProblems(concepts: ConceptCatalog, dimensions: DimensionCatalog, references: ReadonlySet<string>): string[] {
  const out: string[] = [];
  const prefixes = new Set(concepts.taxonomies.map((t) => t.prefix));
  for (const t of concepts.taxonomies) if (!references.has(t.source)) out.push(`${CONCEPTS}: taxonomy ${t.prefix} names source ${t.source}, which is not a reference id in any layer's references.json`);
  const byQname = new Map<string, ConceptCatalog["concepts"][number]>();
  for (const c of concepts.concepts) {
    if (byQname.has(c.qname)) out.push(`${CONCEPTS}: ${c.qname} is listed twice`);
    byQname.set(c.qname, c);
  }
  for (const c of concepts.concepts) {
    const prefix = c.qname.split(":")[0];
    if (prefix !== "naive" && !prefixes.has(prefix)) out.push(`${CONCEPTS}: ${c.qname} has prefix ${prefix}, which no listed taxonomy gives`);
    if (c.ifrs && !prefixes.has("ifrs-full")) out.push(`${CONCEPTS}: ${c.qname} names an IFRS equivalent, but the catalog lists no ifrs-full taxonomy`);
    if (c.anchor) {
      const anchor = byQname.get(c.anchor);
      if (!anchor) out.push(`${CONCEPTS}: ${c.qname} is anchored to ${c.anchor}, which is not in the catalog`);
      else if (anchor.anchor) out.push(`${CONCEPTS}: ${c.qname} is anchored to ${c.anchor}, which is itself an extension; an anchor is a published concept`);
    }
  }
  const byAxis = new Map<string, string>(), ids = new Set<string>();
  for (const d of dimensions.dimensions) {
    if (ids.has(d.id)) out.push(`${DIMENSIONS}: dimension ${d.id} is listed twice`);
    ids.add(d.id);
    if (d.xbrl_axis) {
      const other = byAxis.get(d.xbrl_axis);
      if (other) out.push(`${DIMENSIONS}: ${other} and ${d.id} are both on ${d.xbrl_axis}; a dimension has one axis and an axis one dimension`);
      else byAxis.set(d.xbrl_axis, d.id);
    }
    if (d.standard_map === "asc-606" && !d.codes?.length) out.push(`${DIMENSIONS}: dimension ${d.id} maps to ASC 606 but lists no categories in codes`);
  }
  return out;
}

const ISO_3166 = /^[A-Z]{2}(-[A-Z0-9]{1,3})?$/;

/** Everything wrong with one business's extension taxonomy. Pure. */
export function taxonomyProblems(tax: ExtensionTaxonomy, shared: Shared, file: string): string[] {
  const out: string[] = [];
  if (SHARED_PREFIXES.has(tax.namespace)) out.push(`${file}: namespace ${tax.namespace} is a shared prefix; a business's extensions take its own`);
  const members = new Map<string, Map<string, ExtensionTaxonomy["members"][number]>>();
  for (const m of tax.members) {
    const dim = shared.dimensions.get(m.dimension);
    if (!dim) { out.push(`${file}: member ${m.id} is under dimension ${m.dimension}, which ${DIMENSIONS} lacks`); continue; }
    if (dim.context) { out.push(`${file}: member ${m.id} is under ${m.dimension}, which a fact carries in its own field and never as a member`); continue; }
    const set = members.get(m.dimension) ?? new Map();
    if (set.has(m.id)) out.push(`${file}: member ${m.id} is listed twice under ${m.dimension}`);
    set.set(m.id, m);
    members.set(m.dimension, set);
    const map = m.standard_map;
    if (!map) continue;
    if (map.system !== dim.standard_map) { out.push(`${file}: member ${m.dimension}/${m.id} maps to ${map.system}, but ${m.dimension} maps to ${dim.standard_map ?? "no standard"}`); continue; }
    if (map.system === "naics" && !shared.naics.has(map.code)) out.push(`${file}: member ${m.dimension}/${m.id} maps to NAICS ${map.code}, which ${NAICS} lacks`);
    if (map.system === "iso-3166" && !ISO_3166.test(map.code)) out.push(`${file}: member ${m.dimension}/${m.id} maps to ISO 3166 ${map.code}, which is not an alpha-2 country or a subdivision code`);
    if (map.system === "asc-606" && !(dim.codes ?? []).includes(map.code)) out.push(`${file}: member ${m.dimension}/${m.id} maps to ASC 606 category ${map.code}, which is not one of ${(dim.codes ?? []).join(", ")}`);
  }
  for (const [dimension, set] of members) for (const m of set.values()) {
    if (!m.parent) continue;
    if (!set.has(m.parent)) { out.push(`${file}: member ${dimension}/${m.id} has parent ${m.parent}, which is not a member of ${dimension}`); continue; }
    const seen = new Set([m.id]);
    for (let p: string | undefined = m.parent; p; p = set.get(p)?.parent) {
      if (seen.has(p)) { out.push(`${file}: member ${dimension}/${m.id} is its own ancestor through ${p}`); break; }
      seen.add(p);
    }
  }
  const qnames = new Set<string>();
  for (const e of tax.elements) {
    const prefix = e.qname.split(":")[0];
    if (prefix !== tax.namespace) out.push(`${file}: extension ${e.qname} is not in the business's namespace ${tax.namespace}`);
    if (qnames.has(e.qname)) out.push(`${file}: extension ${e.qname} is listed twice`);
    qnames.add(e.qname);
    if (!shared.concepts.has(e.anchor)) out.push(`${file}: extension ${e.qname} is anchored to ${e.anchor}, which is not in ${CONCEPTS}; an extension names the shared concept it narrows`);
  }
  return out;
}

/** The unit a data type takes, as a test and a phrase for the finding. */
function unitFits(dataType: string, unit: string): string | null {
  if (dataType === "xbrli:monetaryItemType") return unit.startsWith("iso4217:") ? null : "money, in iso4217:<code>";
  if (dataType === "xbrli:sharesItemType") return unit === "ucum:{shares}" ? null : "shares, in ucum:{shares}";
  if (dataType === "xbrli:pureItemType" || dataType.endsWith(":percentItemType")) return unit === "ucum:1" || unit === "ucum:%" ? null : "a ratio, in ucum:1 or ucum:%";
  return unit.startsWith("iso4217:") ? "a quantity that is not money, in ucum:<code>" : null;
}

const periodKey = (p: Fact["period"]) => ("instant" in p ? p.instant : `${p.start}/${p.end}`);

/** Everything wrong with one file of facts, read against the catalogs and the business's extension taxonomy. Pure. */
export function factProblems(facts: FinancialFacts, shared: Shared, tax: ExtensionTaxonomy | null, file: string): Problems {
  const errors: string[] = [], warnings: string[] = [];
  const extensions = new Map((tax?.elements ?? []).map((e) => [e.qname, e]));
  const members = new Set((tax?.members ?? []).map((m) => `${m.dimension}/${m.id}`));
  const assumptions = new Set((facts.assumptions ?? []).map((a) => a.id));
  const ids = new Set<string>(), seen = new Map<string, Fact>();
  for (const f of facts.facts) {
    const at = `${file}: fact ${f.id}`;
    if (ids.has(f.id)) errors.push(`${at} repeats an id in the file`);
    ids.add(f.id);
    const ext = extensions.get(f.concept);
    const concept: Concept | undefined = shared.concepts.get(f.concept) ?? ext;
    if (!concept) { errors.push(`${at}: concept ${f.concept} is in neither ${CONCEPTS} nor the business's extension taxonomy`); continue; }
    const instant = "instant" in f.period;
    if (instant !== (concept.period_type === "instant")) errors.push(`${at}: ${f.concept} is ${concept.period_type === "instant" ? "an instant" : "a duration"} concept, so its period is ${concept.period_type === "instant" ? "an instant" : "a start and an end"}`);
    if (!("instant" in f.period) && f.period.end < f.period.start) errors.push(`${at}: its period ends (${f.period.end}) before it starts (${f.period.start})`);
    const wrongUnit = unitFits(concept.data_type, f.unit);
    if (wrongUnit) errors.push(`${at}: ${f.concept} is ${concept.data_type}, so its unit is ${wrongUnit}, not ${f.unit}`);
    const lookup = ext ? ext.anchor : f.concept;
    const allowed = shared.allowed.get(lookup);
    for (const [dimension, member] of Object.entries(f.dimensions ?? {})) {
      const dim = shared.dimensions.get(dimension);
      if (!dim) { errors.push(`${at}: dimension ${dimension} is not in ${DIMENSIONS}`); continue; }
      if (dim.context) { errors.push(`${at}: ${dimension} is a field of the fact (${dim.context}), never a dimension key`); continue; }
      if (allowed && !allowed.has(dimension)) errors.push(`${at}: ${lookup} is reported by ${[...allowed].filter((d) => !shared.dimensions.get(d)?.context).sort().join(", ") || "no dimension"} in its elements, not ${dimension}`);
      if (!members.has(`${dimension}/${member}`)) errors.push(`${at}: ${member} is not a member of ${dimension} in the business's extension taxonomy (finance/taxonomy.json)`);
    }
    for (const a of f.assumptions ?? []) if (!assumptions.has(a)) errors.push(`${at}: assumption ${a} is not in the file's assumptions`);
    if ((f.scenario === "forecast" || f.scenario === "projection") && !(f.assumptions ?? []).length) warnings.push(`${at}: a ${f.scenario} that names no assumption`);
    const key = [f.concept, periodKey(f.period), Object.entries(f.dimensions ?? {}).sort().map(([d, m]) => `${d}=${m}`).join(","), f.scenario, f.unit].join("|");
    const twin = seen.get(key);
    if (twin && twin.value !== f.value) errors.push(`${at} is the same fact as ${twin.id} (concept, period, members, scenario and unit) with a different value (${f.value}, not ${twin.value})`);
    else if (twin) warnings.push(`${at} repeats ${twin.id} with the same value`);
    else seen.set(key, f);
  }
  return { errors, warnings };
}

const schemaErrors = (schema: string, value: unknown, file: string): string[] => {
  const v = validateValue(schema, value);
  return v.status === 0 ? [] : (v.stdout + v.stderr).trim().split("\n").filter((l: string) => l && !/checked against/.test(l)).map((l: string) => `${file}: ${l}`);
};
const read = (file: string) => readJson(join(root, file)).pipe(Effect.mapError((e) => new CannotRun({ message: `${file}: ${describe(e)}`, cause: e })));

/** The catalogs, the element registries and the NAICS codes, with what is wrong with the catalogs themselves. */
export const sharedInputs = Effect.gen(function* () {
  const fs = yield* VentureFs;
  const concepts = (yield* read(CONCEPTS)) as ConceptCatalog, dimensions = (yield* read(DIMENSIONS)) as DimensionCatalog;
  const errors = [...schemaErrors("concept-catalog.schema.json", concepts, CONCEPTS), ...schemaErrors("dimension-catalog.schema.json", dimensions, DIMENSIONS)];
  if (!errors.length) errors.push(...catalogProblems(concepts, dimensions, yield* referenceIds));
  const registries: DocumentElements[] = [];
  for (const fn of (yield* fs.list(join(root, FUNCTIONS))).sort()) {
    const file = `${FUNCTIONS}/${fn}/elements.json`;
    if (yield* fs.exists(join(root, file))) registries.push((yield* read(file)) as DocumentElements);
  }
  const naics = (yield* read(NAICS)) as Naics;
  const shared: Shared = {
    concepts: new Map(concepts.concepts.map((c) => [c.qname, c as Concept])),
    dimensions: new Map(dimensions.dimensions.map((d) => [d.id, d])),
    allowed: allowedDimensions(registries),
    naics: new Set(naics.codes.map((c) => c.code)),
  };
  return { shared, errors, concepts, dimensions };
});

/** One venture's extension taxonomy and fact files, checked. */
export const ventureProblems = (dir: string, name: string, shared: Shared) => Effect.gen(function* () {
  const fs = yield* VentureFs;
  const errors: string[] = [], warnings: string[] = [];
  const taxFile = ventureFile(dir, "finance/taxonomy.json");
  let tax: ExtensionTaxonomy | null = null;
  if (yield* fs.exists(taxFile)) {
    const raw = yield* readJson(taxFile).pipe(Effect.mapError((e) => new CannotRun({ message: `${name}/finance/taxonomy.json: ${describe(e)}`, cause: e })));
    const bad = schemaErrors("extension-taxonomy.schema.json", raw, `${name}/finance/taxonomy.json`);
    if (bad.length) errors.push(...bad);
    else { tax = raw as ExtensionTaxonomy; errors.push(...taxonomyProblems(tax, shared, `${name}/finance/taxonomy.json`)); }
  }
  const factsDir = ventureFile(dir, "finance/facts");
  let facts = 0, sets = 0;
  if (yield* fs.isDirectory(factsDir)) for (const f of (yield* fs.list(factsDir)).filter((n) => n.endsWith(".json")).sort()) {
    const file = `${name}/finance/facts/${f}`;
    const raw = yield* readJson(join(factsDir, f)).pipe(Effect.mapError((e) => new CannotRun({ message: `${file}: ${describe(e)}`, cause: e })));
    const bad = schemaErrors("financial-facts.schema.json", raw, file);
    if (bad.length) { errors.push(...bad); continue; }
    const found = factProblems(raw as FinancialFacts, shared, tax, file);
    errors.push(...found.errors);
    warnings.push(...found.warnings);
    facts += (raw as FinancialFacts).facts.length;
    sets += 1;
  }
  return { errors, warnings, facts, sets, members: tax?.members.length ?? 0, extensions: tax?.elements.length ?? 0 };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const [dir] = args.filter((a) => !a.startsWith("--"));
  const json = args.includes("--json");
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    const { shared, errors: catalogErrors, concepts } = yield* sharedInputs;
    const errors = [...catalogErrors], warnings: string[] = [];
    const roots = dir ? yield* venturesIn(dir) : [];
    if (dir && !roots.length) return yield* new CannotRun({ message: `no venture.json in ${dir} or below it` });
    let facts = 0, sets = 0, members = 0, extensions = 0;
    for (const vdir of roots) {
      const r = yield* ventureProblems(vdir, vdir.slice(dir.length).replace(/^\/+/, "") || ".", shared);
      errors.push(...r.errors); warnings.push(...r.warnings);
      facts += r.facts; sets += r.sets; members += r.members; extensions += r.extensions;
    }
    const taxonomies = concepts.taxonomies.map((t) => `${t.prefix} ${t.version}`).join(", ");
    if (json) { console.log(JSON.stringify({ ok: errors.length === 0, errors, warnings, concepts: shared.concepts.size, dimensions: shared.dimensions.size, ventures: roots.length, sets, facts, members, extensions }, null, 2)); if (errors.length) process.exitCode = 1; return; }
    for (const w of warnings) console.warn(`warning: ${w}`);
    if (errors.length) { console.error(errors.map((e) => `FAIL  ${e}`).join("\n")); process.exitCode = 1; return; }
    console.log(`ok  ${shared.concepts.size} concepts (${taxonomies}) and ${shared.dimensions.size} dimensions hold together.`);
    if (dir) console.log(`ok  ${facts} facts in ${sets} ${sets === 1 ? "set" : "sets"}, ${members} members and ${extensions} extension ${extensions === 1 ? "element" : "elements"} in ${roots.length} ${roots.length === 1 ? "venture" : "ventures"}: every concept, period, unit, dimension and member resolves.`);
  });
  await runMain(program);
}
