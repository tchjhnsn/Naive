// A business's fiscal calendar as pure functions over its fiscal-calendar record (EE-292,
// docs/design/FISCAL_CALENDAR_2026-12-03.md). Every date is an ISO 8601 calendar date, "YYYY-MM-DD", read as a day
// and never as an instant, so no time zone and no clock enters: the business's own zone (packages/naive/src/platform/clock.ts)
// says which day today is, and this module says which fiscal year and period that day falls in.
//
// A fiscal year is named by a label, the calendar year its last month falls in (year_named_by end) or its first month
// falls in (start). Year L ends on yearEnd(L) and starts the day after yearEnd(L - 1), where yearEnd is read for the
// end-named label. A 52-53-week year ends on the same weekday every year (Treasury Regulation 1.441-2), so it is 364
// or 371 days long. Its periods follow the quarter pattern (NRF retail calendar), the 53rd week going to the last period;
// with no pattern its periods are its four quarters. A fixed-date year has twelve periods, one a month.
//
// Nothing here reads a file. packages/naive/src/engine/fiscal.ts reads a business's record and prints its periods, and
// packages/naive/src/checks/check-fiscal-calendar.ts holds the record to these rules.
import type { FiscalCalendar } from "../records/types/records.d.ts";

export type YearEnd = FiscalCalendar["year_end"];
export type Weekday = "monday" | "tuesday" | "wednesday" | "thursday" | "friday" | "saturday" | "sunday";

export interface Period { period: number; quarter: number; start: string; end: string; days: number; weeks: number | null }
export interface Quarter { quarter: number; start: string; end: string; days: number; weeks: number | null }
export interface FiscalYear { year: number; start: string; end: string; days: number; weeks: number | null; quarters: Quarter[]; periods: Period[] }
export interface DatePlace { date: string; year: number; quarter: number; period: number; period_start: string; period_end: string }

/** ISO 8601 weekday numbers, Monday 1 to Sunday 7. */
export const WEEKDAYS: Readonly<Record<Weekday, number>> = { monday: 1, tuesday: 2, wednesday: 3, thursday: 4, friday: 5, saturday: 6, sunday: 7 };
const PATTERNS: Readonly<Record<string, readonly number[]>> = { "4-4-5": [4, 4, 5], "4-5-4": [4, 5, 4], "5-4-4": [5, 4, 4] };
const DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

// Day numbers count days from 1970-01-01, so dates are compared and stepped as integers.
const dayNumber = (y: number, m: number, d: number): number => Math.round(Date.UTC(y, m - 1, d) / 864e5);
const iso = (n: number): string => new Date(n * 864e5).toISOString().slice(0, 10);
const weekdayOf = (n: number): number => ((((n + 3) % 7) + 7) % 7) + 1; // 1970-01-01 was a Thursday (4).
const daysInMonth = (y: number, m: number): number => new Date(Date.UTC(y, m, 0)).getUTCDate();

/** The day number of an ISO date, or null when it is not a real calendar date. */
export function parseDay(date: string): number | null {
  const m = DAY.exec(date);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  return mo >= 1 && mo <= 12 && d >= 1 && d <= daysInMonth(y, mo) ? dayNumber(y, mo, d) : null;
}
const day = (date: string): number => {
  const n = parseDay(date);
  if (n === null) throw new Error(`${JSON.stringify(date)} is not an ISO 8601 calendar date (YYYY-MM-DD)`);
  return n;
};

/** True when a fixed date's day is the last day of its month, February 28 and 29 both counting. */
export const isMonthEnd = (month: number, d: number): boolean => d >= (month === 2 ? 28 : daysInMonth(2001, month));

/** The day a year end tied to a month of calendar year y falls on. */
function endIn(rule: YearEnd, y: number): number {
  if (rule.kind === "fixed-date") return dayNumber(y, rule.month, isMonthEnd(rule.month, rule.day) ? daysInMonth(y, rule.month) : Math.min(rule.day, daysInMonth(y, rule.month)));
  const last = dayNumber(y, rule.month, daysInMonth(y, rule.month));
  const back = (weekdayOf(last) - WEEKDAYS[rule.weekday] + 7) % 7; // days back from the month's last day to the weekday
  if (rule.kind === "52-53-week" && rule.rule === "nearest" && back > 3) return last + (7 - back);
  return last - back;
}

const offset = (cal: FiscalCalendar): number => ((cal.year_named_by ?? "end") === "start" && cal.year_end.month !== 12 ? 1 : 0);

/** The first and last day numbers of fiscal year label. */
function bounds(cal: FiscalCalendar, label: number): [number, number] {
  const y = label + offset(cal);
  return [endIn(cal.year_end, y - 1) + 1, endIn(cal.year_end, y)];
}

/** Calendar month m + k of year y, as [year, month]. */
const addMonths = (y: number, m: number, k: number): [number, number] => { const t = y * 12 + (m - 1) + k; return [Math.floor(t / 12), (t % 12) + 1]; };

/** The start and end of fiscal year label and of every quarter and period in it. */
export function fiscalYear(cal: FiscalCalendar, label: number): FiscalYear {
  const [start, end] = bounds(cal, label);
  const days = end - start + 1;
  const rule = cal.year_end;
  const periods: Period[] = [];
  if (rule.kind === "fixed-date") {
    // Twelve periods, each ending on the year end's day of a month, starting the day after the previous one ends.
    const y = label + offset(cal);
    let from = start;
    for (let i = 1; i <= 12; i++) {
      const [py, pm] = addMonths(y, rule.month, i - 12);
      // A year that ends on a month's last day cuts at every month's last day; any other day cuts on that day, or on
      // the month's last day when the month is shorter.
      const to = endIn({ kind: "fixed-date", month: pm, day: isMonthEnd(rule.month, rule.day) ? 31 : rule.day }, py);
      periods.push({ period: i, quarter: Math.ceil(i / 3), start: iso(from), end: iso(to), days: to - from + 1, weeks: null });
      from = to + 1;
    }
  } else {
    const weeksInYear = days / 7;
    const split = cal.quarter_pattern ? PATTERNS[cal.quarter_pattern] : [13];
    const lengths = [1, 2, 3, 4].flatMap(() => split);
    lengths[lengths.length - 1] += weeksInYear - 52; // NRF: a 53-week year adds its week to the last period.
    let from = start;
    lengths.forEach((w, i) => {
      const to = from + w * 7 - 1;
      periods.push({ period: i + 1, quarter: Math.floor(i / split.length) + 1, start: iso(from), end: iso(to), days: w * 7, weeks: w });
      from = to + 1;
    });
  }
  const quarters: Quarter[] = [1, 2, 3, 4].map((q) => {
    const ps = periods.filter((p) => p.quarter === q);
    const qDays = ps.reduce((a, p) => a + p.days, 0);
    return { quarter: q, start: ps[0].start, end: ps[ps.length - 1].end, days: qDays, weeks: rule.kind === "fixed-date" ? null : qDays / 7 };
  });
  return { year: label, start: iso(start), end: iso(end), days, weeks: rule.kind === "fixed-date" ? null : days / 7, quarters, periods };
}

/** The label of the fiscal year a date falls in. */
export function fiscalYearOf(cal: FiscalCalendar, date: string): number {
  const n = day(date);
  const guess = Number(date.slice(0, 4)) - offset(cal);
  for (const label of [guess - 1, guess, guess + 1, guess + 2]) {
    const [s, e] = bounds(cal, label);
    if (n >= s && n <= e) return label;
  }
  throw new Error(`no fiscal year holds ${date}`); // Unreachable: consecutive years tile the calendar.
}

/** The fiscal year, quarter and period a date falls in, with the period's start and end. */
export function placeOf(cal: FiscalCalendar, date: string): DatePlace {
  const fy = fiscalYear(cal, fiscalYearOf(cal, date));
  const n = day(date);
  const p = fy.periods.find((x) => n >= day(x.start) && n <= day(x.end));
  if (!p) throw new Error(`no period of fiscal ${fy.year} holds ${date}`); // Unreachable: periods tile the year.
  return { date, year: fy.year, quarter: p.quarter, period: p.period, period_start: p.start, period_end: p.end };
}

/** True when fiscal year label of a 52-53-week calendar has 53 weeks. A fixed-date year never does. */
export const has53Weeks = (cal: FiscalCalendar, label: number): boolean => fiscalYear(cal, label).weeks === 53;

/** The labels from first to last, inclusive, whose year has 53 weeks. */
export function yearsWith53Weeks(cal: FiscalCalendar, first: number, last: number): number[] {
  const out: number[] = [];
  for (let y = first; y <= last; y++) if (has53Weeks(cal, y)) out.push(y);
  return out;
}

/**
 * What is wrong with a calendar beyond its schema: a fixed date its month never has, and a year whose periods do not
 * tile it (checked over the years around label). Empty when it is sound.
 */
export function calendarProblems(cal: FiscalCalendar, around: number): string[] {
  const rule = cal.year_end;
  if (rule.kind === "fixed-date" && rule.day > (rule.month === 2 ? 29 : daysInMonth(2001, rule.month))) return [`year_end: month ${rule.month} has no day ${rule.day}`];
  if (rule.kind === "fixed-date" && cal.quarter_pattern) return ["quarter_pattern: only a 52-53-week year takes a quarter pattern"];
  const out: string[] = [];
  for (let y = around - 3; y <= around + 3; y++) {
    const fy = fiscalYear(cal, y);
    if (fy.weeks !== null && fy.weeks !== 52 && fy.weeks !== 53) out.push(`fiscal ${y}: ${fy.days} days is not 52 or 53 weeks`);
    let next = day(fy.start);
    for (const p of fy.periods) {
      if (day(p.start) !== next) out.push(`fiscal ${y} period ${p.period}: starts ${p.start}, not the day after the period before`);
      next = day(p.end) + 1;
    }
    if (next !== day(fy.end) + 1) out.push(`fiscal ${y}: its periods end ${iso(next - 1)}, not on the year end ${fy.end}`);
    if (iso(day(fy.end) + 1) !== fiscalYear(cal, y + 1).start) out.push(`fiscal ${y + 1}: does not start the day after fiscal ${y} ends`);
  }
  return out;
}
