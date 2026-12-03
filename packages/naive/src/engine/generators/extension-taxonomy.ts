// Record generator for a business's extension taxonomy (EE-290), finance/taxonomy.json: its members of the shared
// dimensions and its extension elements. The agent asks for the namespace (the venture id unless given), each member's
// dimension, id, label, parent, standard category and source, and each extension element's QName, label, anchor,
// period type, balance, data type and source. The draft goes to the write chain for finance/taxonomy, which only the
// finance agent (finance-agent) or a person may write; packages/naive/src/checks/check-financial-facts.ts checks the
// members against packages/naive/src/functions/dimensions.json and the anchors against the concept catalog.
import { cli, questions, schemaOf, slug, validate } from "./generate.ts";
import type { ExtensionTaxonomy } from "../../records/types/records.d.ts";

export const record = "extension-taxonomy";
export const describe = () => ({ record, ask: questions(schemaOf(record)), derived: { namespace: "the venture id unless given", members: "empty unless given", elements: "empty unless given" } });

export function draft(a: Partial<ExtensionTaxonomy> & { venture?: string }) {
  const namespace = a.namespace ?? (a.venture ? slug(a.venture) : undefined);
  if (!namespace) return { ok: false, record, errors: ["an extension taxonomy needs its namespace, usually the venture id"] };
  const rec: ExtensionTaxonomy = { namespace, ...(a.note ? { note: a.note } : {}), members: a.members ?? [], elements: a.elements ?? [] };
  const v = validate(record, rec);
  const outside = rec.elements.filter((e) => !e.qname.startsWith(`${namespace}:`)).map((e) => `element ${e.qname} is not in the namespace ${namespace}`);
  return { ok: v.ok && !outside.length, record, route: "finance/taxonomy", draft: rec, errors: [...v.errors, ...outside] };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
