// Record generator for the element anatomy's parts (EE-302): the parts every APQC element has, in groups, each
// naming where the framework and a business hold it and the element graph's node kinds and edges its cell is read
// along. The catalog is packages/naive/src/functions/anatomy-parts.json in the framework, so the generator drafts the
// whole catalog and says the file it belongs in; it is a change to the framework (a pull request), not a venture
// route. packages/naive/src/checks/check-anatomy.ts holds the result to itself and to the profiles.
import { cli, drop, questions, schemaOf, validate } from "./generate.ts";
import type { AnatomyParts } from "../../records/types/records.d.ts";

export const record = "anatomy-parts";
const file = "packages/naive/src/functions/anatomy-parts.json";
export const describe = () => ({ record, ask: questions(schemaOf(record)), file });

export function draft(a: Partial<AnatomyParts>) {
  if (!a.version || !a.decision || !a.groups?.length || !a.parts?.length)
    return { ok: false, record, errors: ["a parts catalog needs its version, its decision, its groups and its parts"] };
  const rec = drop({ version: a.version, decision: a.decision, note: a.note, groups: a.groups, parts: a.parts }) as AnatomyParts;
  const v = validate(record, rec);
  return { ok: v.ok, record, file, draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
