// Record generator for a set of financial facts (EE-290), finance/facts/<id>.json. The agent asks for the title and each
// fact's concept, value, unit, decimals, period, dimensions, scenario and source, and the assumptions the prospective
// facts rest on. The generator derives the id from the title unless one is given and gives each fact an id from its
// concept and position when it has none. The draft goes to the write chain for finance/facts/<id>, which only the
// finance agent (finance-agent) or a person may write; packages/naive/src/checks/check-financial-facts.ts holds every
// fact to the concept and dimension catalogs and the business's extension taxonomy.
import { cli, questions, schemaOf, slug, validate } from "./generate.ts";
import type { FinancialFacts } from "../../records/types/records.d.ts";

export const record = "financial-facts";
type Fact = FinancialFacts["facts"][number];
export const describe = () => ({ record, ask: questions(schemaOf(record)).filter((q) => q.field !== "id"),
  derived: { id: "from the title unless given", "facts[].id": "the concept's local name and the fact's position, when not given" } });

export function draft(a: Partial<FinancialFacts> & { facts?: (Omit<Fact, "id"> & { id?: string })[] }) {
  if (!a.title || !a.facts?.length) return { ok: false, record, errors: ["a set of financial facts needs a title and at least one fact"] };
  const id = slug(a.id ?? a.title);
  const facts = a.facts.map((f, i) => ({ ...f, id: f.id ?? `${slug(f.concept.split(":")[1] ?? f.concept)}-${i + 1}` })) as Fact[];
  const rec: FinancialFacts = { id, title: a.title, ...(a.note ? { note: a.note } : {}), ...(a.assumptions ? { assumptions: a.assumptions } : {}), facts };
  const v = validate(record, rec);
  return { ok: v.ok, record, route: `finance/facts/${id}`, draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
