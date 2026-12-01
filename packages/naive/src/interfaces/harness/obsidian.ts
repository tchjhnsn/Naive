// A business folder as an Obsidian vault folder: one note per record and one Bases file per view, so a person sees
// the business's records the way a Notion database shows rows (table, cards, grouped by a field). The mirror is
// derived: every note is rebuilt from the record it names, the records stay the source of truth, and an edit made
// in Obsidian is not read back (not built).
//
//   naive obsidian <venture dir> --out <folder in a vault> [--json]
//   node packages/naive/src/interfaces/harness/obsidian.ts <venture dir> --out <folder in a vault> [--json]
//
// What it writes, under <out>/<venture id>/:
//   <record path>.md     one note per JSON record the data model types, at the record's own path less .json. Its
//                        properties are the record's top-level fields that are text, numbers, true or false, or lists
//                        of text; a field that names another record of the business becomes a wikilink to its note
//                        (the data model's top-level refs, and a field whose name is the folder or record type of the
//                        record it names). Long text and nested objects go in the body, each under its field's name.
//   _views/<type>.base   one Bases file per record type the business holds, a table of every record of that type.
//   _views/<view>.base   one Bases file per saved view (views/<id>.json): its fields, filters and sort. Bases has
//                        no board, calendar or timeline layout, so a board shows as a table grouped by its field, a
//                        calendar and a timeline as a table sorted by their date, and a gallery as cards.
//   Home.md              the business's name and promise, with every view embedded.
//   .naive-mirror        the list of files the last run wrote. A rerun removes the folder only when this file is
//                        there, so it never deletes a folder a person made; a folder with other files is refused.
//
// The pure half (recordTypeOf, linkTargets, noteFor, baseForType, baseForView, homeFor, mirrorFiles) reads nothing
// and writes nothing; mirrorVenture reads the business and writeMirror writes the folder.

import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { globRegExp, readDataModel, venturePaths, VENTURE_PREFIX } from "../../records/index.ts";
import type { DataModel, SavedView } from "../../records/types/records.d.ts";

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Obj = { [k: string]: Json };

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

const titleOf = (body: Obj, id: string): string => {
  for (const k of ["name", "title", "statement", "question"]) if (typeof body[k] === "string" && (body[k] as string).length <= 120) return body[k] as string;
  return id;
};

/** The note for one record: properties from its short fields, wikilinks for the records it names, and a body. */
export function noteFor(record: MirrorRecord, links: ReadonlyMap<string, string> = new Map()): string {
  const title = titleOf(record.body, record.id);
  const link = (field: string, id: string): string | null => {
    const to = links.get(`${field}\u0000${id}`);
    return to ? `[[${to}|${id}]]` : null;
  };
  const props: string[] = [`naive_type: ${yamlValue(record.type)}`, `naive_source: ${yamlValue(record.path)}`, `tags:`, `  - ${yamlValue(`naive/${record.type}`)}`];
  const sections: string[] = [];
  for (const [key, value] of Object.entries(record.body)) {
    if (key === "tags" || key === "naive_type" || key === "naive_source") {
      sections.push(section(key, value));
      continue;
    }
    if (value === null) props.push(`${yamlKey(key)}:`);
    else if (typeof value === "string" && (value.length > LONG_TEXT || value.includes("\n"))) sections.push(`## ${key}\n\n${value}`);
    else if (isScalar(value)) props.push(`${yamlKey(key)}: ${yamlValue(typeof value === "string" ? (link(key, value) ?? value) : value)}`);
    else if (Array.isArray(value) && value.every(isScalar) && !value.some((x) => typeof x === "string" && x.length > LONG_TEXT)) {
      props.push(value.length ? `${yamlKey(key)}:` : `${yamlKey(key)}: []`);
      for (const x of value) props.push(`  - ${yamlValue(typeof x === "string" ? (link(key, x) ?? x) : x)}`);
    } else sections.push(section(key, value));
  }
  const body = [`# ${title}`, ...sections, `---\n\nRebuilt from \`${record.path}\` by \`naive obsidian\`. Change the record, not this note.`];
  return `---\n${props.join("\n")}\n---\n\n${body.join("\n\n")}\n`;
}

function section(key: string, value: Json): string {
  if (isScalar(value)) return `## ${key}\n\n${value}`;
  if (Array.isArray(value) && value.every(isScalar)) return `## ${key}\n\n${value.map((x) => `- ${x}`).join("\n")}`;
  return `## ${key}\n\n\`\`\`json\n${JSON.stringify(value, null, 2)}\n\`\`\``;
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
    `    name: ${yamlValue(`All ${type} records`)}`,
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

/** The home note: the business's name and promise, and every view embedded. */
export function homeFor(venture: Obj, types: readonly string[], views: readonly SavedView[]): string {
  const name = typeof venture.name === "string" ? venture.name : String(venture.id ?? "Business");
  const core = isObj(venture.core) ? venture.core : {};
  const promise = typeof core.promise === "string" ? core.promise : null;
  const parts = [`# ${name}`];
  if (promise) parts.push(`> ${promise}`);
  if (typeof venture.phase === "string") parts.push(`Phase: ${venture.phase}`);
  if (views.length) parts.push(`## Saved views\n\n${views.map((v) => `### ${v.title}\n\n![[_views/${v.id}.base]]`).join("\n\n")}`);
  parts.push(`## Every record type\n\n${types.map((t) => `- [[_views/${t}.base|${t}]]`).join("\n")}`);
  parts.push(`---\n\nRebuilt from the business folder by \`naive obsidian\`. Change the records, not these notes.`);
  return `${parts.join("\n\n")}\n`;
}

/** Every file of the mirror, by its path under the business's folder in the vault. Pure. */
export function mirrorFiles(venture: Obj, records: readonly MirrorRecord[], model: Pick<DataModel, "records">): Map<string, string> {
  const files = new Map<string, string>();
  const links = linkTargets(records, model);
  for (const r of records) files.set(`${notePath(r.path)}.md`, noteFor(r, links.get(r.path)));
  const byType = new Map<string, MirrorRecord[]>();
  for (const r of records) byType.set(r.type, [...(byType.get(r.type) ?? []), r]);
  const types = [...byType.keys()].sort();
  for (const t of types) files.set(`_views/${t}.base`, baseForType(t, byType.get(t) ?? []));
  const views = records.filter((r) => r.type === "saved-view").map((r) => r.body as unknown as SavedView).sort((a, b) => a.id.localeCompare(b.id));
  for (const v of views) files.set(`_views/${v.id}.base`, baseForView(v));
  files.set("Home.md", homeFor(venture, types, views));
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
  const venture = JSON.parse(readFileSync(join(dir, "venture.json"), "utf8")) as Obj;
  const id = typeof venture.id === "string" ? venture.id : "business";
  return { id, files: mirrorFiles(venture, readRecords(dir, model), model) };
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

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const at = args.indexOf("--out");
  const dir = args.find((a, i) => !a.startsWith("--") && i !== at + 1);
  if (!dir || at < 0 || !args[at + 1]) {
    console.error("usage: naive obsidian <venture dir> --out <folder in a vault> [--json]");
    process.exit(2);
  }
  const { id, files } = mirrorVenture(resolve(dir));
  const root = writeMirror(args[at + 1], id, files);
  const notes = [...files.keys()].filter((p) => p.endsWith(".md")).length;
  const bases = [...files.keys()].filter((p) => p.endsWith(".base")).length;
  if (args.includes("--json")) console.log(JSON.stringify({ folder: root, notes, bases }, null, 2));
  else console.log(`naive obsidian: ${notes} notes and ${bases} views in ${relative(process.cwd(), root) || root}. Open Home.md in Obsidian.`);
}
