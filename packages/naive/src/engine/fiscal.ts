#!/usr/bin/env node
// A business's fiscal periods (EE-292): reads its fiscal calendar (finance/fiscal-calendar.json, route
// finance/fiscal-calendar) and prints one fiscal year's quarters and periods, the year, quarter and period a date falls
// in, or the years with 53 weeks. It writes nothing and calls no model. The arithmetic is pure, in
// packages/naive/src/engine/fiscal-calendar.ts; this file reads the record through VentureFs (EE-125) and prints.
//
//   naive fiscal [periods] [--year <n>] [--date <YYYY-MM-DD>] [--weeks53 <first>-<last>] [--json] [--venture <dir>]
//   node packages/naive/src/engine/fiscal.ts <venture dir> [periods] [--year <n>] [--date <YYYY-MM-DD>] [--weeks53 <first>-<last>] [--json]
//
// With no flag it prints the fiscal year today falls in, today being the business's own date in its time zone (the one
// clock, packages/naive/src/platform/clock.ts), and the place today holds in it. A business with no fiscal calendar, or
// one that fails its schema, exits 2 and says what to write.

import { Effect } from "effect";
import { CannotRun, type NaiveError } from "../core/effect/errors.ts";
import { VentureFs, readJson } from "../core/effect/fs.ts";
import { describe as describeError, runMain } from "../core/effect/run.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { localDate, now, zoneOf } from "../platform/clock.ts";
import { validateValue } from "../records/validate.ts";
import { calendarProblems, fiscalYear, fiscalYearOf, parseDay, placeOf, yearsWith53Weeks, type FiscalYear } from "./fiscal-calendar.ts";
import type { FiscalCalendar } from "../records/types/records.d.ts";

export const FISCAL_CALENDAR = "finance/fiscal-calendar.json";

/** A business's fiscal calendar, or null when it keeps none, with every schema and rule problem it has. */
export const fiscalCalendarOf = (dir: string, around: number): Effect.Effect<{ path: string; calendar: FiscalCalendar | null; problems: string[] }, NaiveError, "naive/VentureFs"> =>
  Effect.gen(function* () {
    const path = ventureFile(dir, FISCAL_CALENDAR);
    const fs = yield* VentureFs;
    if (!(yield* fs.exists(path))) return { path, calendar: null, problems: [] };
    const body = yield* readJson(path);
    const v = validateValue("fiscal-calendar.schema.json", body);
    if (v.status !== 0) return { path, calendar: null, problems: (v.stdout || v.stderr).trim().split("\n").map((l) => `schema ${l}`) };
    const calendar = body as FiscalCalendar;
    return { path, calendar, problems: calendarProblems(calendar, around) };
  });

const rule = (c: FiscalCalendar): string => {
  const y = c.year_end;
  const month = new Date(Date.UTC(2001, y.month - 1, 1)).toLocaleString("en-US", { month: "long", timeZone: "UTC" });
  const end = y.kind === "fixed-date" ? `${month} ${y.day}` : y.rule === "last" ? `the last ${y.weekday} of ${month}` : `the ${y.weekday} nearest the end of ${month}`;
  return `${y.kind === "fixed-date" ? "fixed date" : "52-53-week year"} ending ${end}${c.quarter_pattern ? `, ${c.quarter_pattern} periods` : ""}, named by the year it ${(c.year_named_by ?? "end") === "end" ? "ends" : "starts"} in, ${c.accounting_method} method`;
};

const table = (fy: FiscalYear): string[] => [
  `fiscal ${fy.year}  ${fy.start} to ${fy.end}  ${fy.weeks === null ? `${fy.days} days` : `${fy.weeks} weeks`}`,
  ...fy.periods.map((p) => `  Q${p.quarter} P${String(p.period).padStart(2)}  ${p.start} to ${p.end}  ${p.weeks === null ? `${p.days} days` : `${p.weeks} weeks`}`),
];

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const flag = (name: string): string | undefined => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
  const values = new Set(["--year", "--date", "--weeks53"].flatMap((f) => { const i = args.indexOf(f); return i >= 0 ? [args[i + 1]] : []; }));
  const [dir, what = "periods"] = args.filter((a) => !a.startsWith("--") && !values.has(a));
  const json = args.includes("--json");
  const usage = "usage: node packages/naive/src/engine/fiscal.ts <venture dir> [periods] [--year <n>] [--date <YYYY-MM-DD>] [--weeks53 <first>-<last>] [--json]";
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    if (!dir || what !== "periods") return yield* new CannotRun({ message: usage });
    const today = localDate(now(), zoneOf(dir));
    const date = flag("date") ?? today;
    if (parseDay(date) === null) return yield* new CannotRun({ message: `--date ${date} is not an ISO 8601 calendar date (YYYY-MM-DD)` });
    const read = yield* fiscalCalendarOf(dir, Number(date.slice(0, 4))).pipe(Effect.mapError((e) => new CannotRun({ message: describeError(e), cause: e })));
    if (!read.calendar && !read.problems.length) return yield* new CannotRun({ message: `${dir} keeps no fiscal calendar: write ${FISCAL_CALENDAR} (route finance/fiscal-calendar) with its year_end and accounting_method` });
    if (!read.calendar || read.problems.length) return yield* new CannotRun({ message: `${read.path}:\n${read.problems.join("\n")}` });
    const cal = read.calendar;
    const weeks53 = flag("weeks53");
    if (weeks53 !== undefined) {
      const m = /^(\d{4})-(\d{4})$/.exec(weeks53);
      if (!m) return yield* new CannotRun({ message: `--weeks53 ${weeks53}: give the first and last fiscal year, such as 2020-2030` });
      const years = yearsWith53Weeks(cal, Number(m[1]), Number(m[2]));
      if (json) { console.log(JSON.stringify({ rule: cal.year_end, first: Number(m[1]), last: Number(m[2]), years }, null, 2)); return; }
      console.log(`${rule(cal)}\n53-week fiscal years from ${m[1]} to ${m[2]}: ${years.length ? years.join(", ") : "none"}`);
      return;
    }
    const year = flag("year") !== undefined ? Number(flag("year")) : fiscalYearOf(cal, date);
    if (!Number.isInteger(year)) return yield* new CannotRun({ message: `--year ${flag("year")} is not a year` });
    const fy = fiscalYear(cal, year);
    const place = flag("year") === undefined || fiscalYearOf(cal, date) === year ? placeOf(cal, date) : null;
    if (json) { console.log(JSON.stringify({ calendar: cal, ...fy, place }, null, 2)); return; }
    console.log([rule(cal), ...table(fy), ...(place ? [`${date} falls in fiscal ${place.year}, Q${place.quarter}, period ${place.period} (${place.period_start} to ${place.period_end})`] : [])].join("\n"));
  });
  await runMain(program);
}
