// Record generator for the experiment catalog, packages/naive/src/functions/strategy/experiments.json. The catalog is
// framework data, so the generator adds one experiment to what the file holds now, with an id unique in it. It is a
// change to the framework (a pull request), not a venture route. packages/naive/src/checks/check-experiments.ts checks
// the result across files (phases, themes, page kinds, record types and the pre-registration shape).
import { join } from "node:path";
import { cli, drop, questions, readJson, repo, schemaOf, slug, validate } from "./generate.ts";
import type { ExperimentCatalog } from "../../records/types/records.d.ts";

export const record = "experiment-catalog";
export const FILE = "packages/naive/src/functions/strategy/experiments.json";
type Experiment = ExperimentCatalog["experiments"][number];
export const describe = () => ({ record, ask: questions(schemaOf(record).properties.experiments.items, "experiments[]."),
  derived: { id: "a slug of the title unless given; an experiment already in the file is refused", title_confirmed: "false unless a source carries a locator, since only a person who has opened the book confirms a title", scores_estimated: "true unless given", page_kind: "null unless given", phase: "the phase of the type it is filed under" } });

export function draft(a: Partial<Experiment>, { root = repo }: { root?: string } = {}) {
  if (!a.title || !a.type || !a.about || !a.sources?.length || !a.pre_registration) return { ok: false, record, errors: ["an experiment needs a title, the type it is filed under, what it does in Naive's own words, at least one source and a pre-registration template"] };
  const now = readJson(join(root, FILE)) as ExperimentCatalog | null;
  if (!now) return { ok: false, record, errors: [`${FILE} is missing`] };
  const id = slug(a.id ?? a.title);
  if (now.experiments.some((x) => x.id === id)) return { ok: false, record, errors: [`the catalog already has an experiment ${id}`] };
  const type = now.types.find((t) => t.id === a.type);
  if (!type) return { ok: false, record, errors: [`${a.type} is not a type the catalog lists`] };
  // Only experiments drawn from the catalog's source book spend that book's budget.
  const fromSource = now.experiments.filter((x) => x.sources.some((s) => s.ref === now.source)).length;
  if (a.sources.some((s) => s.ref === now.source) && fromSource >= now.book_experiments) {
    return { ok: false, record, errors: [`the catalog already holds all ${now.book_experiments} experiments of ${now.source}`] };
  }
  const experiment = drop({
    id, title: a.title, title_confirmed: a.sources.some((s) => s.locator !== undefined), sources: a.sources,
    phase: type.phase, type: a.type, themes: a.themes ?? [],
    cost: a.cost, setup_time: a.setup_time, run_time: a.run_time, evidence_strength: a.evidence_strength,
    scores_estimated: a.scores_estimated ?? true, about: a.about, public: a.public ?? false,
    page_kind: a.page_kind ?? null, writes: a.writes ?? [], pre_registration: a.pre_registration,
  }) as Experiment;
  const rec = { ...now, experiments: [...now.experiments, experiment] };
  const v = validate(record, rec);
  return { ok: v.ok, record, file: FILE, draft: rec, added: id, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
