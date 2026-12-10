// The facts a workflow step's code body or `consider` test reads about one business
// (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md). A body and a test are given a StepContext and nothing
// else, so each one reads the business itself; these are the readers they share, written once here rather than
// copied into every workflow module.
//
// Everything here is an Effect over VentureFs and fails with Naive's tagged errors (EE-125). Nothing here writes:
// a body settles its step as nothing to record, and a write goes through the router like any other step's.

import { Effect } from "effect";
import { VentureFs, readJson } from "../core/effect/fs.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { readRuns } from "./due.ts";
import { PHASES } from "./premise-graph.ts";
import type { StepContext } from "./workflow-module.ts";
import type { People, Venture } from "../records/types/records.d.ts";

/** One record of the business by its logical path, or null when the file is missing or is not a JSON object. */
export const readRecord = Effect.fnUntraced(function* <T>(dir: string, path: string) {
  const at = ventureFile(dir, path);
  if (!(yield* (yield* VentureFs).exists(at))) return null;
  const record = yield* readJson(at).pipe(Effect.orElseSucceed((): unknown => null));
  return record !== null && typeof record === "object" ? (record as T) : null;
});

/** Every JSON record in one logical folder of the business, each with its file name. Unreadable files are left out. */
export const recordsUnder = Effect.fnUntraced(function* <T>(dir: string, folder: string, suffix = ".json") {
  const fs = yield* VentureFs;
  const at = ventureFile(dir, folder);
  if (!(yield* fs.exists(at))) return [] as { name: string; record: T }[];
  const out: { name: string; record: T }[] = [];
  for (const name of (yield* fs.list(at)).toSorted()) {
    if (!name.endsWith(suffix)) continue;
    const record = yield* readJson(`${at}/${name}`).pipe(Effect.orElseSucceed((): unknown => null));
    if (record !== null && typeof record === "object") out.push({ name, record: record as T });
  }
  return out;
});

/** When the step's own workflow last finished a run that is not this one, or null. */
export const lastFinished = Effect.fnUntraced(function* (ctx: StepContext) {
  const runs = (yield* readRuns(ctx.dir)).filter((r) => r.workflow === ctx.workflow && r.outcome === "done" && r.run !== ctx.run);
  return runs.length ? runs.map((r) => r.at).toSorted().at(-1) ?? null : null;
});

/** The business's phase, or null when it records none. */
export const phaseOf = Effect.fnUntraced(function* (dir: string) {
  return (yield* readRecord<Venture>(dir, "venture.json"))?.phase ?? null;
});

/** Whether the business is at `phase` or a later one (EE-012 order). A business with no phase is not. Pure once read. */
export const atOrAfter = (phase: string | null, least: string): boolean => phase !== null && PHASES.indexOf(phase) >= PHASES.indexOf(least) && PHASES.includes(phase);

/** The functions the business runs, from venture.json departments. */
export const departmentsOf = Effect.fnUntraced(function* (dir: string) {
  return (yield* readRecord<Venture>(dir, "venture.json"))?.departments ?? [];
});

/** The people the business records. */
export const peopleOf = Effect.fnUntraced(function* (dir: string) {
  return (yield* readRecord<People>(dir, "people/people.json"))?.people ?? [];
});

/** The people the business records who are not founders: no founder file, and no founder record of their own. */
export const nonFounders = Effect.fnUntraced(function* (dir: string) {
  const founders = new Set((yield* recordsUnder<{ id: string }>(dir, "people/founders")).map(({ record, name }) => record.id || name.replace(/\.json$/, "")));
  return (yield* peopleOf(dir)).filter((p) => !p.founder_file && !founders.has(p.id));
});
