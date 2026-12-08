// Creates an empty venture: its folder, one folder per starting layer, products/,
// accounts/, the three pillars as stubs pointing to their guides (EE-010), a venture profile and a venture.json to fill in
// (EE-011). Starting layers come from scaffold/defaults.json, by phase (EE-012).
//
//   node packages/naive/src/engine/init-venture.ts <dir> <id> [--phase discovery] [--parent <id>] [--legal-form llc] [--layers purpose,governance]
//                                [--type <venture type>] [--layout flat|structured|src|hidden] [--mode observed|run] [--observed] [--hold]
//
// --mode (EE-193) writes venture.json mode. observed means an outside-in model of a company. run means a person
// is running it. --observed is the same as --mode observed. With neither, the field stays absent, and absence is
// not read as run. This is not the loop mode and not people.json mode (solo or team).
//
// --type (packages/naive/src/engine/venture-types.json, EE-082) decides the package folders, the functions venture.json
// imports and the first decisions: a software startup answers the product questions, a VC fund its
// thesis and terms. Without it, every package folder is made, the product questions are asked, and venture.json lists
// two departments, strategy and products (EE-270); need-now suggests the others and the maker adds them.
//
// --layers turns on only the layers named, for a builder adopting part of the system (EE-030);
// without it the phase's defaults apply.
//
// Creates new ventures only, like create-next-app: it refuses a directory that exists and is not empty,
// so it can never overwrite a founder's files. An existing project comes in through naive port (EE-076).

import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { CODE_OVER_DOCS } from "../core/code-over-docs.ts";
import { BUSINESS, HIDDEN, KBASE, storeIgnore, ventureFile } from "../core/venture-paths.ts";
import { primaryAnatomy } from "./generators/anatomy-cells.ts";
import { writeRecord, programWriter } from "../store/record-write.ts";
import { checkFolder, claimFolder, release, undo } from "./start-claim.ts";
import { runSync } from "../core/effect/run.ts";
import type { Venture, VentureLayer, VentureTypes } from "../records/types/records.d.ts";

// scaffold/defaults.json has no schema (record type scaffold): its shape is the one this script reads.
type Defaults = { layers: Record<string, string[] | undefined>; formalized: string[]; departments: string[]; pillars: { guides: string; stubs: Record<string, string> }; readme: Record<string, string> };
// The venture.json being drafted, before the schema checks it: phase and legal form are the command line's strings until
// then, a layer is keyed by its name, and a function's owner is null until create-venture or the founder names one.
type Draft = Pick<Venture, "id" | "name" | "parent"> & Partial<Pick<Venture, "type" | "core" | "owner" | "status" | "profile" | "layout" | "scope" | "mode">> & {
  phase: string; form?: { legal_form?: string; funding?: string }; layers?: Record<string, VentureLayer>; functions?: Record<string, { owner: string | null }>;
  mode?: "observed" | "run";
};

const here = dirname(fileURLToPath(import.meta.url));
const repo = join(here, "../../../..");
const { layers, formalized, departments, pillars, readme }: Defaults = JSON.parse(readFileSync(join(here, "scaffold/defaults.json"), "utf8"));
const args = process.argv.slice(2);
const flag = (name: string): string | null => { const i = args.indexOf(`--${name}`); return i < 0 ? null : args.splice(i, 2)[1]; };
const boolFlag = (name: string): boolean => { const i = args.indexOf(`--${name}`); if (i < 0) return false; args.splice(i, 1); return true; };
const phase = flag("phase") ?? "discovery", parent = flag("parent"), legalForm = flag("legal-form"), only = flag("layers"), typeId = flag("type");
const modeName = flag("mode");
if (modeName && modeName !== "observed" && modeName !== "run") { console.error(`unknown mode ${modeName}: observed or run`); process.exit(2); }
const observed = boolFlag("observed") || modeName === "observed";
const ventureMode: "observed" | "run" | null = observed ? "observed" : modeName === "run" ? "run" : null;
// --layout structured (EE-086): knowledge/, meta/ and an org chart in venture.json. --layout src (EE-118
// step 8): the template's src/<function>/ and public/, with each package folder under its function.
// --layout hidden (the business folder, docs/design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md section 4):
// the whole store under .naive/, with AGENTS.md the only file a person sees. Without any of them, the flat layout.
const layout = flag("layout") ?? "flat";
if (!["flat", "structured", "src", "hidden"].includes(layout)) { console.error(`unknown layout ${layout}: flat, structured, src or hidden`); process.exit(2); }
// --hold leaves the claim taken when the run finishes, for create-venture, which writes more into the folder and then
// releases the claim or undoes the start itself (start-claim.ts), so one claim spans the whole run.
const hold = boolFlag("hold");
const unknownFlag = args.find((a) => a.startsWith("--"));
if (unknownFlag) { console.error(`unknown flag ${unknownFlag}`); process.exit(2); }
const structured = layout === "structured";
const ventureTypes: VentureTypes = JSON.parse(readFileSync(join(here, "venture-types.json"), "utf8"));
const vtype = typeId ? ventureTypes.types.find((t) => t.id === typeId) : null;
if (typeId && !vtype) { console.error(`unknown venture type ${typeId}: see node packages/naive/src/engine/venture-type.ts list`); process.exit(2); }
const [dir, id] = args;
if (!dir || !id) { console.error("usage: node packages/naive/src/engine/init-venture.ts <dir> <id> [--phase discovery] [--parent <id>] [--legal-form llc] [--layout flat|structured|src|hidden] [--mode observed|run] [--observed]"); process.exit(2); }
if (!layers[phase]) { console.error(`unknown phase ${phase}: one of ${Object.keys(layers).join(", ")}`); process.exit(2); }
// The check (docs/design/models/start/Start.tla): what the folder shows now, asked of the start kind (kinds/start.ts).
// A folder another run holds, or one that holds anything, is refused before anything is written. A folder whose lock
// names a run that is gone, and that holds nothing else, goes on to the claim, which takes it over.
const refuse = (why: string | null): never => { console.error(`${dir} ${why}`); process.exit(1); };
const checked = runSync(checkFolder(dir));
if (checked.refused) refuse(checked.refused);

const ALL = ["purpose", "knowledge", "operations", "evidence", "governance", "interface"];
const on = only !== null ? only.split(",").filter(Boolean) : [...new Set([...(layers[phase] ?? []), ...(vtype?.layers ?? []), ...(legalForm && legalForm !== "none" ? formalized : [])])];
const unknown = on.filter((l) => !ALL.includes(l));
if (unknown.length) { console.error(`unknown layers: ${unknown.join(", ")}; one of ${ALL.join(", ")}`); process.exit(2); }
// The claim: the lock, then the folder read again, then the kind's guard. A refused run removes nothing. The lock names
// the run that holds the claim to the end: this process, or with --hold the parent (create-venture) it hands it to.
const claimed = runSync(claimFolder(dir, checked.from, hold ? process.ppid : process.pid));
if (!claimed.claim) refuse(claimed.why);
const claim = claimed.claim;
// Any exit before the run finishes (process.exit with a nonzero code, or a thrown error) is the claimant's fail, and
// undo removes what this run made. Only the claim's owner registers it.
let holding = true;
process.on("exit", (code) => { if (holding && code !== 0 && claim) runSync(undo(claim)); });
// Whoever runs init: the acting agent when the environment names one, else a person. Every record it creates is logged.
// init copies templates: its lines are a program's, so no stub reads as a record a person confirmed.
const agent = programWriter("naive-init");
// scope: the venture is the project scope level (EE-264, packages/naive/src/core/scope.ts). It takes the
// workspace's settings and may tighten them, and a working copy or a session of it is local.
const venture: Draft = { id, name: id, scope: "project", ...(vtype ? { type: vtype.id } : {}), parent: parent ?? null, phase, ...(ventureMode ? { mode: ventureMode } : {}) };
if (legalForm || vtype?.funding) venture.form = { ...(legalForm ? { legal_form: legalForm } : {}), ...(vtype?.funding ? { funding: vtype.funding } : {}) };
if (phase !== "discovery") venture.core = { promise: "", promised_to: "", must_not: "", competence: "" };
const ventureLayers: Record<string, VentureLayer> = {};
const departmentIds = (): string[] => (JSON.parse(readFileSync(join(here, "../functions/departments.json"), "utf8")) as { departments: { id: string }[] }).departments.map((d) => d.id);
Object.assign(venture, { owner: observed ? null : "self", status: "active", profile: structured ? "README.md" : "profile.md", layers: ventureLayers });
// An observed venture names no owner and lists every current function with a null owner. The package
// folders are not function ids.
if (observed) venture.functions = Object.fromEntries(departmentIds().map((id) => [id, { owner: null }]));
// The package folders (EE-070); a typed venture gets its type's packages.
const packageDirs = vtype ? vtype.packages : ["foundation", "validation", "product", "marketing", "finance", "people", "customers", "investors", "money"];
if (structured) {
  // venture.json first, so every path below resolves into k-base/ and meta/. The org chart starts flat:
  // one function per package, owned by no one until create-venture or the founder names the owner.
  venture.layout = "structured";
  if (!observed) venture.functions = Object.fromEntries(packageDirs.map((p) => [p, { owner: null }]));
  for (const layer of ALL) ventureLayers[layer] = on.includes(layer) ? { location: `${KBASE}/` } : false;
  // Written directly, not through writeRecord: the org chart's owners are null until create-venture or the founder
  // names them, and venture.schema.json refuses a null owner, so the shared writer would refuse this draft.
  writeFileSync(join(dir, "venture.json"), JSON.stringify(venture, null, 2) + "\n");
  for (const sub of [KBASE, "meta"]) mkdirSync(join(dir, sub), { recursive: true });
}
if (layout === "hidden") {
  // The venture record first, where the hidden layout keeps it, so every path below resolves under .naive/.
  // Written directly, not through writeRecord, for the reason the src layout writes it directly: this draft has no
  // layers yet, which venture.schema.json refuses. The whole record is written and logged below.
  venture.layout = "hidden";
  mkdirSync(join(dir, HIDDEN), { recursive: true });
  // The store's own .gitignore (C-17) is written beside business.json because on this layout the store is the
  // business: it leaves every place a record moves to in git and keeps the cache, the blob store and the rest of
  // the internals out. Nothing else writes it until the first release (router/orchestration/releases.ts), and by
  // then the first commit has happened. Every other layout keeps the lazy write it always had.
  const firstFiles: [string, string][] = [
    [BUSINESS, JSON.stringify(venture, null, 2) + "\n"],
    [join(HIDDEN, ".gitignore"), storeIgnore("hidden")],
  ];
  for (const [path, body] of firstFiles) writeFileSync(join(dir, path), body);
}
if (layout === "src") {
  // venture.json first, so every package path below resolves into src/<function>/, then the template's
  // src/ and public/ (packages/naive/template/), one folder per function and the static files.
  venture.layout = "src";
  // Written directly, not through writeRecord: this draft has no layers yet, which venture.schema.json refuses. It is
  // here only so the paths below resolve; the whole record is written and logged below.
  writeFileSync(join(dir, "venture.json"), JSON.stringify(venture, null, 2) + "\n");
  for (const sub of ["src", "public"]) cpSync(join(repo, "packages/naive/template", sub), join(dir, sub), { recursive: true });
}
for (const layer of structured ? [] : ALL) {
  if (!on.includes(layer)) { if (only !== null || !["governance", "interface"].includes(layer)) ventureLayers[layer] = false; continue; }
  mkdirSync(ventureFile(dir, layer), { recursive: true });
  writeFileSync(join(ventureFile(dir, layer), "README.md"), `# ${layer}\n\n${readme[layer]}\n`);
  ventureLayers[layer] = { location: `${layer}/` };
}
if (!structured) for (const sub of ["products", "accounts"]) { mkdirSync(ventureFile(dir, sub), { recursive: true }); writeFileSync(join(ventureFile(dir, sub), ".gitkeep"), ""); }
// The package folder layout (EE-070). Old layer folders above stay for one release.
// A typed venture gets its type's packages; the rest stay out until need-now suggests them.
for (const sub of ["raw/dump", "raw/sources", "ideas", ...packageDirs, "decisions", "evidence", ...(structured ? [] : ["public"]), "_private", "_drafts", ".release"]) {
  mkdirSync(ventureFile(dir, sub), { recursive: true });
}
// Every package folder explains itself (EE-086): a README.md from its package, for people. GitHub and
// editors show it when the folder is opened; an AGENTS.md beside it is the founder's, for agents.
if (structured) for (const pkg of packageDirs) {
  const f = join(repo, "packages/naive/library", "packages", pkg, "package.json");
  if (!existsSync(f)) continue;
  const p = JSON.parse(readFileSync(f, "utf8"));
  const lines = [`# ${p.title ?? pkg}`, "", p.purpose ?? "", ...(p.required?.length ? ["", `What goes in it first: ${p.required.join(", ")}.`] : []), ...(p.optional?.length ? [`Also: ${p.optional.join(", ")}.`] : []),
    ...(p.gates?.length ? ["", `It is ready when ${p.gates.join("; ")}.`] : []), "", `Owner: whoever owns the ${pkg} function in venture.json.`, ""];
  writeFileSync(join(ventureFile(dir, pkg), "README.md"), lines.join("\n"));
}
if (!structured) mkdirSync(join(ventureFile(dir, "pillars")), { recursive: true });
for (const [name, what] of Object.entries(structured ? {} : pillars.stubs)) {
  const guide = relative(join(ventureFile(dir, "pillars")), join(repo, pillars.guides, `${name}.md`));
  writeRecord(dir, `pillars/${name}.md`, `# ${name[0].toUpperCase() + name.slice(1)} pillar\n\n${what}\n\nGuide: [${name} pillar](${guide})\n`, { agent, note: `the ${name} pillar stub` });
}
writeRecord(dir, "profile.md", `# ${id}\n\nWhat this venture is, in a few sentences. Its machine fields are in venture.json (EE-011).\n\n## Changelog\n`, { agent, note: `the profile of venture ${id}` });
if (!structured) writeRecord(dir, "venture.json", venture, { agent, note: `created venture ${id}` });
// The venture's root layout (EE-072, I-4): every route's layout chain starts here. Lines shaped
// "key: value" are instructions the router hands an agent with the layout. On the hidden layout the rules
// installer writes it instead, with the rules of the business folder a person sees, and owns it from then on
// (packages/naive/src/interfaces/rules.ts, run at the end of this script).
if (layout !== "hidden") writeFileSync(join(dir, "AGENTS.md"), `# AGENTS.md: ${id}

The map of this venture for agents. Read it, then a route's layout, before writing anything here.

## How to work here

- ${CODE_OVER_DOCS}
- List the routes with \`mentura routes\`. Read a route's \`layout\` and \`template\` before you write to it.
- Write through the router (the CLI or the MCP server), not by editing files. Every write is checked against its schema and recorded in provenance.jsonl.
- A write that fails closed comes back as a draft in \`_drafts/\`. A person accepts it with \`mentura accept\`.
- Never read or send anything under \`_private/\` to a model.
- A deeper AGENTS.md (for example \`marketing/AGENTS.md\`) adds to this one for the routes under it; the nearer one wins.

## Instructions

phase: ${venture.phase}
voice: plain words, in the founder's own terms
private: _private/
`);
// The product foundation (EE-059): Naive's own questions about products, asked first and failing
// closed. Does a product exist already, what is the core product, which product is the flagship.
// Each waits on the one before it; agents may not write product cards until the first is answered.
const framework = { drafted_by: { kind: "framework", id: "naive" } };
const productFoundation = [
  { id: "product-exists", question: "Does a product already exist (in use, for sale, a prototype or a pilot), or is the venture still an idea?", decides: { record: "product", path: "product/" }, statement: "products",
    options: ["Yes: one or more products exist", "Partly: a prototype or pilot exists", "No: it is still an idea"],
    unlocks: [{ activity: "Write product cards for what exists or is planned", routes: ["product/*"] }] },
  { id: "core-product", parent: "product-exists", question: "What is the core product: what anyone can claim from this venture, who it is promised to, what it must never deliver, and the competence that makes it deliverable?", decides: { record: "venture", path: "venture.json" },
    unlocks: [{ activity: "Judge the products against the core (Product Anatomy)", routes: ["product/anatomy/*", "product/anatomy-answers"] }] },
  { id: "flagship", parent: "core-product", question: "Which product is the flagship now: the one that best delivers the core promise?", decides: { record: "product", path: "product/" },
    unlocks: [{ activity: "Plan how to validate the flagship" }] },
];
// The team question (EE-060): asked in Discovery, failing open, so validation never waits on it. A
// founding team, or a founder looking for one, gets the founder-agreement kit beside validation.
mkdirSync(join(ventureFile(dir, "decisions")), { recursive: true });
const founding = observed
  ? { question: "Who is founding this venture: one person, cofounders, or a founder looking for cofounders?", options: ["Solo: one person is founding it alone", "Cofounders: the founders are founding it together", "Looking: a founder wants cofounders"] }
  : { question: "Who is founding this venture: you alone, you with cofounders, or you looking for cofounders?", options: ["Solo: I am founding it alone", "Cofounders: we are founding it together", "Looking: I want cofounders"] };
const maker = observed ? { decision_maker: null } : {};
writeRecord(dir, "decisions/venture.team.decision.json", { id: "founding-team", ...founding,
  decides: { record: "founder-agreement", path: "governance/founder-agreement.json" }, layer: "governance", boundary: "fail-open", needed_in: phase, status: "open",
  unlocks: [{ activity: "Draft the founder agreement with the founding-agreement kit", routes: ["governance/founder-agreement"] }], ...maker, provenance: framework }, { agent, note: "the founding-team question, open" });
// A fund's foundation (EE-082): the thesis first, then the terms it raises under, then the first close.
const fundFoundation = [
  { id: "fund-thesis", question: "What does the fund invest in, and why does it win: rounds, sectors, geographies, check size and its edge?", decides: { record: "fund-thesis", path: "fund/thesis.json" },
    unlocks: [{ activity: "Screen deals against the thesis", routes: ["deals/*"] }] },
  { id: "fund-terms", parent: "fund-thesis", question: "What are the fund's terms: target size, vintage, structure, management fee, carry and term?", decides: { record: "fund-terms", path: "fund/terms.json" },
    unlocks: [{ activity: "Raise from limited partners", routes: ["investors/*"] }] },
  { id: "first-close", parent: "fund-terms", question: "When is the first close, and how much must be committed to hold it?", decides: { record: "fund-terms", path: "fund/terms.json" },
    unlocks: [{ activity: "Make the first investment", routes: ["portfolio/*"] }] },
];
const decisionSet = vtype?.decisions ?? "product-foundation";
if (decisionSet === "fund-foundation") {
  mkdirSync(join(ventureFile(dir, "fund/decisions")), { recursive: true });
  for (const d of fundFoundation) writeRecord(dir, `fund/decisions/${d.id === "first-close" ? "terms.first-close" : d.id.replace(/^fund-/, "")}.decision.json`,
    { ...d, layer: "purpose", boundary: "fail-closed", needed_in: phase, status: "open", ...maker, provenance: framework }, { agent, note: `the ${d.id} question, open` });
}
// The product questions sit beside the products: product/ in the structured layout, products/ in the flat one.
const productDecisions = structured ? "product/decisions" : "products/decisions";
if (decisionSet === "product-foundation") mkdirSync(join(ventureFile(dir, productDecisions)), { recursive: true });
if (decisionSet === "product-foundation") for (const d of productFoundation) writeRecord(dir, `${productDecisions}/product.${d.id.replace(/^product-/, "")}.decision.json`,
  { ...d, layer: "purpose", boundary: "fail-closed", needed_in: phase, status: "open", ...maker, provenance: framework }, { agent, note: `the ${d.id} question, open` });
// The Venture Anatomy Matrix (EE-157): every venture starts with its primary market and industry, every cell unknown,
// so the matrix is whole from the first day and filling it moves cells to estimated or known. The cells come from the
// schemas through generators/anatomy-cells.ts, which the market and industry generators share.
const anatomy = primaryAnatomy(id);
if (anatomy.errors.length) { console.error(anatomy.errors.join("\n")); process.exit(1); }
for (const [file, rec] of [["industries/primary.json", anatomy.industry], ["markets/primary.json", anatomy.market]] as const) {
  mkdirSync(dirname(ventureFile(dir, file)), { recursive: true });
  writeRecord(dir, file, rec, { agent, note: `the primary ${file.startsWith("markets/") ? "market" : "industry"}, every cell unknown` });
}
// The scripts init finishes with, each run as its own process through this one door, in order.
//
// The type's functions are imported like any department (EE-047): listed in venture.json, with their folders. A
// venture with no type starts with strategy and products only (EE-270, scaffold/defaults.json departments); the rest
// join when need-now suggests them and the maker adds them. In the structured layout the org chart is venture.json's
// functions; the flat and src layouts import departments.
//
// Then the rules a person's agents read in the business folder, and the harness settings that back them (the business
// folder, section 5): the root AGENTS.md, one in each function folder, .claude/ and .cursor/rules/. Only the hidden
// layout has function folders to put them in, and the functions must be in the venture record first, so it goes
// last. The installer is a harness file (layer C) and this script is the framework (layer B), so it is run and never
// imported, which is why both steps are processes and one loop starts them: a step that failed, or a spawn that never
// ran at all (r.error, which leaves r.status null and would otherwise pass the guard and skip the step without a
// word), exits 1 while this run still holds the claim, so the undo above empties the half-made business.
const steps: { script: string; args: string[]; say?: boolean }[] = [
  ...(structured ? [] : (vtype ? vtype.departments : departments).map((d) => ({ script: "add-department.ts", args: [dir, d] }))),
  ...(layout === "hidden" ? [{ script: "../interfaces/rules.ts", args: [dir], say: true }] : []),
];
for (const step of steps) {
  const r = spawnSync("node", [join(here, step.script), ...step.args], { encoding: "utf8" });
  if (r.error || r.status !== 0) {
    console.error(r.error ? `${step.script} did not run in ${dir}: ${r.error.message}` : (r.stderr || r.stdout).trim());
    process.exit(1);
  }
  if (step.say) process.stdout.write(r.stdout);
}
if (claim && !hold) runSync(release(claim));
holding = false;
console.log(`created ${vtype ? `${vtype.label.toLowerCase()} ` : ""}venture ${id} (${phase}) in ${dir} with ${on.join(", ") || "no layers"}, products/, accounts/ and the three pillars.${venture.core ? " Fill in the core product before ranking products." : ""}`);
