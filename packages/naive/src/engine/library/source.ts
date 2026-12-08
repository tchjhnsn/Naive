// Reads one business from a ventures-dataset folder (a full-records business folder: manifest.json, documents.csv,
// filings.csv, measures.csv and, when the dataset has written them, facts.csv, external-relationships.csv and
// people.csv) into one plain shape, so the index never cares which version of the dataset wrote the folder. Two
// spellings of documents.csv and measures.csv are in use (the older one names first_filed and amount, the newer one
// filing_date and value); both are read. Reading is an Effect over VentureFs (EE-125); everything else here is pure.

import { Effect } from "effect";
import { join } from "node:path";
import type { IoError, NotFound } from "../../core/effect/errors.ts";
import { VentureFs } from "../../core/effect/fs.ts";

export type Row = Record<string, string>;

/** RFC 4180 CSV: quoted fields, doubled quotes, commas and newlines inside quotes. The first line names the columns. */
export function parseCsv(text: string): Row[] {
  const rows: string[][] = [];
  let field = "", row: string[] = [], quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) {
      if (c === "\"") { if (text[i + 1] === "\"") { field += "\""; i++; } else quoted = false; } else field += c;
    } else if (c === "\"") quoted = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); field = "";
      if (row.length > 1 || row[0] !== "") rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== "" || row.length) { row.push(field); rows.push(row); }
  const [head, ...body] = rows;
  if (!head) return [];
  return body.map((r) => Object.fromEntries(head.map((h, i) => [h, r[i] ?? ""])));
}

export interface SourceDocument { id: string; form: string; kind: string; date: string; url: string; title: string; textPath: string; role: string }
export interface Filing { accession: string; form: string; date: string; url: string; description: string }
export interface Measure { concept: string; label: string; unit: string; amount: number | null; text: string; start: string; end: string; filed: string; form: string; accession: string; frame: string; superseded: boolean }
export interface Citation { document: string; quote: string; start: number | null; end: number | null; asOf: string }
export interface Fact { id: string; element: string; owner: string; valueType: string; value: string; quote: string; citation: Citation | null; evidence: string; current: boolean }
export interface Person { name: string; role: string; organization: string; since: string; citation: Citation | null; kind: "person" | "organization"; mentions: number }

/** Roles the filings give to firms rather than people: the auditor and the underwriters. */
export const ORGANIZATION_ROLES = new Set(["auditor", "underwriter", "counsel", "transfer-agent"]);

/** A person's id from their name: lower case, letters and digits joined by hyphens. Names only, as the party record keeps. */
export const personId = (name: string) => name.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * One row per name and role. The dataset writes one row per mention in a filing; this keeps the earliest year a
 * filing gives, the citation of the earliest filing and how many times the filings name them in that role.
 */
export function collapsePeople(rows: Person[]): Person[] {
  const by = new Map<string, Person>();
  for (const p of rows) {
    const key = `${personId(p.name)}|${p.role}`;
    const had = by.get(key);
    if (!had) { by.set(key, { ...p, mentions: 1 }); continue; }
    had.mentions++;
    if (p.since && (!had.since || p.since < had.since)) had.since = p.since;
    if (p.citation && (!had.citation || (p.citation.asOf && p.citation.asOf < had.citation.asOf))) had.citation = p.citation;
  }
  return [...by.values()];
}

export interface Entity {
  name: string; cik: string; tickers: string[]; exchanges: string[]; sic: string; sicDescription: string;
  stateOfIncorporation: string; fiscalYearEnd: string; category: string; city: string; region: string; country: string;
  naics: string; naicsTitle: string;
}

/** One business as the dataset holds it, every column named the same whichever dataset version wrote the folder. */
export interface ObservedSource {
  id: string; entity: Entity; documents: SourceDocument[]; filings: Filing[]; measures: Measure[]; facts: Fact[];
  people: Person[]; hasPeople: boolean; hasFacts: boolean;
}

const first = (r: Row, ...keys: string[]): string => { for (const k of keys) if (r[k]) return r[k]; return ""; };
const num = (s: string): number | null => { if (s.trim() === "") return null; const n = Number(s); return Number.isFinite(n) ? n : null; };

export function documentOf(r: Row): SourceDocument {
  return {
    id: r.document_id, form: first(r, "form", "form_type"), kind: r.kind || "unclassified", date: first(r, "filing_date", "first_filed"),
    url: first(r, "sec_url", "sec_document_url"), title: first(r, "description", "form", "form_type"), textPath: r.text_path ?? "", role: r.role || "primary",
  };
}

export function filingOf(r: Row): Filing {
  return { accession: r.accession, form: r.form, date: r.filing_date, url: first(r, "index_url", "sec_index_url"), description: first(r, "primary_doc_description", "items") };
}

export function measureOf(r: Row): Measure {
  const amount = num(first(r, "amount", "value"));
  return {
    concept: r.concept, label: first(r, "line_item", "label") || r.concept, unit: first(r, "unit", "currency"), amount,
    text: amount === null ? first(r, "value_text", "value") : "", start: r.period_start ?? "", end: r.period_end ?? "",
    filed: first(r, "filed", "as_of"), form: r.form ?? "", accession: r.accession ?? "", frame: r.frame ?? "", superseded: Boolean(r.superseded_by),
  };
}

function citationOf(r: Row): Citation | null {
  const doc = r.quote_document || r.document_id;
  if (!doc) return null;
  return { document: doc, quote: r.quote_verbatim || r.quote || "", start: num(r.char_start ?? ""), end: num(r.char_end ?? ""), asOf: r.as_of ?? "" };
}

export function factOf(r: Row): Fact {
  return {
    id: r.fact_id, element: r.element_id ?? "", owner: r.owner_function || "strategy", valueType: r.value_type || "text",
    value: r.value_text || r.amount || r.claim || r.value_plain || "", quote: r.quote_verbatim ?? "", citation: citationOf(r),
    evidence: r.evidence ?? "", current: r.current !== "false",
  };
}

export function personOf(r: Row, company: string): Person {
  const role = (r.role ?? "").trim().toLowerCase();
  return { name: (r.name ?? "").trim(), role, organization: r.organization || company, since: r.since ?? "", citation: citationOf(r), kind: ORGANIZATION_ROLES.has(role) ? "organization" : "person", mentions: 1 };
}

type Submissions = { name?: string; sic?: string; sicDescription?: string; stateOfIncorporation?: string; fiscalYearEnd?: string; category?: string; tickers?: string[]; exchanges?: string[]; addresses?: { business?: { city?: string; stateOrCountry?: string; country?: string | null; isForeignLocation?: number | null } } };
type Manifest = { business_id?: string; cik?: string; entity_name?: string; tickers?: string[]; exchanges?: string[]; sic?: string; sic_description?: string; fiscal_year_end?: string; ticker_matches?: { ticker: string }[] };
type Industry = { chosen?: string; chosen_title?: string };

const title = (s: string) => s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());

/** The entity from the manifest, SEC's submissions record and the dataset's industry label, the most specific first. */
export function entityOf(id: string, m: Manifest, s: Submissions, ind: Industry): Entity {
  const b = s.addresses?.business ?? {};
  const foreign = Boolean(b.isForeignLocation);
  return {
    name: s.name || m.entity_name || id, cik: (m.cik ?? "").replace(/^0+/, ""),
    tickers: s.tickers?.length ? s.tickers : m.tickers?.length ? m.tickers : (m.ticker_matches ?? []).map((t) => t.ticker),
    exchanges: (s.exchanges?.length ? s.exchanges : m.exchanges ?? []).filter(Boolean), sic: s.sic || m.sic || "",
    sicDescription: s.sicDescription || m.sic_description || "", stateOfIncorporation: s.stateOfIncorporation ?? "",
    fiscalYearEnd: s.fiscalYearEnd || m.fiscal_year_end || "", category: s.category ?? "",
    city: b.city ? title(b.city) : "", region: foreign ? "" : (b.stateOrCountry ?? ""), country: foreign ? (b.country ?? "") : b.city ? "US" : "",
    naics: ind.chosen ?? "", naicsTitle: ind.chosen_title ?? "",
  };
}

const readJson = Effect.fnUntraced(function* (path: string) {
  const fs = yield* VentureFs;
  if (!(yield* fs.exists(path))) return {};
  const text = yield* fs.readText(path);
  try { return JSON.parse(text) as Record<string, unknown>; } catch { return {}; }
});

const readRows = Effect.fnUntraced(function* (path: string) {
  const fs = yield* VentureFs;
  return (yield* fs.exists(path)) ? parseCsv(yield* fs.readText(path)) : null;
});

/** SEC's submissions record: source/submissions.json, or the one file under source/submissions/ that names the company. */
const readSubmissions = Effect.fnUntraced(function* (dir: string) {
  const fs = yield* VentureFs;
  const flat = join(dir, "source", "submissions.json");
  if (yield* fs.exists(flat)) return (yield* readJson(flat)) as Submissions;
  const folder = join(dir, "source", "submissions");
  if (!(yield* fs.isDirectory(folder))) return {} as Submissions;
  for (const name of (yield* fs.list(folder)).filter((n) => /^CIK\d+\.json$/.test(n))) {
    const s = (yield* readJson(join(folder, name))) as Submissions;
    if (s.name) return s;
  }
  return {} as Submissions;
});

/** Reads a full-records business folder. A file the dataset has not written yet is read as empty and said so. */
export const readSource = Effect.fn("readSource")(function* (dir: string): Effect.fn.Return<ObservedSource, IoError | NotFound, "naive/VentureFs"> {
  const manifest = (yield* readJson(join(dir, "manifest.json"))) as Manifest;
  const id = manifest.business_id ?? dir.split("/").filter(Boolean).at(-1) ?? "business";
  const entity = entityOf(id, manifest, yield* readSubmissions(dir), (yield* readJson(join(dir, "industry.json"))) as Industry);
  const docs = (yield* readRows(join(dir, "documents.csv"))) ?? [];
  const filings = (yield* readRows(join(dir, "filings.csv"))) ?? [];
  const measures = (yield* readRows(join(dir, "measures.csv"))) ?? [];
  const facts = yield* readRows(join(dir, "facts.csv"));
  const external = yield* readRows(join(dir, "external-relationships.csv"));
  const people = yield* readRows(join(dir, "people.csv"));
  const seen = new Set<string>();
  const allFacts = [...(facts ?? []), ...(external ?? [])].map(factOf).filter((f) => f.id && !seen.has(f.id) && seen.add(f.id));
  return {
    id, entity, documents: docs.map(documentOf).filter((d) => d.id), filings: filings.map(filingOf).filter((f) => f.accession),
    measures: measures.map(measureOf).filter((m) => m.concept), facts: allFacts,
    people: collapsePeople((people ?? []).map((r) => personOf(r, entity.name)).filter((p) => p.name)), hasPeople: people !== null, hasFacts: facts !== null,
  };
});
