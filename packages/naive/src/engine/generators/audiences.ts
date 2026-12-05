// Record generator for the audience catalog (EE-303): who a document is written for. The catalog is
// packages/naive/src/functions/audiences.json in the framework, so the generator drafts the whole catalog
// and says the file it belongs in. It is a change to the framework (a pull request), not a venture route.
// packages/naive/src/checks/check-audience.ts holds the result to the audience enum, to departments.json
// and to the reference ids.
import { cli, drop, questions, schemaOf, validate } from "./generate.ts";
import type { AudienceCatalog } from "../../records/types/records.d.ts";

export const record = "audience-catalog";
const file = "packages/naive/src/functions/audiences.json";
export const describe = () => ({ record, ask: questions(schemaOf(record)), file });

export function draft(a: Partial<AudienceCatalog>) {
  if (!a.audiences?.length) return { ok: false, record, file, draft: undefined, errors: ["an audience catalog needs its audiences"] };
  const rec = drop({ note: a.note, audiences: a.audiences }) as AudienceCatalog;
  const v = validate(record, rec);
  return { ok: v.ok, record, file, draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
