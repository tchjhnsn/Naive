// Importing an observed business into the reference library (EE-285).
// A business arrives as a dataset folder (a full-records business folder today, a record pack once one exists) and
// lands in the library folder as records and as rows of the index. The records are one party per organization and
// per person named in a public role (`parties/<id>.json`, names only, the master record of who the business is),
// each written through `writeRecord` so the schema is checked and the provenance line kept. An observed venture
// record per company is not written: venture.json needs a phase and, past discovery, a core promise, and the dataset
// codes neither, so writing one would invent both (not built until the dataset codes them). The library folder is the caller's `--to` and Naive never commits it.

import { resolve } from "node:path";
import { programWriter, writeRecord } from "../../store/record-write.ts";
import { runSync } from "../../core/effect/run.ts";
import { openIndex, personId, writeCompany } from "./index-db.ts";
import { readSource, type ObservedSource } from "./source.ts";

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

/** Imports one business folder into the library folder `to`. Re-importing replaces that business and nothing else. */
export function importBusiness(to: string, dir: string, opts: { texts?: boolean } = {}): ImportResult {
  const src = runSync(readSource(dir));
  const agent = programWriter(WRITER);
  const parties = partiesOf(src);
  for (const p of parties) writeRecord(to, `parties/${String(p.id)}.json`, p, { agent, note: `named by ${src.id}` });
  const db = openIndex(to);
  try {
    // A full-records folder keeps its texts under the dataset's texts folder, three levels up.
    const counts = writeCompany(db, src, { textsRoot: resolve(dir, "..", "..", ".."), withTexts: opts.texts ?? false, source: resolve(dir) });
    return { id: src.id, name: src.entity.name, counts, parties: parties.length };
  } finally { db.close(); }
}
