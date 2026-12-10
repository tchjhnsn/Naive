// A business folder as an Obsidian vault folder: one note per record and one Bases file per view, so a person sees
// the business's records the way a Notion database shows rows (table, cards, grouped by a field). The mirror is
// derived: every note is rebuilt from the record it names and the records stay the source of truth. Each function
// folder opens with its documents (EE-282), and the words a person edits in a document are read back into its records
// with --read (obsidian-read.ts); an edit to a record note is not read back (not built).
//
//   naive obsidian <venture dir> --out <folder in a vault> [--json]
//   node packages/naive/src/interfaces/harness/obsidian.ts <venture dir> --out <folder in a vault> [--json]
//
// What it writes, under <out>/<venture id>/:
//   <function>/<type>/<name>.md
//                        one note per JSON record the data model types, in a folder for its function ("03 Marketing
//                        and sales", numbered in APQC's order; "00 Business/<layer>" for a record type no function owns)
//                        and a folder for its record type ("Customers"), named by the record's name or title. Three or
//                        more record types in one folder sharing a first word share a folder ("Validation/Plans").
//                        Its properties are the record's top-level fields that are text, numbers, true or false, or
//                        lists of text; a field that names another record of the business becomes a wikilink to its
//                        note (the data model's top-level refs, and a field whose name is the folder or record type of
//                        the record it names). Long text goes in the body under its field's name in words, a list of
//                        flat objects as a table and any other nested value as bullets.
//   <type folder>/<type>.base  one Bases file per record type, a table of every record of that type.
//   <function>/<function>.md   the function's index note, every table in it embedded.
//   Views/<title>.base   one Bases file per saved view (views/<id>.json): its fields, filters and sort. Bases has
//                        no board, calendar or timeline layout, so a board shows as a table grouped by its field, a
//                        calendar and a timeline as a table sorted by their date, and a gallery as cards.
//   Home.md              the business's name and promise, a map of the function folders and every saved view.
//   .naive-mirror        the list of files the last run wrote. A rerun removes the folder only when this file is
//                        there, so it never deletes a folder a person made; a folder with other files is refused.
//
// The pure half (recordTypeOf, linkTargets, typeFolders, placeNotes, noteFor, baseForType, baseForView, indexFor,
// homeFor, mirrorFiles) reads nothing
// and writes nothing; mirrorVenture reads the business and writeMirror writes the folder.

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { globRegExp, readDataModel, venturePaths, VENTURE_PREFIX } from "../../records/index.ts";
import { nowIso } from "../../platform/clock.ts";
import type { DataModel, DocumentCatalog, SavedView } from "../../records/types/records.d.ts";
import { catalog as documentCatalog, renderMarkdown, type Read } from "../../engine/documents.ts";
import { readsOf } from "../../engine/document-sources.ts";
import { ventureFile } from "../../core/venture-paths.ts";

/** Any value a record holds, as JSON. */
export type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
/** One record's fields. */
export type Obj = { [k: string]: Json };

/** One record of the business: its path from the business folder, its record type, its id and its fields. */
export interface MirrorRecord { path: string; type: string; id: string; body: Obj }

/** The marker a rerun looks for before it removes the folder. */
export const MARKER = ".naive-mirror";
/** A text value longer than this goes in the note's body instead of its properties. */
export const LONG_TEXT = 160;
/** At most this many columns in a record type's table. */
export const MAX_COLUMNS = 8;

const isObj = (v: Json | undefined): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const isScalar = (v: Json | undefined): v is string | number | boolean => typeof v === "string" || typeof v === "number" || typeof v === "boolean";
const SAFE_KEY = /^[A-Za-z_][A-Za-z0-9_-]*$/;
const yamlKey = (k: string): string => (SAFE_KEY.test(k) ? k : JSON.stringify(k));
const yamlValue = (v: string | number | boolean): string => (typeof v === "string" ? JSON.stringify(v) : String(v));
const prop = (k: string): string => (/^[A-Za-z_][A-Za-z0-9_]*$/.test(k) ? `note.${k}` : `note[${JSON.stringify(k)}]`);
const notePath = (recordPath: string): string => recordPath.replace(/\.json$/, "");

/** The record type of a path in a business folder, from the data model's venture paths, or null. */
export function recordTypeOf(path: string, model: Pick<DataModel, "records">): string | null {
  for (const r of model.records) {
    if (r.level !== "venture" && r.level !== undefined) continue;
    if ((r.kind ?? "record") !== "record") continue;
    if (venturePaths(r).some((v) => globRegExp(VENTURE_PREFIX + v).test(`instance/${path}`))) return r.id;
  }
  return null;
}

const singular = (word: string): string => word.replace(/ies$/, "y").replace(/s$/, "");

/**
 * For each record, the fields that name another record of the business, mapped to that record's note path. A field
 * counts when the data model declares it a top-level ref of the record's type, or when its name, made singular, is
 * the record type or the folder of the one record whose id it holds.
 */
export function linkTargets(records: readonly MirrorRecord[], model: Pick<DataModel, "records">): Map<string, Map<string, string>> {
  const byId = new Map<string, MirrorRecord[]>();
  for (const r of records) byId.set(r.id, [...(byId.get(r.id) ?? []), r]);
  const declared = new Map(model.records.map((t) => [t.id, new Map((t.refs ?? []).filter((x) => !/[.[]/.test(x.field)).map((x) => [x.field, x.to]))]));
  const out = new Map<string, Map<string, string>>();
  for (const r of records) {
    const links = new Map<string, string>();
    for (const [field, value] of Object.entries(r.body)) {
      if (field === "id") continue;
      const ids = typeof value === "string" ? [value] : Array.isArray(value) && value.every((x) => typeof x === "string") ? (value as string[]) : [];
      for (const id of ids) {
        const to = declared.get(r.type)?.get(field);
        const hits = (byId.get(id) ?? []).filter((t) => t.path !== r.path && (to ? t.type === to : fits(field, t)));
        if (hits.length === 1) links.set(`${field}\u0000${id}`, notePath(hits[0].path));
      }
    }
    if (links.size) out.set(r.path, links);
  }
  return out;
}

function fits(field: string, target: MirrorRecord): boolean {
  const f = singular(field.replace(/_ids?$/, ""));
  const folder = singular(dirname(target.path).split("/").pop() ?? "");
  return f.length > 2 && (f === folder || f === target.type || target.type.endsWith(`-${f}`) || folder.endsWith(`-${f}`));
}

const DEPARTMENTS = (JSON.parse(readFileSync(new URL("../../functions/departments.json", import.meta.url), "utf8")) as { departments: { id: string }[] }).departments.map((d) => d.id);
const SHORT_NAMES: Record<string, string> = { it: "IT" };

/** A key or id as words a person reads: `why_now` is "Why now", `decision-record` is "Decision record". */
export const humanize = (key: string): string => key.replace(/[-_]+/g, " ").trim().replace(/^./, (c) => c.toUpperCase());

const UNCOUNTED = new Set(["criteria", "people", "evidence", "telos", "readiness", "feedback", "triage", "market", "fit", "terms", "rights", "answers", "pricing"]);
const NAMES: Record<string, string> = { icp: "Ideal customer profiles", "naive-config": "Naive settings", "spend-register": "Spend" };

/** A plural for a record type's folder: "Customer" is "Customers", "Opportunity" is "Opportunities", "Evidence" stays. */
export function plural(words: string): string {
  const last = words.split(" ").pop()?.toLowerCase() ?? "";
  if (UNCOUNTED.has(last) || /s$/i.test(words) && !/ss$/i.test(words)) return words;
  if (/(ss|x|ch|sh)$/i.test(words)) return `${words}es`;
  if (/[^aeiou]y$/i.test(words)) return `${words.slice(0, -1)}ies`;
  return `${words}s`;
}

/** The top folder for a function: its place among the 13 and its name ("03 Marketing and sales"); no function is "00 Business". */
export function functionFolder(fn: string | null | undefined): string {
  const i = fn ? DEPARTMENTS.indexOf(fn) : -1;
  if (i < 0 || !fn) return "00 Business";
  return `${String(i + 1).padStart(2, "0")} ${SHORT_NAMES[fn] ?? humanize(fn)}`;
}

const LAYER_NAMES: Record<string, string> = { governance: "Governance", operations: "Operations", knowledge: "Knowledge", evidence: "Evidence", purpose: "Research", interface: "Settings", system: "Settings" };

/** The folder inside a function's folder that holds its records, below its documents. */
export const RECORDS_FOLDER = "Records";

/** The folder name for a record type on its own: "Customers". */
export const typeFolder = (type: string): string => NAMES[type] ?? plural(humanize(type));

/**
 * The folder of every record type, under the business folder: `<function folder>/<record type folder>`. A record type
 * with no function goes under "00 Business" in its layer's folder, and three or more record types in one folder that
 * share a first word ("validation-plan", "validation-pricing") share a folder named for it.
 */
export function typeFolders(types: Iterable<string>, model: Pick<DataModel, "records">): Map<string, string> {
  const meta = new Map(model.records.map((t) => [t.id, t]));
  const parent = new Map<string, string>();
  for (const type of types) {
    const t = meta.get(type);
    const fn = t?.function ?? null;
    // A function's folder opens with its documents, so its records sit one level down (EE-282).
    parent.set(type, fn ? `${functionFolder(fn)}/${RECORDS_FOLDER}` : `${functionFolder(null)}/${LAYER_NAMES[t?.layer ?? ""] ?? "Other"}`);
  }
  const out = new Map<string, string>();
  const groups = new Map<string, string[]>();
  for (const [type, folder] of parent) {
    const first = type.split("-")[0];
    if (type.includes("-") && !NAMES[type]) groups.set(`${folder}\u0000${first}`, [...(groups.get(`${folder}\u0000${first}`) ?? []), type]);
  }
  for (const [type, folder] of parent) {
    const first = type.split("-")[0];
    const group = groups.get(`${folder}\u0000${first}`) ?? [];
    out.set(type, group.length >= 3 && group.includes(type) ? `${folder}/${humanize(first)}/${typeFolder(type.slice(first.length + 1))}` : `${folder}/${typeFolder(type)}`);
  }
  return out;
}

/** A name a file can carry: the characters a vault or a file system refuses taken out, and no trailing dot. */
export const cleanName = (s: string): string => s.replace(/[\\/:*?"<>|#^[\]]/g, "").replace(/\s+/g, " ").trim().replace(/\.+$/, "");

/** The name a note is shown by: the record's name or title when short, else its id in words. */
export function displayName(record: MirrorRecord): string {
  for (const k of ["name", "title"]) {
    const v = record.body[k];
    if (typeof v === "string" && v.length <= 80 && cleanName(v)) return cleanName(v);
  }
  return cleanName(humanize(record.id)) || record.id;
}

const titleOf = (body: Obj, id: string): string => {
  for (const k of ["name", "title", "statement", "question"]) if (typeof body[k] === "string" && (body[k] as string).length <= 120) return body[k] as string;
  return humanize(id);
};

/**
 * Where each record's note goes, by record path: `<record type folder>/<name>`, less `.md`. Records that would share
 * a name in one folder keep their id beside it, and then the folder they sit in.
 */
export function placeNotes(records: readonly MirrorRecord[], model: Pick<DataModel, "records">, folders = typeFolders(new Set(records.map((r) => r.type)), model)): Map<string, string> {
  const candidates = (r: MirrorRecord): string[] => {
    const folder = folders.get(r.type) ?? functionFolder(null);
    const name = displayName(r);
    const where = cleanName(humanize(dirname(r.path).split("/").pop() ?? ""));
    return [name, `${name} (${cleanName(r.id)})`, `${name} (${where} ${cleanName(r.id)})`, `${name} (${cleanName(r.path.replace(/\.json$/, "").replace(/\//g, " "))})`]
      .filter((n) => n.toLowerCase() !== (folder.split("/").pop() ?? "").toLowerCase())
      .map((n) => `${folder}/${n}`);
  };
  const out = new Map<string, string>();
  let level = new Map(records.map((r) => [r.path, 0]));
  for (let round = 0; round < 4; round++) {
    const counts = new Map<string, number>();
    for (const r of records) {
      const key = candidates(r)[Math.min(level.get(r.path) ?? 0, candidates(r).length - 1)].toLowerCase();
      counts.set(key, (counts.get(key) ?? 0) + 1);
    }
    const next = new Map(level);
    for (const r of records) {
      const c = candidates(r);
      const at = Math.min(level.get(r.path) ?? 0, c.length - 1);
      if ((counts.get(c[at].toLowerCase()) ?? 0) > 1 && at < c.length - 1) next.set(r.path, at + 1);
      out.set(r.path, c[at]);
    }
    if ([...next].every(([k, v]) => level.get(k) === v)) break;
    level = next;
  }
  return out;
}

/** The note for one record: properties from its short fields, wikilinks for the records it names, and a body. */
export function noteFor(record: MirrorRecord, links: ReadonlyMap<string, string> = new Map()): string {
  const title = titleOf(record.body, record.id);
  const link = (field: string, id: string): string | null => links.get(`${field}\u0000${id}`) ?? null;
  const props: string[] = [`naive_type: ${yamlValue(record.type)}`, `naive_source: ${yamlValue(record.path)}`, `tags:`, `  - ${yamlValue(`naive/${record.type}`)}`];
  const sections: string[] = [];
  for (const [key, value] of Object.entries(record.body)) {
    if (key === "tags" || key === "naive_type" || key === "naive_source") {
      sections.push(section(key, value));
      continue;
    }
    if (value === null) props.push(`${yamlKey(key)}:`);
    else if (typeof value === "string" && (value.length > LONG_TEXT || value.includes("\n"))) sections.push(section(key, value));
    else if (isScalar(value)) props.push(`${yamlKey(key)}: ${yamlValue(typeof value === "string" ? (link(key, value) ?? value) : value)}`);
    else if (Array.isArray(value) && value.every(isScalar) && !value.some((x) => typeof x === "string" && x.length > LONG_TEXT)) {
      props.push(value.length ? `${yamlKey(key)}:` : `${yamlKey(key)}: []`);
      for (const x of value) props.push(`  - ${yamlValue(typeof x === "string" ? (link(key, x) ?? x) : x)}`);
    } else sections.push(section(key, value));
  }
  const lead = ["summary", "description"].map((k) => record.body[k]).find((v): v is string => typeof v === "string" && v.length <= LONG_TEXT);
  const body = [`# ${title}`, ...(lead ? [lead] : []), ...sections, `---\n\nRebuilt from \`${record.path}\` by \`naive obsidian\`. Change the record, not this note.`];
  return `---\n${props.join("\n")}\n---\n\n${body.join("\n\n")}\n`;
}

const inline = (v: string | number | boolean): string => String(v).replace(/\s*\n\s*/g, " ");
const cell = (v: Json | undefined): string => (v === null || v === undefined ? "" : inline(v as string | number | boolean).replace(/\|/g, "\\|"));
const LABEL_KEYS = ["name", "title", "label", "statement", "summary", "question", "id"];
const labelKey = (o: Obj): string | null => LABEL_KEYS.find((k) => isScalar(o[k])) ?? null;

/** A list of flat objects that share their keys, as a Markdown table, or null when it would not read as one. */
export function tableFor(items: readonly Json[]): string | null {
  if (items.length < 2 || !items.every(isObj)) return null;
  const rows = items as Obj[];
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  if (keys.length > 6) return null;
  if (!rows.every((r) => Object.values(r).every((v) => v === null || (isScalar(v) && String(v).length <= 80)))) return null;
  return [`| ${keys.map(humanize).join(" | ")} |`, `| ${keys.map(() => "---").join(" | ")} |`, ...rows.map((r) => `| ${keys.map((k) => cell(r[k])).join(" | ")} |`)].join("\n");
}

/** Any value as Markdown bullets: a field as "**Name:** value", an item of a list under its name or statement. */
export function bullets(value: Json, depth = 0): string[] {
  const pad = "  ".repeat(depth);
  if (value === null) return [];
  if (isScalar(value)) return [`${pad}- ${inline(value)}`];
  if (Array.isArray(value)) {
    return value.flatMap((item) => {
      if (!isObj(item)) return Array.isArray(item) ? bullets(item, depth + 1) : bullets(item, depth);
      const k = labelKey(item);
      const rest: Obj = Object.fromEntries(Object.entries(item).filter(([key]) => key !== k));
      return [`${pad}- **${k ? inline(item[k] as string) : "Item"}**`, ...bullets(rest, depth + 1)];
    });
  }
  return Object.entries(value).flatMap(([k, v]) => {
    if (v === null || (Array.isArray(v) && !v.length)) return [];
    if (isScalar(v)) return [`${pad}- **${humanize(k)}:** ${inline(v)}`];
    return [`${pad}- **${humanize(k)}:**`, ...bullets(v, depth + 1)];
  });
}

function section(key: string, value: Json): string {
  const heading = `## ${humanize(key)}`;
  if (typeof value === "string") return `${heading}\n\n${value}`;
  if (Array.isArray(value)) {
    const table = tableFor(value);
    if (table) return `${heading}\n\n${table}`;
  }
  return `${heading}\n\n${bullets(value).join("\n") || "(empty)"}`;
}

const shown = (v: Json | undefined): boolean => isScalar(v) || (Array.isArray(v) && v.every(isScalar));

/** The table of every record of one type: the fields most of its records show as properties, in first-seen order. */
export function baseForType(type: string, records: readonly MirrorRecord[]): string {
  const counts = new Map<string, number>();
  for (const r of records) for (const [k, v] of Object.entries(r.body)) if (k !== "id" && shown(v) && !(typeof v === "string" && v.length > LONG_TEXT)) counts.set(k, (counts.get(k) ?? 0) + 1);
  const columns = [...counts.entries()].filter(([, n]) => n * 2 >= records.length).map(([k]) => k).slice(0, MAX_COLUMNS);
  const lines = [
    `filters:`,
    `  and:`,
    `    - ${yamlValue(`${prop("naive_type")} == ${JSON.stringify(type)}`)}`,
    `views:`,
    `  - type: table`,
    `    name: ${yamlValue(typeFolder(type))}`,
    `    order:`,
    `      - file.name`,
    ...columns.map((c) => `      - ${prop(c)}`),
  ];
  return `${lines.join("\n")}\n`;
}

const literal = (v: string): string => (/^-?\d+(\.\d+)?$/.test(v) ? v : JSON.stringify(v));

/** One saved view's filter as Bases filter expressions; `in` becomes an `or` of equalities. */
export function filterLines(f: NonNullable<SavedView["filters"]>[number], indent: string): string[] {
  const p = prop(f.field);
  const v = f.value ?? "";
  const one = (expr: string): string[] => [`${indent}- ${yamlValue(expr)}`];
  switch (f.op) {
    case "eq": return one(`${p} == ${literal(v)}`);
    case "ne": return one(`${p} != ${literal(v)}`);
    case "gt": return one(`${p} > ${literal(v)}`);
    case "gte": return one(`${p} >= ${literal(v)}`);
    case "lt": return one(`${p} < ${literal(v)}`);
    case "lte": return one(`${p} <= ${literal(v)}`);
    case "contains": return one(`${p}.contains(${JSON.stringify(v)})`);
    case "empty": return one(`${p}.isEmpty()`);
    case "present": return one(`!${p}.isEmpty()`);
    case "in": return [`${indent}- or:`, ...v.split("|").map((x) => `${indent}    - ${yamlValue(`${p} == ${literal(x)}`)}`)];
  }
}

/** The Bases file for one saved view: its record type, filters, fields and sort, and the nearest Bases layout. */
export function baseForView(view: SavedView): string {
  const type = view.layout === "gallery" ? "cards" : "table";
  const sort = [...(view.sort ?? [])];
  const dateField = view.layout === "calendar" ? view.date_field : view.layout === "timeline" ? view.start_field : undefined;
  if (dateField && !sort.some((s) => s.field === dateField)) sort.unshift({ field: dateField });
  const note = view.layout === "board" ? `Bases has no board layout, so this board is a table grouped by ${view.group_by}.`
    : view.layout === "calendar" || view.layout === "timeline" ? `Bases has no ${view.layout} layout, so this is a table sorted by ${dateField}.` : null;
  const lines = [
    `filters:`,
    `  and:`,
    `    - ${yamlValue(`${prop("naive_type")} == ${JSON.stringify(view.record)}`)}`,
    ...(view.filters ?? []).flatMap((f) => filterLines(f, "    ")),
    `views:`,
    `  - type: ${type}`,
    `    name: ${yamlValue(view.title)}`,
    ...(view.layout === "board" && view.group_by ? [`    groupBy:`, `      property: ${prop(view.group_by)}`, `      direction: ASC`] : []),
    `    order:`,
    `      - file.name`,
    ...view.fields.map((f) => `      - ${prop(f)}`),
    ...(sort.length ? [`    sort:`, ...sort.flatMap((s) => [`      - property: ${prop(s.field)}`, `        direction: ${s.desc ? "DESC" : "ASC"}`])] : []),
  ];
  return `${note ? `# ${note}\n` : ""}${lines.join("\n")}\n`;
}

/** The folder of saved views, and where a saved view's Bases file goes. */
export const VIEWS_FOLDER = "Views";
const viewBase = (v: SavedView): string => `${VIEWS_FOLDER}/${cleanName(v.title) || v.id}.base`;
const indexNote = (folder: string): string => `${folder}/${folder.split("/").pop()?.replace(/^\d+ /, "")}`;

/** The index note of one top folder: each record type under it, grouped by the folder it sits in, with its table embedded. */
export function indexFor(folder: string, types: readonly { type: string; path: string; count: number }[], documents: readonly { title: string; path: string; purpose: string }[] = []): string {
  const parts = [`# ${folder.replace(/^\d+ /, "")}`, `Back to [[Home]].`];
  if (documents.length) parts.push(`## Documents\n\n${documents.map((d) => `- [[${d.path}|${d.title}]]: ${d.purpose}.`).join("\n")}`);
  if (types.length && documents.length) parts.push(`## Records\n\nWhat the documents are made of, one table per kind of record.`);
  let group = "";
  for (const t of types) {
    const inner = t.path.slice(folder.length + 1).split("/");
    // Below Records/ the record type folders are what a reader names, so the Records folder itself is not a heading.
    const shown = inner[0] === RECORDS_FOLDER ? inner.slice(1) : inner;
    const sub = shown.length > 1 ? shown.slice(0, -1).join(" / ") : "";
    const h = documents.length ? "#" : "";
    if (sub && sub !== group) parts.push(`${h}## ${sub}`);
    group = sub;
    parts.push(`${h}${sub ? "###" : "##"} ${shown[shown.length - 1]}\n\n${t.count} ${t.count === 1 ? "record" : "records"}.\n\n![[${t.path}/${inner[inner.length - 1]}.base]]`);
  }
  return `${parts.join("\n\n")}\n`;
}

/** The home note: the business's name and promise, each function's folder, and every saved view embedded. */
export function homeFor(venture: Obj, folders: readonly { folder: string; types: number; records: number; documents?: number }[], views: readonly SavedView[]): string {
  const name = typeof venture.name === "string" ? venture.name : String(venture.id ?? "Business");
  const core = isObj(venture.core) ? venture.core : {};
  const promise = typeof core.promise === "string" ? core.promise : null;
  const parts = [`# ${name}`];
  if (promise) parts.push(`> ${promise}`);
  if (typeof venture.phase === "string") parts.push(`Phase: ${venture.phase}`);
  parts.push(`## Where things are\n\nEach numbered folder is one function of the business, in the order of APQC's 13. It opens with that function's documents, such as the business plan or the marketing plan, and keeps the records they are made of one level down in Records, a table for each kind of record and a note for each record. "00 Business" holds what the whole business shares: its decisions, governance, meetings, teams and workers. Each top folder has a note of the same name that lists its documents and shows every table in it.\n\n${folders.map((f) => `- [[${indexNote(f.folder)}|${f.folder}]]: ${f.documents ? `${f.documents} ${f.documents === 1 ? "document" : "documents"}, ` : ""}${f.records} ${f.records === 1 ? "record" : "records"} of ${f.types} ${f.types === 1 ? "kind" : "kinds"}`).join("\n")}`);
  if (views.length) parts.push(`## Saved views\n\n${views.map((v) => `### ${v.title}\n\n![[${viewBase(v)}]]`).join("\n\n")}`);
  parts.push(`---\n\nRebuilt from the business folder by \`naive obsidian\`. A record note is rebuilt from its record, so change the record; a document's words are read back into its records with \`naive obsidian --read\`.`);
  return `${parts.join("\n\n")}\n`;
}

/** The CSS class a document note carries, which the vault stylesheet lays out as a document. */
export const DOCUMENT_CLASS = "naive-document";
/** Where the vault stylesheet goes, under the vault's own .obsidian folder, and its first line, which marks it as ours. */
export const SNIPPET = "snippets/naive-documents.css";
const SNIPPET_MARK = "/* Written by naive obsidian: the reading layout of a Naive document note. */";
/** The reading layout of a document note: a readable line length, a type scale, tables a reader can scan, and notes. */
export const DOCUMENT_CSS = `${SNIPPET_MARK}
.${DOCUMENT_CLASS} { --file-line-width: 42rem; font-size: 1.02em; line-height: 1.6; }
.${DOCUMENT_CLASS} h1 { font-size: 2em; margin-bottom: 0.2em; }
.${DOCUMENT_CLASS} h1 + p { color: var(--text-muted); margin-top: 0; }
.${DOCUMENT_CLASS} h2 { font-size: 1.3em; margin-top: 2em; border-bottom: 1px solid var(--background-modifier-border); padding-bottom: 0.2em; }
.${DOCUMENT_CLASS} table { width: 100%; border-collapse: collapse; font-size: 0.92em; }
.${DOCUMENT_CLASS} th { text-align: left; font-weight: 600; border-bottom: 2px solid var(--background-modifier-border); }
.${DOCUMENT_CLASS} td, .${DOCUMENT_CLASS} th { padding: 0.35em 0.6em; vertical-align: top; }
.${DOCUMENT_CLASS} tr:nth-child(even) td { background: var(--background-secondary); }
.${DOCUMENT_CLASS} em { color: var(--text-muted); }
.${DOCUMENT_CLASS} .footnotes { font-size: 0.8em; color: var(--text-muted); }
.${DOCUMENT_CLASS} .properties, .${DOCUMENT_CLASS} .metadata-container { display: none; }
`;

type Kind = DocumentCatalog["kinds"][number];

/** The documents a business has: each catalog kind of a function the business lists, less the kinds Naive's own roles make. */
export function documentsFor(c: DocumentCatalog, departments: readonly string[]): Kind[] {
  return c.kinds.filter((k) => departments.includes(k.function) && k.made_by === undefined);
}

/** Where a document's note goes: its function's folder, by its title. */
export const documentNote = (k: Pick<Kind, "function" | "title">): string => `${functionFolder(k.function)}/${cleanName(k.title)}`;

/**
 * The note for one document (EE-282): the reading copy with each section wrapped in the markers the read-back uses,
 * which Obsidian hides in reading view, the document kind in a hidden comment, a table's first cell linking to the
 * note of the record its row came from, and the CSS class the vault stylesheet lays out as a document. Pure.
 */
export function documentFor(c: DocumentCatalog, k: Kind, read: Read, opts: { at: string; business?: string; link?: (_path: string, _text: string) => string | null }): string {
  const copy = renderMarkdown(c, k.id, read, { at: opts.at, ...(opts.business ? { business: opts.business } : {}), markers: true, ...(opts.link ? { link: opts.link } : {}) });
  return `---\ncssclasses:\n  - ${DOCUMENT_CLASS}\n---\n\n<!-- naive:document ${k.id} -->\n${copy}`;
}

/** What a mirror needs beyond the records: the document passages by kind, the time it is built at and the catalog. */
export type MirrorExtras = { passages?: ReadonlyMap<string, string>; at?: string; catalog?: DocumentCatalog };

/** Every file of the mirror, by its path under the business's folder in the vault. Pure. */
export function mirrorFiles(venture: Obj, records: readonly MirrorRecord[], model: Pick<DataModel, "records">, extras: MirrorExtras = {}): Map<string, string> {
  const files = new Map<string, string>();
  const folders = typeFolders(new Set(records.map((r) => r.type)), model);
  const placed = placeNotes(records, model, folders);
  const byPath = new Map(records.map((r) => [r.path, r]));
  const targets = linkTargets(records, model);
  for (const r of records) {
    const links = new Map<string, string>();
    for (const [key, to] of targets.get(r.path) ?? []) {
      const target = byPath.get(`${to}.json`) ?? records.find((x) => notePath(x.path) === to);
      if (target) links.set(key, `[[${placed.get(target.path)}|${displayName(target)}]]`);
    }
    files.set(`${placed.get(r.path)}.md`, noteFor(r, links));
  }
  const byType = new Map<string, MirrorRecord[]>();
  for (const r of records) byType.set(r.type, [...(byType.get(r.type) ?? []), r]);
  const byTop = new Map<string, { type: string; path: string; count: number }[]>();
  for (const [type, rs] of byType) {
    const path = folders.get(type) ?? functionFolder(null);
    files.set(`${path}/${path.split("/").pop()}.base`, baseForType(type, rs));
    const top = path.split("/")[0];
    byTop.set(top, [...(byTop.get(top) ?? []), { type, path, count: rs.length }]);
  }
  // The documents (EE-282): each one the business's functions make, read from the same records the notes show.
  const c = extras.catalog ?? documentCatalog();
  const departments = Array.isArray(venture.departments) ? venture.departments.filter((d): d is string => typeof d === "string") : [];
  const bodies = new Map<string, unknown>([["venture.json", venture], ...records.map((r) => [r.path, r.body] as const)]);
  const read: Read = (from) => {
    if (from.startsWith("documents/") && from.endsWith(".md")) {
      const text = extras.passages?.get(from.slice("documents/".length, -".md".length));
      return text === undefined ? [] : [{ path: from, body: text }];
    }
    if (!from.includes("*")) return bodies.has(from) ? [{ path: from, body: bodies.get(from) }] : [];
    return readsOf(from, [...bodies.keys()].sort((a, b) => a.localeCompare(b))).map((path) => ({ path, body: bodies.get(path) }));
  };
  // A wikilink, as the record notes use, with its pipe escaped so the table keeps its columns.
  const link = (path: string, text: string): string | null => {
    const note = placed.get(path);
    return note ? `[[${note}\\|${text}]]` : null;
  };
  const business = typeof venture.name === "string" ? venture.name : undefined;
  const docsByTop = new Map<string, { title: string; path: string; purpose: string }[]>();
  for (const k of documentsFor(c, departments)) {
    const path = documentNote(k);
    files.set(`${path}.md`, documentFor(c, k, read, { at: extras.at ?? new Date(0).toISOString(), ...(business ? { business } : {}), link }));
    const top = functionFolder(k.function);
    docsByTop.set(top, [...(docsByTop.get(top) ?? []), { title: k.title, path, purpose: k.purpose }]);
  }
  const tops = [...new Set([...byTop.keys(), ...docsByTop.keys()])].sort();
  for (const top of tops) {
    const types = (byTop.get(top) ?? []).sort((a, b) => a.path.localeCompare(b.path));
    files.set(`${indexNote(top)}.md`, indexFor(top, types, docsByTop.get(top) ?? []));
  }
  const views = records.filter((r) => r.type === "saved-view").map((r) => r.body as unknown as SavedView).sort((a, b) => a.title.localeCompare(b.title));
  for (const v of views) files.set(viewBase(v), baseForView(v));
  const summary = tops.map((folder) => ({ folder, types: byTop.get(folder)?.length ?? 0, records: (byTop.get(folder) ?? []).reduce((n, t) => n + t.count, 0), documents: docsByTop.get(folder)?.length ?? 0 }));
  files.set("Home.md", homeFor(venture, summary, views));
  return files;
}

const SKIP_DIRS = new Set([".naive", "_private", "_drafts", "_eval", "node_modules", ".git"]);

/** Every JSON record the data model types in a business folder, private folders and logs left out. */
export function readRecords(dir: string, model: Pick<DataModel, "records"> = readDataModel()): MirrorRecord[] {
  const out: MirrorRecord[] = [];
  const walk = (sub: string): void => {
    for (const name of readdirSync(join(dir, sub)).sort()) {
      const rel = sub ? `${sub}/${name}` : name;
      if (statSync(join(dir, rel)).isDirectory()) {
        if (!SKIP_DIRS.has(name)) walk(rel);
        continue;
      }
      if (!name.endsWith(".json") || rel === "venture.json") continue;
      const type = recordTypeOf(rel, model);
      if (!type) continue;
      let body: Json;
      try { body = JSON.parse(readFileSync(join(dir, rel), "utf8")) as Json; } catch { continue; }
      if (!isObj(body) || body.private === true) continue;
      out.push({ path: rel, type, id: typeof body.id === "string" ? body.id : name.replace(/(\.[a-z]+)?\.json$/, ""), body });
    }
  };
  walk("");
  return out;
}

/** The mirror of one business folder, by path under its folder in the vault. */
export function mirrorVenture(dir: string, model: Pick<DataModel, "records"> = readDataModel()): { id: string; files: Map<string, string> } {
  const venture = JSON.parse(readFileSync(ventureFile(dir, "venture.json"), "utf8")) as Obj;
  const id = typeof venture.id === "string" ? venture.id : "business";
  const passages = new Map<string, string>();
  const docs = join(dir, "documents");
  if (existsSync(docs)) for (const name of readdirSync(docs)) if (name.endsWith(".md")) passages.set(name.slice(0, -3), readFileSync(join(docs, name), "utf8"));
  return { id, files: mirrorFiles(venture, readRecords(dir, model), model, { passages, at: nowIso() }) };
}

/** Writes the mirror to `<out>/<id>/`, replacing an earlier mirror and refusing a folder a person made. */
export function writeMirror(out: string, id: string, files: ReadonlyMap<string, string>): string {
  const root = resolve(out, id);
  if (existsSync(root)) {
    if (!existsSync(join(root, MARKER))) {
      if (readdirSync(root).length) throw new Error(`${root} holds files naive obsidian did not write; choose another --out or empty it`);
    } else rmSync(root, { recursive: true });
  }
  for (const [path, text] of files) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  writeFileSync(join(root, MARKER), `${[...files.keys()].sort().join("\n")}\n`);
  return root;
}

/**
 * Writes the document stylesheet into the vault that holds `out`: the nearest folder above it with an .obsidian folder,
 * at .obsidian/snippets/naive-documents.css. It replaces only a file it wrote (its first line marks it), and returns the
 * path, or null when `out` is in no vault or a person's file of that name is there. The person turns it on once, in
 * Settings, Appearance, CSS snippets.
 */
export function writeSnippet(out: string): string | null {
  let at = resolve(out);
  while (!existsSync(join(at, ".obsidian"))) {
    const up = dirname(at);
    if (up === at) return null;
    at = up;
  }
  const file = join(at, ".obsidian", SNIPPET);
  if (existsSync(file) && !readFileSync(file, "utf8").startsWith(SNIPPET_MARK)) return null;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, DOCUMENT_CSS);
  return file;
}

if (import.meta.url === `file://${process.argv[1]}` && process.argv.includes("--read")) {
  // naive obsidian <venture dir> --read --from <mirror folder> [--dry-run] [--json]: a person's document edits, back into the records.
  const args = process.argv.slice(2);
  const from = args.indexOf("--from");
  const dir = args.find((a, i) => !a.startsWith("--") && i !== from + 1);
  if (!dir || from < 0 || !args[from + 1]) {
    console.error("usage: naive obsidian <venture dir> --read --from <the mirror's folder> [--dry-run] [--json]");
    process.exit(2);
  }
  const { readBack } = await import("./obsidian-read.ts");
  const { runVenture } = await import("../../core/effect/run.ts");
  // The read-back is an Effect, so the command is where it runs, on the runtime of the business it names. A refusal,
  // a mirror that is no mirror of this business included, prints as one line there and sets the exit code, and
  // nothing below reads it as no edit.
  const results = await runVenture(resolve(dir), readBack(resolve(dir), resolve(args[from + 1]), { dryRun: args.includes("--dry-run") }));
  if (results !== undefined) {
    if (args.includes("--json")) console.log(JSON.stringify(results, null, 2));
    else if (!results.length) console.log("naive obsidian --read: no document was edited.");
    else for (const r of results) {
      console.log(`${r.document}:`);
      for (const w of r.written) console.log(`  ${args.includes("--dry-run") ? "would write" : w.draft ? "held as a draft" : "wrote"} ${w.route} (${w.fields.join(", ")})`);
      for (const x of r.refused) console.log(`  not read back, ${x.section}: ${x.why}`);
      for (const f of r.failed) console.log(`  refused, ${f.route}: ${f.error}`);
    }
    process.exitCode = results.some((r) => r.failed.length) ? 1 : 0;
  }
} else if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const at = args.indexOf("--out");
  const dir = args.find((a, i) => !a.startsWith("--") && i !== at + 1);
  if (!dir || at < 0 || !args[at + 1]) {
    console.error("usage: naive obsidian <venture dir> --out <folder in a vault> [--json]");
    process.exit(2);
  }
  const { id, files } = mirrorVenture(resolve(dir));
  const root = writeMirror(args[at + 1], id, files);
  const snippet = writeSnippet(args[at + 1]);
  const notes = [...files.keys()].filter((p) => p.endsWith(".md")).length;
  const bases = [...files.keys()].filter((p) => p.endsWith(".base")).length;
  const documents = [...files.values()].filter((t) => t.includes("<!-- naive:document ")).length;
  if (args.includes("--json")) console.log(JSON.stringify({ folder: root, notes, documents, bases, snippet }, null, 2));
  else console.log(`naive obsidian: ${documents} documents, ${notes - documents} other notes and ${bases} views in ${relative(process.cwd(), root) || root}. Open Home.md in Obsidian.${snippet ? ` Turn on the naive-documents snippet in Settings, Appearance, CSS snippets.` : ""}`);
}
