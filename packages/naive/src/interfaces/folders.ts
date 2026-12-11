// The business folder a person sees (docs/design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md section 4, shape B,
// and section 9 row 2): one plain-named folder per function the business runs, each holding that function's readable
// pages and its own open questions. No developer words: no src/, no decisions/ at the top, no record anywhere in it.
//
//   naive render folders [--json] [--venture <dir>]
//   naive render folders --read [--dry-run] [--json]   reads a person's edits back (folders-read.ts, below)
//   node packages/naive/src/interfaces/folders.ts <venture dir> [--json]
//
// What it writes, in the business folder itself:
//   <Function>/<Document title>.md   one page per document kind of that function (packages/naive/src/functions/
//                                    documents.json, EE-218, EE-282), rendered by the document renderer
//                                    (packages/naive/src/engine/documents.ts). A page appears once a record it reads
//                                    exists, and a fact no record holds yet shows as a hole, never filled in.
//   <Function>/Decisions/<Name>.md   one page per open decision that function owns: the question, what it settles and
//                                    every option and candidate, so a person can answer it. A decision has no
//                                    document kind, so this is a plain record page.
//   .naive/folders.json              the files the last run wrote, each with the sha256 of the words left on it, so
//                                    the read-back below can tell a page a person edited from one the records have
//                                    moved past. Hidden with the rest of the store.
//
// The folder is derived, and nothing in it is a place a record sits. The records stay in the hidden store under
// .naive/ (packages/naive/src/core/venture-paths.ts), one writer still owns each fact, and every change still goes
// through the router. So this renderer holds no state and is no node kind of the venture graph: it is a view, worked
// out from the records on every run. A rerun rewrites only the files its own marker names, leaves a page whose words
// have not changed as it is, and refuses to touch a file a person put there.
//
// Each run installs the rules a person's agents read before it writes a page (packages/naive/src/interfaces/
// rules.ts, L3): the root AGENTS.md, one in each function folder, and the hidden .claude/ and .cursor/rules/ with
// the settings that make the harness itself refuse a direct edit to the store. That install keeps its own marker,
// so a page and a rules file are never owned by the same list.
//
// A person may edit a page, and `naive render folders --read` turns each edit into a write through the router in
// their name (packages/naive/src/interfaces/folders-read.ts, L4). That is why every page ends with one marker line
// naming what it renders, and why a document page wraps each section in `<!-- naive:section <id> -->` and
// `<!-- naive:end -->`: the read-back matches an edit to its field by those markers. It asks for
// `markers: "sections"`, so the rows marker, one line of up to forty-six record paths that nothing reads, stays off
// the page a person opens every day.
//
// The pure half (functionFolder, documentPage, decisionFunction, decisionName, decisionPage, recordPage,
// planFolders) reads nothing and writes nothing; readFolders reads the business and renderFolders writes the folder.

import { Effect } from "effect";
import { createHash } from "node:crypto";
import { join } from "node:path";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { runVenture } from "../core/effect/run.ts";
import { IoError, Refused } from "../core/effect/errors.ts";
import { entriesEffect } from "../core/provenance.ts";
import { nowIso } from "../platform/clock.ts";
import { HIDDEN, layoutOf, ventureFile } from "../core/venture-paths.ts";
import { catalog as documentCatalog, humanize, renderMarkdown, renderSections, type Kind, type Read } from "../engine/documents.ts";
import { passagePath, readsOf } from "../engine/document-sources.ts";
import { decisionFiles, recordOf } from "../engine/decisions.ts";
import { ownerOf, rankingContextEffect, VENTURE, type OwnerContext } from "../engine/decision-queue.ts";
import { bullets, cleanName, documentsFor, tableFor, type Json, type Obj } from "./harness/obsidian.ts";
import { installRules, rulesReport, type Installed } from "./rules.ts";
import type { DecisionRecord, DocumentCatalog } from "../records/types/records.d.ts";

/** The function folder an open question goes in when no class and no record names one (section 4.2). */
export const FALLBACK = "strategy";
/** The folder inside a function's folder that holds the questions it needs a person to answer. */
export const DECISIONS = "Decisions";
/** The list of files the last run wrote, inside the hidden store so the folder a person opens stays plain. */
export const MARKER = `${HIDDEN}/folders.json`;
/** What the marker says about itself, so a person who opens it knows what wrote it. */
export const MARKER_SAYS = "The files naive render folders wrote, with the sha256 of the words it left on each. It rewrites only these, removes one it no longer renders, and reads back a page whose words are no longer the ones it wrote.";

const SHORT: Readonly<Record<string, string>> = { it: "IT" };

/**
 * The line that says what a page renders, so the read-back knows which document kind or which question it is
 * reading. It goes last, after the words, so a person opening the file still reads its title first, and a Markdown
 * reader never shows it. `kindOfNote` in the Obsidian read-back reads the document line wherever it sits.
 */
export const pageMarker = (what: "document" | "decision", id: string): string => `<!-- naive:${what} ${id} -->`;
/** The question a page renders, or null for a page that renders none. */
export const decisionOfPage = (text: string): string | null => /<!-- naive:decision ([^\s>]+) -->/.exec(text)?.[1] ?? null;

/** A function's folder, in plain words: strategy is "Strategy", marketing-and-sales is "Marketing and sales". */
export const functionFolder = (fn: string): string => SHORT[fn] ?? humanize(fn);

/** Where one document kind's page goes: its function's folder, by the title the catalog gives it. */
export const documentPage = (k: Pick<Kind, "function" | "title">): string => `${functionFolder(k.function)}/${cleanName(k.title)}.md`;

/** The decision fields a person needs to answer the question, in the order the page shows them. */
export const DECISION_FIELDS = ["decides", "class", "needed_in", "due", "options", "candidates", "unlocks", "outcomes"] as const;

/** One page of the folder: where it goes, what made it, and its words. */
export type Page = { path: string; kind: "document" | "decision"; function: string; title: string; text: string };
/** A page that does not appear yet, and why. */
export type Waiting = { function: string; title: string; why: string };
/** What one render did. */
export type Rendered = {
  folder: string; pages: Page[]; waiting: Waiting[];
  wrote: string[]; unchanged: string[]; kept: string[]; removed: string[]; refused: { path: string; why: string }[];
  /** What the rules install did first (packages/naive/src/interfaces/rules.ts), under its own marker. */
  rules: Installed;
};

/**
 * The function that owns an open decision, by the same rule the decision queue ranks it under (by_function in
 * packages/naive/src/engine/decision-queue.ts): its class, else the record it decides, else the first record it
 * would change, else the venture, which shows under Strategy (section 4.2). `functions` are the functions the
 * business runs, so a question owned by a function it does not run shows under Strategy too, where its folder is.
 */
export function decisionFunction(d: Pick<DecisionRecord, "class" | "decides" | "applies_to" | "merged">, ctx: OwnerContext): { function: string; why: string } {
  const changed = [...new Set([...(d.merged?.files ?? []), ...(d.applies_to ?? []).map((t) => t.file), ...(d.decides?.path ? [d.decides.path] : [])])];
  const owner = ownerOf({ class: d.class ?? null, record: d.decides?.record ?? null, records: changed.map((f) => recordOf(f)) }, ctx);
  return owner.function === VENTURE
    ? { function: FALLBACK, why: `${owner.why}, so it is under ${functionFolder(FALLBACK)}` }
    : { function: owner.function, why: owner.why };
}

/** The name a question's page is shown by: its id in plain words ("founding-team" is "Founding team"). */
export const decisionName = (id: string): string => cleanName(humanize(id.replace(/\./g, " "))) || id;

const isObj = (v: unknown): v is Obj => !!v && typeof v === "object" && !Array.isArray(v);
const empty = (v: unknown): boolean => v === null || v === undefined || v === "" || (Array.isArray(v) && !v.length) || (isObj(v) && !Object.keys(v).length);
const longDate = (iso: string): string => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString("en-US", { year: "numeric", month: "long", day: "numeric", timeZone: "UTC" });
};

/** How a record's page is laid out: who it belongs to, when its facts last changed, and what to do with it. */
export type PageOptions = {
  title: string; source: string; at: string; business?: string; state?: string; lead?: string;
  /** The fields to show, in order; with none, every field but the id. A field that holds nothing is left out. */
  fields?: readonly string[];
  /** What a person does next, one line each, under the rule. */
  how?: readonly string[];
  /** The line saying what the page renders, last of all, for the read-back. */
  marker?: string;
};

/**
 * Any record as a readable page: a title block, a lead, each field it shows under its name in words (as a table when
 * its rows read as one, else as bullets), and the record it was rendered from. The document renderer makes the page
 * for every kind the catalog has (EE-282); a record with no kind, such as a decision, is shown by this. Pure.
 */
export function recordPage(body: Obj, opts: PageOptions): string {
  const keys = opts.fields ?? Object.keys(body).filter((k) => k !== "id");
  const lines = [`# ${opts.title}`, "", [opts.business ? `**${opts.business}**` : null, longDate(opts.at), opts.state].filter(Boolean).join(" · "), ""];
  if (opts.lead) lines.push(opts.lead, "");
  for (const key of keys) {
    const value = body[key];
    if (empty(value)) continue;
    lines.push(`## ${humanize(key)}`, "");
    if (typeof value === "string" || typeof value === "number" || typeof value === "boolean") lines.push(String(value), "");
    else {
      const table = Array.isArray(value) ? tableFor(value as Json[]) : null;
      lines.push(table ?? bullets(value as Json).join("\n"), "");
    }
  }
  lines.push("---", "");
  for (const line of opts.how ?? []) lines.push(line, "");
  lines.push(`_Rendered from \`${opts.source}\` by \`naive render folders\`. Change the record, not this page._`, "");
  if (opts.marker) lines.push(opts.marker, "");
  return lines.join("\n");
}

/** One open question as a page: the question, what it settles, every option and candidate, and how to answer it. */
export function decisionPage(d: DecisionRecord, opts: { source: string; at: string; business?: string }): string {
  const options = [...(d.options ?? []), ...(d.candidates ?? []).map((c) => c.id)];
  return recordPage(d as unknown as Obj, {
    title: d.question,
    source: opts.source,
    at: opts.at,
    ...(opts.business ? { business: opts.business } : {}),
    state: "Open: it needs you",
    ...(d.note ? { lead: d.note } : {}),
    fields: DECISION_FIELDS,
    how: [
      `Answer it with \`naive decide ${d.id} --by <your name> --answer <${options.length ? options.join(" | ") : "your answer"}>\`.`,
      "Only a person decides. Nothing here is settled until you do, and what you answer is written through the router in your name.",
      "Editing this page does not answer it: the read-back refuses an edited question and says to run that command, because an answer names who gave it and a page edit names nobody.",
    ],
    marker: pageMarker("decision", d.id),
  });
}

/** What the plan is worked out from: the business, its functions, the catalog, and what every page reads. */
export type PlanInput = {
  venture: Obj;
  departments: readonly string[];
  catalog: DocumentCatalog;
  /** Every record a section's `from` reads, as the document renderer takes it. */
  read: Read;
  decisions: readonly { file: string; body: DecisionRecord }[];
  owner: OwnerContext;
  /** When each record last changed, by its logical path, so a page carries the date of its own facts. */
  changed: ReadonlyMap<string, string>;
  /** The date a page carries when nothing it reads has a recorded change. */
  at: string;
};

/**
 * Every page of the business folder, and every page that does not appear yet. A document kind's page appears once a
 * record it reads exists: a kind whose bound sections found nothing is listed as waiting, with what it waits on.
 * Pure.
 */
export function planFolders(input: PlanInput): { pages: Page[]; waiting: Waiting[] } {
  const { catalog: c, read } = input;
  const business = typeof input.venture.name === "string" ? input.venture.name : undefined;
  const asOf = (paths: readonly string[]): string => {
    let best: string | undefined;
    for (const p of paths) {
      const at = input.changed.get(p);
      if (at && (best === undefined || Date.parse(at) > Date.parse(best))) best = at;
    }
    return best ?? input.at;
  };
  const pages: Page[] = [];
  const waiting: Waiting[] = [];
  for (const k of documentsFor(c, input.departments)) {
    const sections = renderSections(c, k.id, read);
    const bound = sections.filter((s) => s.kind === "bound" && s.sources.length);
    if (!bound.length) {
      const first = k.sections.find((s) => s.from !== undefined);
      waiting.push({ function: k.function, title: k.title, why: `no record it reads exists yet${first?.from ? `, starting with ${first.from}` : ""}` });
      continue;
    }
    const cited = [...new Set([...k.sections.flatMap((s) => (s.from === undefined ? [] : read(s.from).map((r) => r.path))), passagePath(k.id)])];
    const copy = renderMarkdown(c, k.id, read, { at: asOf(cited), ...(business ? { business } : {}), markers: "sections" });
    pages.push({ path: documentPage(k), kind: "document", function: k.function, title: k.title, text: `${copy}${pageMarker("document", k.id)}\n` });
  }
  const names = new Map<string, number>();
  for (const { file, body } of input.decisions) {
    const fn = decisionFunction(body, input.owner).function;
    const stem = decisionName(body.id);
    const key = `${fn}\u0000${stem.toLowerCase()}`;
    names.set(key, (names.get(key) ?? 0) + 1);
    const name = names.get(key) === 1 ? stem : `${stem} (${cleanName(body.id)})`;
    pages.push({
      path: `${functionFolder(fn)}/${DECISIONS}/${name}.md`,
      kind: "decision", function: fn, title: body.question,
      text: decisionPage(body, { source: file, at: input.changed.get(file) ?? input.at, ...(business ? { business } : {}) }),
    });
  }
  return { pages: pages.sort((a, b) => a.path.localeCompare(b.path)), waiting };
}

const marker = (dir: string) => join(dir, MARKER);

/**
 * A marker that is missing, or whose words are not the JSON it wrote, says what no marker says: this run owns no
 * page yet. A marker that cannot be read at all is an IoError and fails the run, because a render that cannot read
 * its own list would refuse every page it wrote last time as somebody else's file.
 */
const markerBody = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<unknown, IoError, "naive/VentureFs"> {
  return yield* Effect.catchTags(readJson(marker(dir)), { NotFound: () => Effect.succeed(null), ParseError: () => Effect.succeed(null) });
});

/** What the last run wrote, from the marker, or nothing when there is none. */
export const lastRun = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<string[], IoError, "naive/VentureFs"> {
  const body = yield* markerBody(dir);
  const wrote = isObj(body) ? body.wrote : null;
  return Array.isArray(wrote) ? wrote.filter((p): p is string => typeof p === "string") : [];
});

/** The sha256 of a page's words, which is how the marker says what the renderer left on disk. */
export const pageSha = (text: string): string => createHash("sha256").update(text).digest("hex");

/**
 * What the last run left on each page, from the marker: the sha256 of the words it wrote there. It is how the
 * read-back tells a page a person edited from a page the records have moved past, which no comparison with the
 * records can tell apart: either way the page and the records disagree. A page the marker names with no sha was
 * claimed by a run that did not finish writing it, and has none until the next render.
 */
export const lastPages = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<Map<string, string>, IoError, "naive/VentureFs"> {
  const body = yield* markerBody(dir);
  const pages = isObj(body) && isObj(body.pages) ? body.pages : {};
  return new Map(Object.entries(pages).filter((e): e is [string, string] => typeof e[1] === "string"));
});

/** The sha of the words the renderer last wrote on a question it then left as a person wrote it. */
const lastBasis = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<Map<string, string>, IoError, "naive/VentureFs"> {
  const body = yield* markerBody(dir);
  const basis = isObj(body) && isObj(body.basis) ? body.basis : {};
  return new Map(Object.entries(basis).filter((e): e is [string, string] => typeof e[1] === "string"));
});

/** Reads the business and works out every page of its folder. */
export const readFolders = Effect.fnUntraced(function* (dir: string, { at = nowIso() }: { at?: string } = {}) {
  const fs = yield* VentureFs;
  const file = ventureFile(dir, "venture.json");
  if (!(yield* fs.exists(file))) return yield* Effect.fail(new Refused({ rule: "no-venture", message: `${dir} is no business folder: it holds no venture record`, hint: "Start one with naive new, or pass the folder of a business." }));
  const venture = (yield* readJson(file)) as Obj;
  const departments = Array.isArray(venture.departments) ? venture.departments.filter((d): d is string => typeof d === "string") : [];
  const c = documentCatalog();

  // Every section's records, read once per `from`, the way naive render reads them.
  const found = new Map<string, { path: string; body: unknown }[]>();
  const want = new Set<string>();
  for (const k of documentsFor(c, departments)) {
    for (const s of k.sections) if (s.from !== undefined) want.add(s.from);
    if (k.sections.some((s) => s.write !== undefined || s.hole !== undefined)) want.add(passagePath(k.id));
  }
  for (const from of [...want].sort()) found.set(from, yield* readSection(dir, from));
  const read: Read = (from) => found.get(from) ?? [];

  // The open questions, and the function each belongs to. A record that is not the JSON a decision is written as is
  // no open question, so it is passed over; a folder that cannot be listed at all fails the run.
  const decisions: { file: string; body: DecisionRecord }[] = [];
  const files = yield* Effect.try({ try: () => decisionFiles(dir), catch: (cause) => new IoError({ path: dir, op: "list", cause }) });
  for (const f of files) {
    const body = yield* Effect.catchTags(readJson(ventureFile(dir, f)), { NotFound: () => Effect.succeed(null), ParseError: () => Effect.succeed(null) });
    if (isObj(body) && body.status === "open" && typeof body.id === "string" && typeof body.question === "string") decisions.push({ file: f, body: body as unknown as DecisionRecord });
  }
  const phase = typeof venture.phase === "string" ? venture.phase : "discovery";
  const ctx = yield* rankingContextEffect(dir, phase);
  const owner: OwnerContext = { functions: departments, classes: ctx.classes, recordFunctions: ctx.recordFunctions };

  // When each record last changed, so a page carries the date of its own facts and a rerun writes the same bytes. A
  // log whose lines are not JSON leaves the dates out rather than holding the folder back; one that cannot be read
  // fails the run.
  const changed = new Map<string, string>();
  const log = yield* Effect.catchTag(entriesEffect(dir), "ParseError", () => Effect.succeed([]));
  for (const e of log) if (typeof e.entity === "string" && typeof e.at === "string") changed.set(e.entity, e.at);

  return planFolders({ venture, departments, catalog: c, read, decisions, owner, changed, at });
});

/**
 * Every record one section's `from` reads: one for a plain path, every name the folder holds for a path with *. A
 * record that is missing, or whose words are not the JSON its type is written as, is a record the section does not
 * find, which the renderer shows as a hole; one that cannot be read fails the run, because a page that left a fact
 * out for an unreadable file would read as a business that has not written it.
 */
const readSection = Effect.fnUntraced(function* (dir: string, from: string): Effect.fn.Return<{ path: string; body: unknown }[], IoError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const held = (file: string) => Effect.catchTags(readJson(file), { NotFound: () => Effect.succeed(null), ParseError: () => Effect.succeed(null) });
  if (!from.includes("*")) {
    const file = ventureFile(dir, from);
    if (from.endsWith(".md")) {
      const text = yield* Effect.catchTag(fs.readText(file), "NotFound", () => Effect.succeed(null));
      return text === null ? [] : [{ path: from, body: text }];
    }
    const body = yield* held(file);
    return body === null ? [] : [{ path: from, body }];
  }
  const folder = from.replace(/\/[^/]*$/, "");
  const names = yield* fs.list(ventureFile(dir, folder));
  const out: { path: string; body: unknown }[] = [];
  for (const path of readsOf(from, names.map((n) => `${folder}/${n}`))) {
    const body = yield* held(ventureFile(dir, path));
    if (body !== null) out.push({ path, body });
  }
  return out;
});

/** The marker: the files this run owns, and, once they are written, the sha256 of the words left on each. */
const writeMarker = Effect.fnUntraced(function* (dir: string, wrote: readonly string[], at: string, pages: ReadonlyMap<string, string> = new Map(), basis: ReadonlyMap<string, string> = new Map()) {
  const fs = yield* VentureFs;
  const paths = [...wrote].sort();
  const left = Object.fromEntries(paths.filter((p) => pages.has(p)).map((p) => [p, pages.get(p) as string]));
  const held = Object.fromEntries(paths.filter((p) => basis.has(p)).map((p) => [p, basis.get(p) as string]));
  const body: Record<string, unknown> = { says: MARKER_SAYS, at, wrote: paths, pages: left };
  if (Object.keys(held).length) body.basis = held;
  yield* fs.writeText(marker(dir), `${JSON.stringify(body, null, 2)}\n`);
});

/**
 * Writes the business folder: the pages of every function it runs, its open questions under them, and the marker.
 * A rerun writes only a page whose words changed, removes a page it wrote and no longer renders, and refuses a path
 * a person's own file holds. A question page a person has edited is left as they wrote it, including when the
 * decision record has moved, so the attempt is still on the page the next time they open the folder. The marker
 * records the sha of the words left on each page. A kept question also records the sha of the words the renderer
 * last wrote there, so a page put back to those words is written again when the decision has moved. Refused on
 * any layout but hidden, because on the others a record folder and a function
 * folder can be the same folder on a file system that ignores case.
 */
export const renderFolders = Effect.fn("renderFolders")(function* (dir: string, { at = nowIso() }: { at?: string } = {}) {
  const fs = yield* VentureFs;
  const layout = layoutOf(dir);
  if (layout !== "hidden") return yield* Effect.fail(new Refused({
    rule: "layout-not-hidden",
    message: `${dir} is on the ${layout} layout, where the records are the folder a person opens`,
    hint: "Move it with naive upgrade --layout hidden, which puts the whole store under .naive/, and render the folders then.",
  }));
  // The rules first (packages/naive/src/interfaces/rules.ts): a function folder gets its AGENTS.md before its pages,
  // so a folder a dropped function leaves behind is empty by the time the pruning below reaches it. The install keeps
  // its own marker, so neither run writes over what the other wrote.
  const rules = yield* installRules(dir, { at });
  const { pages, waiting } = yield* readFolders(dir, { at });
  const ours = new Set(yield* lastRun(dir));
  // Read before the marker is claimed below. That claim lists the paths and writes no sha yet, so a read after it
  // would see no page as edited.
  const left = yield* lastPages(dir);
  const basis = yield* lastBasis(dir);

  const refused: { path: string; why: string }[] = [];
  const planned: Page[] = [];
  for (const page of pages) {
    if (!ours.has(page.path) && (yield* fs.exists(join(dir, page.path)))) {
      refused.push({ path: page.path, why: "a file is already there that this renderer did not write, so it is left alone" });
      continue;
    }
    planned.push(page);
  }
  // The marker names every file this run owns before any of them is written, so a run that stops halfway still
  // knows its own files on the next run.
  yield* writeMarker(dir, [...ours, ...planned.map((p) => p.path)], at);

  const wrote: string[] = [];
  const unchanged: string[] = [];
  const kept: string[] = [];
  const onDisk = new Map<string, string>();
  const nextBasis = new Map<string, string>();
  for (const page of planned) {
    const file = join(dir, page.path);
    const now = yield* Effect.catchTag(fs.readText(file), "NotFound", () => Effect.succeed(null));
    if (now === page.text) {
      unchanged.push(page.path);
      onDisk.set(page.path, pageSha(page.text));
      continue;
    }
    // A question stays when it still holds an attempt. The marker's sha is the words on the page. `basis` is the
    // sha of the words the renderer last wrote, so putting the page back to those words is not a new attempt.
    const was = left.get(page.path);
    const base = basis.get(page.path);
    if (page.kind === "decision" && now !== null && was !== undefined) {
      const nowSha = pageSha(now);
      const draft = nowSha === was && base !== undefined;
      const edited = nowSha !== was && nowSha !== base;
      if (draft || edited) {
        kept.push(page.path);
        onDisk.set(page.path, nowSha);
        nextBasis.set(page.path, base ?? was);
        continue;
      }
    }
    yield* fs.writeText(file, page.text);
    wrote.push(page.path);
    onDisk.set(page.path, pageSha(page.text));
  }

  const keep = new Set(planned.map((p) => p.path));
  const removed: string[] = [];
  for (const path of [...ours].sort()) {
    if (keep.has(path) || !(yield* fs.exists(join(dir, path)))) continue;
    yield* fs.remove(join(dir, path));
    removed.push(path);
  }
  // A folder this renderer emptied is removed too, so a function it no longer renders leaves nothing behind.
  for (const path of removed) {
    let folder = path.includes("/") ? path.replace(/\/[^/]*$/, "") : "";
    while (folder && !(yield* fs.list(join(dir, folder))).length) {
      yield* fs.remove(join(dir, folder));
      folder = folder.includes("/") ? folder.replace(/\/[^/]*$/, "") : "";
    }
  }
  yield* writeMarker(dir, [...keep], at, onDisk, nextBasis);
  return { folder: dir, pages, waiting, wrote, unchanged, kept, removed, refused, rules } satisfies Rendered;
});

/** What one render did, as a person reads it: one line per function folder, then what is still waiting. */
export function report(r: Rendered): string[] {
  const out: string[] = [];
  const folders = [...new Set(r.pages.map((p) => functionFolder(p.function)))].sort();
  const questions = r.pages.filter((p) => p.kind === "decision").length;
  const drafts = r.kept.length ? `, kept ${r.kept.length} drafted ${r.kept.length === 1 ? "question" : "questions"}` : "";
  out.push(`naive render folders: ${r.pages.length - questions} ${r.pages.length - questions === 1 ? "page" : "pages"} and ${questions} ${questions === 1 ? "question" : "questions"} in ${folders.length} ${folders.length === 1 ? "folder" : "folders"} (wrote ${r.wrote.length}, left ${r.unchanged.length} unchanged${drafts}${r.removed.length ? `, removed ${r.removed.length}` : ""}).`);
  for (const folder of folders) {
    const mine = r.pages.filter((p) => functionFolder(p.function) === folder);
    const docs = mine.filter((p) => p.kind === "document").map((p) => p.title);
    const asks = mine.filter((p) => p.kind === "decision").length;
    out.push(`  ${folder}/: ${docs.join(", ") || "no page yet"}${asks ? `; ${asks} ${asks === 1 ? "question" : "questions"} to answer in ${DECISIONS}/` : ""}`);
  }
  if (r.waiting.length) out.push(`  Still waiting on records: ${r.waiting.map((w) => w.title).join(", ")}.`);
  for (const x of r.refused) out.push(`  not written, ${x.path}: ${x.why}`);
  out.push(...rulesReport(r.rules));
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const dir = args.find((a) => !a.startsWith("--"));
  if (!dir) {
    console.error("usage: node packages/naive/src/interfaces/folders.ts <venture dir> [--json]");
    process.exit(2);
  }
  // On this business's own runtime, so the work's spans go to its trace files (EE-121).
  await runVenture(dir, Effect.map(renderFolders(dir), (r) => {
    // The pages and the rules files are on disk, so --json lists where each one went and leaves its words out.
    if (args.includes("--json")) console.log(JSON.stringify({
      ...r,
      pages: r.pages.map((p) => ({ path: p.path, kind: p.kind, function: p.function, title: p.title })),
      rules: { ...r.rules, files: r.rules.files.map((f) => ({ path: f.path, why: f.why })) },
    }, null, 2));
    else for (const line of report(r)) console.log(line);
  }));
}
