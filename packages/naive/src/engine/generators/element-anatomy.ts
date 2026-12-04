// Record generator for one APQC element's anatomy (EE-302): the seven parts that had no home.
// The file is packages/naive/src/functions/<function>/anatomy/<hierarchy-id>.json in the framework,
// so the generator drafts one record and says the file it belongs in. It is a change to the
// framework (a pull request), not a venture route. The route table serves venture records only.
import { cli, drop, questions, schemaOf, validate } from "./generate.ts";
import type { ElementAnatomy } from "../../records/types/records.d.ts";

export const record = "element-anatomy";
export const describe = () => ({ record, ask: questions(schemaOf(record)), file: "packages/naive/src/functions/<function>/anatomy/<hierarchy-id>.json" });

export function draft(a: Partial<ElementAnatomy>) {
  if (!a.element || !a.function || !a.drafted_by)
    return { ok: false, record, errors: ["an element anatomy needs its hierarchy id, its function and who drafted it"] };
  const rec = drop({
    element: a.element, function: a.function, decision: a.decision,
    purpose: a.purpose, outcome: a.outcome, practices: a.practices,
    service_offered: a.service_offered, external_links: a.external_links,
    skills: a.skills, controls: a.controls, drafted_by: a.drafted_by,
  }) as ElementAnatomy;
  const v = validate(record, rec);
  const file = `packages/naive/src/functions/${a.function}/anatomy/${a.element}.json`;
  return { ok: v.ok, record, file, draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
