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
// --complete also grades every element of the shipped element graph on the framework layer (completeGaps in
// ../engine/anatomy/query.ts). It fails on each element whose grade is not complete, naming each cell that is not
// verified or not applicable, and on a coverage defect. It reads no venture. The business layer is not graded.
// --json prints the counts and every finding.
//
// It reads files through VentureFs (EE-125). Findings exit 1; a file that cannot be read exits 2.

import { join } from "node:path";
import { Effect } from "effect";
import { CannotRun } from "../core/effect/errors.ts";
import { readJson } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import { validateValue } from "../records/validate.ts";
import { buildGraph, shippedInput } from "../engine/element-graph.ts";
import { completeGaps } from "../engine/anatomy/query.ts";
import { ruleId } from "../engine/generators/anatomy-profiles.ts";
import type { AnatomyParts, AnatomyProfiles } from "../records/types/records.d.ts";

// EE_ROOT points the check at another copy of the repository.
const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;
export const PARTS = "packages/naive/src/functions/anatomy-parts.json";
export const PROFILES = "packages/naive/src/functions/anatomy-profiles.json";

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
  const complete = process.argv.includes("--complete");
  await runMain(Effect.gen(function* () {
    const catalog = yield* checkAnatomy;
    const gaps = complete && catalog.parts && catalog.profiles ? completeGaps(buildGraph(yield* shippedInput()), catalog.parts, catalog.profiles) : [];
    const errors = [...catalog.errors, ...gaps];
    const counts = catalog.parts && catalog.profiles ? { groups: catalog.parts.groups.length, parts: catalog.parts.parts.length, levels: catalog.profiles.levels.length, performers: catalog.profiles.performers.length, rules: catalog.profiles.rules.length } : null;
    if (json) console.log(JSON.stringify({ ok: !errors.length, errors, counts, ...(complete ? { gaps } : {}) }, null, 2));
    if (errors.length) { if (!json) for (const e of errors) console.error(`FAIL  ${e}`); process.exitCode = 1; return; }
    if (json || !counts) return;
    console.log(`element anatomy: ${counts.parts} parts in ${counts.groups} groups; ${counts.rules} rules cover each of ${counts.parts * counts.levels * counts.performers} part, level and performer cells exactly once.${complete ? " Every element is complete on the framework layer." : ""}`);
  }));
}
