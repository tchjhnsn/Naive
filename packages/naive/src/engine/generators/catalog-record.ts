// The record generator every catalog record type shares (EE-099, packages/naive/src/records/record-catalog.ts): it asks
// what the schema asks, keeps only the fields the schema names, takes the id from the name or title when none is given,
// and says the route the draft is written to, read from the type's data-model entry. Nothing is stored: the draft goes
// to the write chain, which keeps the gate.
import { questions, recordType, schemaOf, slug, drop, validate } from "./generate.ts";

export type Answers = Record<string, unknown>;

/** A generator for one catalog record type. */
export function catalogGenerator(record: string) {
  const known = (): string[] => Object.keys(schemaOf(record).properties);
  return {
    record,
    describe: () => ({ record, ask: questions(schemaOf(record)) }),
    draft(a: Answers) {
      const rec = drop(Object.fromEntries(known().map((k) => [k, a[k]]))) as Answers;
      const named = rec.name ?? rec.title;
      if (rec.id === undefined && typeof named === "string") rec.id = slug(named);
      const v = validate(record, rec);
      const route = recordType(record).route;
      return { ok: v.ok, record, route: route && typeof rec.id === "string" ? `${route}/${rec.id}` : undefined, draft: rec, errors: v.errors };
    },
  };
}
