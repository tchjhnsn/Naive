// Checks the experiment catalog, packages/naive/src/functions/strategy/experiments.json.
//
//   node packages/naive/src/checks/check-experiments.ts [--json]
//
// An experiment is one way to test a business idea. The structure is Bland and Osterwalder, Testing Business Ideas
// (Wiley, 2019); The Real Startup Book is the second source, and each experiment's sources say which books hold it.
// It fails when:
//   - the catalog does not match experiment-catalog.schema.json;
//   - the catalog's source is not a reference id in packages/naive/src/records/layers/<layer>/references/references.json;
//   - a scale, theme, type or experiment id is listed twice, or a scale's range does not run from a lower to a
//     higher score;
//   - more experiments name the catalog's source than that book has experiments, which would mean one was invented
//     rather than read. An experiment from another book does not count against it;
//   - a theme or a type is listed but no experiment uses it;
//   - a type names a phase that is not a phase module in packages/naive/src/phases/<id>/phase.json;
//   - an experiment names a type the catalog does not list, or a phase that is not its type's phase;
//   - an experiment names a theme the catalog does not list;
//   - a score sits outside its scale's range;
//   - an experiment names a page kind the site does not have (the page kinds in
//     packages/naive/src/functions/marketing-and-sales/marketing/site/matrix.json), or names a page while not public;
//   - an experiment writes a record type the data model lacks, or leaves pre-registration out of what it writes;
//   - a source names a ref that is not a reference id, or the same ref twice;
//   - a confirmed title has no source carrying a locator, or scores are called read-from-the-book without a located
//     source for the book the scores come from;
//   - an assumption or measure id is listed twice in one pre-registration template;
//   - an example threshold's operator, or an on_pass or on_fail action, is not one pre-registration.schema.json
//     allows, so a template could not become the record it is a template for.
// --json prints the number of experiments per phase, type, theme and source with the findings.
//
// It reads files through VentureFs (EE-125). Findings exit 1; a file that cannot be read exits 2.

import { join } from "node:path";
import { Effect } from "effect";
import { CannotRun } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import { validateValue } from "../records/validate.ts";
import type { ExperimentCatalog } from "../records/types/records.d.ts";
import { referenceIds } from "./check-activities.ts";

// EE_ROOT points the check at another copy of the repository (used by check-experiments-test.ts).
const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;
export const CATALOG = "packages/naive/src/functions/strategy/experiments.json";
const PHASES = "packages/naive/src/phases";
const MATRIX = "packages/naive/src/functions/marketing-and-sales/marketing/site/matrix.json";
const DATA_MODEL = "packages/naive/src/records/data-model.json";
const PRE_REGISTRATION = "packages/naive/src/records/pre-registration.schema.json";
const LAYERS = "packages/naive/src/records/layers";
// Every experiment writes its results onto the plan it was registered as, so this is always among its writes.
const ALWAYS_WRITES = "pre-registration";

type Experiment = ExperimentCatalog["experiments"][number];
type Template = Experiment["pre_registration"];
/** What the catalog is checked against, all of it read from the files that own it. */
export type Known = {
  phases: Set<string>;
  pageKinds: Set<string>;
  recordTypes: Set<string>;
  references: Set<string>;
  operators: Set<string>;
  actions: Set<string>;
};

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const schemaErrors = (value: unknown): string[] => {
  const v = validateValue("experiment-catalog.schema.json", value);
  return v.status === 0 ? [] : (v.stdout + v.stderr).trim().split("\n").filter((l: string) => l && !/checked against/.test(l));
};

const twice = (out: string[], what: string, ids: string[]) => {
  const seen = new Set<string>();
  for (const id of ids) { if (seen.has(id)) out.push(`${what} ${id} is listed twice`); seen.add(id); }
};

/** Findings for one pre-registration template: its ids unique, and its operators and actions ones EE-220 allows. */
function templateErrors(at: string, t: Template, known: Known): string[] {
  const out: string[] = [];
  twice(out, `${at} assumption`, t.assumptions.map((a) => a.id));
  twice(out, `${at} measure`, t.measures.map((m) => m.id));
  for (const m of t.measures) {
    const op = m.example_threshold.operator;
    if (!known.operators.has(op)) out.push(`${at} measure ${m.id} compares with "${op}", which is not an operator ${PRE_REGISTRATION} allows on a threshold`);
  }
  for (const [field, a] of [["on_pass", t.on_pass], ["on_fail", t.on_fail]] as const) {
    if (!known.actions.has(a.action)) out.push(`${at} ${field} takes action "${a.action}", which is not an action ${PRE_REGISTRATION} allows`);
  }
  return out;
}

/** Every finding for a catalog that already matches its schema. Pure, so the test can call it on copies. */
export function catalogErrors(cat: ExperimentCatalog, known: Known): string[] {
  const out: string[] = [];
  if (!known.references.has(cat.source)) out.push(`source ${cat.source} is not a reference id in ${LAYERS}/<layer>/references/references.json`);
  twice(out, "scale", cat.scales.map((s) => s.id));
  twice(out, "theme", cat.themes.map((t) => t.id));
  twice(out, "type", cat.types.map((t) => t.id));
  twice(out, "experiment", cat.experiments.map((e) => e.id));

  // The budget is the source book's own count, so only experiments drawn from it spend it.
  const fromSource = cat.experiments.filter((e) => e.sources.some((s) => s.ref === cat.source));
  if (fromSource.length > cat.book_experiments) {
    out.push(`${fromSource.length} experiments name ${cat.source}, more than the ${cat.book_experiments} that book has: one of them was invented rather than read`);
  }

  for (const s of cat.scales) {
    const [low, high] = s.range;
    if (!(low < high)) out.push(`scale ${s.id} has range [${low}, ${high}], whose lowest score is not below its highest`);
  }

  const themes = new Set(cat.themes.map((t) => t.id));
  const tested = new Set(cat.experiments.flatMap((e) => e.themes));
  for (const id of themes) if (!tested.has(id)) out.push(`theme ${id} is listed but no experiment tests it`);

  const types = new Map(cat.types.map((t) => [t.id, t]));
  const filed = new Set(cat.experiments.map((e) => e.type));
  for (const t of cat.types) {
    if (!known.phases.has(t.phase)) out.push(`type ${t.id} is in phase ${t.phase}, which is not a phase module in ${PHASES}/<id>/phase.json`);
    if (!filed.has(t.id)) out.push(`type ${t.id} is listed but no experiment is filed under it`);
  }

  for (const e of cat.experiments) {
    const at = `experiment ${e.id}`;
    const type = types.get(e.type);
    if (!type) out.push(`${at} is filed under ${e.type}, which is not a type the catalog lists`);
    else if (type.phase !== e.phase) out.push(`${at} is in phase ${e.phase} but is filed under ${e.type}, which is a ${type.phase} type`);
    for (const t of e.themes) if (!themes.has(t)) out.push(`${at} tests ${t}, which is not a theme the catalog lists`);
    for (const s of cat.scales) {
      const [low, high] = s.range, score = e[s.id];
      if (score < low || score > high) out.push(`${at} scores ${score} for ${s.id}, outside the scale's range [${low}, ${high}]`);
    }
    if (e.page_kind !== null) {
      if (!known.pageKinds.has(e.page_kind)) out.push(`${at} needs a ${e.page_kind} page, which is not a page kind the site has (${MATRIX})`);
      if (!e.public) out.push(`${at} needs a ${e.page_kind} page but is not public: a page of the venture's own is shown to people outside it`);
    }
    for (const w of e.writes) if (!known.recordTypes.has(w)) out.push(`${at} writes ${w}, which is not a record type in ${DATA_MODEL}`);
    if (!e.writes.includes(ALWAYS_WRITES)) out.push(`${at} does not write ${ALWAYS_WRITES}: a run writes its results onto the plan it was registered as`);

    twice(out, `${at} source`, e.sources.map((s) => s.ref));
    for (const s of e.sources) if (!known.references.has(s.ref)) out.push(`${at} cites ${s.ref}, which is not a reference id in ${LAYERS}/<layer>/references/references.json`);
    if (e.title_confirmed && !e.sources.some((s) => s.locator !== undefined)) {
      out.push(`${at} has a confirmed title but no source says where: a title confirmed against a book names the locator in it`);
    }
    // The scores are the source book's own dots, so saying they are not estimates means having read them there.
    if (!e.scores_estimated && !e.sources.some((s) => s.ref === cat.source && s.locator !== undefined)) {
      out.push(`${at} says its scores are not estimates, but it has no located ${cat.source} source to have read them from`);
    }
    out.push(...templateErrors(`${at} pre_registration`, e.pre_registration, known));
  }
  return out;
}

/** How the catalog is spread across phases, types, themes and sources. */
export const coverage = (cat: ExperimentCatalog) => ({
  phases: [...new Set(cat.experiments.map((e) => e.phase))].map((phase) => ({ phase, experiments: cat.experiments.filter((e) => e.phase === phase).length })),
  types: cat.types.map((t) => ({ type: t.id, experiments: cat.experiments.filter((e) => e.type === t.id).length })),
  themes: cat.themes.map((t) => ({ theme: t.id, experiments: cat.experiments.filter((e) => e.themes.includes(t.id)).length })),
  sources: [...new Set(cat.experiments.flatMap((e) => e.sources.map((s) => s.ref)))].map((ref) => ({ ref, experiments: cat.experiments.filter((e) => e.sources.some((s) => s.ref === ref)).length })),
});

const read = (file: string) => readJson(join(root, file)).pipe(Effect.mapError((e) => new CannotRun({ message: `${file}: ${describe(e)}`, cause: e })));
const enumAt = (schema: unknown, path: string[], file: string) => Effect.gen(function* () {
  let node: unknown = schema;
  for (const key of path) node = isObject(node) ? node[key] : undefined;
  if (!Array.isArray(node)) return yield* Effect.fail(new CannotRun({ message: `${file}: no enum at ${path.join(".")}` }));
  return new Set(node.map(String));
});

/** Reads the catalog and every file it refers to, and checks it. */
export const checkExperiments = Effect.gen(function* () {
  const fs = yield* VentureFs;
  const phases = new Set<string>();
  for (const entry of yield* fs.list(join(root, PHASES)).pipe(Effect.mapError((e) => new CannotRun({ message: `${PHASES}: ${describe(e)}`, cause: e })))) {
    if (yield* fs.exists(join(root, PHASES, entry, "phase.json"))) phases.add(entry);
  }
  const matrix = yield* read(MATRIX);
  const pageKinds = new Set(Object.keys(isObject(matrix) && isObject(matrix.page_labels) ? matrix.page_labels : {}));
  const model = yield* read(DATA_MODEL);
  const recordTypes = new Set((isObject(model) && Array.isArray(model.records) ? model.records : []).filter(isObject).map((r) => String(r.id)));
  const preRegistration = yield* read(PRE_REGISTRATION);
  const known: Known = {
    phases, pageKinds, recordTypes,
    references: yield* referenceIds,
    operators: yield* enumAt(preRegistration, ["properties", "measures", "items", "properties", "threshold", "properties", "operator", "enum"], PRE_REGISTRATION),
    actions: yield* enumAt(preRegistration, ["$defs", "action", "properties", "action", "enum"], PRE_REGISTRATION),
  };
  const raw = yield* read(CATALOG);
  const bad = schemaErrors(raw);
  if (bad.length) return { errors: bad.map((e) => `${CATALOG}: ${e}`), catalog: null };
  const catalog = raw as ExperimentCatalog;
  return { errors: catalogErrors(catalog, known).map((e) => `${CATALOG}: ${e}`), catalog };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const json = process.argv.includes("--json");
  await runMain(Effect.map(checkExperiments, ({ errors, catalog }) => {
    if (json && catalog) console.log(JSON.stringify({ ok: !errors.length, errors, coverage: coverage(catalog) }, null, 2));
    if (errors.length) { if (!json) for (const e of errors) console.error(`FAIL  ${e}`); process.exitCode = 1; return; }
    if (json || !catalog) return;
    const fromSource = catalog.experiments.filter((e) => e.sources.some((s) => s.ref === catalog.source)).length;
    const unconfirmed = catalog.experiments.filter((e) => !e.title_confirmed).length;
    const phases = coverage(catalog).phases.map((p) => `${p.experiments} ${p.phase}`).join(", ");
    console.log(`${catalog.experiments.length} experiments (${phases}) in ${catalog.types.length} types; ${fromSource} of the ${catalog.book_experiments} in ${catalog.source}, ${unconfirmed} titles unconfirmed.`);
  }));
}
