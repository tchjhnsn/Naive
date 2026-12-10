// Importing an observed business into the reference library (EE-285).
// A business arrives as a dataset folder (a full-records business folder; reading a record pack is not built) and
// lands in the library folder as records and as rows of the index. The records are one party per organization and
// per person named in a public role (`parties/<id>.json`, names only, the master record of who the business is),
// each written through `writeRecordEffect` so the schema is checked and the provenance line kept, and the rows go to
// whichever `LibraryStore` the caller provides (./store.ts). No venture record
// is written per company, by design: venture.json needs a phase and, past discovery, a core promise, a full-records
// folder codes neither, and writing one would invent both. The library folder is the caller's `--to` and Naive never commits it.

import { resolve } from "node:path";
import { Effect } from "effect";
import type { NaiveError } from "../../core/effect/errors.ts";
import { programWriter, writeRecordEffect } from "../../store/record-write.ts";
import { personId, readSource, type ObservedSource } from "./source.ts";
import { LibraryStore } from "./store.ts";

const WRITER = "library-import";

/** The parties a business names: the organization itself, each person in a public role and each firm it names (its auditor, its underwriters). Names only. */
export function partiesOf(src: ObservedSource): Record<string, unknown>[] {
  const e = src.entity;
  const org: Record<string, unknown> = { id: src.id, kind: "organization", name: e.name };
  if (e.cik) org.identifiers = [{ scheme: "SEC CIK", value: e.cik }];
  const persons = new Map<string, Record<string, unknown>>();
  for (const p of src.people) {
    const id = personId(p.name);
    if (id && id !== src.id && !persons.has(id)) persons.set(id, p.kind === "person" ? { id, kind: "person", name: p.name, member_of: [src.id] } : { id, kind: "organization", name: p.name });
  }
  return [org, ...persons.values()];
}

export interface ImportResult { id: string; name: string; counts: Record<string, number>; parties: number }

/**
 * Imports one business folder into the library folder `to`: its parties as records there, its rows into the store.
 * Re-importing replaces that business and nothing else.
 */
export const importBusiness = Effect.fn("importBusiness")(function* (to: string, dir: string, opts: { texts?: boolean } = {}): Effect.fn.Return<ImportResult, NaiveError, "naive/VentureFs" | "naive/LibraryStore"> {
  const src = yield* readSource(dir);
  const agent = programWriter(WRITER);
  const parties = partiesOf(src);
  for (const p of parties) yield* writeRecordEffect(to, `parties/${String(p.id)}.json`, p, { agent, note: `named by ${src.id}` });
  const store = yield* LibraryStore;
  // A full-records folder keeps its texts under the dataset's texts folder, three levels up.
  const counts = yield* store.writeCompany(src, { textsRoot: resolve(dir, "..", "..", ".."), withTexts: opts.texts ?? false, source: resolve(dir) });
  return { id: src.id, name: src.entity.name, counts, parties: parties.length };
});
