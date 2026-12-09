#!/usr/bin/env node
import { existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import { dirname, isAbsolute, join, relative, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
import { Effect } from "effect";
import { CannotRun } from "../core/effect/errors.ts";
import { runPromise } from "../core/effect/run.ts";
import { entriesEffect, type Entry } from "../core/provenance.ts";
import type { Json } from "../platform/merge.ts";
import { readDataModel } from "../records/index.ts";
import { freshness, type FreshnessState, recordFiles } from "./freshness.ts";
import { readRecord, syncable, syncablePaths } from "./sync.ts";
import { isVentureDir } from "../core/venture-paths.ts";

export type RetrievalFormat = "jsonl" | "md";

export type RetrievalDocument = {
  readonly route: string;
  readonly record_type: string;
  readonly function: string | null;
  readonly freshness: FreshnessState;
  readonly text: string;
  readonly citation: { readonly sha256: string; readonly at: string };
  readonly url: string;
};

export type ExportSuccess = {
  readonly ok: true;
  readonly out: string;
  readonly format: RetrievalFormat;
  readonly documents: number;
  readonly omitted: number;
  readonly routes: readonly string[];
};

export type ExportFailure = { readonly ok: false; readonly code: 1 | 2; readonly message: string };

const USAGE = "usage: node packages/naive/src/engine/retrieval-export.ts <venture dir> --out <folder> [--format jsonl|md] [--json]";
const MARKER = ".naive-retrieval";
const FIELD = /^[A-Za-z0-9_.-]+$/;
const cmp = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

function writeBytes(file: string, text: string): void {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
}

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function scalar(v: string | number | boolean): string {
  return typeof v === "string" ? v : String(v);
}

function hiddenKeys(body: unknown): ReadonlySet<string> {
  const out = new Set<string>();
  if (!isObj(body) || !Array.isArray(body.private_fields)) return out;
  for (const key of body.private_fields) if (typeof key === "string") out.add(key);
  return out;
}

function textOf(route: string, body: unknown): string {
  const hidden = hiddenKeys(body);
  const lines: string[] = [];
  const cite = (path: string, value: string | number | boolean): void => {
    lines.push(`${path}: ${scalar(value)}`);
    if (FIELD.test(path)) lines.push(`Source: \`${route}\`#${path}`);
    lines.push("");
  };
  const arrayLines = (value: unknown[], path: string): void => {
    const block: string[] = [];
    const pushItem = (item: unknown, prefix: string): void => {
      if (isObj(item)) {
        if (item.private === true || item.sensitive === true) return;
        for (const key of Object.keys(item).sort(cmp)) {
          if (hidden.has(key)) continue;
          pushItem(item[key], prefix ? `${prefix}.${key}` : key);
        }
        return;
      }
      if (Array.isArray(item)) {
        for (const entry of item) pushItem(entry, prefix);
        return;
      }
      if (typeof item === "string" || typeof item === "number" || typeof item === "boolean") {
        block.push(prefix ? `${prefix}: ${scalar(item)}` : scalar(item));
      }
    };
    for (const item of value) pushItem(item, "");
    if (block.length === 0) return;
    if (path) lines.push(path);
    lines.push(...block, "");
  };
  const walk = (value: unknown, path: string): void => {
    if (isObj(value)) {
      if (value.private === true || value.sensitive === true) return;
      for (const key of Object.keys(value).sort(cmp)) {
        if (hidden.has(key)) continue;
        walk(value[key], path ? `${path}.${key}` : key);
      }
      return;
    }
    if (Array.isArray(value)) {
      arrayLines(value, path);
      return;
    }
    if (path && (typeof value === "string" || typeof value === "number" || typeof value === "boolean")) cite(path, value);
  };
  walk(body, "");
  while (lines.length > 0 && lines[lines.length - 1] === "") lines.pop();
  return lines.join("\n");
}

function norm(path: string): string {
  return path.split(sep).join("/");
}

function citationsOf(lines: readonly Entry[]): Map<string, { sha256: string; at: string }> {
  const out = new Map<string, { sha256: string; at: string }>();
  for (const line of lines) {
    if (typeof line.entity !== "string" || typeof line.sha256 !== "string" || line.sha256.length === 0) continue;
    out.set(norm(line.entity), { sha256: line.sha256, at: line.at });
  }
  return out;
}

function ventureId(dir: string, body: unknown): string {
  if (isObj(body) && typeof body.id === "string" && body.id.length > 0) return body.id;
  return dir.split(sep).at(-1) ?? dir;
}

/** What the export reads from the venture, in one Effect: the venture record, the syncable records with their bodies, and the provenance log. */
const gather = Effect.fnUntraced(function* (dir: string, paths: readonly string[]) {
  const venture = yield* readRecord(dir, "venture.json");
  const allowed = new Set((yield* syncablePaths(dir)).map(norm));
  const lines = yield* entriesEffect(dir);
  const bodies = new Map<string, Json | undefined>();
  for (const path of paths) if (allowed.has(path) && !bodies.has(path)) bodies.set(path, yield* readRecord(dir, path));
  return { venture, bodies, lines };
});

/**
 * Each record's freshness at the time of the run, by record path: the state `naive freshness` reports (V-1 to V-8).
 * The whole pass, not the router's light one, so an exported document carries the state the venture itself reports.
 */
const statesOf = Effect.fnUntraced(function* (dir: string) {
  const report = yield* Effect.tryPromise({
    try: () => freshness(dir),
    catch: (cause) => new CannotRun({ message: `freshness could not be read: ${String(cause instanceof Error ? cause.message : cause)}`, cause }),
  });
  return new Map(report.items.map((item) => [norm(item.path), item.state]));
});

/** The documents, and how many of those records had no provenance citation. */
export const documentsIn = Effect.fnUntraced(function* (dir: string) {
  const files = recordFiles(dir);
  const { venture, bodies, lines } = yield* gather(dir, files.map((file) => norm(file.path)));
  const states = yield* statesOf(dir);
  const cites = citationsOf(lines);
  const owners = new Map(readDataModel().records.map((row) => [row.id, row.function]));
  const id = ventureId(dir, venture);
  const documents: RetrievalDocument[] = [];
  let omitted = 0;
  const seen = new Set<string>();
  for (const file of files) {
    const path = norm(file.path);
    if (!bodies.has(path) || seen.has(path)) continue;
    const body = bodies.get(path);
    if (body === undefined || !path.endsWith(".json") || !syncable(path, body)) continue;
    seen.add(path);
    const citation = cites.get(path);
    if (!citation) {
      omitted++;
      continue;
    }
    const owner = owners.get(file.record);
    documents.push({
      route: file.route,
      record_type: file.record,
      function: owner ?? null,
      // A record the freshness pass did not report is stale: nothing says it is fresh.
      freshness: states.get(path) ?? "stale",
      text: textOf(file.route, body),
      citation,
      url: `/ventures/${id}/${file.route}`,
    });
  }
  documents.sort((a, b) => cmp(a.route, b.route));
  return { documents, omitted };
});

function outsideProblem(venture: string, out: string): string | null {
  const root = resolve(venture);
  const dest = resolve(out);
  if (dest === root) return "--out is the venture, so nothing was written";
  const fromVenture = relative(root, dest);
  if (!fromVenture.startsWith("..") && !isAbsolute(fromVenture)) return "--out is inside the venture, so nothing was written";
  const fromOut = relative(dest, root);
  if (!fromOut.startsWith("..") && !isAbsolute(fromOut)) return "--out is a parent of the venture, so nothing was written";
  return null;
}

function underOut(dest: string, rel: string): string | null {
  if (!rel || rel.startsWith("/") || rel.split("/").includes("..")) return null;
  const abs = resolve(dest, rel);
  const fromDest = relative(resolve(dest), abs);
  if (fromDest.startsWith("..") || isAbsolute(fromDest) || fromDest === "") return null;
  return abs;
}

function markerPaths(dest: string): string[] {
  const file = join(dest, MARKER);
  if (!existsSync(file)) return [];
  const lines = readFileSync(file, "utf8").split("\n").map((line) => (line.endsWith("\r") ? line.slice(0, -1) : line));
  if (lines[0] !== "# naive-retrieval") return [];
  return lines.slice(1).filter((line) => line.length > 0);
}

function reconcile(dest: string, keep: ReadonlySet<string>): void {
  if (!existsSync(dest)) return;
  for (const rel of markerPaths(dest)) {
    if (keep.has(rel)) continue;
    const abs = underOut(dest, rel);
    if (!abs || !existsSync(abs) || statSync(abs).isDirectory()) continue;
    rmSync(abs);
  }
}

function documentLine(doc: RetrievalDocument): string {
  return JSON.stringify({
    citation: { at: doc.citation.at, sha256: doc.citation.sha256 },
    freshness: doc.freshness,
    function: doc.function,
    record_type: doc.record_type,
    route: doc.route,
    text: doc.text,
    url: doc.url,
  });
}

function markdown(doc: RetrievalDocument): string {
  return [
    `# ${doc.route}`,
    "",
    `Route: ${doc.route}`,
    `Record type: ${doc.record_type}`,
    `Function: ${doc.function ?? "none"}`,
    `Freshness: ${doc.freshness}`,
    `Citation: ${doc.citation.sha256} at ${doc.citation.at}`,
    `URL: ${doc.url}`,
    "",
    doc.text,
    "",
  ].join("\n");
}

function markerText(paths: readonly string[]): string {
  return ["# naive-retrieval", ...paths, ""].join("\n");
}

const fail = (code: 1 | 2, message: string): ExportFailure => ({ ok: false, code, message });

/** Writes the documents under `out`. A second call with the same inputs at the same business time writes the same bytes. */
export const exportRetrieval = Effect.fnUntraced(function* (dir: string, out: string, format: RetrievalFormat) {
  const venture = resolve(dir);
  const dest = resolve(out);
  if (!isVentureDir(venture)) return fail(2, USAGE);
  const problem = outsideProblem(venture, dest);
  if (problem) return fail(1, problem);
  const { documents, omitted } = yield* documentsIn(venture);
  const rels = (format === "jsonl" ? ["retrieval.jsonl"] : documents.map((doc) => `${doc.route}.md`)).sort(cmp);
  const unique = [...new Set(rels)];
  for (const rel of unique) {
    if (!underOut(dest, rel)) return fail(1, `${rel} would not stay inside --out, so nothing was written`);
  }
  reconcile(dest, new Set(unique));
  if (format === "jsonl") writeBytes(join(dest, "retrieval.jsonl"), `${documents.map(documentLine).join("\n")}\n`);
  else for (const doc of documents) {
    const abs = underOut(dest, `${doc.route}.md`);
    if (abs) writeBytes(abs, markdown(doc));
  }
  writeBytes(join(dest, MARKER), markerText(unique));
  return { ok: true, out: dest, format, documents: documents.length, omitted, routes: documents.map((doc) => doc.route) } satisfies ExportSuccess;
});

function value(argv: readonly string[], name: string): string | undefined {
  const i = argv.indexOf(name);
  if (i < 0) return undefined;
  const next = argv[i + 1];
  if (!next || next.startsWith("--")) return undefined;
  return next;
}

export type Options = { readonly dir: string; readonly out: string; readonly format: RetrievalFormat };

/** The command line, or null when it is not one, in which case the caller prints the usage and exits 2. Pure. */
export function parse(argv: readonly string[]): Options | null {
  const known = new Set(["--out", "--format", "--json"]);
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? "";
    if (!arg.startsWith("--")) continue;
    if (!known.has(arg)) return null;
    if (arg === "--out" || arg === "--format") i += 1;
  }
  const positionals: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i] ?? "";
    if (arg === "--out" || arg === "--format") { i += 1; continue; }
    if (arg.startsWith("--")) continue;
    positionals.push(arg);
  }
  const dir = positionals[0];
  const out = value(argv, "--out");
  const formatAt = argv.indexOf("--format");
  let format: RetrievalFormat = "jsonl";
  if (formatAt >= 0) {
    const given = argv[formatAt + 1];
    if (given !== "jsonl" && given !== "md") return null;
    format = given;
  }
  if (!dir || positionals.length !== 1 || !out) return null;
  return { dir, out, format };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const argv = process.argv.slice(2);
  const options = parse(argv);
  if (!options) {
    console.error(USAGE);
    process.exit(2);
  }
  let outcome: ExportSuccess | ExportFailure;
  try {
    outcome = await runPromise(exportRetrieval(options.dir, options.out, options.format));
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(1);
  }
  if (outcome.ok === false) {
    console.error(outcome.message);
    process.exit(outcome.code);
  }
  if (argv.includes("--json")) {
    console.log(JSON.stringify({ ok: true, out: outcome.out, format: outcome.format, documents: outcome.documents, omitted: outcome.omitted, routes: outcome.routes }));
  } else {
    console.log(`wrote ${outcome.documents} documents to ${outcome.out} (${outcome.format}), omitted ${outcome.omitted}`);
  }
}
