// Writes docs/decisions/decisions.json from the decision files beside it, or checks it.
//
//   node scripts/decisions.ts            write the file from docs/decisions/log.json and every decision file in the folder
//   node scripts/decisions.ts --check    exit 1 when the file is not what the sources generate, writing nothing
//
// Each decision is its own file, docs/decisions/<id>.json, so two pull requests that each add a decision write
// different files and never conflict. log.json holds the envelope decision.schema.json asks for (log, prefix) and
// decisions.json holds the array every reader loads, generated from the files, sorted by id, never edited by hand.
// Keys inside each entry are written in the schema's order, so where a key sits never shows in a diff. A file whose
// id is not its name, an id two files share, and a file that is not a JSON object are each refused with its path.
// --root <dir> reads and writes another copy of the repository (used by scripts/decisions-test.ts).

import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const DIR = "docs/decisions";
const LOG = `${DIR}/log.json`;
const FILE = `${DIR}/decisions.json`;
/** decision.schema.json's property order, which every entry is written in. A key it does not know is kept, after these. */
const KEYS = ["id", "date", "decision", "why", "status", "supersedes", "related", "affects"];

type Entry = { [key: string]: unknown };

const args = process.argv.slice(2);
const at = args.indexOf("--root");
const root = at >= 0 ? args[at + 1] : new URL("..", import.meta.url).pathname;

const errors: string[] = [];
const readJson = (file: string): unknown => {
  try { return JSON.parse(readFileSync(join(root, file), "utf8")) as unknown; } catch (e) { errors.push(`${file}: ${(e as Error).message}`); return undefined; }
};
const isObject = (v: unknown): v is Entry => typeof v === "object" && v !== null && !Array.isArray(v);

const envelope = readJson(LOG);
if (envelope !== undefined && !isObject(envelope)) errors.push(`${LOG} is not a JSON object`);

// Every decision file in the folder: the envelope and the generated array are the only other files there.
let files: string[] = [];
try { files = readdirSync(join(root, DIR)).filter((f) => f.endsWith(".json") && f !== "log.json" && f !== "decisions.json").sort(); }
catch { errors.push(`${DIR}/ is missing`); }
const entries: Entry[] = [];
const where = new Map<string, string[]>();
for (const f of files) {
  const file = `${DIR}/${f}`;
  const entry = readJson(file);
  if (entry === undefined) continue;
  if (!isObject(entry)) { errors.push(`${file} is not a JSON object`); continue; }
  const name = f.slice(0, -".json".length);
  if (typeof entry.id === "string") where.set(entry.id, [...(where.get(entry.id) ?? []), file]);
  if (entry.id === name) entries.push(entry);
  else errors.push(`${file}: its id is ${JSON.stringify(entry.id)}, not ${name}; a decision file is named <id>.json`);
}
for (const [id, found] of where) if (found.length > 1) errors.push(`duplicate decision id ${id}: ${found.join(", ")}`);

if (errors.length) {
  for (const e of errors) console.error(`FAIL  ${e}`);
  process.exit(1);
}

entries.sort((a, b) => String(a.id) < String(b.id) ? -1 : String(a.id) > String(b.id) ? 1 : 0);
const ordered = (e: Entry) => Object.fromEntries([...KEYS.filter((k) => k in e), ...Object.keys(e).filter((k) => !KEYS.includes(k))].map((k) => [k, e[k]]));
const bytes = `${JSON.stringify({ ...(envelope as Entry), decisions: entries.map(ordered) }, null, 2)}\n`;

if (args.includes("--check")) {
  let now = "";
  try { now = readFileSync(join(root, FILE), "utf8"); } catch { /* a missing file is stale */ }
  if (now !== bytes) {
    console.error(`FAIL  ${FILE} is stale: regenerate it with node scripts/decisions.ts`);
    process.exit(1);
  }
  console.log(`${FILE} matches the ${entries.length} decision files in ${DIR}/`);
} else {
  writeFileSync(join(root, FILE), bytes);
  console.log(`wrote ${FILE}: ${entries.length} decisions`);
}
