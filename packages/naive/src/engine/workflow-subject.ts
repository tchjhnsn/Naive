// What one run of a workflow is about: its subject (function-workflow.schema.json `subject`).
//
// Most workflows run once for the venture. Some run once per thing: one experiment of the catalog, and in Discovery
// D4 and Validation V2a several of them are open at once, one per parallel region
// (docs/design/PHASES_SUBPHASES_AND_PLAYBOOKS_2026-11-30.md). Such a workflow declares what it takes, as a list in a
// file this repository holds, and a run names one item of that list by id:
//
//   naive workflow run strategy/run-experiment --for customer-interview
//
// The rules here are pure, so the check and the runner read one list of them. The runner refuses an id the list does
// not hold rather than running a workflow about nothing, names the subject in every step's task, keys the run by it so
// two subjects never share a run, and writes it on the run log line as `for`, so each subject's proof is its own
// (EE-227).
//
// It decides no term: it compares ids with a list a file holds.

import { join } from "node:path";
import { Effect } from "effect";
import { readJson } from "../core/effect/fs.ts";
import type { NaiveError } from "../core/effect/errors.ts";
import { Refused } from "../core/effect/errors.ts";
import type { FunctionWorkflow } from "../records/types/records.d.ts";

/** What a workflow takes, as `subject` in its definition (function-workflow.schema.json). */
export type Subject = NonNullable<FunctionWorkflow["subject"]>;
/** One item of a subject's list: its id, and its title when the list gives one. */
export type SubjectItem = { id: string; title?: string };

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Whether a subject's `from` is a path inside the repository, so nothing reads outside it. Pure. */
export const insideRepo = (path: string): boolean => path.length > 0 && !path.startsWith("/") && !path.split("/").includes("..");

/**
 * Why a subject cannot be read from the file it names, or null when its list is there. `file` is the file's contents,
 * or null when it is not there at all, so the caller does the reading and this stays pure.
 */
export function listProblem(subject: Subject, file: unknown | null): string | null {
  if (!insideRepo(subject.from)) return `names ${subject.from}, which is not a path inside this repository`;
  if (file === null) return `names ${subject.from}, which this repository does not have`;
  if (!isObject(file)) return `names ${subject.from}, which holds no object, so it has no ${subject.list} list`;
  const list = file[subject.list];
  if (!Array.isArray(list)) return `names the list ${subject.list} in ${subject.from}, which has no such array`;
  if (!list.length) return `names the list ${subject.list} in ${subject.from}, which is empty, so no run of it could name a subject`;
  if (!list.every((x) => isObject(x) && typeof x.id === "string" && x.id)) return `names the list ${subject.list} in ${subject.from}, whose items do not all carry an id`;
  return null;
}

/** The items of a subject's list, as the file holds them. Pure; an unreadable list is no items. */
export function subjectItems(file: unknown | null, list: string): SubjectItem[] {
  if (!isObject(file) || !Array.isArray(file[list])) return [];
  return (file[list] as unknown[]).filter(isObject).filter((x) => typeof x.id === "string")
    .map((x) => ({ id: x.id as string, ...(typeof x.title === "string" ? { title: x.title } : {}) }));
}

/**
 * Why a run cannot start, or null when it may: a subject named for a workflow that takes none, no subject named for
 * one that does, or an id its list does not hold. Pure.
 */
export function subjectRefusal(key: string, subject: Subject | undefined, given: string | undefined, items: readonly SubjectItem[]): string | null {
  if (!subject) return given === undefined ? null : `${key} runs once for the venture and takes no subject, so --for ${given} names nothing it could run about`;
  const known = items.map((i) => i.id);
  const some = known.slice(0, 8).join(", ") + (known.length > 8 ? `, and ${known.length - 8} more in ${subject.from}` : "");
  if (given === undefined) return `${key} runs once per ${subject.kind}, so a run names one with --for <${subject.kind}>: ${some}`;
  if (!known.includes(given)) return `${given} is no ${subject.kind} in ${subject.from}: ${some}`;
  return null;
}

/** The sentence every step of a run carries, naming what the run is about. Pure. */
export function subjectLine(subject: Subject, item: SubjectItem): string {
  return `This run is about one ${subject.kind}, ${item.id}${item.title ? `, "${item.title}"` : ""}, as ${subject.from} defines it. ${subject.means} Read that entry before anything else, and do this step for that one ${subject.kind} alone.`;
}

/** The key a run of one workflow about one subject is held by, so two subjects never share a run. Pure. */
export const subjectKey = (key: string, given?: string): string => (given ? `${key}#${given}` : key);

/** The repository root, so a list is found from the source and from the compiled package alike. */
const packageRoot = (): string => new URL("../../../..", import.meta.url).pathname;

/** The items of the list a workflow's subject names, read from this repository. `root` reads another copy of it. */
export const subjectsOf = (subject: Subject, root?: string): Effect.Effect<SubjectItem[], NaiveError, "naive/VentureFs"> =>
  insideRepo(subject.from)
    ? readJson(join(root ?? packageRoot(), subject.from)).pipe(Effect.map((file) => subjectItems(file, subject.list)))
    : Effect.fail(new Refused({ rule: "subject-list", message: `${subject.from} is not a path inside this repository`, hint: "a subject's from is a path from the repository root" }));
