// Checks the experiment catalog, packages/naive/src/functions/strategy/experiments.json.
//
//   node packages/naive/src/checks/check-experiments.ts [--json]
//
// An experiment is one way to test a business idea, taken from the structure of Bland and Osterwalder, Testing
// Business Ideas (Wiley, 2019). It fails when:
//   - the catalog does not match experiment-catalog.schema.json;
//   - the catalog's source is not a reference id in packages/naive/src/records/layers/<layer>/references/references.json;
//   - a scale, theme or experiment id is listed twice, or a scale's range does not run from a lower to a higher score;
//   - the catalog holds more experiments than book_experiments, which means one was invented rather than read;
//   - a theme the catalog lists is tested by no experiment;
//   - an experiment names a phase that is not a phase module in packages/naive/src/phases/<id>/phase.json;
//   - an experiment names a theme the catalog does not list;
//   - a score sits outside its scale's range;
//   - an experiment names a page kind the site does not have (the page kinds in
//     packages/naive/src/functions/marketing-and-sales/marketing/site/matrix.json), or names a page while not public;
//   - an experiment writes a record type the data model lacks, or leaves pre-registration out of what it writes;
//   - a confirmed title names no locator in the book, or scores are called confirmed while the title is not;
//   - an assumption or measure id is listed twice in one pre-registration template;
//   - an example threshold's operator, or an on_pass or on_fail action, is not one pre-registration.schema.json
//     allows, so a template could not become the record it is a template for.
// --json prints the number of experiments per phase and per theme with the findings.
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

/** Findings for one pre-registration template: its ids unique, and its operators and actions ones EE-220 allows. */
function templateErrors(at: string, t: Template, known: Known): string[] {
  const out: string[] = [];
  const twice = (what: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) { if (seen.has(id)) out.push(`${at} ${what} ${id} is listed twice`); seen.add(id); }
  };
  twice("assumption", t.assumptions.map((a) => a.id));
  twice("measure", t.measures.map((m) => m.id));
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
  const twice = (what: string, ids: string[]) => {
    const seen = new Set<string>();
    for (const id of ids) { if (seen.has(id)) out.push(`${what} ${id} is listed twice`); seen.add(id); }
  };
  if (!known.references.has(cat.source)) out.push(`source ${cat.source} is not a reference id in ${LAYERS}/<layer>/references/references.json`);
  twice("scale", cat.scales.map((s) => s.id));
  twice("theme", cat.themes.map((t) => t.id));
  twice("experiment", cat.experiments.map((e) => e.id));
  if (cat.experiments.length > cat.book_experiments) out.push(`the catalog holds ${cat.experiments.length} experiments, more than the ${cat.book_experiments} the book has: one of them was invented rather than read`);

  for (const s of cat.scales) {
    const [low, high] = s.range;
    if (!(low < high)) out.push(`scale ${s.id} has range [${low}, ${high}], whose lowest score is not below its highest`);
  }

  const themes = new Set(cat.themes.map((t) => t.id));
  const tested = new Set(cat.experiments.flatMap((e) => e.themes));
  for (const id of themes) if (!tested.has(id)) out.push(`theme ${id} is listed but no experiment tests it`);

  for (const e of cat.experiments) {
    const at = `experiment ${e.id}`;
    if (!known.phases.has(e.phase)) out.push(`${at} is in phase ${e.phase}, which is not a phase module in ${PHASES}/<id>/phase.json`);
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
    if (e.title_confirmed && e.locator === undefined) out.push(`${at} has a confirmed title but names no locator: a title confirmed against the book says where in it`);
    if (!e.scores_estimated && !e.title_confirmed) out.push(`${at} calls its scores confirmed while its title is not: the book's scores sit with the experiment the title names`);
    out.push(...templateErrors(`${at} pre_registration`, e.pre_registration, known));
  }
  return out;
}

/** How many experiments sit in each phase and test each theme, in the catalog's own order. */
export const coverage = (cat: ExperimentCatalog) => ({
  phases: [...new Set(cat.experiments.map((e) => e.phase))].map((phase) => ({ phase, experiments: cat.experiments.filter((e) => e.phase === phase).length })),
  themes: cat.themes.map((t) => ({ theme: t.id, experiments: cat.experiments.filter((e) => e.themes.includes(t.id)).length })),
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
    const unconfirmed = catalog.experiments.filter((e) => !e.title_confirmed).length;
    const phases = coverage(catalog).phases.map((p) => `${p.experiments} ${p.phase}`).join(", ");
    console.log(`${catalog.experiments.length} of the book's ${catalog.book_experiments} experiments (${phases}); ${unconfirmed} titles still to confirm against the book.`);
  }));
}
