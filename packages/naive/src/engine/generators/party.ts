// Record generator for a party (DAMA-DMBOK party master data): one organization or person the business deals with,
// named once so that each function's relationship record (an account, a customer, an investor, a supplier) points to
// it with its party field. The agent asks for the kind and the name; the id is the name's slug unless given. The draft
// is for parties/<id>.json. Names only: the schema keeps no email, phone or address.
import { cli, drop, questions, schemaOf, slug, validate } from "./generate.ts";
import type { Party } from "../../records/types/records.d.ts";

export const record = "party";
export const describe = () => ({ record, ask: questions(schemaOf(record)).filter((q: { field: string }) => q.field !== "id"), derived: { id: "the name's slug unless given" } });

export function draft(a: Partial<Party>) {
  if (!a.name || !a.kind) return { ok: false, record, errors: ["a party needs a kind, organization or person, and a name"] };
  const id = slug(a.id ?? a.name);
  const rec = drop({ ...a, id, kind: a.kind, name: a.name }) as Party;
  const v = validate(record, rec);
  return { ok: v.ok, record, route: `parties/${id}`, draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
