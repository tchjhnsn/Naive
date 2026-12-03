// Tests the fiscal calendar (EE-292, packages/naive/src/engine/fiscal-calendar.ts) against published fiscal years:
// NVIDIA's (the last Sunday of January, named by the year it ends in), whose fiscal 2026 ran from January 27, 2025 to
// January 25, 2026 and whose fiscal 2021 was a 53-week year; the NRF retail 4-5-4 calendar (the Saturday nearest January
// 31, named by the year it starts in), whose 2023 was a 53-week year ending February 3, 2024; a June 30 year (fiscal 2026
// from July 1, 2025); a September 30 year; a February year end in a leap year; and a nearest rule that ends a year in the
// next month. Every expected date comes from the calendar or the company's filing, never from this module.
//
//   node packages/naive/src/engine/fiscal-calendar-test.ts

import { calendarProblems, fiscalYear, fiscalYearOf, has53Weeks, placeOf, yearsWith53Weeks } from "./fiscal-calendar.ts";
import type { FiscalCalendar } from "../records/types/records.d.ts";

let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

const nvidia: FiscalCalendar = { year_end: { kind: "52-53-week", month: 1, weekday: "sunday", rule: "last" }, year_named_by: "end", accounting_method: "accrual" };
const nrf: FiscalCalendar = { year_end: { kind: "52-53-week", month: 1, weekday: "saturday", rule: "nearest" }, quarter_pattern: "4-5-4", year_named_by: "start", accounting_method: "accrual" };
const june: FiscalCalendar = { year_end: { kind: "fixed-date", month: 6, day: 30 }, accounting_method: "accrual" };

const fy26 = fiscalYear(nvidia, 2026);
t("NVIDIA fiscal 2026 runs from 2025-01-27 to 2026-01-25, 52 weeks", fy26.start === "2025-01-27" && fy26.end === "2026-01-25" && fy26.weeks === 52, fy26);
t("NVIDIA fiscal 2025 ended 2025-01-26", fiscalYear(nvidia, 2025).end === "2025-01-26");
const fy21 = fiscalYear(nvidia, 2021);
t("NVIDIA fiscal 2021 runs from 2020-01-27 to 2021-01-31, 53 weeks", fy21.start === "2020-01-27" && fy21.end === "2021-01-31" && fy21.weeks === 53 && has53Weeks(nvidia, 2021), fy21);
t("NVIDIA's 53-week years from 2015 to 2030 are fiscal 2016, 2021 and 2027", same(yearsWith53Weeks(nvidia, 2015, 2030), [2016, 2021, 2027]), yearsWith53Weeks(nvidia, 2015, 2030));
t("with no pattern, NVIDIA's periods are its quarters, 13 weeks each", same(fy26.periods.map((p) => p.weeks), [13, 13, 13, 13]) && fy26.quarters[0].end === "2025-04-27", fy26.periods);
t("with no pattern, a 53-week year's fourth quarter is 14 weeks", same(fy21.quarters.map((q) => q.weeks), [13, 13, 13, 14]), fy21.quarters);
t("2026-01-25 is the last day of NVIDIA fiscal 2026, and 2026-01-26 the first of fiscal 2027", fiscalYearOf(nvidia, "2026-01-25") === 2026 && fiscalYearOf(nvidia, "2026-01-26") === 2027);
t("2025-06-15 falls in NVIDIA fiscal 2026, second quarter", same(placeOf(nvidia, "2025-06-15"), { date: "2025-06-15", year: 2026, quarter: 2, period: 2, period_start: "2025-04-28", period_end: "2025-07-27" }), placeOf(nvidia, "2025-06-15"));

const r25 = fiscalYear(nrf, 2025);
t("NRF 2025 runs from 2025-02-02 to 2026-01-31, named by the year it starts in", r25.start === "2025-02-02" && r25.end === "2026-01-31" && r25.weeks === 52, r25);
t("NRF 2025's 4-5-4 months: February 2 to March 1, March 2 to April 5, April 6 to May 3", same(r25.periods.slice(0, 3).map((p) => [p.start, p.end, p.weeks]), [["2025-02-02", "2025-03-01", 4], ["2025-03-02", "2025-04-05", 5], ["2025-04-06", "2025-05-03", 4]]), r25.periods.slice(0, 3));
const r23 = fiscalYear(nrf, 2023);
t("NRF 2023 is 53 weeks, ending 2024-02-03, its extra week in January (December 31 to February 3)", r23.weeks === 53 && r23.end === "2024-02-03" && same([r23.periods[11].start, r23.periods[11].weeks], ["2023-12-31", 5]), r23.periods[11]);
t("a 4-5-4 year has twelve periods and four 13-week quarters", r25.periods.length === 12 && same(r25.quarters.map((q) => q.weeks), [13, 13, 13, 13]));
t("2026-01-15 falls in NRF 2025, period 12", placeOf(nrf, "2026-01-15").year === 2025 && placeOf(nrf, "2026-01-15").period === 12, placeOf(nrf, "2026-01-15"));

const j26 = fiscalYear(june, 2026);
t("a June 30 year: fiscal 2026 runs from 2025-07-01 to 2026-06-30 in twelve calendar months", j26.start === "2025-07-01" && j26.end === "2026-06-30" && j26.weeks === null && j26.periods.length === 12 && j26.periods[1].start === "2025-08-01" && j26.periods[1].end === "2025-08-31", j26.periods.slice(0, 2));
t("2025-09-15 falls in fiscal 2026, first quarter, period 3", same(placeOf(june, "2025-09-15"), { date: "2025-09-15", year: 2026, quarter: 1, period: 3, period_start: "2025-09-01", period_end: "2025-09-30" }), placeOf(june, "2025-09-15"));
const sept: FiscalCalendar = { year_end: { kind: "fixed-date", month: 9, day: 30 }, accounting_method: "cash" };
t("a September 30 year: fiscal 2026 runs from 2025-10-01 to 2026-09-30", fiscalYear(sept, 2026).start === "2025-10-01" && fiscalYear(sept, 2026).end === "2026-09-30");
const feb: FiscalCalendar = { year_end: { kind: "fixed-date", month: 2, day: 28 }, accounting_method: "accrual" };
t("a February 28 year end means the last day of February, so fiscal 2028 ends 2028-02-29", fiscalYear(feb, 2028).end === "2028-02-29" && fiscalYear(feb, 2027).end === "2027-02-28");
const mid: FiscalCalendar = { year_end: { kind: "fixed-date", month: 3, day: 15 }, accounting_method: "accrual" };
const m26 = fiscalYear(mid, 2026);
t("a March 15 year: periods end on the 15th, from 2025-03-16 to 2025-04-15 first", m26.start === "2025-03-16" && m26.periods[0].end === "2025-04-15" && m26.periods[11].end === "2026-03-15", m26.periods[0]);
const dec: FiscalCalendar = { year_end: { kind: "52-53-week", month: 12, weekday: "saturday", rule: "nearest" }, quarter_pattern: "4-4-5", accounting_method: "accrual" };
t("the Saturday nearest December 31, 2026 is January 2, 2027, so fiscal 2026 ends in the next month, 52 weeks from 2026-01-04", fiscalYear(dec, 2026).end === "2027-01-02" && fiscalYear(dec, 2026).start === "2026-01-04" && fiscalYear(dec, 2026).weeks === 52, fiscalYear(dec, 2026));
t("fiscal 2025 of that calendar runs from 2024-12-29 to 2026-01-03, 53 weeks, its 4-4-5 December period 6 weeks", fiscalYear(dec, 2025).start === "2024-12-29" && fiscalYear(dec, 2025).end === "2026-01-03" && fiscalYear(dec, 2025).weeks === 53 && fiscalYear(dec, 2025).periods[11].weeks === 6, fiscalYear(dec, 2025));
t("a calendar December year is named the same either way", fiscalYear({ ...dec, year_named_by: "start" }, 2026).end === "2027-01-02");

for (const [name, cal] of [["NVIDIA", nvidia], ["NRF", nrf], ["June 30", june], ["March 15", mid], ["December nearest", dec]] as const)
  t(`${name}: consecutive years and their periods tile the calendar`, calendarProblems(cal, 2026).length === 0, calendarProblems(cal, 2026));
t("February 30 is refused", calendarProblems({ year_end: { kind: "fixed-date", month: 2, day: 30 }, accounting_method: "cash" }, 2026).length === 1);
t("a quarter pattern on a fixed-date year is refused", calendarProblems({ ...june, quarter_pattern: "4-4-5" }, 2026).length === 1);
let threw = false;
try { placeOf(june, "2026-02-30"); } catch { threw = true; }
t("a date that is not a calendar date throws", threw);

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passed");
