// Record generator for one element's anatomy (EE-302): the seven parts no other record holds.
// The file belongs at packages/naive/src/functions/<function>/anatomy/<element>.json. The generator
// drafts one record and stores nothing. packages/naive/src/checks/check-element-anatomy.ts holds the
// result to the PCF, the function, the skill files, the O*NET catalog and the control catalog.
import { cli, drop, questions, schemaOf, validate } from "./generate.ts";
import type { ElementAnatomy } from "../../records/types/records.d.ts";

export const record = "element-anatomy";
const file = "packages/naive/src/functions/<function>/anatomy/<element>.json";
export const describe = () => ({ record, ask: questions(schemaOf(record)), file });

export function draft(a: Partial<ElementAnatomy>) {
  if (!a.element || !a.function || !a.name || !a.purpose || !a.outcome || !a.practices?.length || !a.service_offered || !a.external_links?.length || !a.skills?.length || !a.controls?.length || !a.provenance)
    return { ok: false, record, errors: ["an element anatomy record needs its element, function, name, the seven parts and its provenance"] };
  const rec = drop({
    element: a.element, function: a.function, name: a.name, purpose: a.purpose, outcome: a.outcome,
    practices: a.practices, service_offered: a.service_offered, external_links: a.external_links,
    skills: a.skills, controls: a.controls, provenance: a.provenance,
  }) as ElementAnatomy;
  const v = validate(record, rec);
  return { ok: v.ok, record, file: file.replace("<function>", a.function).replace("<element>", a.element), draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
