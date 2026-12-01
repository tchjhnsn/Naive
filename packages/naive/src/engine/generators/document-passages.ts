// Record generator for a document's passages (EE-282): the prose of a written section, or a passage that fills a hole,
// kept in documents/<kind>.json under the section's id. The person or agent names the document kind, the section and
// the text, or gives the sections whole; the generator stamps each passage with who wrote it and now unless given. The
// draft goes to the write chain for documents/<kind>.json (route documents/[id]), so the gate and provenance apply as
// to any other record.
import { cli, questions, schemaOf, validate } from "./generate.ts";
import { now } from "../../platform/clock.ts";
import type { DocumentPassages } from "../../records/types/records.d.ts";

export const record = "document-passages";
export const describe = () => ({ record, ask: questions(schemaOf(record)), derived: { "sections.*.at": "now unless given" } });

type Passage = DocumentPassages["sections"][string];

export function draft(a: Partial<DocumentPassages> & { section?: string; text?: string; by?: string; at?: string }) {
  if (!a.kind) return { ok: false, record, errors: ["passages name the document kind they belong to"] };
  const stamp = a.at ?? now().toISOString();
  const given: Record<string, Partial<Passage>> = { ...(a.sections ?? {}), ...(a.section && a.text ? { [a.section]: { text: a.text, by: a.by } } : {}) };
  const unsigned = Object.entries(given).filter(([, p]) => !(p.by ?? a.by)?.trim()).map(([id]) => id);
  if (unsigned.length) return { ok: false, record, errors: [`${unsigned.join(", ")} name${unsigned.length === 1 ? "s" : ""} no writer: every passage says who wrote it`] };
  const sections = Object.fromEntries(Object.entries(given).map(([id, p]) => [id, { text: p.text ?? "", by: (p.by ?? a.by) as string, at: p.at ?? stamp }]));
  const rec: DocumentPassages = { kind: a.kind, sections };
  const v = validate(record, rec);
  return { ok: v.ok, record, route: `documents/${a.kind}`, draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
