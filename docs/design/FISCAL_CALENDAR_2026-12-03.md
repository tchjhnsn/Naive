# Fiscal calendar

Date: 2026-12-03. Decision: EE-292. Builds on EE-014 (standards first), EE-125 (Effect for I/O) and EE-281 (one clock).

Torian asked for the standards Naive lacks, a fiscal calendar among them. A budget, a report and any financial fact name a period. Two businesses' "fiscal 2026" are the same span of days only when each says where its year ends, and the US tax rules and the retail calendar already say how. Naive adopts their terms.

## What it is

Read by Aristotle's four causes.

- **Material.** One record per business, `finance/fiscal-calendar.json`, holding a rule and nothing computed.
- **Formal.** The rule: when the year ends, how a 52-53-week year is cut into periods, which calendar year names a fiscal year, and the accounting method. The shape is the schema `packages/naive/src/records/fiscal-calendar.schema.json`.
- **Efficient.** The founder chooses it in the finance workflow 9.3.1 (step `accounting-policies`, APQC 9.3.1.2 Establish accounting policies). The finance agent may draft and write it, as the record is `writer: function`, and the gate treats the write as `legal-or-terms`.
- **Final.** Every period lines up: a date falls in exactly one fiscal year and one period, consecutive years tile the calendar, and a 52-53-week year matches the year a tax return or a retailer's report names.

## The data shape

```json
{
  "year_end": { "kind": "52-53-week", "month": 1, "weekday": "sunday", "rule": "last" },
  "quarter_pattern": "4-4-5",
  "year_named_by": "end",
  "accounting_method": "accrual",
  "adopted": "2026-04-01",
  "note": "why this calendar"
}
```

| Field | Values | Standard |
|---|---|---|
| `year_end.kind` | `fixed-date` or `52-53-week` | IRS Publication 538 (`irs-pub-538`): a calendar year, a fiscal year ending on a month's last day, or a 52-53-week year |
| `year_end.month`, `year_end.day` | a fixed date. February 28 and 29 both mean the last day of February | Publication 538 |
| `year_end.weekday`, `year_end.rule` | the weekday every year ends on, and `last` (its last occurrence in the month) or `nearest` (the one nearest the month's last day, up to three days into the next month) | Treasury Regulation 1.441-2 (`treas-reg-1-441-2`) |
| `quarter_pattern` | `4-4-5`, `4-5-4` or `5-4-4`, only on a 52-53-week year | NRF 4-5-4 Retail Calendar (`nrf-4-5-4-calendar`) |
| `year_named_by` | `end` (default) or `start` | `end` is how NVIDIA and most filers name a year, `start` is the NRF calendar's |
| `accounting_method` | `cash` or `accrual` | Publication 538, Accounting Methods. It names no currency |

The computed shapes, from `packages/naive/src/engine/fiscal-calendar.ts`, are never stored:

- `FiscalYear`: `{ year, start, end, days, weeks, quarters[], periods[] }`, every date an ISO 8601 calendar date.
- `Period`: `{ period, quarter, start, end, days, weeks }`. `weeks` is null in a fixed-date year.
- `DatePlace`: `{ date, year, quarter, period, period_start, period_end }`.

## The rules

- Fiscal year L ends on the year end tied to its month in calendar year L, or L + 1 when it is named by its start and does not end in December. It starts the day after year L - 1 ends.
- A 52-53-week year is 364 or 371 days. With a quarter pattern it has twelve periods. A 53-week year adds its week to the last period, as the NRF calendar does. With no pattern its periods are its four 13-week quarters, the last 14 weeks in a 53-week year.
- A fixed-date year has twelve periods. Each ends on the year end's day of its month, or on the month's last day when the year end is a month's last day, so a June 30 year cuts at every month end and a March 15 year on every 15th.
- Dates are days, never instants. Today comes from the one clock in the business's own zone (`localDate(now(), zoneOf(dir))`, `packages/naive/src/platform/clock.ts`), and this module says where today falls.

Checked against published years in `packages/naive/src/engine/fiscal-calendar-test.ts`: NVIDIA's fiscal 2026 ran from January 27, 2025 to January 25, 2026, its fiscal 2021 had 53 weeks, and its 53-week years from 2015 to 2030 are 2016, 2021 and 2027. NRF 2025 ran from February 2, 2025 to January 31, 2026, and NRF 2023 had 53 weeks ending February 3, 2024.

```mermaid
flowchart LR
  P[Founder] -->|chooses in workflow 9.3.1| R[finance/fiscal-calendar.json]
  A[finance-agent] -->|drafts, writes through the router| R
  R -->|read through VentureFs| F[engine/fiscal.ts]
  C[platform/clock.ts] -->|today in the business's zone| F
  F -->|calls| M[engine/fiscal-calendar.ts<br/>pure: fiscalYear, fiscalYearOf, placeOf, yearsWith53Weeks]
  F --> O[naive fiscal]
  R --> K[checks/check-fiscal-calendar.ts<br/>schema and calendarProblems]
  K --> N[naive check]
  M -. later units call it .-> X[financial facts, EE-290]
```

## What is built

- The record type, its schema, its generator (`packages/naive/src/engine/generators/fiscal-calendar.ts`), its route `finance/fiscal-calendar` in the finance package, a need-now prior from Beachhead, or sooner when raising.
- The pure module `packages/naive/src/engine/fiscal-calendar.ts`: `fiscalYear`, `fiscalYearOf`, `placeOf`, `has53Weeks`, `yearsWith53Weeks` and `calendarProblems`.
- `naive fiscal [periods] [--year <n>] [--date <YYYY-MM-DD>] [--weeks53 <first>-<last>] [--json]` (`packages/naive/src/engine/fiscal.ts`), which reads the record and prints a year's periods and where a date falls.
- `node packages/naive/src/checks/check-fiscal-calendar.ts <dir>`, which `naive check` runs.
- The finance workflow 9.3.1 writes it, the finance agent's write reach names it, and the general accounting skill says when to offer each kind of year.
- The Steadfast example keeps a December 31, cash method calendar, written through the router as a person.

## What is not built

- A change of year end and the short tax year it makes. The record holds one rule, so a business that changes its year end today rewrites every past period.
- A calendar per legal entity in a group, and consolidation across calendars.
- Holidays, working days and close calendars.
- A route that serves the periods. `naive fiscal` is a command only.
- Budgets, money summaries and financial facts reading their periods through this module. A budget still names calendar months.
