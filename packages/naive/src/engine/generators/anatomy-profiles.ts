// Record generator for the element anatomy's profiles (EE-302): for each part, level and performer, the one rule that
// says whether the cell is required, inherited, not used at the level or not applicable because a person performs it.
// The profiles are packages/naive/src/functions/anatomy-profiles.json in the framework, so the generator drafts the
// whole file and says where it belongs; it is a change to the framework (a pull request), not a venture route. Each
// rule's id is derived from its part, levels and lone performer (ruleId, which the check reads too), so a rule
// drafted with no id gets the derived one. packages/naive/src/checks/check-anatomy.ts holds the result to the parts catalog.
import { cli, drop, questions, schemaOf, validate } from "./generate.ts";
import type { AnatomyProfiles } from "../../records/types/records.d.ts";

export const record = "anatomy-profiles";
const file = "packages/naive/src/functions/anatomy-profiles.json";
type Rule = AnatomyProfiles["rules"][number];

/** A rule's id: its part, its levels in ascending order joined by -, and its performer when it names only one. */
export const ruleId = (r: Pick<Rule, "part" | "levels" | "performers">): string =>
  `${r.part}.${[...r.levels].sort((x, y) => x - y).join("-")}${r.performers.length === 1 ? `.${r.performers[0]}` : ""}`;

export const describe = () => ({ record, ask: questions(schemaOf(record)), file });

export function draft(a: Omit<Partial<AnatomyProfiles>, "rules"> & { rules?: (Omit<Rule, "id"> & { id?: string })[] }) {
  if (!a.version || !a.decision || !a.levels?.length || !a.performers?.length || !a.outcomes?.length || !a.rules?.length)
    return { ok: false, record, errors: ["profiles need their version, decision, levels, performers, outcomes and rules"] };
  const rules = a.rules.map((r) => ({ ...r, id: r.id ?? ruleId(r) }));
  const rec = drop({ version: a.version, decision: a.decision, note: a.note, levels: a.levels, performers: a.performers, outcomes: a.outcomes, rules }) as AnatomyProfiles;
  const v = validate(record, rec);
  return { ok: v.ok, record, file, draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
