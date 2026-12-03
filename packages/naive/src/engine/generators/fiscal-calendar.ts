// Record generator for the fiscal calendar (EE-292, EE-099; APQC 9.3.1.2, establish accounting policies). The agent asks
// for the year-end rule, the quarter pattern for a 52-53-week year, which calendar year names a fiscal year and the
// accounting method. The generator names the year by its end unless told otherwise, refuses a quarter pattern on a
// fixed-date year and a fixed date its month never has, and hands the draft to the write chain for
// finance/fiscal-calendar.json, which only the finance agent (finance-agent) or a person may write.
import { cli, drop, questions, schemaOf, validate } from "./generate.ts";
import { calendarProblems } from "../fiscal-calendar.ts";
import type { FiscalCalendar } from "../../records/types/records.d.ts";

export const record = "fiscal-calendar";
export const describe = () => ({ record, ask: questions(schemaOf(record)).filter((q: { field: string }) => q.field !== "year_named_by"),
  derived: { year_named_by: "end unless given" } });

export function draft(a: Partial<FiscalCalendar>) {
  if (!a.year_end || !a.accounting_method) return { ok: false, record, errors: ["a fiscal calendar needs its year end and its accounting method, cash or accrual"] };
  const rec = drop({ venture: a.venture, year_end: a.year_end, quarter_pattern: a.quarter_pattern, year_named_by: a.year_named_by ?? "end",
    accounting_method: a.accounting_method, adopted: a.adopted, note: a.note }) as FiscalCalendar;
  const v = validate(record, rec);
  const problems = v.ok ? calendarProblems(rec, 2026) : [];
  return { ok: v.ok && !problems.length, record, route: "finance/fiscal-calendar", draft: rec, errors: [...v.errors, ...problems] };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
