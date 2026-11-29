// Checks the rules across a workspace's ventures that one venture.json alone cannot
// (EE-011, EE-012). Validate each file against its schema first; this checks how they fit.
//
//   node packages/naive/src/checks/check-ventures.ts <dir>
//
// Rules: venture ids are unique; every parent exists; no venture is its own ancestor;
// links point at known ventures; within a venture, product ids are unique, flows_to and
// an account's products and a product's part_of name that venture's own products, and a
// product's scope names its layer or tier. A time box's exit criteria (EE-264) have one id each and name only a
// record route the router serves and a measure of one of the venture's goals. A product capability (EE-224) names one of the venture's products, sits
// under a category of the same product, its categories form no loop, and nothing under a retired category is live or
// building. A capability's goals and requirements name records of the venture (a goal/measure names a measure of
// that goal), and a bug's capability names one of its capabilities (EE-228). Layer locations exist, relative to the venture
// folder; several markets mark one primary. Warns on a business model outside the vocabulary (its extras and the
// St. Gallen pattern catalog's block ids). Warns when a formalized venture
// (a legal form, or other members) has no governance layer.

import { ventureFile } from "../core/venture-paths.ts";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { knownRoutes, measuresOf, namingProblems } from "../engine/time-box-exit.ts";
import type { Account, Bug, Goal, PatternCatalog, Product, ProductCapability, Requirement, TimeBox, Venture } from "../records/types/records.d.ts";

// The St. Gallen 55 are the block ids of the pattern catalog the vocabulary names (EE-268); the extras stay in the vocabulary.
const models = (() => {
  const b = JSON.parse(readFileSync(new URL("../records/vocab/business-models.json", import.meta.url), "utf8")) as { catalog: string, extras: { id: string }[] };
  const catalog = JSON.parse(readFileSync(new URL(`../../../../${b.catalog}`, import.meta.url), "utf8")) as PatternCatalog;
  return new Set([...catalog.blocks, ...b.extras].map((m) => m.id));
})();

const dir = process.argv[2];
if (!dir) { console.error("usage: node packages/naive/src/checks/check-ventures.ts <dir>"); process.exit(2); }
const load = <T>(p: string): T => JSON.parse(readFileSync(p, "utf8")) as T;
// node_modules is skipped, as the other checks skip it: an installed framework carries example ventures.
const walk = (d: string): string[] => readdirSync(d, { withFileTypes: true }).flatMap((e) => e.name === "node_modules" || e.name.startsWith(".") ? []
  : e.isDirectory() ? walk(join(d, e.name)) : e.name === "venture.json" ? [join(d, e.name)] : []);
const jsonIn = (d: string) => existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => join(d, f)) : [];
const accountsIn = (d: string) => existsSync(d) ? readdirSync(d).map((c) => join(d, c, "account.json")).filter(existsSync) : [];

// Keyed by id as read; a parent of null finds nothing, as with any unknown id.
type Loaded = { products: Product[], accounts: Account[], capabilities: ProductCapability[], goals: Goal[], requirements: Requirement[], bugs: Bug[], timeBoxes: TimeBox[] };
const ventures = new Map<string | null, Venture & Loaded>();
const errors: string[] = [], warnings: string[] = [];
for (const f of walk(dir)) {
  const v = load<Venture>(f);
  if (ventures.has(v.id)) errors.push(`${f}: duplicate venture id ${v.id}`);
  const root = dirname(f);
  for (const [k, l] of Object.entries(v.layers ?? {})) if (l && !existsSync(ventureFile(root, l.location))) errors.push(`${v.id}: ${k} layer location ${l.location} not found (relative to the venture folder)`);
  const productFiles = [...jsonIn(ventureFile(root, "product")), ...jsonIn(ventureFile(root, "products"))];
  ventures.set(v.id, { ...v, products: productFiles.map((p) => load<Product>(p)), accounts: accountsIn(ventureFile(root, "accounts")).map((a) => load<Account>(a)),
    capabilities: jsonIn(ventureFile(root, "product/capabilities")).map((c) => load<ProductCapability>(c)),
    goals: jsonIn(ventureFile(root, "foundation/goals")).map((g) => load<Goal>(g)), requirements: jsonIn(ventureFile(root, "foundation/requirements")).map((r) => load<Requirement>(r)),
    bugs: jsonIn(ventureFile(root, "product/bugs")).map((b) => load<Bug>(b)),
    timeBoxes: jsonIn(ventureFile(root, "operations/time-boxes")).map((t) => load<TimeBox>(t)) });
}
if (!ventures.size) { console.error(`no venture.json found under ${dir}`); process.exit(1); }

for (const v of ventures.values()) {
  if (v.parent !== null) {
    if (!ventures.has(v.parent)) errors.push(`${v.id}: parent ${v.parent} not found`);
    const seen = new Set([v.id]);
    for (let p = ventures.get(v.parent); p; p = ventures.get(p.parent)) {
      if (seen.has(p.id)) { errors.push(`${v.id}: its parents form a loop`); break; }
      seen.add(p.id);
    }
  }
  for (const l of v.links ?? []) if (!ventures.has(l.to)) errors.push(`${v.id}: link to unknown venture ${l.to}`);
  const ids = new Set<string>();
  for (const p of v.products) {
    if (ids.has(p.id)) errors.push(`${v.id}: duplicate product id ${p.id}`);
    ids.add(p.id);
  }
  for (const p of v.products) for (const t of p.flows_to ?? []) if (!ids.has(t)) errors.push(`${v.id}/${p.id}: flows_to unknown product ${t}`);
  for (const p of v.products) for (const m of p.business_model ?? []) if (!models.has(m)) warnings.push(`${v.id}/${p.id}: business model ${m} is not in packages/naive/src/records/vocab/business-models.json`);
  for (const p of v.products) if (Array.isArray(p.market) && p.market.filter((m) => m.primary).length !== 1) errors.push(`${v.id}/${p.id}: several markets need exactly one primary`);
  for (const p of v.products) for (const k of p.part_of ?? []) if (!ids.has(k)) errors.push(`${v.id}/${p.id}: part_of unknown product ${k}`);
  for (const p of v.products) {
    const sc = p.scope;
    if (sc?.level === "layer" && !sc.layer) errors.push(`${v.id}/${p.id}: a layer-scoped product names its layer`);
    if (sc?.level === "tier" && (!sc.tier || (sc.layer && sc.layer !== "operations"))) errors.push(`${v.id}/${p.id}: a tier-scoped product names its tier, which sits in the operations layer`);
  }
  const repos = new Set<string>(); // a venture may use its own repos or a parent's (EE-020)
  for (let a: typeof v | undefined = v; a; a = ventures.get(a.parent)) for (const r of a.repos ?? []) repos.add(r.id);
  for (const r of v.repos ?? []) for (const t of r.products ?? []) if (!ids.has(t)) errors.push(`${v.id}/repos/${r.id}: holds unknown product ${t}`);
  for (const p of v.products) {
    if (p.software && !repos.size) errors.push(`${v.id}/${p.id}: builds software, so the venture (or a parent) needs a repository in repos`);
    if (p.repo && !repos.has(p.repo)) errors.push(`${v.id}/${p.id}: repo ${p.repo} is not in the venture's repos`);
  }
  const caps = new Map(v.capabilities.map((c) => [c.id, c]));
  for (const c of v.capabilities) {
    const at = `${v.id}/product/capabilities/${c.id}`;
    if (!ids.has(c.product)) errors.push(`${at}: product ${c.product} is not one of the venture's products`);
    if (c.parent === null) continue;
    const up = caps.get(c.parent);
    if (!up) { errors.push(`${at}: parent ${c.parent} is no capability of this venture`); continue; }
    if (up.kind !== "category") errors.push(`${at}: parent ${c.parent} is a capability, and only a category holds others`);
    if (up.product !== c.product) errors.push(`${at}: parent ${c.parent} belongs to ${up.product}, not ${c.product}`);
    const seen = new Set([c.id]);
    for (let a: ProductCapability | undefined = up; a; a = a.parent === null ? undefined : caps.get(a.parent)) {
      if (seen.has(a.id)) { errors.push(`${at}: its categories form a loop`); break; }
      seen.add(a.id);
      if (a.status === "retired" && c.status !== "retired") { errors.push(`${at}: ${c.status} under the retired category ${a.id}`); break; }
    }
  }
  const goals = new Map(v.goals.map((g) => [g.id, g]));
  const requirements = new Set(v.requirements.map((r) => r.id));
  for (const c of v.capabilities) {
    const at = `${v.id}/product/capabilities/${c.id}`;
    for (const ref of c.goals ?? []) {
      const [goal, measure] = ref.split("/");
      const g = goals.get(goal);
      if (!g) errors.push(`${at}: serves goal ${goal}, which is not in foundation/goals`);
      else if (measure && !(g.measures ?? []).some((m) => m.id === measure)) errors.push(`${at}: serves ${ref}, but goal ${goal} has no measure ${measure}`);
    }
    for (const r of c.requirements ?? []) if (!requirements.has(r)) errors.push(`${at}: meets requirement ${r}, which is not in foundation/requirements`);
  }
  // A time box's exit criteria (EE-264) name only what this install and this venture have, and no two share an id.
  // The verdict is the evaluator's (packages/naive/src/engine/time-box-exit.ts), which fails closed on a name it
  // cannot resolve, so a criterion left unresolved here would hold its time box open for good: that is the error.
  const measures = measuresOf(v.goals);
  for (const t of v.timeBoxes) {
    const at = `${v.id}/operations/time-boxes/${t.id}`;
    const seen = new Set<string>();
    for (const c of t.exit_criteria ?? []) {
      if (seen.has(c.id)) errors.push(`${at}: two exit criteria are named ${c.id}`);
      seen.add(c.id);
    }
    for (const p of namingProblems(t, { known: knownRoutes([t]), live: new Set(), measures })) errors.push(`${at}: exit criterion ${p.id}: ${p.why}`);
  }
  for (const b of v.bugs) if (b.capability !== undefined && !caps.has(b.capability)) errors.push(`${v.id}/product/bugs/${b.id}: capability ${b.capability} is no capability of this venture`);
  for (const c of v.accounts) for (const t of c.products ?? []) if (!ids.has(t)) errors.push(`${v.id}/accounts/${c.id}: buys or uses unknown product ${t}`);
  const formal = (v.form?.legal_form && v.form.legal_form !== "none") || (v.members?.length ?? 0) > 0;
  if (formal && !v.layers.governance) warnings.push(`${v.id}: formalized (legal form or members) but has no governance layer`);
}

for (const w of warnings) console.warn(`warning: ${w}`);
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
const count = (k: "products" | "accounts") => [...ventures.values()].reduce((n, v) => n + v[k].length, 0);
console.log(`${ventures.size} ventures, ${count("products")} products, ${count("accounts")} accounts: all cross-venture rules hold.`);
