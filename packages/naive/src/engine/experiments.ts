// The experiment catalog as a venture runs it (packages/naive/src/functions/strategy/experiments.json, record type
// experiment-catalog): reading one experiment by id, and drafting the pre-registration it is a template for (EE-220).
//
// The catalog's structure is Bland and Osterwalder, Testing Business Ideas (2019), and
// packages/naive/src/checks/check-experiments.ts checks the file. This module is what the strategy function's
// run-experiment workflow reads: one experiment, and a draft plan from its template.
//
// Every number in a template is an example. `planFrom` leaves every threshold and every judged-by date out of the
// draft and writes the catalog's examples into the record's note, so a threshold is never carried over silently: a
// person puts the venture's own line and date on each measure, and only then may they register it
// (registrationGaps in packages/naive/src/engine/pre-registration.ts names each measure still missing one).
//
// Pure, apart from `readCatalog`, which reads the file Naive ships through VentureFs (EE-125).

import { join } from "node:path";
import { Effect } from "effect";
import { readJson } from "../core/effect/fs.ts";
import type { NaiveError } from "../core/effect/errors.ts";
import type { ExperimentCatalog, PreRegistration } from "../records/types/records.d.ts";

/** Where the catalog sits, by its path from the repository root. */
export const CATALOG = "packages/naive/src/functions/strategy/experiments.json";
/** One experiment of the catalog. */
export type CatalogExperiment = ExperimentCatalog["experiments"][number];

/** The repository root, so the catalog is found from the source and from the compiled package alike. */
const packageRoot = (): string => new URL("../../../..", import.meta.url).pathname;

/** The catalog Naive ships. `root` reads another copy of the repository. */
export const readCatalog = (root?: string): Effect.Effect<ExperimentCatalog, NaiveError, "naive/VentureFs"> =>
  readJson(join(root ?? packageRoot(), CATALOG)) as Effect.Effect<ExperimentCatalog, NaiveError, "naive/VentureFs">;

/** One experiment by its catalog id, or null when the catalog has none. Pure. */
export const experimentById = (catalog: ExperimentCatalog, id: string): CatalogExperiment | null =>
  catalog.experiments.find((e) => e.id === id) ?? null;

/** The actions a pre-registration's on_pass and on_fail may name, as that record's schema has them. */
const ACTIONS = ["persevere", "pivot", "stop"] as const;
/**
 * The template's action as the record's, parsed at the boundary: the catalog types the name as a string and
 * packages/naive/src/checks/check-experiments.ts refuses a catalog whose action is not one of these, by validating
 * every template as a registered plan, so an unknown one here means the catalog was never checked. Pure.
 */
function actionOf(id: string, field: "on_pass" | "on_fail", a: { action: string; what: string }): NonNullable<PreRegistration["on_pass"]> {
  const action = ACTIONS.find((x) => x === a.action);
  if (!action) throw new Error(`${id} names ${a.action} as its ${field} in ${CATALOG}, which is no pre-registration action (${ACTIONS.join(", ")}): run node packages/naive/src/checks/check-experiments.ts`);
  return { action, what: a.what };
}

/** One example threshold as a sentence, marked for what it is. Pure. */
const exampleLine = (m: CatalogExperiment["pre_registration"]["measures"][number]): string =>
  `${m.id} ${m.example_threshold.operator} ${String(m.example_threshold.value)}${m.example_threshold.unit ? ` ${m.example_threshold.unit}` : ""}`;

/**
 * A draft pre-registration from one experiment's template: the thesis, the assumptions, the method, what does not
 * count and the two actions as the template words them, and every measure with its statement alone. No threshold and
 * no date are carried over, because the catalog's are examples; they are named in the note as examples, and the line
 * and the date are the venture's own. Pure.
 */
export function planFrom(experiment: CatalogExperiment, id: string): PreRegistration {
  const t = experiment.pre_registration;
  return {
    id,
    status: "draft",
    experiment: experiment.id,
    title: experiment.title,
    thesis: t.thesis,
    assumptions: t.assumptions,
    method: t.method,
    measures: t.measures.map((m) => ({ id: m.id, statement: m.statement })),
    exclusions: t.exclusions,
    on_pass: actionOf(experiment.id, "on_pass", t.on_pass),
    on_fail: actionOf(experiment.id, "on_fail", t.on_fail),
    note: `Drafted from the ${experiment.id} experiment in ${CATALOG}. Every measure here has no line and no date, because the catalog ships examples and not thresholds: a person sets the venture's own line and the date it is judged by before this plan is registered. The catalog's examples, which nothing reads as a threshold: ${t.measures.map(exampleLine).join("; ")}.`,
  };
}
