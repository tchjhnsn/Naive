// The document catalog (EE-218): which documents a venture makes, in which format, from which records, and in what
// order. A record is the source of truth; a document is an artifact rendered from records and never the record.
//
//   catalog()                       the catalog, packages/naive/src/functions/documents.json
//   kind(c, "one-pager")            one document kind, or null
//   climbTo(c, "live")              the rungs from the first rung up to that one, in order
//   rungBelow(c, "interactive")     the rung a rung comes after, or null for the first
//   prerequisites(c, "site-copy", "live")   what that rung needs before it is built, in the shape EE-217 reads
//   renderSections(c, kind, read)   each section as structured parts: its kind, how it shows, its sources, its Markdown
//   renderMarkdown(c, kind, read)   the reading copy, with every section citing the record it came from
//
// Everything here but catalog() is pure: it takes the catalog and, for the render, a function that reads a record.
// The I/O is packages/naive/src/engine/render-document.ts, the naive render command.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import type { DocumentCatalog } from "../records/types/records.d.ts";

const root = new URL("../../../..", import.meta.url).pathname;
export const CATALOG = "packages/naive/src/functions/documents.json";

export type Kind = DocumentCatalog["kinds"][number];
export type Rung = DocumentCatalog["ladder"]["rungs"][number];
export type Format = DocumentCatalog["formats"][number];
export type Section = Kind["sections"][number];
/** What a rung needs before it is built, in the shape packages/naive/src/engine/prerequisites.ts reads (EE-217). */
export type Requires = { records: string[]; meetings: string[]; decisions: string[] };

/** The catalog Naive ships. */
export const catalog = (at: string = root): DocumentCatalog => JSON.parse(readFileSync(join(at, CATALOG), "utf8"));

export const kind = (c: DocumentCatalog, id: string): Kind | null => c.kinds.find((k) => k.id === id) ?? null;
export const rung = (c: DocumentCatalog, id: string): Rung | null => c.ladder.rungs.find((r) => r.id === id) ?? null;
export const format = (c: DocumentCatalog, id: string): Format | null => c.formats.find((f) => f.id === id) ?? null;
/** The one rung with no rung below it, or null when the ladder has none or several. */
export const firstRung = (c: DocumentCatalog): Rung | null => {
  const roots = c.ladder.rungs.filter((r) => r.after === null);
  return roots.length === 1 ? roots[0] : null;
};
export const rungBelow = (c: DocumentCatalog, id: string): Rung | null => {
  const r = rung(c, id);
  return r?.after ? rung(c, r.after) : null;
};

/**
 * The rungs a document climbs to reach `to`, first rung first, `to` last. Empty when `to` is not a rung or the chain
 * does not reach a first rung, which check-documents reports as a broken ladder.
 */
export function climbTo(c: DocumentCatalog, to: string): Rung[] {
  const chain: Rung[] = [];
  const seen = new Set<string>();
  let at = rung(c, to);
  while (at) {
    if (seen.has(at.id)) return [];
    seen.add(at.id);
    chain.unshift(at);
    if (at.after === null) return chain;
    at = rung(c, at.after);
  }
  return [];
}

/**
 * What a rung of one document kind needs before it is built: the rung below it as a live artifact a person approved
 * (the ladder's own requirement, fail closed), plus whatever that rung's `requires` adds. The artifact path is the one
 * render-document.ts writes, artifacts/<kind>-<rung>.json.
 */
export function prerequisites(c: DocumentCatalog, kindId: string, rungId: string): Requires {
  const r = rung(c, rungId);
  const below = rungBelow(c, rungId);
  const extra = r?.requires ?? {};
  return {
    records: [...(below ? [artifactPath(kindId, below.id)] : []), ...(extra.records ?? [])],
    meetings: [...(extra.meetings ?? [])],
    decisions: [...(extra.decisions ?? [])],
  };
}

/** Where the artifact record of one kind at one rung lives, as a logical path. */
export const artifactPath = (kindId: string, rungId: string): string => `artifacts/${kindId}-${rungId}.json`;
/** Where the reading copy itself lives, beside its artifact record. */
export const outputPath = (kindId: string, rungId: string, ext: string): string => `artifacts/${kindId}-${rungId}.${ext}`;

/** Where a document's own passages live (EE-282): its written sections and the holes a person filled, as a logical path. */
export const passagePath = (kindId: string): string => `documents/${kindId}.json`;

/** A record as the render reads it: its logical path and its parsed body, or null when the record is missing. */
export type Read = (_path: string) => { path: string; body: unknown }[];
type Found = { path: string; body: unknown };

/** One table cell as the record holds it: a number stays a number. */
export type Cell = string | number | boolean | null;
/** Where a section's words came from: a record, the field in it, and for a row of an array inside it, the item's index. */
export type SectionSource = { path: string; field?: string; item?: number };
/** One section as the render made it, for a caller that wraps or reads sections back (the Obsidian mirror, EE-282). */
export type RenderedSection = {
  id: string;
  title: string;
  /** bound reads record fields; written is prose kept in documents/<kind>.json; hole is a fact no record type holds. */
  kind: "bound" | "written" | "hole";
  as: "text" | "list" | "table" | "entries";
  /** Bound text and list: each record (or item) that gave words. Table: each row in order. Entries: each key, as its field. Written or hole: the passage, where an edit goes. */
  sources: SectionSource[];
  /** The section's Markdown, heading included, or "" when an optional section shows nothing. */
  markdown: string;
  /** Text from one record, or a passage: the string. List: the bullets. Table: the cells, row by row. Entries: [key, value] rows. Otherwise null. */
  value: string | string[] | Cell[][] | null;
};
/** How a render is laid out: markers wrap each section for read-back, and link turns a table row's first cell into a link to its record. */
export type RenderOptions = { markers?: boolean; link?: (_path: string) => string | null };

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === "object" && !Array.isArray(v);
const field = (body: unknown, path: string): unknown =>
  path.split(".").reduce<unknown>((at, key) => (isObject(at) ? at[key] : undefined), body);
const strings = (v: unknown): string[] | null =>
  typeof v === "string" ? [v] : Array.isArray(v) && v.every((x) => typeof x === "string") ? v as string[] : null;
const cell = (v: unknown): Cell =>
  typeof v === "string" || typeof v === "number" || typeof v === "boolean" ? v
    : Array.isArray(v) && v.every((x) => typeof x === "string" || typeof x === "number") ? v.join(", ") : null;
const cellText = (c: Cell): string => (c === null ? "" : typeof c === "boolean" ? (c ? "Yes" : "No") : String(c).replace(/\r?\n/g, " ").replace(/\|/g, "\\|").trim());
/** A map key as a reader says it: primary_dark, primaryDark and primary-dark all read "Primary dark". */
export const humanize = (key: string): string => {
  const words = key.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").trim().toLowerCase();
  return words.charAt(0).toUpperCase() + words.slice(1);
};
/** A column's field read from a row: a leading ^ reads the record a row from items sits in. */
const columnValue = (f: string, r: { row: unknown; record: unknown }): unknown => (f.startsWith("^") ? field(r.record, f.slice(1)) : field(r.row, f));
const columnCite = (s: Section, f: string): string => (f.startsWith("^") ? f.slice(1) : s.items ? `${s.items}.${f}` : f);
const cite = (paths: string[], fields: string[]) =>
  `Source: ${[...new Set(paths)].map((p) => `\`${p}\``).join(", ")}${fields.length ? ` (${fields.map((f) => `\`${f}\``).join(", ")})` : ""}`;

/** The rows of a table or list: each record, or each item of the array at `items` inside each record. */
const rowsOf = (s: Section, found: Found[]): { path: string; item?: number; row: unknown; record: unknown }[] =>
  found.flatMap(({ path, body }) => {
    if (!s.items) return [{ path, row: body, record: body }];
    const list = field(body, s.items);
    return Array.isArray(list) ? list.map((row, item) => ({ path, item, row, record: body })) : [];
  });

/** The text of a passage the person wrote for one section, or null when documents/<kind>.json holds none. */
const passageOf = (read: Read, kindId: string, id: string): string | null => {
  const body = read(passagePath(kindId))[0]?.body;
  const p = isObject(body) && isObject(body.sections) ? body.sections[id] : undefined;
  return isObject(p) && typeof p.text === "string" && p.text.trim() ? p.text.trim() : null;
};

type Made = Omit<RenderedSection, "markdown"> & { lines: string[] };

/**
 * One section's lines and parts. A bound text section shows the value when it is a string or a list of strings, else
 * what is missing, and the citation; a list shows one bullet per string; a table one row per record or item. A hole
 * or a written section shows the passage from documents/<kind>.json when there is one, else the hole or what to write.
 * A fact no record holds is shown, never filled in. An optional bound section leaves the hole out, and goes out itself
 * when every record it reads is a hole.
 */
function section(s: Section, kindId: string, read: Read, opts: RenderOptions): Made {
  const as = s.as ?? "text";
  const head = [`## ${s.title}`, ""];
  if (s.hole !== undefined || s.write !== undefined) {
    const kind = s.hole !== undefined ? "hole" as const : "written" as const;
    const at = { path: passagePath(kindId), field: `sections.${s.id}.text` };
    const text = passageOf(read, kindId, s.id);
    const lines = text !== null ? [...head, text, "", cite([at.path], [at.field]), ""]
      // A fact the catalog knows no record type holds yet is shown as a hole (EE-230) until a passage fills it.
      : s.hole !== undefined ? [...head, `_Not recorded: ${s.hole}_`, ""] : [...head, `_To write: ${s.write}_`, ""];
    return { id: s.id, title: s.title, kind, as, sources: [at], value: text, lines };
  }
  const found = s.from === undefined ? [] : read(s.from);
  const made = (lines: string[], sources: SectionSource[], value: RenderedSection["value"]): Made =>
    ({ id: s.id, title: s.title, kind: "bound", as, sources, value, lines: lines.length ? [...head, ...lines] : [] });
  if (!found.length) return made(s.optional ? [] : [`_Not recorded: no ${s.from} in this venture. Write the record before this document._`, ""], [], null);

  if (as === "table") {
    const columns = s.columns ?? [];
    const rows = rowsOf(s, found);
    if (!rows.length) return made(s.optional ? [] : [`_Not recorded: ${found.map((f) => `\`${f.path}\``).join(", ")} ${found.length === 1 ? "holds" : "hold"} no rows${s.items ? ` at \`${s.items}\`` : ""}._`, ""], [], null);
    const value = rows.map((r) => columns.map((c) => cell(columnValue(c.field, r))));
    const body = rows.map((r, i) => value[i].map((c, j) => {
      const text = cellText(c);
      const target = j === 0 && opts.link ? opts.link(r.path) : null;
      return target ? `[${text || r.path}](${target})` : text;
    }));
    const lines = [
      ...(opts.markers ? [`<!-- naive:rows ${rows.map((r) => (r.item === undefined ? r.path : `${r.path}#items/${r.item}`)).join(",")} -->`] : []),
      `| ${columns.map((c) => cellText(c.title)).join(" | ")} |`,
      `| ${columns.map(() => "---").join(" | ")} |`,
      ...body.map((cells) => `| ${cells.join(" | ")} |`),
      "",
      cite(rows.map((r) => r.path), columns.map((c) => columnCite(s, c.field))),
      "",
    ];
    return made(lines, rows.map((r) => (r.item === undefined ? { path: r.path } : { path: r.path, item: r.item })), value);
  }

  if (as === "entries" && s.field) {
    const name = s.field;
    const rows = found.flatMap(({ path, body }) => {
      const map = field(body, name);
      return isObject(map) ? Object.entries(map).map(([key, v]) => ({ path, key, v: cell(v) })) : [];
    });
    if (!rows.length) return made(s.optional ? [] : [`_Not recorded: ${found.map((f) => `\`${f.path}\``).join(", ")} ${found.length === 1 ? "has" : "have"} no \`${name}\` entries._`, ""], [], null);
    const lines = [
      ...(opts.markers ? [`<!-- naive:rows ${rows.map((r) => `${r.path}#entries/${r.key}`).join(",")} -->`] : []),
      "| Key | Value |",
      "| --- | --- |",
      ...rows.map((r) => `| ${cellText(humanize(r.key))} | ${cellText(r.v)} |`),
      "",
      cite(rows.map((r) => r.path), [name]),
      "",
    ];
    return made(lines, rows.map((r) => ({ path: r.path, field: `${name}.${r.key}` })), rows.map((r) => [r.key, r.v]));
  }

  if (as === "list" && s.field) {
    const name = s.field;
    const rows = rowsOf(s, found).flatMap((r) => (strings(field(r.row, name)) ?? []).map((v) => ({ ...r, v: v.trim() }))).filter((r) => r.v);
    if (!rows.length) return made(s.optional ? [] : [`_Not recorded: ${found.map((f) => `\`${f.path}\``).join(", ")} ${found.length === 1 ? "has" : "have"} no \`${name}\` to list._`, ""], [], null);
    const sources = rows.map((r) => ({ path: r.path, field: name, ...(r.item === undefined ? {} : { item: r.item }) }));
    return made([...rows.map((r) => `- ${r.v}`), "", cite(rows.map((r) => r.path), [s.items ? `${s.items}.${name}` : name]), ""], sources, rows.map((r) => r.v));
  }

  const body: string[] = [];
  const sources: SectionSource[] = [];
  let value: RenderedSection["value"] = null;
  for (const { path, body: record } of found) {
    if (!s.field) {
      body.push(`_The writer fills this from \`${path}\`, which the catalog names as its source._`, "");
      sources.push({ path });
      continue;
    }
    const v = field(record, s.field);
    if (typeof v === "string" && v.trim()) { body.push(v.trim(), ""); value = found.length === 1 ? v.trim() : null; }
    else if (Array.isArray(v) && v.every((x) => typeof x === "string") && v.length) { body.push(...v.map((x) => `- ${x}`), ""); value = found.length === 1 ? v as string[] : null; }
    else { if (!s.optional) body.push(`_Not recorded: \`${path}\` has no \`${s.field}\` to quote._`, ""); continue; }
    body.push(`Source: \`${path}\` (\`${s.field}\`)`, "");
    sources.push({ path, field: s.field });
  }
  return made(body, sources, value);
}

/** Each section of one document kind as the render makes it, wrapped in markers when asked, in catalog order. Pure. */
function sectionsOf(c: DocumentCatalog, kindId: string, read: Read, opts: RenderOptions): Made[] {
  const k = kind(c, kindId);
  if (!k) throw new Error(`no document kind ${kindId} in ${CATALOG}: ${c.kinds.map((x) => x.id).join(", ")}`);
  return k.sections.map((s) => {
    const m = section(s, k.id, read, opts);
    return opts.markers && m.lines.length ? { ...m, lines: [`<!-- naive:section ${m.id} -->`, ...m.lines, "<!-- naive:end -->", ""] } : m;
  });
}

/**
 * Every section of one document kind as structured parts: its kind (bound, written or hole), how it shows, the
 * records and fields it came from, its Markdown and its value. The Obsidian mirror wraps each in markers and reads
 * edits back against it (EE-282). Pure.
 */
export function renderSections(c: DocumentCatalog, kindId: string, read: Read, opts: RenderOptions = {}): RenderedSection[] {
  return sectionsOf(c, kindId, read, opts).map(({ lines, ...m }) => ({ ...m, markdown: lines.join("\n") }));
}

/**
 * The reading copy of one document kind, as Markdown. Every section cites the record it came from, a record that is
 * missing is shown as missing and never filled in, and the header says the document is rendered from records and is
 * not itself a record. `read` returns every record matching a section's `from` (one for a plain path, any number for
 * a path with *) and the document's own passages at passagePath(kind). With `markers`, each section is wrapped in
 * `<!-- naive:section <id> -->` and `<!-- naive:end -->`, and a table carries its rows' record paths before it.
 */
export function renderMarkdown(c: DocumentCatalog, kindId: string, read: Read, { at, ...opts }: { at: string } & RenderOptions): string {
  const k = kind(c, kindId);
  if (!k) throw new Error(`no document kind ${kindId} in ${CATALOG}: ${c.kinds.map((x) => x.id).join(", ")}`);
  const lines = [
    `# ${k.title}`,
    "",
    `${k.purpose}.`,
    "",
    `Audience: ${k.audience.join(", ")}. Rendered ${at} from the records cited below, by \`naive render ${k.id}\`.`,
    "",
    "> This is a view of the records, not a record. Change a fact in its record and render again; never edit a fact here.",
    "",
  ];
  for (const m of sectionsOf(c, k.id, read, opts)) lines.push(...m.lines);
  const highest = k.highest_rung;
  lines.push("---", "", `Next rung: ${highest === "reading-copy" ? "none, this kind stops at the reading copy" : `${highest}, once a person has approved this copy`}.`, "");
  return lines.join("\n");
}
