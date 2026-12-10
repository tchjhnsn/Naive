// Reads a person's edits to the documents in an Obsidian mirror back into the business's records (EE-282). A document
// note is the reading copy with each section wrapped in markers (packages/naive/src/interfaces/harness/obsidian.ts), so
// each section in the vault is compared with what the records render now, and every difference becomes a write
// through the router as the person, under the gate, the one-writer rule and provenance like any other write:
//
//   a written section or a filled hole   to the document's own passages, documents/<kind>.md
//   a bound text section                 to the field of the one record it reads
//   a list                               to the array it shows, or to each item's field
//   a table cell                         to the field of the record (or the item inside it) its row names
//   an entries value                     to that key of the map it shows
//
// Adding or removing a table row, a bullet or an entry, editing a text section that reads several records, and a cell
// whose new text does not fit the value it replaces (a word where a number was) are refused with a reason, and the
// person edits the record note's source record instead. A record note is derived and never read back.
//
//   naive obsidian <venture dir> --read --from <the mirror's folder> [--dry-run] [--json]
//
// `readNotesBack` is the read-back itself, over any set of rendered documents: this module's notes, and the pages of
// the business folder (packages/naive/src/interfaces/folders-read.ts, which reuses the matching here rather than
// writing a second one). `readerFor` and `located` read a business on any layout, the hidden one included.
//
// The pure half (sectionsOfNote, documentEdits) reads and writes nothing; readBack and readNotesBack are Effect
// programs that read the vault and write through the router, run at the edge that asked for them (the `naive
// obsidian --read` command, and `naive render folders --read`).

import { Effect } from "effect";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { basename, dirname, join, relative } from "node:path";
import { IoError, Refused } from "../../core/effect/errors.ts";
import { VentureFs } from "../../core/effect/fs.ts";
import { catalog as documentCatalog, cellText, kind as kindOf, passagesFrom, passagesMarkdown, renderMarkdown, renderSections, type Read, type RenderedSection, type Section } from "../../engine/documents.ts";
import { passagePath, readsOf } from "../../engine/document-sources.ts";
import { logicalFiles, ventureFile } from "../../core/venture-paths.ts";
import { ventureViewFor } from "../../engine/venture-views.ts";
import { globRegExp } from "../../records/index.ts";
import { routes } from "../../records/routes/routes.ts";
import { call } from "../../router/router.ts";
import type { DocumentCatalog } from "../../records/types/records.d.ts";

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => v !== null && typeof v === "object" && !Array.isArray(v);

/** One change a document edit makes: the record, the dotted field inside it (an array index is a number), the value. */
export type FieldWrite = { path: string; field: string; value: unknown; section: string };
/** What reading one document note back gives: the field writes, the passages to keep, and what was refused and why. */
export type DocumentEdits = { kind: string; writes: FieldWrite[]; passages: Map<string, string> | null; refused: { section: string; why: string }[] };

const SECTION = /<!-- naive:section ([a-z0-9-]+) -->\n([\s\S]*?)<!-- naive:end -->/g;

/** The document kind a note names in its hidden comment, or null for a note that is not a document. */
export const kindOfNote = (text: string): string | null => /<!-- naive:document ([a-z0-9-]+) -->/.exec(text)?.[1] ?? null;

/** Each marked section of a note, by id, as written there: heading, citations and all. Pure. */
export function sectionsOfNote(text: string): Map<string, string> {
  return new Map([...text.replace(/\r\n/g, "\n").matchAll(SECTION)].map((m) => [m[1], m[2]]));
}

const unmark = (s: string): string => s.replace(/ ?\[\^\d+\]/g, "");
const unlink = (s: string): string => s.replace(/\[\[[^\]|\\]*(?:\\?\|([^\]]*))?\]\]/g, (_m, text?: string) => text ?? _m.slice(2, -2)).replace(/\[([^\]]*)\]\([^)]*\)/g, "$1");
/** A marker line is Naive's own, not the person's words, so it counts in no comparison and in no page shape. */
const unmarked = (s: string): string => s.replace(/^[ \t]*<!-- naive:[^>]*-->[ \t]*$\n?/gm, "");
const same = (a: string, b: string): boolean => a.replace(/\s+/g, " ").trim() === b.replace(/\s+/g, " ").trim();

/** The bullets of a section as the person left them. */
const bulletsOf = (raw: string): string[] => raw.split("\n").filter((l) => /^\s*[-*] /.test(l)).map((l) => unmark(l.replace(/^\s*[-*] /, "")).trim());

/** The body rows of the first table in a section, each a list of cell texts, links and footnote marks taken off. */
function rowsOf(raw: string): string[][] {
  const lines = raw.split("\n").filter((l) => l.trim().startsWith("|"));
  return lines.slice(2).map((l) => l.trim().replace(/^\|/, "").replace(/\|$/, "").split(/(?<!\\)\|/).map((c) => unlink(unmark(c)).replace(/\\\|/g, "|").trim()));
}

const getAt = (body: unknown, field: string): unknown => field.split(".").reduce<unknown>((at, k) => (Array.isArray(at) ? at[Number(k)] : isObj(at) ? at[k] : undefined), body);

/** The value a cell's new text stands for, read against the value it replaces, or an error when it does not fit. */
function parseCell(text: string, was: unknown): { value: unknown } | { why: string } {
  if (typeof was === "number") {
    const n = Number(text.replace(/,/g, ""));
    return Number.isFinite(n) && text.trim() !== "" ? { value: n } : { why: `"${text}" is not a number, and the field holds one` };
  }
  if (typeof was === "boolean") {
    if (/^(yes|true)$/i.test(text)) return { value: true };
    if (/^(no|false)$/i.test(text)) return { value: false };
    return { why: `"${text}" is not Yes or No, and the field holds one` };
  }
  if (Array.isArray(was)) return { value: text ? text.split(/,\s*/) : [] };
  return { value: text };
}

/**
 * The edits one document note makes against what the records render now. `read` is the render's reader over the
 * business's records and the document's passages at passagePath(kind). Pure.
 */
export function documentEdits(c: DocumentCatalog, kindId: string, note: string, read: Read): DocumentEdits {
  const k = kindOf(c, kindId);
  if (!k) return { kind: kindId, writes: [], passages: null, refused: [{ section: "(document)", why: `no document kind ${kindId} in the catalog` }] };
  const inVault = sectionsOfNote(note);
  const rendered = new Map(renderSections(c, kindId, read).map((r) => [r.id, r]));
  // The sections as the records render them now. A section whose text matches, links and footnote marks aside, was
  // not edited, so nothing in it is read back, however its records are gathered.
  const now = sectionsOfNote(renderMarkdown(c, kindId, read, { at: new Date(0).toISOString(), markers: true, link: (_path, text) => text }));
  // A marker is dropped before the comparison, so a page rendered with section markers alone
  // (markers: "sections", the business folder's pages) reads back the same as an Obsidian note.
  const plain = (s: string): string => unlink(unmark(unmarked(s))).replace(/\\\|/g, "|").replace(/\s+/g, " ").trim();
  const writes: FieldWrite[] = [];
  const refused: DocumentEdits["refused"] = [];
  const stored = read(passagePath(kindId))[0]?.body;
  const passages = new Map(typeof stored === "string" ? passagesFrom(stored) : []);
  let passagesChanged = false;
  const refuse = (s: Section, why: string) => refused.push({ section: s.title, why });

  for (const s of k.sections) {
    const raw = inVault.get(s.id);
    const r = rendered.get(s.id) as RenderedSection;
    if (raw === undefined) continue; // A section the copy left out (optional, nothing to show) or the person removed.
    const fresh = now.get(s.id);
    if (fresh !== undefined && plain(fresh) === plain(raw)) continue;
    if (r.kind !== "bound") {
      const words = passagesFrom(`<!-- naive:section ${s.id} -->\n${raw}<!-- naive:end -->`).get(s.id) ?? "";
      if (!same(words, typeof r.value === "string" ? r.value : "")) { passages.set(s.id, words); passagesChanged = true; }
      continue;
    }
    // A field path that names a list or one of its items (EE-300) has no place for the index this read-back needs,
    // so it is refused rather than written to the wrong field. No shipped section names one (not built).
    const listed = [s.field, s.items, ...(s.columns ?? []).map((c) => c.field)].some((f) => f !== undefined && /[[\]]/.test(f));
    if (listed) { refuse(s, "this section reads a field path naming a list or one of its items, which the read-back cannot write back yet"); continue; }
    const as = s.as ?? "text";
    if (as === "table") {
      const rows = rowsOf(raw);
      const shown = Array.isArray(r.value) ? (r.value as unknown[][]) : [];
      if (rows.length !== shown.length) { if (rows.length || shown.length) refuse(s, `a table row was added or removed (${shown.length} became ${rows.length}); add or remove the record itself`); continue; }
      rows.forEach((cells, i) => {
        const src = r.sources[i];
        (s.columns ?? []).forEach((col, j) => {
          const text = cells[j] ?? "";
          if (!src || text === cellText(shown[i][j] as never)) return;
          const parent = col.field.startsWith("^");
          const field = parent ? col.field.slice(1) : src.item !== undefined && s.items ? `${s.items}.${src.item}.${col.field}` : col.field;
          const body = read(src.path)[0]?.body;
          const parsed = parseCell(text, getAt(body, field));
          if ("why" in parsed) refuse(s, `${col.title} in row ${i + 1}: ${parsed.why}`);
          else writes.push({ path: src.path, field, value: parsed.value, section: s.title });
        });
      });
      continue;
    }
    if (as === "entries" && s.field) {
      const rows = rowsOf(raw);
      const shown = Array.isArray(r.value) ? (r.value as [string, unknown][]) : [];
      if (rows.length !== shown.length) { if (rows.length || shown.length) refuse(s, `an entry was added or removed; change the record itself`); continue; }
      rows.forEach((cells, i) => {
        const [key, was] = shown[i];
        const text = cells[1] ?? "";
        if (text === cellText(was as never)) return;
        const src = r.sources[i];
        const parsed = parseCell(text, was);
        if ("why" in parsed) refuse(s, `${key}: ${parsed.why}`);
        else writes.push({ path: src.path, field: `${s.field}.${key}`, value: parsed.value, section: s.title });
      });
      continue;
    }
    const bullets = bulletsOf(raw);
    const shownList = Array.isArray(r.value) ? (r.value as string[]) : null;
    if (as === "list" || shownList) {
      const was = shownList ?? [];
      if (bullets.length === was.length && bullets.every((b, i) => same(b, was[i]))) continue;
      const paths = [...new Set(r.sources.map((x) => x.path))];
      if (r.sources.every((x) => x.item !== undefined) && bullets.length === was.length && s.items && s.field) {
        bullets.forEach((b, i) => { if (!same(b, was[i])) writes.push({ path: r.sources[i].path, field: `${s.items}.${r.sources[i].item}.${s.field}`, value: b, section: s.title }); });
      } else if (paths.length === 1 && s.field && !s.items && Array.isArray(getAt(read(paths[0])[0]?.body, s.field))) {
        writes.push({ path: paths[0], field: s.field, value: bullets, section: s.title });
      } else refuse(s, "this list gathers several records, so a bullet added, removed or changed has no one place to go; change the records themselves");
      continue;
    }
    // Bound text: the words of one record's field.
    const words = passagesFrom(`<!-- naive:section ${s.id} -->\n${raw}<!-- naive:end -->`).get(s.id) ?? "";
    const was = typeof r.value === "string" ? r.value : "";
    if (same(words, was)) continue;
    if (!s.field) { refuse(s, "this section is written from a record as a whole, so its words have no one field to go to"); continue; }
    const one = r.sources.length === 1 ? r.sources[0].path : s.from !== undefined && !s.from.includes("*") ? s.from : null;
    if (!one) { refuse(s, "this section reads several records, so its words have no one place to go; change the records themselves"); continue; }
    if (!words) { refuse(s, "the words were removed; to clear a field, change the record itself"); continue; }
    if (!read(one).length) { refuse(s, `${one} does not exist yet; write that record first`); continue; }
    writes.push({ path: one, field: s.field, value: words, section: s.title });
  }
  return { kind: kindId, writes, passages: passagesChanged ? passages : null, refused };
}

/** A field set inside a copy of a record, making the objects and arrays on the way. Pure. */
export function setAt(body: Obj, field: string, value: unknown): Obj {
  const out = structuredClone(body);
  const keys = field.split(".");
  let at: unknown = out;
  keys.slice(0, -1).forEach((key, i) => {
    const next = /^\d+$/.test(keys[i + 1]) ? [] : {};
    if (Array.isArray(at)) { const n = Number(key); at[n] ??= next; at = at[n]; }
    else if (isObj(at)) { at[key] ??= next; at = at[key]; }
  });
  const last = keys[keys.length - 1];
  if (Array.isArray(at)) at[Number(last)] = value;
  else if (isObj(at)) at[last] = value;
  return out;
}

/** The route of one view of the venture record (foundation/core, foundation/industry): the route a field of
 *  venture.json is written through, since the business's own record takes no write of its own. */
const viewRoute = (record: string): string | null =>
  (routes() as { route: string; kind: string; record?: string; view_of?: string; actions: string[] }[])
    .find((r) => r.kind === "record" && r.record === record && r.view_of === "venture" && r.actions.includes("write"))?.route ?? null;

/** The record route a business file is written through: documents/business-plan.md is documents/business-plan.
 *  Null for venture.json, whose fields go through their view routes above, one route per field. */
export function routeForFile(path: string): string | null {
  for (const r of routes() as { route: string; kind: string; files?: string[]; actions: string[] }[]) {
    if (r.kind !== "record" || !r.actions.includes("write")) continue;
    for (const f of r.files ?? []) {
      if (!globRegExp(f).test(path)) continue;
      if (!r.route.includes("[id]")) return f.includes("*") ? null : r.route;
      const m = new RegExp(`^${f.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*/g, "([^/]*)")}$`).exec(path);
      return m ? r.route.replace("[id]", m[1]) : null;
    }
  }
  return null;
}

/**
 * Every record a render may read, by its logical path: the JSON records and the document passages. The paths come
 * from `logicalFiles`, so one reader serves every layout, the hidden one (where the records sit under `.naive/`) and
 * `src` (where a record's place on disk is not its logical path) included. A private or draft folder is left out, as
 * is an internal of the store, which no section reads; a record whose own name starts with `_`, such as a summary,
 * is read, because a section names it.
 */
export function readerFor(dir: string): Read {
  const files = logicalFiles(dir).filter((f) => (f.endsWith(".json") || (f.startsWith("documents/") && f.endsWith(".md")))
    && !f.split("/").slice(0, -1).some((folder) => folder.startsWith(".") || folder.startsWith("_")));
  const body = (f: string): unknown => { const t = readFileSync(ventureFile(dir, f), "utf8"); if (f.endsWith(".md")) return t; try { return JSON.parse(t); } catch { return null; } };
  return (from) => readsOf(from, files).map((f) => ({ path: f, body: body(f) }));
}

/** The workspace and id the router finds a business folder by, on any layout. */
export function located(dir: string): { workspace: string; venture: string } {
  const v = JSON.parse(readFileSync(ventureFile(dir, "venture.json"), "utf8")) as { id?: string };
  const parent = dirname(dir);
  const workspace = basename(parent) === "ventures" ? dirname(parent) : parent;
  return { workspace, venture: typeof v.id === "string" ? v.id : basename(dir) };
}

export type ReadBack = { document: string; kind: string; written: { route: string; fields: string[]; draft: boolean }[]; refused: { section: string; why: string }[]; failed: { route: string; error: string }[] };
/** One rendered document as the person left it: where it is, which kind it renders, and its words. */
export type Note = { document: string; kind: string; text: string };

/** Every document note under a mirror folder, by its path there. */
function documentNotes(mirror: string): { path: string; text: string }[] {
  const out: { path: string; text: string }[] = [];
  const walk = (sub: string): void => {
    for (const name of readdirSync(join(mirror, sub)).sort()) {
      const rel = sub ? `${sub}/${name}` : name;
      if (statSync(join(mirror, rel)).isDirectory()) { if (name !== "Records" && !name.startsWith(".")) walk(rel); continue; }
      if (!name.endsWith(".md")) continue;
      const text = readFileSync(join(mirror, rel), "utf8");
      if (kindOfNote(text)) out.push({ path: rel, text });
    }
  };
  walk("");
  return out;
}

/** Reads every document note in the mirror back into the business, through `readNotesBack` below. */
export const readBack = Effect.fnUntraced(function* (dir: string, mirror: string, { dryRun = false, catalog = documentCatalog() }: { dryRun?: boolean; catalog?: DocumentCatalog } = {}): Effect.fn.Return<ReadBack[], IoError | Refused, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const where = (yield* fs.exists(join(mirror, "Home.md"))) ? mirror : join(mirror, located(dir).venture);
  if (!(yield* fs.exists(join(where, "Home.md")))) return yield* new Refused({
    rule: "no-mirror",
    message: `${mirror} holds no mirror of this business`,
    hint: "Give the folder naive obsidian wrote.",
  });
  const notes = documentNotes(where).map((note) => ({ document: relative(where, join(where, note.path)), kind: kindOfNote(note.text) as string, text: note.text }));
  return yield* readNotesBack(dir, notes, { dryRun, catalog, via: "obsidian" });
});

/**
 * The read-back itself, over any set of rendered documents: the Obsidian mirror's notes, and the pages of the
 * business folder (packages/naive/src/interfaces/folders-read.ts). Each document's sections are matched against what
 * the records render now by `documentEdits`, and the differences become writes through the router as the person, one
 * per record. Every document is compared with the records as they stood before any write, so a document nobody
 * edited never writes its old words back over another's edit, and two documents that set one field to different
 * words are both refused. With `dryRun`, nothing is written and the writes are listed.
 */
export const readNotesBack = Effect.fnUntraced(function* (dir: string, given: readonly Note[], { dryRun = false, catalog = documentCatalog(), via = "obsidian", read = readerFor(dir) }: { dryRun?: boolean; catalog?: DocumentCatalog; via?: string; read?: Read } = {}): Effect.fn.Return<ReadBack[], IoError> {
  const { workspace, venture } = located(dir);
  const notes = given.map((note) => {
    const edits = documentEdits(catalog, note.kind, note.text, read);
    const result: ReadBack = { document: note.document, kind: note.kind, written: [], refused: [...edits.refused], failed: [] };
    return { kind: note.kind, edits, result };
  });

  // One value per field across every note; a field two notes set differently goes nowhere.
  const key = (w: FieldWrite) => `${w.path}\u0000${w.field}`;
  const values = new Map<string, Set<string>>();
  for (const n of notes) for (const w of n.edits.writes) values.set(key(w), (values.get(key(w)) ?? new Set()).add(JSON.stringify(w.value)));
  const byPath = new Map<string, { writes: FieldWrite[]; results: Set<ReadBack> }>();
  // Which notes each write came from, so a refusal naming a section reaches the note that holds it.
  const from = new Map<string, Set<ReadBack>>();
  for (const n of notes) {
    for (const w of n.edits.writes) {
      if ((values.get(key(w))?.size ?? 0) > 1) { n.result.refused.push({ section: w.section, why: `another note changes ${w.field} of ${w.path} to other words; make the two agree` }); continue; }
      const at = byPath.get(w.path) ?? { writes: [], results: new Set<ReadBack>() };
      if (!at.writes.some((x) => key(x) === key(w))) at.writes.push(w);
      at.results.add(n.result);
      byPath.set(w.path, at);
      from.set(key(w), (from.get(key(w)) ?? new Set<ReadBack>()).add(n.result));
    }
  }

  // The router's own front door is a promise, so the write is the one place this program leaves Effect, and a
  // rejection there is an IoError on the route rather than an untagged throw out of a shared read-back.
  const send = Effect.fnUntraced(function* (route: string, input: unknown, fields: string[], results: Iterable<ReadBack>): Effect.fn.Return<void, IoError> {
    const to = [...results];
    if (dryRun) { for (const r of to) r.written.push({ route, fields, draft: false }); return; }
    const answer = yield* Effect.tryPromise({
      try: (): Promise<unknown> => call({ venture, workspace, route, action: "write", input, actor: "person", via }),
      catch: (cause) => new IoError({ path: route, op: "write", cause }),
    });
    const a = answer as { ok: boolean; error?: string; result?: { draft?: boolean } };
    for (const r of to) {
      if (a.ok) r.written.push({ route, fields, draft: !!a.result?.draft });
      else r.failed.push({ route, error: a.error ?? "not written" });
    }
  });
  for (const [path, { writes, results }] of byPath) {
    const body = read(path)[0]?.body;
    // The business's own record takes no write of its own: each field goes through the view route that owns it
    // (packages/naive/src/engine/venture-views.ts), so one edit may become writes to two routes, and id, name,
    // phase, owner and status, which no view owns, stay out of reach and are refused by name.
    if (path === "venture.json") {
      const views = new Map<string, { input: Obj; fields: string[]; to: Set<ReadBack> }>();
      for (const w of writes) {
        const view = ventureViewFor(w.field);
        const route = view && viewRoute(view.record);
        const to = from.get(key(w)) ?? results;
        if (!view || !route) { for (const r of to) r.refused.push({ section: w.section, why: `no route writes ${w.field} of the business's own record` }); continue; }
        const at = views.get(route) ?? { input: {}, fields: [], to: new Set<ReadBack>() };
        at.input[view.key] = w.value;
        at.fields.push(w.field);
        for (const r of to) at.to.add(r);
        views.set(route, at);
      }
      for (const [route, v] of views) yield* send(route, v.input, v.fields, v.to);
      continue;
    }
    const route = routeForFile(path);
    if (!route || !isObj(body)) { for (const r of results) r.failed.push({ route: path, error: `${path} has no route that takes a write` }); continue; }
    yield* send(route, writes.reduce((b, w) => setAt(b, w.field, w.value), body), writes.map((w) => w.field), results);
  }
  for (const n of notes) if (n.edits.passages) yield* send(`documents/${n.kind}`, { text: passagesMarkdown(catalog, n.kind, n.edits.passages) }, [...n.edits.passages.keys()], [n.result]);
  return notes.map((n) => n.result).filter((r) => r.written.length || r.refused.length || r.failed.length);
});
