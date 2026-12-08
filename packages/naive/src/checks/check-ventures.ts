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
// that goal), and a bug's capability names one of its capabilities (EE-228). A version scope (EE-264) names one of the
// venture's products, its version is a Semantic Versioning 2.0.0 string, everything it includes or excludes is a
// capability or a requirement of the venture, nothing is both included and excluded, one version of a product has at
// most one committed or shipped scope, a shipped scope ships only live capabilities, and a scope past proposed names
// the person who committed it. Party ids are unique within a venture, every party an account, customer, investor or
// supplier names is one of the venture's parties, a person's member_of names only organizations among them, and an artifact's readers name parties of the venture. A
// saved view views a record type whose records form a list collection, fits that type's columns (viewProblems), and a
// function's view names a function of departments.json. Layer locations exist, relative to the venture
// folder; several markets mark one primary. Warns on a business model outside the vocabulary (its extras and the
// St. Gallen pattern catalog's block ids). Warns when a formalized venture
// (a legal form, or other members) has no governance layer. Warns when a version scope names a vision record the
// venture does not hold, or a measure that record lacks.

import { isVentureDir, ventureFile } from "../core/venture-paths.ts";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { COMMITTED, isSemver, statusOf } from "../engine/version-scopes.ts";
import { knownRoutes, measuresOf, namingProblems } from "../engine/time-box-exit.ts";
import { readDataModel, readSchema, schemaNameOf } from "../records/index.ts";
import { routes } from "../records/routes/routes.ts";
import { listRouteOf, viewProblems } from "../records/views.ts";
import type { Account, Bug, DepartmentCatalog, Goal, Party, PatternCatalog, Product, ProductCapability, Requirement, SavedView, Supplier, TimeBox, Venture, VersionScope } from "../records/types/records.d.ts";

// The St. Gallen 55 are the block ids of the pattern catalog the vocabulary names (EE-268); the extras stay in the vocabulary.
const models = (() => {
  const b = JSON.parse(readFileSync(new URL("../records/vocab/business-models.json", import.meta.url), "utf8")) as { catalog: string, extras: { id: string }[] };
  const catalog = JSON.parse(readFileSync(new URL(`../../../../${b.catalog}`, import.meta.url), "utf8")) as PatternCatalog;
  return new Set([...catalog.blocks, ...b.extras].map((m) => m.id));
})();
const functionIds = new Set((JSON.parse(readFileSync(new URL("../functions/departments.json", import.meta.url), "utf8")) as DepartmentCatalog).departments.map((d) => d.id));

const dir = process.argv[2];
if (!dir) { console.error("usage: node packages/naive/src/checks/check-ventures.ts <dir>"); process.exit(2); }
const load = <T>(p: string): T => JSON.parse(readFileSync(p, "utf8")) as T;
// node_modules is skipped, as the other checks skip it: an installed framework carries example ventures.
const walk = (d: string): string[] => [...(isVentureDir(d) ? [d] : []), ...readdirSync(d, { withFileTypes: true })
  .flatMap((e) => e.name === "node_modules" || e.name.startsWith(".") || !e.isDirectory() ? [] : walk(join(d, e.name)))];
const jsonIn = (d: string) => existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(".json")).map((f) => join(d, f)) : [];
const accountsIn = (d: string) => existsSync(d) ? readdirSync(d).map((c) => join(d, c, "account.json")).filter(existsSync) : [];
// The relationship records that may name a party: accounts, customers, investors and suppliers, each with where it is.
const relationshipsIn = (root: string, id: string): { at: string, party?: string }[] => [
  ...accountsIn(ventureFile(root, "accounts")).map((f) => load<Account>(f)).map((a) => ({ at: `${id}/accounts/${a.id}`, party: a.party })),
  ...(["customers", "investors"] as const).flatMap((k) => jsonIn(ventureFile(root, k)).map((f) => load<{ id: string, party?: string }>(f)).map((r) => ({ at: `${id}/${k}/${r.id}`, party: r.party }))),
  ...jsonIn(ventureFile(root, "supply-chain/suppliers")).map((f) => load<Supplier>(f)).map((s) => ({ at: `${id}/supply-chain/suppliers/${s.id}`, party: s.party })),
];

// Keyed by id as read; a parent of null finds nothing, as with any unknown id.
type Loaded = { products: Product[], accounts: Account[], parties: Party[], views: SavedView[], related: { at: string, party?: string }[], capabilities: ProductCapability[], goals: Goal[], requirements: Requirement[], bugs: Bug[], versions: VersionScope[], timeBoxes: TimeBox[], root: string };
const ventures = new Map<string | null, Venture & Loaded>();
const errors: string[] = [], warnings: string[] = [];
for (const root of walk(dir)) {
  const f = ventureFile(root, "venture.json");
  const v = load<Venture>(f);
  if (ventures.has(v.id)) errors.push(`${f}: duplicate venture id ${v.id}`);
  for (const [k, l] of Object.entries(v.layers ?? {})) if (l && !existsSync(ventureFile(root, l.location))) errors.push(`${v.id}: ${k} layer location ${l.location} not found (relative to the venture folder)`);
  const productFiles = [...jsonIn(ventureFile(root, "product")), ...jsonIn(ventureFile(root, "products"))];
  ventures.set(v.id, { ...v, products: productFiles.map((p) => load<Product>(p)), accounts: accountsIn(ventureFile(root, "accounts")).map((a) => load<Account>(a)),
    capabilities: jsonIn(ventureFile(root, "product/capabilities")).map((c) => load<ProductCapability>(c)),
    goals: jsonIn(ventureFile(root, "foundation/goals")).map((g) => load<Goal>(g)), requirements: jsonIn(ventureFile(root, "foundation/requirements")).map((r) => load<Requirement>(r)),
    bugs: jsonIn(ventureFile(root, "product/bugs")).map((b) => load<Bug>(b)),
    timeBoxes: jsonIn(ventureFile(root, "operations/time-boxes")).map((t) => load<TimeBox>(t)),
    versions: jsonIn(ventureFile(root, "product/versions")).map((s) => load<VersionScope>(s)),
    parties: jsonIn(ventureFile(root, "parties")).map((p) => load<Party>(p)), views: jsonIn(ventureFile(root, "views")).map((s) => load<SavedView>(s)), related: relationshipsIn(root, v.id), root });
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
  // Version scopes (EE-264): what one version ships. A cut whose lines name nothing real, or two cuts of one version
  // that a person stands behind, would make the version promise nothing, so each is an error here.
  const committedAt = new Map<string, string>();
  for (const s of v.versions) {
    const at = `${v.id}/product/versions/${s.id}`;
    const status = statusOf(s);
    if (!isSemver(s.version)) errors.push(`${at}: version ${s.version} is not a Semantic Versioning 2.0.0 version: major.minor.patch, with an optional prerelease and build`);
    if (!ids.has(s.product)) errors.push(`${at}: product ${s.product} is not one of the venture's products`);
    const named = (line: { kind: string, id: string }, where: string): boolean => {
      const held = line.kind === "capability" ? caps.has(line.id) : requirements.has(line.id);
      if (!held) errors.push(`${at}: ${where} ${line.kind} ${line.id}, which is ${line.kind === "capability" ? "no capability of this venture" : "not in foundation/requirements"}`);
      return held;
    };
    for (const line of s.includes) named(line, "ships");
    for (const line of s.excludes ?? []) {
      named(line, "leaves out");
      if (s.includes.some((i) => i.kind === line.kind && i.id === line.id)) errors.push(`${at}: ${line.kind} ${line.id} is both shipped and left out; a cut says one or the other`);
    }
    if (status === "shipped") for (const line of s.includes.filter((i) => i.kind === "capability")) {
      const c = caps.get(line.id);
      if (c && c.status !== "live") errors.push(`${at}: shipped, but the capability it ships, ${line.id}, is ${c.status}; a shipped version's capabilities are live`);
    }
    if (COMMITTED.includes(status)) {
      const key = `${s.product} ${s.version}`, other = committedAt.get(key);
      if (other) errors.push(`${at}: ${s.product} ${s.version} is already committed by ${other}; one version of a product has one cut a person stands behind`);
      else committedAt.set(key, s.id);
    }
    if (status !== "proposed" && !s.committed_by) errors.push(`${at}: ${status} but names nobody who committed it (committed_by): only a person commits what a version ships`);
    if (s.superseded_by !== undefined && !v.versions.some((o) => o.id === s.superseded_by)) errors.push(`${at}: superseded_by names ${s.superseded_by}, which is no version scope of this venture`);
    // The vision is a trace, not a gate: a venture that has written no telos yet still cuts versions.
    if (s.vision.record !== undefined) {
      const file = ventureFile(v.root, `${s.vision.record}.json`);
      if (!existsSync(file)) warnings.push(`${at}: cuts from ${s.vision.record}, which this venture does not hold`);
      else {
        const measures = (load<{ measures?: { id?: string }[] }>(file).measures ?? []).map((m) => m.id);
        for (const m of s.vision.serves ?? []) if (!measures.includes(m)) warnings.push(`${at}: serves ${m}, which is no measure of ${s.vision.record}`);
      }
    }
  }
  for (const c of v.accounts) for (const t of c.products ?? []) if (!ids.has(t)) errors.push(`${v.id}/accounts/${c.id}: buys or uses unknown product ${t}`);
  // Parties: the master record each function's relationship record points to. A person belongs to organizations only.
  const parties = new Map<string, Party>();
  for (const p of v.parties) {
    if (parties.has(p.id)) errors.push(`${v.id}/parties/${p.id}: duplicate party id`);
    parties.set(p.id, p);
  }
  for (const p of v.parties) for (const o of p.member_of ?? []) {
    const org = parties.get(o);
    if (!org) errors.push(`${v.id}/parties/${p.id}: member of ${o}, which is no party of this venture`);
    else if (org.kind !== "organization") errors.push(`${v.id}/parties/${p.id}: member of ${o}, which is a ${org.kind}; a person is a member of organizations only`);
  }
  for (const r of v.related) if (r.party !== undefined && !parties.has(r.party)) errors.push(`${r.at}: party ${r.party} is no party of this venture`);
  for (const f of jsonIn(ventureFile(v.root, "artifacts"))) {
    const a = load<{ id?: string; readers?: unknown }>(f);
    if (!Array.isArray(a.readers)) continue;
    for (const reader of a.readers) {
      if (typeof reader !== "string") continue;
      const id = /^parties\/([a-z0-9][a-z0-9-]*)\.json$/.exec(reader)?.[1];
      if (!id || !parties.has(id)) errors.push(`${v.id}/artifacts/${a.id ?? "artifact"}: readers ${reader} names ${id ?? reader}, which is no party of this venture`);
    }
  }
  // Saved views: a definition over one record type's columns, never code.
  for (const s of v.views) {
    const at = `${v.id}/views/${s.id}`;
    if (s.function !== undefined && !functionIds.has(s.function)) errors.push(`${at}: function ${s.function} is not an id in packages/naive/src/functions/departments.json`);
    const type = readDataModel().records.find((r) => r.id === s.record);
    if (!type?.schema || !listRouteOf(s.record, routes())) { errors.push(`${at}: record ${s.record} is no record type whose records form a list collection`); continue; }
    for (const p of viewProblems(s, readSchema(schemaNameOf(type.schema)) as Parameters<typeof viewProblems>[1])) errors.push(`${at}: ${p.at}: ${p.message}`);
  }
  const formal = (v.form?.legal_form && v.form.legal_form !== "none") || (v.members?.length ?? 0) > 0;
  if (formal && !v.layers.governance) warnings.push(`${v.id}: formalized (legal form or members) but has no governance layer`);
}

for (const w of warnings) console.warn(`warning: ${w}`);
if (errors.length) { console.error(errors.join("\n")); process.exit(1); }
const count = (k: "products" | "accounts") => [...ventures.values()].reduce((n, v) => n + v[k].length, 0);
console.log(`${ventures.size} ventures, ${count("products")} products, ${count("accounts")} accounts: all cross-venture rules hold.`);
