#!/usr/bin/env node
// naive library: the reference library from the terminal (EE-285).
//
//   naive library import <business dir>... --to <library dir> [--texts]   import observed businesses and index them
//   naive library index --to <library dir>                                rebuild the index from where each company came from
//   naive library companies [--to <dir>] [--json]                         every company in the index
//   naive library search "<words>" [--kind company|person|fact|measure|document] [--company <id>] [--json]
//   naive library room <company> [--json]                                 a company's data room: overview, functions, gaps
//   naive library doc <company> <document> [--json]                       one document of the data room
//   naive library people [<person>] [--json]                              people in public roles, across companies
//
// The library folder is `--to`, else NAIVE_LIBRARY_DIR. It is never inside the repository.

import { resolve } from "node:path";
import { rmSync, existsSync } from "node:fs";
import { importBusiness } from "./import.ts";
import { INDEX_FILE, companies, hasIndex, loadCompany, openIndex, people, search, sources } from "./index-db.ts";
import { dataRoom, renderDocument } from "./data-room.ts";

const argv = process.argv.slice(2);
const flag = (name: string) => argv.includes(`--${name}`);
const opt = (name: string) => { const i = argv.indexOf(`--${name}`); return i >= 0 ? argv[i + 1] : undefined; };
const VALUED = new Set(["--to", "--kind", "--company", "--limit"]);
const positional = argv.filter((a, i) => !a.startsWith("--") && !VALUED.has(argv[i - 1] ?? ""));
const [sub, ...args] = positional;
const json = flag("json");
const dirArg = opt("to") ?? process.env.NAIVE_LIBRARY_DIR;

function libraryDir(): string {
  if (!dirArg) { console.error("naive library: name the library folder with --to <dir> or NAIVE_LIBRARY_DIR"); process.exit(2); }
  return resolve(dirArg);
}

function readDb() {
  const dir = libraryDir();
  if (!hasIndex(dir)) { console.error(`naive library: no ${INDEX_FILE} in ${dir}; run naive library import first`); process.exit(1); }
  return openIndex(dir, { readOnly: true });
}

const out = (value: unknown, text: () => string) => console.log(json ? JSON.stringify(value, null, 2) : text());

if (sub === "import") {
  const to = libraryDir();
  if (!args.length) { console.error("naive library import: name at least one business folder"); process.exit(2); }
  const results = args.map((dir) => importBusiness(to, resolve(dir), { texts: flag("texts") }));
  out(results, () => results.map((r) => `${r.id}  ${r.name}  ${Object.entries(r.counts).map(([k, v]) => `${v} ${k}`).join(", ")}, ${r.parties} parties`).join("\n"));
} else if (sub === "index") {
  const to = libraryDir();
  if (!hasIndex(to)) { console.error(`naive library index: no ${INDEX_FILE} in ${to}`); process.exit(1); }
  const db = openIndex(to, { readOnly: true });
  const list = sources(db);
  db.close();
  const missing = list.filter((s) => !s.source || !existsSync(s.source));
  if (missing.length) { console.error(`naive library index: source folder missing for ${missing.map((m) => m.id).join(", ")}`); process.exit(1); }
  rmSync(resolve(to, INDEX_FILE));
  const results = list.map((s) => importBusiness(to, s.source, { texts: s.texts }));
  out(results, () => `rebuilt ${INDEX_FILE}: ${results.map((r) => r.id).join(", ")}`);
} else if (sub === "companies") {
  const rows = companies(readDb());
  out(rows, () => rows.map((c) => `${c.id.padEnd(12)} ${c.name.padEnd(28)} ${c.tickers.padEnd(6)} ${c.naics} ${c.naicsTitle}  ${c.filings} filings, ${c.measures} measures, ${c.people} people`).join("\n"));
} else if (sub === "search") {
  const q = args.join(" ");
  const hits = search(readDb(), q, { kind: opt("kind"), company: opt("company"), limit: Number(opt("limit") ?? 20) });
  out(hits, () => hits.length ? hits.map((h) => `${h.kind.padEnd(9)} ${h.companyName.padEnd(24)} ${h.title}\n          ${h.snippet.replace(/\s+/g, " ")}`).join("\n") : `no match for "${q}"`);
} else if (sub === "room") {
  const src = loadCompany(readDb(), args[0] ?? "");
  if (!src) { console.error(`naive library room: no company ${args[0] ?? ""}`); process.exit(1); }
  const room = dataRoom(src);
  out(room, () => [
    `${room.business.name}`,
    ...room.overview.card.map((c) => `  ${c.label}: ${c.value}`),
    ...room.functions.filter((f) => f.documents.length).map((f) => `\n${f.label}\n${f.documents.map((d) => `  [${d.kind}] ${d.title}${d.gap ? "  (gap)" : `  ${d.count}`}`).join("\n")}`),
    `\nGaps: ${room.gaps.length}`,
  ].join("\n"));
} else if (sub === "doc") {
  const src = loadCompany(readDb(), args[0] ?? "");
  const doc = src ? renderDocument(src, args[1] ?? "") : null;
  if (!doc) { console.error(`naive library doc: no document ${args[1] ?? ""} for ${args[0] ?? ""}`); process.exit(1); }
  out(doc, () => `${doc.title} [${doc.kind}]\n${doc.lede}\n\n${JSON.stringify(doc.blocks, null, 1).slice(0, 4000)}`);
} else if (sub === "people") {
  const rows = people(readDb(), args[0]);
  out(rows, () => rows.length ? rows.map((p) => `${p.name}: ${p.roles.map((r) => `${r.role}, ${r.companyName}`).join("; ")}`).join("\n") : "no people indexed yet");
} else {
  console.error("naive library import | index | companies | search | room | doc | people (see the header of engine/library/cli.ts)");
  process.exit(sub ? 2 : 0);
}
