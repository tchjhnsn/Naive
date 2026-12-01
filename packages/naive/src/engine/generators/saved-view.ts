// Record generator for a saved view (docs/design/WORKSPACE_KNOWLEDGE_REPOSITORIES_2026-11-30.md, enhancement 2): one
// view over one record type, as data. The agent asks for the title, the record type, the layout, the fields to show and
// who keeps it; the id is the title's slug unless given and the scope is personal unless given. The schema checks the
// shape; whether each field is a column of the viewed record type is viewProblems' (packages/naive/src/records/views.ts),
// which check-ventures runs. The draft is for views/<id>.json.
import { cli, drop, questions, schemaOf, slug, validate } from "./generate.ts";
import type { SavedView } from "../../records/types/records.d.ts";

export const record = "saved-view";
export const describe = () => ({ record, ask: questions(schemaOf(record)).filter((q: { field: string }) => q.field !== "id"),
  derived: { id: "the title's slug unless given", scope: "personal unless given" } });

export function draft(a: Partial<SavedView>) {
  if (!a.title || !a.record || !a.layout || !a.fields?.length || !a.owner) return { ok: false, record, errors: ["a saved view needs a title, the record type it views, a layout, at least one field and an owner"] };
  const id = slug(a.id ?? a.title);
  const rec = drop({ ...a, id, scope: a.scope ?? "personal" }) as SavedView;
  const v = validate(record, rec);
  return { ok: v.ok, record, route: `views/${id}`, draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
