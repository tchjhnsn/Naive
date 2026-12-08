// The reference library's query index (EE-285) on SQLite, the one implementation of the store port in ./store.ts:
// one file, library.sqlite, derived from what was imported and never edited, so deleting it loses nothing. Node's
// built-in node:sqlite with FTS5 full-text search, no new dependency. Every query here is a fixed statement with bound
// parameters; nothing a caller sends is run as SQL. `SqliteLibrary(dir)` is the layer: it opens the file when the
// program starts, closes it when the program ends, and fails every statement as an IoError naming the file.

import { DatabaseSync } from "node:sqlite";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Effect, Layer } from "effect";
import { IoError, NotFound } from "../../core/effect/errors.ts";
import { VentureFs } from "../../core/effect/fs.ts";
import { nowIso } from "../../platform/clock.ts";
import { personId, type Citation, type Entity, type Fact, type Filing, type Measure, type ObservedSource, type Person, type SourceDocument } from "./source.ts";
import { LibraryStore, type CompanyRow, type Hit, type LibraryStoreShape, type PersonRow, type SearchOptions, type SourceRow, type StoredCompany, type WriteOptions } from "./store.ts";

export const INDEX_FILE = "library.sqlite";

const SCHEMA = `
create table if not exists companies (id text primary key, name text not null, cik text, entity text not null, naics text, naics_title text,
  region text, tickers text, first_filed text, last_filed text, filings integer, documents integer, measures integer, facts integer, people integer,
  has_people integer, has_facts integer, texts_root text, source text, imported_at text);
create table if not exists documents (company text, id text, form text, kind text, date text, url text, title text, text_path text, role text, primary key (company, id));
create table if not exists filings (company text, accession text, form text, date text, url text, description text, primary key (company, accession));
create table if not exists measures (company text, concept text, label text, unit text, amount real, text text, start text, end text, filed text, form text, accession text, frame text, superseded integer);
create index if not exists measures_by on measures (company, concept);
create table if not exists facts (company text, id text, element text, owner text, value_type text, value text, quote text, citation text, evidence text, current integer, primary key (company, id));
create table if not exists people (id text primary key, name text not null, kind text not null);
create table if not exists roles (person text, company text, role text, organization text, since text, citation text, mentions integer);
create virtual table if not exists fts using fts5(kind unindexed, company unindexed, ref unindexed, title, body, tokenize = 'porter unicode61');
`;


/** The document kinds whose text is searched. Forms 3, 4 and 5 and other unclassified filings are listed but not searched. */
const SEARCHED = new Set(["annual-report", "quarterly-report", "current-report", "press-release", "prospectus", "proxy", "business-plan", "offering-memorandum"]);

/** Replaces one company in the index with what its source holds now. Returns the counts written. */
function writeCompany(db: DatabaseSync, src: ObservedSource, opts: WriteOptions = {}): Record<string, number> {
  const c = src.id;
  db.exec("begin");
  try {
    for (const t of ["documents", "filings", "measures", "facts", "roles"]) db.prepare(`delete from ${t} where company = ?`).run(c);
    db.prepare("delete from fts where company = ?").run(c);
    const dates = src.filings.map((f) => f.date).filter(Boolean).sort();
    const e = src.entity;
    db.prepare("insert or replace into companies values (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)").run(
      c, e.name, e.cik, JSON.stringify(e), e.naics, e.naicsTitle, [e.city, e.region].filter(Boolean).join(", "), e.tickers.join(" "),
      dates[0] ?? "", dates.at(-1) ?? "", src.filings.length, src.documents.length, src.measures.length, src.facts.length, src.people.length,
      Number(src.hasPeople), Number(src.hasFacts), opts.textsRoot ?? "", opts.source ?? "", nowIso());
    const doc = db.prepare("insert or replace into documents values (?,?,?,?,?,?,?,?,?)");
    for (const d of src.documents) doc.run(c, d.id, d.form, d.kind, d.date, d.url, d.title, d.textPath, d.role);
    const fil = db.prepare("insert or replace into filings values (?,?,?,?,?,?)");
    for (const f of src.filings) fil.run(c, f.accession, f.form, f.date, f.url, f.description);
    const mea = db.prepare("insert into measures values (?,?,?,?,?,?,?,?,?,?,?,?,?)");
    for (const m of src.measures) mea.run(c, m.concept, m.label, m.unit, m.amount, m.text, m.start, m.end, m.filed, m.form, m.accession, m.frame, Number(m.superseded));
    const fac = db.prepare("insert or replace into facts values (?,?,?,?,?,?,?,?,?,?)");
    const fts = db.prepare("insert into fts values (?,?,?,?,?)");
    for (const f of src.facts) {
      fac.run(c, f.id, f.element, f.owner, f.valueType, f.value, f.quote, JSON.stringify(f.citation), f.evidence, Number(f.current));
      if (f.quote && f.evidence !== "xbrl") fts.run("fact", c, f.id, `${e.name} ${f.element}`, f.quote);
    }
    const per = db.prepare("insert or ignore into people values (?,?,?)");
    const rol = db.prepare("insert into roles values (?,?,?,?,?,?,?)");
    for (const p of src.people) {
      const id = personId(p.name);
      per.run(id, p.name, p.kind);
      rol.run(id, c, p.role, p.organization, p.since, JSON.stringify(p.citation), p.mentions);
      fts.run(p.kind, c, id, p.name, `${p.role} ${e.name}`);
    }
    fts.run("company", c, c, e.name, [e.tickers.join(" "), e.naicsTitle, e.sicDescription, e.city, e.region].filter(Boolean).join(" "));
    const concepts = new Map<string, string>();
    for (const m of src.measures) if (!concepts.has(m.concept)) concepts.set(m.concept, m.label);
    for (const [concept, label] of concepts) fts.run("measure", c, concept, label, concept.replace(/[:_]/g, " ").replace(/([a-z])([A-Z])/g, "$1 $2"));
    let texts = 0;
    if (opts.withTexts && opts.textsRoot) for (const d of src.documents) {
      if (!SEARCHED.has(d.kind) || !d.textPath) continue;
      const path = join(opts.textsRoot, d.textPath);
      if (!existsSync(path)) continue;
      fts.run("document", c, d.id, `${d.form} ${d.date} ${d.title}`, readFileSync(path, "utf8"));
      texts++;
    }
    db.exec("commit");
    return { documents: src.documents.length, filings: src.filings.length, measures: src.measures.length, facts: src.facts.length, people: src.people.length, texts };
  } catch (err) {
    db.exec("rollback");
    throw err;
  }
}

type R = Record<string, unknown>;
const s = (v: unknown) => (v === null || v === undefined ? "" : String(v));
const cite = (v: unknown): Citation | null => { try { return v ? JSON.parse(String(v)) as Citation : null; } catch { return null; } };

/** One company read back from the index in the shape the data room is built from, or null when it was never imported. */
function loadCompany(db: DatabaseSync, id: string): StoredCompany | null {
  const row = db.prepare("select * from companies where id = ?").get(id) as R | undefined;
  if (!row) return null;
  const documents = (db.prepare("select * from documents where company = ?").all(id) as R[]).map((d): SourceDocument => ({ id: s(d.id), form: s(d.form), kind: s(d.kind), date: s(d.date), url: s(d.url), title: s(d.title), textPath: s(d.text_path), role: s(d.role) }));
  const filings = (db.prepare("select * from filings where company = ?").all(id) as R[]).map((f): Filing => ({ accession: s(f.accession), form: s(f.form), date: s(f.date), url: s(f.url), description: s(f.description) }));
  const measures = (db.prepare("select * from measures where company = ?").all(id) as R[]).map((m): Measure => ({ concept: s(m.concept), label: s(m.label), unit: s(m.unit), amount: m.amount === null ? null : Number(m.amount), text: s(m.text), start: s(m.start), end: s(m.end), filed: s(m.filed), form: s(m.form), accession: s(m.accession), frame: s(m.frame), superseded: Boolean(m.superseded) }));
  const facts = (db.prepare("select * from facts where company = ?").all(id) as R[]).map((f): Fact => ({ id: s(f.id), element: s(f.element), owner: s(f.owner), valueType: s(f.value_type), value: s(f.value), quote: s(f.quote), citation: cite(f.citation), evidence: s(f.evidence), current: Boolean(f.current) }));
  const people = (db.prepare("select p.name, p.kind, r.role, r.organization, r.since, r.citation, r.mentions from roles r join people p on p.id = r.person where r.company = ?").all(id) as R[]).map((p): Person => ({ name: s(p.name), role: s(p.role), organization: s(p.organization), since: s(p.since), citation: cite(p.citation), kind: s(p.kind) === "organization" ? "organization" : "person", mentions: Number(p.mentions ?? 1) }));
  return { id, entity: JSON.parse(s(row.entity)) as Entity, documents, filings, measures, facts, people, hasPeople: Boolean(row.has_people), hasFacts: Boolean(row.has_facts), textsRoot: s(row.texts_root) };
}

const companyRow = (r: R): CompanyRow => ({ id: s(r.id), name: s(r.name), tickers: s(r.tickers), naics: s(r.naics), naicsTitle: s(r.naics_title), region: s(r.region), firstFiled: s(r.first_filed), lastFiled: s(r.last_filed), filings: Number(r.filings), documents: Number(r.documents), measures: Number(r.measures), facts: Number(r.facts), people: Number(r.people) });

/** Where each company was imported from and whether its texts were indexed, for a rebuild. */
function sources(db: DatabaseSync): SourceRow[] {
  return (db.prepare("select c.id, c.source, (select count(*) from fts where fts.company = c.id and fts.kind = 'document') as texts from companies c").all() as R[])
    .map((r) => ({ id: s(r.id), source: s(r.source), texts: Number(r.texts) > 0 }));
}

function companies(db: DatabaseSync): CompanyRow[] {
  return (db.prepare("select * from companies order by name").all() as R[]).map(companyRow);
}

function people(db: DatabaseSync, id?: string): PersonRow[] {
  const rows = (id
    ? db.prepare("select p.id, p.name, r.company, c.name as company_name, r.role, r.since, r.citation, r.mentions from people p join roles r on r.person = p.id join companies c on c.id = r.company where p.id = ? and p.kind = 'person' order by r.company")
      .all(id)
    : db.prepare("select p.id, p.name, r.company, c.name as company_name, r.role, r.since, r.citation, r.mentions from people p join roles r on r.person = p.id join companies c on c.id = r.company where p.kind = 'person' order by p.name").all()) as R[];
  const by = new Map<string, PersonRow>();
  for (const r of rows) {
    const p = by.get(s(r.id)) ?? { id: s(r.id), name: s(r.name), roles: [] };
    p.roles.push({ company: s(r.company), companyName: s(r.company_name), role: s(r.role), since: s(r.since), mentions: Number(r.mentions ?? 1), cite: cite(r.citation) });
    by.set(p.id, p);
  }
  return [...by.values()];
}

/**
 * Words to an FTS5 query. Each word is a quoted term, so punctuation a person types is never query syntax, and is
 * stemmed like the index ("constitutional" finds "constitution"). The last word also matches as a prefix, for typing.
 */
export function ftsQuery(q: string): string {
  const words = q.split(/\s+/).map((w) => w.replace(/["*^:(){}]/g, "")).filter(Boolean);
  return words.map((w, i) => (i === words.length - 1 ? `("${w}" OR "${w}"*)` : `"${w}"`)).join(" AND ");
}

/** Full-text search over companies, people, statements, measure names and the text of filings, best match first. */
function search(db: DatabaseSync, q: string, opts: SearchOptions = {}): Hit[] {
  const match = ftsQuery(q);
  if (!match) return [];
  const where = ["fts match ?", ...(opts.kind ? ["fts.kind = ?"] : []), ...(opts.company ? ["fts.company = ?"] : [])].join(" and ");
  const args: (string | number)[] = [match, ...(opts.kind ? [opts.kind] : []), ...(opts.company ? [opts.company] : []), Math.min(opts.limit ?? 30, 200)];
  const rows = db.prepare(`select fts.kind, fts.company, c.name as company_name, fts.ref, fts.title, snippet(fts, 4, '[', ']', ' … ', 24) as snip from fts left join companies c on c.id = fts.company where ${where} order by rank limit ?`).all(...args) as R[];
  return rows.map((r) => ({ kind: s(r.kind), company: s(r.company), companyName: s(r.company_name), ref: s(r.ref), title: s(r.title), snippet: s(r.snip) }));
}

/** A stored filing's text, for the reader to show a quoted passage in place. */
function documentText(db: DatabaseSync, company: string, id: string): { document: SourceDocument; text: string } | null {
  const c = db.prepare("select texts_root from companies where id = ?").get(company) as R | undefined;
  const d = db.prepare("select * from documents where company = ? and id = ?").get(company, id) as R | undefined;
  if (!c || !d) return null;
  const path = join(s(c.texts_root), s(d.text_path));
  const document: SourceDocument = { id: s(d.id), form: s(d.form), kind: s(d.kind), date: s(d.date), url: s(d.url), title: s(d.title), textPath: s(d.text_path), role: s(d.role) };
  return { document, text: s(d.text_path) && existsSync(path) ? readFileSync(path, "utf8") : "" };
}

/**
 * The store on the SQLite file in `dir`. Writable, it makes the file and its tables when they are missing; read-only, a
 * folder with no index fails NotFound, so a caller can say no library was imported there.
 */
export const SqliteLibrary = (dir: string, opts: { readOnly?: boolean } = {}): Layer.Layer<"naive/LibraryStore", IoError | NotFound, "naive/VentureFs"> => {
  const file = join(dir, INDEX_FILE);
  const readOnly = opts.readOnly ?? false;
  const open = Effect.gen(function* () {
    if (readOnly && !(yield* (yield* VentureFs).exists(file))) return yield* new NotFound({ what: "library index", path: file });
    return yield* Effect.try({
      try: () => { const db = new DatabaseSync(file, { readOnly }); if (!readOnly) db.exec(SCHEMA); return db; },
      catch: (cause) => new IoError({ path: file, op: "open", cause }),
    });
  });
  const shape = (db: DatabaseSync): LibraryStoreShape => {
    const run = <A>(op: string, f: () => A): Effect.Effect<A, IoError> => Effect.try({ try: f, catch: (cause) => new IoError({ path: file, op, cause }) });
    return {
      writeCompany: (src, o) => run("write", () => writeCompany(db, src, o)),
      loadCompany: (id) => run("read", () => loadCompany(db, id)),
      companies: () => run("read", () => companies(db)),
      people: (id) => run("read", () => people(db, id)),
      search: (q, o) => run("search", () => search(db, q, o)),
      documentText: (company, id) => run("read", () => documentText(db, company, id)),
      sources: () => run("read", () => sources(db)),
    };
  };
  return Layer.effect(LibraryStore, Effect.acquireRelease(open, (db) => Effect.sync(() => db.close())).pipe(Effect.map(shape)));
};
