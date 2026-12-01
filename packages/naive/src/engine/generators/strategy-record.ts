// What the strategy records' generators share (EE-283): each drafts one record of the strategy function's building
// blocks from the answers, keeps only the fields its schema names, refuses a draft missing what the record needs, and
// says the route the draft is written to. Nothing is stored: the draft goes to the write chain, which keeps the gate.
import { drop, questions, schemaOf, slug, validate } from "./generate.ts";

export type Answers = Record<string, unknown>;
export type StrategyGenerator = {
  record: string;
  describe: () => unknown;
  draft: (a: Answers) => { ok: boolean; record: string; route?: string; draft?: Answers; errors: string[] };
};

/** A generator for one strategy record. `route` names where the draft is written; `needs` says what a draft must hold
 *  beyond the schema's required fields, in words, with the fields it checks. */
export function strategyGenerator(record: string, route: (rec: Answers) => string, needs?: { fields: string[]; says: string }): StrategyGenerator {
  const known = (): string[] => Object.keys(schemaOf(record).properties);
  return {
    record,
    describe: () => ({ record, ask: questions(schemaOf(record)) }),
    draft(a: Answers) {
      const missing = (needs?.fields ?? []).filter((f) => a[f] === undefined || a[f] === "" || (Array.isArray(a[f]) && !(a[f] as unknown[]).length));
      if (missing.length) return { ok: false, record, errors: [`${needs?.says} (missing ${missing.join(", ")})`] };
      const rec = drop(Object.fromEntries(known().map((k) => [k, a[k]]))) as Answers;
      if ("id" in schemaOf(record).properties && rec.id === undefined && typeof rec.name === "string") rec.id = slug(rec.name);
      const v = validate(record, rec);
      return { ok: v.ok, record, route: route(rec), draft: rec, errors: v.errors };
    },
  };
}
