// Tests the statement engine (EE-299): the period a statement is drawn for, the fact that fills each line, the
// figure a reader sees, the table, and the generator's format. Everything here is pure, so no venture is on disk.
//
//   node packages/naive/src/engine/statements-test.ts

import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  currencyOf, dayBefore, factsIn, figure, latestPeriod, longDate, periodLabel, rowLabel, statement, statementCatalog,
  statementOf, statementTable, STATEMENTS, type FactsFile, type Statement,
} from "./statements.ts";
import { draft, format } from "./generators/statement-catalog.ts";
import type { StatementCatalog } from "../records/types/records.d.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };

const catalog = statementCatalog(repo);
const bs = statement(catalog, "balance-sheet") as Statement;
const is = statement(catalog, "income-statement") as Statement;
const soce = statement(catalog, "statement-of-changes-in-equity") as Statement;

t("the catalog reads from the shipped file", catalog.statements.length === 4);
t("a statement the catalog lacks is null", statement(catalog, "trial-balance") === null);

const Q3 = { start: "2026-07-01", end: "2026-09-30" };
const usd = (id: string, concept: string, value: number, period: unknown, extra: Record<string, unknown> = {}) =>
  ({ id, concept, value, unit: "iso4217:USD", decimals: 0, period, scenario: "actual", ...extra });
const file = (path: string, facts: unknown[]): FactsFile => ({ path, body: { id: "x", facts } });

// Reading facts.
t("a file that is not a facts record gives no facts", factsIn([{ path: "a.json", body: { hello: 1 } }]).length === 0);
t("a fact with no numeric value is left out", factsIn([file("a.json", [{ concept: "us-gaap:Assets", value: "lots" }])]).length === 0);

// The period.
const periodFacts = factsIn([file("f.json", [
  usd("a", "us-gaap:Assets", 100, { instant: "2026-06-30" }),
  usd("b", "us-gaap:Assets", 120, { instant: "2026-09-30" }),
  usd("c", "us-gaap:Assets", 999, { instant: "2026-12-31" }, { scenario: "forecast" }),
])]);
t("the period is the latest among the facts that report the statement's lines",
  JSON.stringify(latestPeriod(bs, periodFacts, "actual")) === JSON.stringify({ instant: "2026-09-30" }));
t("a fact of another scenario never sets the period",
  JSON.stringify(latestPeriod(bs, periodFacts, "forecast")) === JSON.stringify({ instant: "2026-12-31" }));
t("no fact reporting any line means no period", latestPeriod(is, periodFacts, "actual") === null);
t("a period-end line never chooses the period",
  latestPeriod(soce, factsIn([file("f.json", [usd("a", "us-gaap:StockholdersEquity", 10, { instant: "2026-09-30" })])]), "actual") === null);

// Dates and labels.
t("the day before a date", dayBefore("2026-07-01") === "2026-06-30" && dayBefore("2026-01-01") === "2025-12-31");
t("a date as a reader says it", longDate("2026-09-30") === "September 30, 2026");
t("an instant is labelled by its date", periodLabel({ instant: "2026-09-30" }) === "September 30, 2026");
t("a quarter is labelled in months", periodLabel(Q3) === "Three months ended September 30, 2026");
t("a year is labelled as a year", periodLabel({ start: "2026-01-01", end: "2026-12-31" }) === "Year ended December 31, 2026");
t("a period of odd dates is labelled by both dates",
  periodLabel({ start: "2026-07-15", end: "2026-09-30" }) === "July 15, 2026 to September 30, 2026");
t("no period says so", periodLabel(null) === "No period");

// Figures.
t("money is grouped and whole", figure(18450, "iso4217:USD", undefined) === "18,450");
t("a negative figure reads as a deduction", figure(-12000, "iso4217:USD", undefined) === "(12,000)");
t("a negated role flips a positive expense into a deduction", figure(2340, "iso4217:USD", "negated") === "(2,340)");
t("a negated role flips a negative back", figure(-2340, "iso4217:USD", "negated-total") === "2,340");
t("a share keeps its decimals", figure(0.9, "pure", undefined) === "0.90");
t("a currency unit reads its ISO 4217 code", currencyOf("iso4217:USD") === "USD" && currencyOf("pure") === null);

// One statement rendered.
const books: FactsFile[] = [file("finance/facts/2026-q3.json", [
  usd("rev", "us-gaap:Revenues", 23400, Q3),
  usd("cos", "us-gaap:CostOfGoodsAndServicesSold", 2340, Q3),
  usd("gp", "us-gaap:GrossProfit", 21060, Q3),
  usd("ni", "us-gaap:NetIncomeLoss", 18327, Q3),
  // A dimensioned fact is a breakdown of a line, not the line.
  usd("rev-product", "us-gaap:Revenues", 21404, Q3, { dimensions: { product: "monthly-coaching" } }),
  // Another scenario never fills an actual line.
  usd("rev-forecast", "us-gaap:Revenues", 34500, { start: "2026-10-01", end: "2026-12-31" }, { scenario: "forecast" }),
])];
const r = statementOf(is, books);
const row = (id: string) => r.rows.find((x) => x.line.id === id);
t("the period is the one the facts cover", r.label === "Three months ended September 30, 2026");
t("the currency every money fact shares", r.currency === "USD");
t("a line is filled by the fact that reports its concept", row("revenues")?.value === 23400);
t("a dimensioned fact never fills a line", row("revenues")?.path === "finance/facts/2026-q3.json" && r.rows.filter((x) => x.value === 21404).length === 0);
t("a fact of another scenario never fills an actual line", r.rows.every((x) => x.value !== 34500));
t("an expense reported as a positive debit shows as a deduction", row("cost-of-sales")?.text === "(2,340)");
t("a heading reports nothing and is never a hole", row("operating-expenses-heading")?.heading === true && !r.missing.includes("Operating expenses"));
t("a line no fact reports is empty, never filled in", row("research-and-development")?.text === "" && r.missing.includes("Research and development"));
t("the files the values came from are named once each", JSON.stringify(r.paths) === JSON.stringify(["finance/facts/2026-q3.json"]));
t("nothing is added up: a total with no fact stays a hole", row("operating-income")?.value === null);

// Period-start and period-end read the instants at each end.
const equity = statementOf(soce, [file("f.json", [
  usd("ni", "us-gaap:NetIncomeLoss", 18327, Q3),
  usd("open", "us-gaap:StockholdersEquity", 9723, { instant: "2026-06-30" }),
  usd("close", "us-gaap:StockholdersEquity", 16050, { instant: "2026-09-30" }),
])]);
t("a period-start line reads the instant the day before the period opens",
  equity.rows.find((x) => x.line.id === "equity-at-start")?.value === 9723);
t("a period-end line reads the instant the period closes",
  equity.rows.find((x) => x.line.id === "equity-at-end")?.value === 16050);
t("an opening balance dated the first day of the period is read too",
  statementOf(soce, [file("f.json", [
    usd("ni", "us-gaap:NetIncomeLoss", 1, Q3),
    usd("open", "us-gaap:StockholdersEquity", 500, { instant: "2026-07-01" }),
  ])]).rows.find((x) => x.line.id === "equity-at-start")?.value === 500);

// No facts at all.
const empty = statementOf(bs, []);
t("with no facts there is no period and every reporting line is missing",
  empty.period === null && empty.currency === null && empty.missing.length === bs.lines.filter((l) => l.concept).length);
t("with no facts no row carries a figure", empty.rows.every((x) => x.text === ""));

// The table.
const table = statementTable(equity);
t("the table heads the figures with the period and the currency", table[0] === "| Statement of changes in equity | Three months ended September 30, 2026 (USD) |");
t("the figures are right aligned", table[1] === "| --- | ---: |");
t("a total is bold", statementTable(r).some((l) => l.includes("**21,060**")));
t("a line is indented under the lines above it", rowLabel(equity.rows[1]).startsWith("&nbsp;&nbsp;"));
t("the table has one row per line", table.length === equity.rows.length + 2);

// The generator and the shipped file.
const shipped = JSON.parse(readFileSync(join(repo, STATEMENTS), "utf8")) as StatementCatalog;
t("the shipped file is what the generator's format writes", format(shipped) === readFileSync(join(repo, STATEMENTS), "utf8"));
const drafted = draft({ statements: shipped.statements });
t("the generator drafts the shipped catalog", drafted.ok && JSON.stringify(drafted.draft) === JSON.stringify(shipped), drafted.errors);
const twice = draft({ statements: [shipped.statements[0], shipped.statements[0]] });
t("the generator refuses a statement listed twice", !twice.ok && twice.errors.some((e) => /statement balance-sheet is listed twice/.test(e)), twice.errors);
const lineTwice = draft({ statements: [{ ...shipped.statements[0], lines: [shipped.statements[0].lines[0], shipped.statements[0].lines[0]] }] });
t("the generator refuses a line listed twice", !lineTwice.ok && lineTwice.errors.some((e) => /lists the line assets-heading twice/.test(e)), lineTwice.errors);

console.log(failed ? `\n${failed} failed` : "\nall passed");
if (failed) process.exitCode = 1;
