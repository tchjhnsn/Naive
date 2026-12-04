// Checks the element anatomy (EE-302): the parts every APQC element has, packages/naive/src/functions/anatomy-parts.json,
// and the profiles that say which cells apply, packages/naive/src/functions/anatomy-profiles.json.
//
//   node packages/naive/src/checks/check-anatomy.ts [--json] [--complete]
//
// It fails when:
//   - either file does not match its schema (anatomy-parts.schema.json, anatomy-profiles.schema.json), which also
//     holds every node kind and edge of a part to kebab case;
//   - a group, part or rule id is listed twice;
//   - a part's group is not a listed group, or a group no part uses;
//   - a rule names a part the catalog lacks, a level outside the profiles' levels, a performer outside their
//     performers or an outcome outside their outcomes;
//   - a rule's id is not the one derived from it: <part>.<levels ascending, joined by ->, then .<performer> when it
//     names only one performer (ruleId in ../engine/generators/anatomy-profiles.ts);
//   - for some part, level and performer no rule applies (uncovered) or more than one does (covered twice).
// With --complete it also grades each element's framework cells (cellOf, then grade and complete in
// ../engine/anatomy/cells.ts) and fails on each element whose grade is not complete, naming each cell that is
// not verified and not not-applicable. The reader that would supply members is not built, so each cell is built
// with no members and a required cell is absent. The performer is agent, because who performs the work is the
// business layer, which is not built. A venture directory on the command line is ignored: the files live in the
// framework. --json prints the counts and every finding.
//
// It reads files through VentureFs (EE-125). Findings exit 1; a file that cannot be read exits 2.

import { join } from "node:path";
import { Effect } from "effect";
import { CannotRun } from "../core/effect/errors.ts";
import { readJson } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import { validateValue } from "../records/validate.ts";
import { cellOf, complete, grade, type Cell, type Level } from "../engine/anatomy/cells.ts";
import { ruleId } from "../engine/generators/anatomy-profiles.ts";
import type { AnatomyParts, AnatomyProfiles } from "../records/types/records.d.ts";

// EE_ROOT points the check at another copy of the repository.
const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;
export const PARTS = "packages/naive/src/functions/anatomy-parts.json";
export const PROFILES = "packages/naive/src/functions/anatomy-profiles.json";
const PCF = "packages/naive/src/functions/pcf.json";

/** The schema's findings for one file, or none. */
export const schemaErrors = (schema: string, value: unknown): string[] => {
  const v = validateValue(schema, value);
  return v.status === 0 ? [] : (v.stdout + v.stderr).trim().split("\n").filter((l: string) => l && !/checked against/.test(l));
};

const twice = (ids: string[]) => [...new Set(ids.filter((id, i) => ids.indexOf(id) !== i))];

/** Every finding for a parts catalog and its profiles that already match their schemas. Pure, so the test can call it
 *  on copies. */
export function anatomyErrors(cat: AnatomyParts, prof: AnatomyProfiles): string[] {
  const out: string[] = [];
  for (const id of twice(cat.groups.map((g) => g.id))) out.push(`group ${id} is listed twice`);
  for (const id of twice(cat.parts.map((p) => p.id))) out.push(`part ${id} is listed twice`);
  for (const id of twice(prof.rules.map((r) => r.id))) out.push(`rule ${id} is listed twice`);
  const groups = new Set(cat.groups.map((g) => g.id)), used = new Set(cat.parts.map((p) => p.group));
  for (const p of cat.parts) if (!groups.has(p.group)) out.push(`part ${p.id}: group ${p.group} is not a listed group`);
  for (const g of cat.groups) if (!used.has(g.id)) out.push(`group ${g.id} is used by no part`);

  const parts = new Set(cat.parts.map((p) => p.id));
  const levels = new Set<number>(prof.levels), performers = new Set<string>(prof.performers), outcomes = new Set<string>(prof.outcomes);
  for (const r of prof.rules) {
    if (!parts.has(r.part)) out.push(`rule ${r.id}: part ${r.part} is not in anatomy-parts.json`);
    for (const l of r.levels) if (!levels.has(l)) out.push(`rule ${r.id}: level ${l} is not one of the profiles' levels`);
    for (const p of r.performers) if (!performers.has(p)) out.push(`rule ${r.id}: performer ${p} is not one of the profiles' performers`);
    if (!outcomes.has(r.outcome)) out.push(`rule ${r.id}: outcome ${r.outcome} is not one of the profiles' outcomes`);
    const id = ruleId(r);
    if (r.id !== id) out.push(`rule ${r.id}: its id must be ${id}, derived from its part, levels and performers`);
  }

  // The coverage table: every part, level and performer has exactly one rule.
  for (const part of cat.parts) for (const level of prof.levels) for (const performer of prof.performers) {
    const hits = prof.rules.filter((r) => r.part === part.id && r.levels.includes(level) && r.performers.includes(performer));
    if (!hits.length) out.push(`part ${part.id}, level ${level}, performer ${performer}: uncovered, no rule applies`);
    else if (hits.length > 1) out.push(`part ${part.id}, level ${level}, performer ${performer}: covered twice, by ${hits.map((r) => r.id).join(" and ")}`);
  }
  return out;
}

const asLevel = (n: number): Level | null => (n === 1 || n === 2 || n === 3 || n === 4 || n === 5 ? n : null);

/**
 * The framework cells of one element (EE-302). Members are empty because the reader is not built, so a required
 * cell is absent. The performer is agent because the business layer, which says who performs the work, is not built.
 * A coverage defect is a finding and not a cell.
 */
export function frameworkCells(element: string, level: Level, parts: AnatomyParts, profiles: AnatomyProfiles): { cells: Cell[]; errors: string[] } {
  const cells: Cell[] = [];
  const errors: string[] = [];
  for (const part of parts.parts) {
    const cell = cellOf({ element, level, performer: "agent", part: part.id, layer: "framework", members: [], profiles });
    if ("_tag" in cell) errors.push(`element ${element}: cell ${part.id} at level ${level} for agent has ${cell.found} rules, so it has no grade`);
    else cells.push(cell);
  }
  return { cells, errors };
}

/**
 * One line per cell that keeps an element's grade from complete (EE-302). grade and complete are the cells module's
 * own checks. A cell that is verified or not-applicable does not hold the grade down, so it is not named.
 */
export function completeErrors(rows: readonly { element: string; cells: readonly Cell[] }[]): string[] {
  const out: string[] = [];
  for (const row of rows) {
    const graded = grade(row.cells);
    if (graded.grade === "complete" && complete(row.cells)) continue;
    const holding = row.cells.filter((cell) => cell.state !== "verified" && cell.state !== "not-applicable");
    if (!holding.length) out.push(`element ${row.element}: grade is ${graded.grade}`);
    for (const cell of holding) out.push(`element ${row.element}: cell ${cell.part} on the ${cell.layer} layer is ${cell.state}, so the grade is ${graded.grade}`);
  }
  return out;
}

/** The --complete findings: each element's framework cells, then the cells that keep its grade from complete. */
export function gradeElements(parts: AnatomyParts, profiles: AnatomyProfiles, elements: readonly { id: string; level: number }[]): string[] {
  const errors: string[] = [];
  const rows: { element: string; cells: Cell[] }[] = [];
  for (const element of elements) {
    const level = asLevel(element.level);
    if (level === null) { errors.push(`element ${element.id}: level ${element.level} is outside 1 to 5`); continue; }
    const built = frameworkCells(element.id, level, parts, profiles);
    errors.push(...built.errors);
    rows.push({ element: element.id, cells: built.cells });
  }
  return [...errors, ...completeErrors(rows)];
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const elementsOf = (value: unknown): { id: string; level: number }[] | null => {
  if (!isObject(value) || !Array.isArray(value.elements)) return null;
  const list: readonly unknown[] = value.elements;
  const out: { id: string; level: number }[] = [];
  for (const element of list) {
    if (!isObject(element) || typeof element.id !== "string" || typeof element.level !== "number") return null;
    out.push({ id: element.id, level: element.level });
  }
  return out;
};

const read = (file: string) => readJson(join(root, file)).pipe(Effect.mapError((e) => new CannotRun({ message: `${file}: ${describe(e)}`, cause: e })));

/** Reads both files, checks each against its schema, and when both pass, against each other. */
export const checkAnatomy = Effect.gen(function* () {
  const cat = yield* read(PARTS), prof = yield* read(PROFILES);
  const bad = [...schemaErrors("anatomy-parts.schema.json", cat).map((e) => `${PARTS}: ${e}`), ...schemaErrors("anatomy-profiles.schema.json", prof).map((e) => `${PROFILES}: ${e}`)];
  if (bad.length) return { errors: bad, parts: null, profiles: null };
  return { errors: anatomyErrors(cat as AnatomyParts, prof as AnatomyProfiles), parts: cat as AnatomyParts, profiles: prof as AnatomyProfiles };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const json = process.argv.includes("--json");
  const wantComplete = process.argv.includes("--complete");
  await runMain(Effect.gen(function* () {
    const checked = yield* checkAnatomy;
    let errors = checked.errors;
    if (wantComplete && checked.parts && checked.profiles) {
      const elements = elementsOf(yield* read(PCF));
      if (!elements) yield* Effect.fail(new CannotRun({ message: `${PCF}: it has no elements list` }));
      else errors = [...errors, ...gradeElements(checked.parts, checked.profiles, elements)];
    }
    const { parts, profiles } = checked;
    const counts = parts && profiles ? { groups: parts.groups.length, parts: parts.parts.length, levels: profiles.levels.length, performers: profiles.performers.length, rules: profiles.rules.length } : null;
    if (json) console.log(JSON.stringify({ ok: !errors.length, errors, counts }, null, 2));
    if (errors.length) { if (!json) for (const e of errors) console.error(`FAIL  ${e}`); process.exitCode = 1; return; }
    if (json || !counts) return;
    console.log(`element anatomy: ${counts.parts} parts in ${counts.groups} groups; ${counts.rules} rules cover each of ${counts.parts * counts.levels * counts.performers} part, level and performer cells exactly once.`);
  }));
}
