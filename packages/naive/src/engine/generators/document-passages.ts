// Record generator for a document's passages (EE-282): the prose of each written section, and the passages that fill
// holes, kept as Markdown at documents/<kind>.md. The person or agent names the document kind and gives the passages by
// section id; the draft is the file as a reader sees it, a title and each written section under its heading, with the
// section ids in HTML comments a reader never sees (passagesMarkdown in packages/naive/src/engine/documents.ts). A
// section left out shows what to write. The draft goes to the write chain for documents/<kind>.md (route
// documents/[id]), so the gate and provenance apply as to any other record, and provenance says who wrote it and when.
import { cli } from "./generate.ts";
import { catalog, kind, passagesMarkdown } from "../documents.ts";
import { passagePath } from "../document-sources.ts";

export const record = "document-passages";
export const describe = () => ({ record, ask: [
  { field: "kind", required: true, type: "string", says: "The document kind, an id in packages/naive/src/functions/documents.json: business-plan" },
  { field: "sections", required: false, type: "object", says: "The passages by section id, each the Markdown the person or agent wrote: { \"executive-summary\": \"...\" }" },
], derived: { file: "documents/<kind>.md", text: "the title, then each written section and hole in catalog order under its heading" } });

export function draft(a: { kind?: string; sections?: Record<string, string>; section?: string; text?: string }) {
  const c = catalog();
  if (!a.kind) return { ok: false, record, errors: ["passages name the document kind they belong to"] };
  const k = kind(c, a.kind);
  if (!k) return { ok: false, record, errors: [`no document kind ${a.kind} in packages/naive/src/functions/documents.json`] };
  const given: Record<string, string> = { ...(a.sections ?? {}), ...(a.section && a.text ? { [a.section]: a.text } : {}) };
  const own = new Set(k.sections.filter((s) => s.write !== undefined || s.hole !== undefined).map((s) => s.id));
  const stray = Object.keys(given).filter((id) => !own.has(id));
  if (stray.length) return { ok: false, record, errors: [`${stray.join(", ")} ${stray.length === 1 ? "is" : "are"} not a written section or hole of ${k.id}: ${[...own].join(", ") || "it has none"}`] };
  return { ok: true, record, route: `documents/${k.id}`, file: passagePath(k.id), draft: passagesMarkdown(c, k.id, given), errors: [] };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
