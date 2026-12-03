// The standard financial statements (EE-299): the balance sheet, the income statement, the statement of cash flows and
// the statement of changes in equity, laid out from the catalog Naive ships and filled from a business's own financial
// facts (EE-290).
//
//   statementCatalog()                 the catalog, packages/naive/src/functions/finance/statements.json
//   statement(c, "balance-sheet")      one statement, or null
//   statementOf(s, files, { scenario })  the statement for the period the facts cover, row by row
//   statementTable(render)             those rows as a Markdown table
//
// Nothing is computed. A line's value is a fact the business reported for that line's concept, with no dimension
// members (a dimensioned fact is a breakdown of a line, not the line), in the scenario asked for and in the one period
// the statement is drawn for. A line with no such fact is a hole and is left empty: a total is a reported fact like any
// other, so no figure here is ever added up by Naive.
//
// Everything but statementCatalog() is pure. The I/O is packages/naive/src/engine/render-document.ts, which reads the
// facts as a document section's records and renders the statement through packages/naive/src/engine/documents.ts.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { FinancialFacts, StatementCatalog } from "../records/types/records.d.ts";

const root = new URL("../../../..", import.meta.url).pathname;
export const STATEMENTS = "packages/naive/src/functions/finance/statements.json";

export type Statement = StatementCatalog["statements"][number];
export type Line = Statement["lines"][number];
export type Fact = FinancialFacts["facts"][number];
export type Scenario = Fact["scenario"];

const cache = new Map<string, StatementCatalog>();
/** The catalog Naive ships, read once per path. */
export function statementCatalog(at: string = root): StatementCatalog {
  const got = cache.get(at);
  if (got) return got;
  const c = JSON.parse(readFileSync(join(at, STATEMENTS), "utf8")) as StatementCatalog;
  cache.set(at, c);
  return c;
}

export const statement = (c: StatementCatalog, id: string): Statement | null => c.statements.find((s) => s.id === id) ?? null;

/** The period a statement is drawn for: an instant, or a duration the facts share. */
export type StatementPeriod = { instant: string } | { start: string; end: string };
const isInstant = (p: StatementPeriod): p is { instant: string } => "instant" in p;

/** One line of a rendered statement: the catalog's line, the fact that filled it, and the figure as a reader sees it. */
export type StatementRow = {
  line: Line;
  /** The value as the fact reports it, before the negated role flips it, or null when no fact fills the line. */
  value: number | null;
  unit: string | null;
  /** The facts file the value came from, as a logical path, or null. */
  path: string | null;
  /** The figure as the statement shows it: grouped, in parentheses when it reads as a deduction, empty for a hole. */
  text: string;
  /** True for a heading, which reports nothing and is never a hole. */
  heading: boolean;
};

/** A statement drawn for one period: its rows in the catalog's order, and the lines no fact filled. */
export type StatementRender = {
  statement: Statement;
  scenario: Scenario;
  period: StatementPeriod | null;
  /** The period as a reader names it: "Three months ended September 30, 2026", or "September 30, 2026". */
  label: string;
  /** The ISO 4217 code every money fact in the statement shares, or null when they differ or there are none. */
  currency: string | null;
  rows: StatementRow[];
  /** The logical paths of the facts files the values came from, each once, in the order they were read. */
  paths: string[];
  /** The labels of the lines that report a concept and have no fact. */
  missing: string[];
};

/** A facts record as the render reads it: its logical path and its parsed body. */
export type FactsFile = { path: string; body: unknown };

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);

/** Every fact of every facts file, each with the file it came from. A file that is not a facts record gives none. */
export function factsIn(files: readonly FactsFile[]): { path: string; fact: Fact }[] {
  return files.flatMap(({ path, body }) =>
    isObject(body) && Array.isArray(body.facts)
      ? body.facts.flatMap((f: unknown) => (isObject(f) && typeof f.concept === "string" && typeof f.value === "number" ? [{ path, fact: f as unknown as Fact }] : []))
      : []);
}

/** True when a fact is the line itself and not a breakdown of it: XBRL reports a statement line with no members. */
const whole = (f: Fact): boolean => Object.keys(f.dimensions ?? {}).length === 0;
const factPeriod = (f: Fact): StatementPeriod => f.period as StatementPeriod;
const samePeriod = (a: StatementPeriod, b: StatementPeriod): boolean =>
  isInstant(a) && isInstant(b) ? a.instant === b.instant : !isInstant(a) && !isInstant(b) && a.start === b.start && a.end === b.end;
/** The day before a date, which is where XBRL puts the opening balance of a period. */
export const dayBefore = (date: string): string => {
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return date;
  d.setUTCDate(d.getUTCDate() - 1);
  return d.toISOString().slice(0, 10);
};

/** The concepts a statement reports in its own period, so period-start and period-end lines never choose the period. */
const periodConcepts = (s: Statement): Set<string> =>
  new Set(s.lines.flatMap((l) => (l.concept && l.role !== "period-start" && l.role !== "period-end" ? [l.concept] : [])));

/**
 * The period a statement is drawn for: the latest period among the facts that report one of its lines in the scenario
 * asked for, by the end of a duration or by the instant. Null when no fact reports any of its lines.
 */
export function latestPeriod(s: Statement, facts: readonly { fact: Fact }[], scenario: Scenario): StatementPeriod | null {
  const concepts = periodConcepts(s);
  const want = s.period_type;
  let best: StatementPeriod | null = null;
  for (const { fact } of facts) {
    if (!concepts.has(fact.concept) || fact.scenario !== scenario || !whole(fact)) continue;
    const p = factPeriod(fact);
    if (isInstant(p) !== (want === "instant")) continue;
    const at = isInstant(p) ? p.instant : p.end;
    const sofar = best === null ? null : isInstant(best) ? best.instant : best.end;
    if (sofar === null || at > sofar) best = p;
  }
  return best;
}

/** The period one line reads: its own instant for a period-start or period-end line, else the statement's period. */
const linePeriods = (l: Line, period: StatementPeriod): StatementPeriod[] => {
  if (isInstant(period)) return [period];
  if (l.role === "period-start") return [{ instant: dayBefore(period.start) }, { instant: period.start }];
  if (l.role === "period-end") return [{ instant: period.end }];
  return [period];
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** A date as a reader says it: 2026-09-30 is September 30, 2026. */
export const longDate = (date: string): string => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(date);
  return m ? `${MONTHS[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}` : date;
};
const WORDS = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve"];
const lastOfMonth = (date: string): boolean => {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.getUTCDate() === 1;
};

/**
 * The period as a statement names it: "September 30, 2026" for an instant, "Year ended September 30, 2026" or
 * "Three months ended September 30, 2026" for a duration of whole months, and the two dates otherwise.
 */
export function periodLabel(period: StatementPeriod | null): string {
  if (!period) return "No period";
  if (isInstant(period)) return longDate(period.instant);
  const [s, e] = [period.start, period.end];
  const months = (Number(e.slice(0, 4)) - Number(s.slice(0, 4))) * 12 + (Number(e.slice(5, 7)) - Number(s.slice(5, 7))) + 1;
  if (s.slice(8) !== "01" || !lastOfMonth(e) || months < 1) return `${longDate(s)} to ${longDate(e)}`;
  if (months === 12) return `Year ended ${longDate(e)}`;
  return `${months <= 12 ? WORDS[months] : months} month${months === 1 ? "" : "s"} ended ${longDate(e)}`;
}

/** The ISO 4217 code of a money unit, or null when the unit is not money. */
export const currencyOf = (unit: string): string | null => (unit.startsWith("iso4217:") ? unit.slice("iso4217:".length) : null);

/**
 * A figure as a statement shows it: grouped by thousands, and in parentheses when it reads as a deduction. A negated
 * or negated-total line flips the sign, which is what the XBRL negated label role does, so an expense reported as a
 * positive debit is shown as the deduction it is.
 */
export function figure(value: number, unit: string, role: Line["role"]): string {
  const shown = role === "negated" || role === "negated-total" ? -value : value;
  const money = currencyOf(unit) !== null;
  const digits = money ? (Number.isInteger(shown) ? 0 : 2) : Math.abs(shown) < 1 ? 2 : 0;
  const text = Math.abs(shown).toLocaleString("en-US", { minimumFractionDigits: digits, maximumFractionDigits: Math.max(digits, 2) });
  return shown < 0 ? `(${text})` : text;
}

/**
 * One statement drawn from a business's facts: the catalog's lines in order, each filled by the fact that reports its
 * concept, with no dimension members, in the scenario asked for and in the statement's period. A line with no such
 * fact is left empty and named in `missing`. Pure.
 */
export function statementOf(s: Statement, files: readonly FactsFile[], { scenario = "actual" as Scenario } = {}): StatementRender {
  const facts = factsIn(files);
  const period = latestPeriod(s, facts, scenario);
  const paths: string[] = [];
  const missing: string[] = [];
  const rows: StatementRow[] = s.lines.map((line) => {
    if (!line.concept) return { line, value: null, unit: null, path: null, text: "", heading: true };
    const wanted = period ? linePeriods(line, period) : [];
    const hit = facts.find(({ fact }) => fact.concept === line.concept && fact.scenario === scenario && whole(fact)
      && wanted.some((p) => samePeriod(p, factPeriod(fact))));
    if (!hit) { missing.push(line.label); return { line, value: null, unit: null, path: null, text: "", heading: false }; }
    if (!paths.includes(hit.path)) paths.push(hit.path);
    return { line, value: hit.fact.value, unit: hit.fact.unit, path: hit.path, text: figure(hit.fact.value, hit.fact.unit, line.role), heading: false };
  });
  const currencies = new Set(rows.flatMap((r) => (r.unit ? [currencyOf(r.unit)] : [])).filter((c): c is string => c !== null));
  return { statement: s, scenario, period, label: periodLabel(period), currency: currencies.size === 1 ? [...currencies][0] : null, rows, paths, missing };
}

/** A line's label as the table shows it: indented under the lines above it, and in bold for a heading or a total. */
export function rowLabel(row: StatementRow): string {
  const indent = "&nbsp;".repeat(row.line.level * 2);
  const strong = row.heading || row.line.role === "total" || row.line.role === "negated-total";
  return `${indent}${strong ? `**${row.line.label}**` : row.line.label}`;
}

/**
 * A rendered statement as a Markdown table: one row per line, the figures in one column headed by the period and the
 * currency. A line no fact filled is empty, never filled in. Pure.
 */
export function statementTable(r: StatementRender): string[] {
  const head = `${r.label}${r.currency ? ` (${r.currency})` : ""}`;
  return [
    `| ${r.statement.name} | ${head} |`,
    "| --- | ---: |",
    ...r.rows.map((row) => {
      const strong = row.line.role === "total" || row.line.role === "negated-total";
      return `| ${rowLabel(row)} | ${row.text && strong ? `**${row.text}**` : row.text} |`;
    }),
  ];
}
