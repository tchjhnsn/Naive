// Record generator for the data quality model (EE-294), packages/naive/src/functions/it/data-quality.json. The
// characteristics, their names and their points of view are ISO/IEC 25012's, so the generator never adds or renames
// one: draft sets the measure of one characteristic already in the file, for the change that builds a measure (status
// built, with its unit, what it counts and the code it reads) or says why one is not built. It is a change to the
// framework (a pull request), not a venture route. That the built measures match the code is
// packages/naive/src/checks/check-data-quality.ts's.
import { join } from "node:path";
import { cli, readJson, repo, validate, type Question } from "./generate.ts";
import type { DataQualityModel } from "../../records/types/records.d.ts";

export const record = "data-quality-model";
export const FILE = "packages/naive/src/functions/it/data-quality.json";
type Characteristic = DataQualityModel["characteristics"][number];
export const describe = () => ({ record,
  ask: [
    { field: "id", required: true, type: "choice", choices: (readJson(join(repo, FILE)) as DataQualityModel | null)?.characteristics.map((c) => c.id) ?? [], says: "the ISO/IEC 25012 characteristic whose measure changes" },
    { field: "measure", required: true, type: "object", says: "status built with unit (record or field), counts and code, or status not-built with why" },
  ] satisfies Question[],
  derived: { name: "kept from the file", point_of_view: "kept from the file", meaning: "kept from the file" } });

export function draft(a: { id?: string, measure?: Characteristic["measure"] }, { root = repo }: { root?: string } = {}) {
  if (!a.id || !a.measure) return { ok: false, record, errors: ["a change names the characteristic and its measure"] };
  const now = readJson(join(root, FILE)) as DataQualityModel | null;
  if (!now) return { ok: false, record, errors: [`${FILE} is missing: the model's characteristics come first`] };
  if (!now.characteristics.some((c) => c.id === a.id)) return { ok: false, record, errors: [`${a.id} is not a characteristic of the model; ISO/IEC 25012 names its 15, and none is added here`] };
  const rec: DataQualityModel = { ...now, characteristics: now.characteristics.map((c) => (c.id === a.id ? { ...c, measure: a.measure as Characteristic["measure"] } : c)) };
  const v = validate(record, rec);
  return { ok: v.ok, record, file: FILE, draft: rec, changed: a.id, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
