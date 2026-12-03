// Record generator for a sustainability disclosure (EE-297): one answer to one entry of the sustainability catalog
// (packages/naive/src/functions/capabilities/sustainability-disclosures.json) for one reporting period. The agent asks
// for the entry, the period, a measure with its UCUM unit or a narrative, and the records the answer is drawn from. The
// generator derives the id from the entry and the period's end year unless one is given, and refuses a draft with no
// cited record, since a figure no record backs is not reported. The draft goes to the write chain for
// capabilities/sustainability/<id>.json, where an agent's write is held for a person (public-commitment).
// packages/naive/src/checks/check-sustainability.ts checks the entry and the cited records exist.
import { cli, drop, questions, schemaOf, slug, validate } from "./generate.ts";
import type { SustainabilityDisclosure } from "../../records/types/records.d.ts";

export const record = "sustainability-disclosure";
export const describe = () => ({ record, ask: questions(schemaOf(record)).filter((q: { field: string }) => q.field !== "id"),
  derived: { id: "the entry and the period's end year unless given" } });

export function draft(a: Partial<SustainabilityDisclosure>) {
  if (!a.disclosure || !a.period?.start || !a.period?.end || (!a.measure && !a.narrative) || !a.cites?.length) {
    return { ok: false, record, errors: ["a sustainability disclosure needs the catalog entry it answers, the period, a measure or a narrative, and at least one cited record"] };
  }
  const id = slug(a.id ?? `${a.disclosure}-${a.period.end.slice(0, 4)}`);
  const rec = drop({ id, disclosure: a.disclosure, period: a.period, measure: a.measure, narrative: a.narrative, method: a.method,
    cites: a.cites, note: a.note }) as SustainabilityDisclosure;
  const v = validate(record, rec);
  return { ok: v.ok, record, route: `capabilities/sustainability/${id}`, draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
