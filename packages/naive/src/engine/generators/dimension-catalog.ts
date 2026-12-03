// Record generator for the dimension catalog (EE-290), packages/naive/src/functions/dimensions.json: the dimensions every
// function's elements share. A dimension is a change to the framework (a pull request): draft takes the whole list,
// sorts it by id and refuses an id listed twice. format writes it as indented JSON, so the same list always gives the
// same bytes; scripts/import-us-gaap.ts runs both when it writes each axis's label from the taxonomy files.
// packages/naive/src/checks/check-financial-facts.ts checks the result (axes, one dimension per axis).
import { cli, questions, schemaOf, validate } from "./generate.ts";
import type { DimensionCatalog } from "../../records/types/records.d.ts";

export const record = "dimension-catalog";
export const FILE = "packages/naive/src/functions/dimensions.json";
export const describe = () => ({ record, ask: questions(schemaOf(record).properties.dimensions.items, "dimensions[]."),
  derived: { order: "dimensions sorted by id", axis_label: "written by scripts/import-us-gaap.ts from the taxonomy's label linkbase" } });

const byString = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

export function draft(a: Partial<DimensionCatalog>) {
  if (!a.dimensions?.length) return { ok: false, record, errors: ["the catalog needs its dimensions"] };
  const seen = new Set<string>(), errors: string[] = [];
  for (const d of a.dimensions) { if (seen.has(d.id)) errors.push(`dimension ${d.id} is listed twice`); seen.add(d.id); }
  const rec = { ...(a.decided ? { decided: a.decided } : {}), ...(a.note ? { note: a.note } : {}), dimensions: [...a.dimensions].sort((x, y) => byString(x.id, y.id)) } as DimensionCatalog;
  const v = validate(record, rec);
  return { ok: v.ok && !errors.length, record, file: FILE, draft: rec, errors: [...v.errors, ...errors] };
}

export const format = (rec: DimensionCatalog): string => `${JSON.stringify(rec, null, 2)}\n`;

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
