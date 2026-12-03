// The data room of an observed business: one layout for every business, built on each read from its records and
// never stored (data-room.json says which documents exist and what each is built from). The overview comes first,
// then Naive's 13 functions in APQC order, each holding the documents its records fill. A document with nothing to
// show is a gap with its reason, and a function with no document is a gap too, never left out. Every statement
// carries the filing and the characters it was read from. Pure apart from reading data-room.json once.

import { readFileSync } from "node:fs";
import type { Citation, Fact, Measure, ObservedSource, Person, SourceDocument } from "./source.ts";

export type Kind = "register" | "ledger" | "guide" | "assessment" | "source";
type Line = { label: string; concepts: string[]; total?: boolean; unit?: string };
type DocDef = {
  id: string; function: string; kind: Kind; title: string; lede: string; build: string; gap: string;
  elements?: string[]; owner?: string; rest?: boolean; withListing?: boolean; period?: "duration" | "instant"; lines?: Line[]; concepts?: string[]; forms?: string[]; organizations?: boolean;
};

type Catalog = { kinds: unknown; functions: unknown; documents: unknown };
const catalog = JSON.parse(readFileSync(new URL("./data-room.json", import.meta.url), "utf8")) as Catalog;

export const KINDS = catalog.kinds as Record<Kind, string>;
export const FUNCTIONS = catalog.functions as { id: string; label: string; description: string }[];
const DOCS = catalog.documents as DocDef[];

export type Cell = string | number | null;
export type Block =
  | { type: "facts"; rows: { label: string; value: string; cite?: Citation }[] }
  | { type: "table"; caption?: string; unit?: string; columns: string[]; rows: { label: string; cells: Cell[]; total?: boolean; unit?: string; cite?: Citation[] }[] }
  | { type: "statements"; items: { text: string; element: string; cite: Citation | null }[] }
  | { type: "files"; items: { title: string; form: string; date: string; url: string; document: string }[] }
  | { type: "gap"; text: string };

export interface DocumentSummary { id: string; function: string; kind: Kind; title: string; lede: string; gap: boolean; count: number }
export interface RenderedDocument extends DocumentSummary { blocks: Block[] }
export interface DataRoom {
  business: { id: string; name: string; tickers: string[]; exchanges: string[]; naics: string; naicsTitle: string; location: string };
  overview: { stats: { label: string; value: string; key?: boolean }[]; card: { label: string; value: string }[]; revenue: { year: string; revenue: number | null; netIncome: number | null }[]; counts: { filings: number; documents: number; measures: number; facts: number; people: number } };
  functions: { id: string; label: string; description: string; documents: DocumentSummary[] }[];
  gaps: { function: string; document: string; title: string; reason: string }[];
}

const day = 864e5;
const span = (m: Measure) => m.start && m.end ? (Date.parse(m.end) - Date.parse(m.start)) / day : 0;
const annual = (m: Measure) => { const d = span(m); return d >= 350 && d <= 380; };

/** The value to show for one concept and period: never a superseded figure when a current one exists, then the latest filed. */
function pick(ms: Measure[]): Measure | null {
  return [...ms].sort((a, b) => Number(a.superseded) - Number(b.superseded) || b.filed.localeCompare(a.filed))[0] ?? null;
}

/** The fiscal year ends a business has filed annual figures for, newest first. */
export function fiscalYearEnds(measures: Measure[]): string[] {
  const ends = new Set(measures.filter((m) => m.amount !== null && annual(m) && /^us-gaap:/.test(m.concept)).map((m) => m.end));
  return [...ends].sort().reverse();
}

const fy = (end: string) => `FY${end.slice(0, 4)}`;
const citeOf = (m: Measure): Citation => ({ document: m.accession, quote: `${m.concept} ${m.amount} ${m.unit}, ${m.start ? `${m.start} to ` : ""}${m.end}, ${m.form} filed ${m.filed}`, start: null, end: null, asOf: m.filed });

/** A column of a statement: the period its values cover and how it is headed. */
interface Period { label: string; matches: (m: Measure) => boolean }

/** One line's value for a period: the first of its concepts the business filed, so a renamed concept still fills the line. */
function lineValue(byConcept: Map<string, Measure[]>, line: Line, p: Period): Measure | null {
  for (const c of line.concepts) {
    const hit = pick((byConcept.get(c) ?? []).filter((m) => m.amount !== null && p.matches(m)));
    if (hit) return hit;
  }
  return null;
}

const quarter = (m: Measure) => { const d = span(m); return d >= 80 && d <= 100; };

/**
 * The columns of a statement: each fiscal year when annual figures were filed, else the latest quarters (or the
 * latest balance sheet dates) a newly listed company has filed so far, with a note saying which.
 */
function periodsOf(src: ObservedSource, period: "duration" | "instant", years: number): { periods: Period[]; note: string | null } {
  const ends = fiscalYearEnds(src.measures).slice(0, years);
  if (ends.length) return { periods: ends.map((e) => ({ label: fy(e), matches: (m) => m.end === e && (period === "instant" ? !m.start : annual(m)) })), note: null };
  const gaap = src.measures.filter((m) => m.amount !== null && /^us-gaap:/.test(m.concept));
  if (period === "instant") {
    const dates = [...new Set(gaap.filter((m) => !m.start).map((m) => m.end))].sort().reverse().slice(0, 8);
    return { periods: dates.map((e) => ({ label: e, matches: (m) => !m.start && m.end === e })), note: "No annual balance sheet is in XBRL yet; the balance sheet dates filed so far are shown." };
  }
  const spans = [...new Set(gaap.filter(quarter).map((m) => `${m.start}/${m.end}`))].sort((a, b) => b.split("/")[1].localeCompare(a.split("/")[1])).slice(0, 8);
  return { periods: spans.map((k) => { const [st, en] = k.split("/"); return { label: `Quarter to ${en}`, matches: (m: Measure) => m.start === st && m.end === en }; }), note: "No annual figures are in XBRL yet; the quarters filed so far are shown." };
}

const group = (measures: Measure[]) => { const g = new Map<string, Measure[]>(); for (const m of measures) { const l = g.get(m.concept); if (l) l.push(m); else g.set(m.concept, [m]); } return g; };

function annualTable(src: ObservedSource, def: DocDef, years = 10): Block[] {
  const { periods, note } = periodsOf(src, def.period ?? "duration", years);
  const by = group(src.measures);
  const rows = (def.lines ?? []).map((line) => {
    const hits = periods.map((p) => lineValue(by, line, p));
    return { label: line.label, total: line.total, ...(line.unit ? { unit: line.unit } : {}), cells: hits.map((h) => h?.amount ?? null), cite: hits.filter((h): h is Measure => h !== null).map(citeOf) };
  }).filter((r) => r.cells.some((c) => c !== null));
  if (!rows.length) return [{ type: "gap", text: def.gap }];
  return [...(note ? [{ type: "gap" as const, text: note }] : []), { type: "table", unit: "USD", columns: periods.map((p) => p.label), rows }];
}

function seriesTable(src: ObservedSource, def: DocDef): Block[] {
  const ms = src.measures.filter((m) => (def.concepts ?? []).includes(m.concept) && m.amount !== null);
  const byEnd = new Map<string, Measure[]>();
  for (const m of ms) byEnd.set(m.end, [...(byEnd.get(m.end) ?? []), m]);
  const rows = [...byEnd.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([end, list]) => { const m = pick(list) as Measure; return { label: end, cells: [m.amount, m.form] as Cell[], cite: [citeOf(m)] }; });
  if (!rows.length) return [{ type: "gap", text: def.gap }];
  return [{ type: "table", columns: ["Shares", "Reported in"], rows }];
}

function measuresTable(src: ObservedSource, def: DocDef): Block[] {
  const by = group(src.measures.filter((m) => m.amount !== null));
  const rows = [...by.entries()].map(([concept, list]) => {
    const latest = [...list].sort((a, b) => b.end.localeCompare(a.end) || b.filed.localeCompare(a.filed))[0];
    return { label: latest.label === concept ? concept : `${latest.label} (${concept})`, cells: [latest.amount, latest.unit, latest.end, list.length] as Cell[], cite: [citeOf(latest)] };
  }).sort((a, b) => a.label.localeCompare(b.label));
  if (!rows.length) return [{ type: "gap", text: def.gap }];
  return [{ type: "table", columns: ["Latest value", "Unit", "As of", "Times reported"], rows }];
}

const claimed = new Set(DOCS.flatMap((d) => d.elements ?? []));

function statementFacts(src: ObservedSource, def: DocDef): Fact[] {
  return src.facts.filter((f) => f.valueType !== "money" && f.evidence !== "xbrl" && f.current && (
    def.elements ? def.elements.includes(f.element) : f.owner === def.owner && (!def.rest || !claimed.has(f.element)) && !claimed.has(f.element)
  ));
}

function statements(src: ObservedSource, def: DocDef): Block[] {
  const facts = statementFacts(src, def);
  const blocks: Block[] = [];
  if (def.withListing && (src.entity.tickers.length || src.entity.exchanges.length)) blocks.push({ type: "facts", rows: [
    ...(src.entity.tickers.length ? [{ label: "Trading symbol", value: src.entity.tickers.join(", ") }] : []),
    ...(src.entity.exchanges.length ? [{ label: "Exchange", value: src.entity.exchanges.join(", ") }] : []),
  ] });
  const firms = def.organizations ? src.people.filter((p) => p.kind === "organization") : [];
  if (firms.length) blocks.push({ type: "table", columns: ["Role", "Times named"], rows: [...firms].sort((a, b) => a.role.localeCompare(b.role) || b.mentions - a.mentions).map((p) => ({ label: p.name, cells: [p.role, p.mentions], cite: p.citation ? [p.citation] : [] })) });
  if (facts.length) blocks.push({ type: "statements", items: facts.map((f) => ({ text: f.quote || f.value, element: f.element, cite: f.citation })) });
  if (!facts.length && !firms.length) blocks.push({ type: "gap", text: def.gap });
  return blocks;
}

function profile(src: ObservedSource, def: DocDef): Block[] {
  const e = src.entity;
  const rows = card(src).map((r) => ({ ...r }));
  const facts = src.facts.filter((f) => (def.elements ?? []).includes(f.element) && f.valueType === "text" && f.quote);
  return [{ type: "facts", rows }, ...(facts.length ? [{ type: "statements" as const, items: facts.map((f) => ({ text: f.quote, element: f.element, cite: f.citation })) }] : []), ...(e.name ? [] : [{ type: "gap" as const, text: def.gap }])];
}

function people(src: ObservedSource, def: DocDef): Block[] {
  const persons = src.people.filter((p) => p.kind === "person");
  if (!persons.length) return [{ type: "gap", text: def.gap }];
  const sorted = [...persons].sort((a: Person, b: Person) => a.role.localeCompare(b.role) || b.mentions - a.mentions || a.name.localeCompare(b.name));
  return [{ type: "table", columns: ["Role", "Since", "Times named"], rows: sorted.map((p) => ({ label: p.name, cells: [p.role, p.since || null, p.mentions], cite: p.citation ? [p.citation] : [] })) }];
}

function files(src: ObservedSource, def: DocDef): Block[] {
  const forms = new Set(def.forms ?? []);
  const items = src.documents.filter((d: SourceDocument) => forms.has(d.form) && d.role === "primary").sort((a, b) => b.date.localeCompare(a.date))
    .map((d) => ({ title: d.title && d.title !== d.form ? d.title : `${d.form} filed ${d.date}`, form: d.form, date: d.date, url: d.url, document: d.id }));
  return items.length ? [{ type: "files", items }] : [{ type: "gap", text: def.gap }];
}

function filings(src: ObservedSource, def: DocDef): Block[] {
  const rows = [...src.filings].sort((a, b) => b.date.localeCompare(a.date)).map((f) => ({ label: f.date, cells: [f.form, f.accession] as Cell[], cite: [{ document: f.accession, quote: f.url, start: null, end: null, asOf: f.date }] }));
  return rows.length ? [{ type: "table", columns: ["Form", "Accession"], rows }] : [{ type: "gap", text: def.gap }];
}

const BUILD: Record<string, (s: ObservedSource, d: DocDef) => Block[]> = { profile, statements, annual: annualTable, series: seriesTable, measures: measuresTable, people, files, filings };

const countOf = (blocks: Block[]): number => blocks.reduce((n, b) => n + (b.type === "table" ? b.rows.length : b.type === "statements" ? b.items.length : b.type === "files" ? b.items.length : b.type === "facts" ? b.rows.length : 0), 0);
const isGap = (blocks: Block[]) => blocks.every((b) => b.type === "gap");

/** One document of the business's data room, or null when the catalog has no such document. */
export function renderDocument(src: ObservedSource, id: string): RenderedDocument | null {
  const def = DOCS.find((d) => d.id === id);
  if (!def) return null;
  const blocks = BUILD[def.build](src, def);
  return { id: def.id, function: def.function, kind: def.kind, title: def.title, lede: def.lede, gap: isGap(blocks), count: countOf(blocks), blocks };
}

const money = (v: number | null) => v === null ? "Not filed" : `${v < 0 ? "-" : ""}$${(Math.abs(v) / 1e9 >= 1 ? `${(Math.abs(v) / 1e9).toFixed(1)}B` : `${(Math.abs(v) / 1e6).toFixed(1)}M`)}`;

/** The about card: the facts a reader checks first. A fact the records do not hold is left off, never guessed. */
export function card(src: ObservedSource): { label: string; value: string }[] {
  const e = src.entity;
  const home = [e.city, e.region, e.country && e.country !== "US" ? e.country : ""].filter(Boolean).join(", ");
  const fye = /^\d{4}$/.test(e.fiscalYearEnd) ? new Date(Date.UTC(2000, Number(e.fiscalYearEnd.slice(0, 2)) - 1, Number(e.fiscalYearEnd.slice(2)))).toLocaleDateString("en-US", { month: "long", day: "numeric", timeZone: "UTC" }) : "";
  return [
    ["Legal name", e.name], ["SEC CIK", e.cik], ["Trading symbol", e.tickers.join(", ")], ["Exchange", e.exchanges.join(", ")],
    ["Incorporated in", e.stateOfIncorporation], ["Headquarters", home], ["Industry (NAICS)", e.naics ? `${e.naics} ${e.naicsTitle}` : ""],
    ["SEC industry (SIC)", e.sic ? `${e.sic} ${e.sicDescription}` : ""], ["Fiscal year ends", fye], ["Filer category", e.category],
  ].filter(([, v]) => v).map(([label, value]) => ({ label, value }));
}

/** The whole data room: overview, the 13 functions with their documents, and every gap. */
export function dataRoom(src: ObservedSource): DataRoom {
  const docs = DOCS.map((d) => renderDocument(src, d.id) as RenderedDocument);
  const by = group(src.measures);
  const periods = periodsOf(src, "duration", 10).periods.reverse();
  const rev = DOCS.find((d) => d.id === "income-statement")?.lines ?? [];
  const net = rev.find((l) => l.label === "Net income") ?? rev[0];
  const revenue = rev.length ? periods.map((p) => ({ year: p.label, revenue: lineValue(by, rev[0], p)?.amount ?? null, netIncome: lineValue(by, net, p)?.amount ?? null })) : [];
  const last = [...revenue].reverse().find((r) => r.revenue !== null);
  const latestInstant = periodsOf(src, "instant", 1).periods[0];
  const assets = latestInstant ? lineValue(by, { label: "Total assets", concepts: ["us-gaap:Assets"] }, latestInstant)?.amount ?? null : null;
  const stats = last ? [
    { label: `revenue, ${last.year}`, value: money(last.revenue), key: true },
    { label: `net income, ${last.year}`, value: money(last.netIncome) },
    { label: `total assets, ${latestInstant?.label ?? last.year}`, value: money(assets) },
    { label: "SEC filings on record", value: src.filings.length.toLocaleString("en-US") },
  ] : [
    { label: "SEC filings on record", value: src.filings.length.toLocaleString("en-US"), key: true },
    { label: "documents kept as filed", value: src.documents.length.toLocaleString("en-US") },
  ];
  const e = src.entity;
  return {
    business: { id: src.id, name: e.name, tickers: e.tickers, exchanges: e.exchanges, naics: e.naics, naicsTitle: e.naicsTitle, location: [e.city, e.region].filter(Boolean).join(", ") },
    overview: { stats, card: card(src), revenue, counts: { filings: src.filings.length, documents: src.documents.length, measures: src.measures.length, facts: src.facts.length, people: src.people.length } },
    functions: FUNCTIONS.map((f) => ({ ...f, documents: docs.filter((d) => d.function === f.id).map(({ blocks: _b, ...s }) => s) })),
    gaps: [
      ...docs.filter((d) => d.gap).map((d) => ({ function: d.function, document: d.id, title: d.title, reason: (d.blocks[0] as { text: string }).text })),
      ...FUNCTIONS.filter((f) => !docs.some((d) => d.function === f.id)).map((f) => ({ function: f.id, document: "", title: f.label, reason: `Nothing in the filings has been assigned to ${f.label.toLowerCase()} yet.` })),
    ],
  };
}
