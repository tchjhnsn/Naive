// Turns every record schema's transitions block into a node kind of the venture graph (EE-300, EE-305). It reads
// each packages/naive/src/records/*.schema.json for a top-level `transitions`, merges each block with the shared
// lifecycle it extends (packages/naive/src/records/lifecycles.json), holds the result to blockProblems and to the
// machine's own kindProblems, and writes:
//
//   packages/naive/src/engine/kinds/blocks.ts        the resolved blocks, which kinds/index.ts builds the kinds from
//   packages/naive/src/checks/graph-coverage.json    each block's status key under covered, and out of exceptions
//
//   node scripts/record-kinds.ts            write both
//   node scripts/record-kinds.ts --check    exit 1 when a committed file differs from a fresh run
//
// This script is the only writer of a block's kind and of a block's covered key, so the two lists cannot drift from
// the schemas and nobody edits them by hand. Giving a record type a lifecycle is adding `transitions` to its schema
// and running this; it is never a change of code. A block that breaks a rule is refused and nothing is written.
//
// The resolved blocks are written down rather than read at import, so engine/kinds/index.ts, which the router
// imports on every write, reads no schema and runs no file system call when it loads.

import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { blockProblems, coverageKey, describeBlock, resolve, type Block, type Catalog, type ResolvedBlock } from "../packages/naive/src/engine/kinds/record-kind.ts";
import { kindProblems } from "../packages/naive/src/platform/graph/machine.ts";
import type { KindId, RegisteredKind } from "../packages/naive/src/platform/graph/machine.ts";
import { parseFieldPath } from "../packages/naive/src/core/field-path.ts";
import { registryOf, Validator, type Json } from "../packages/naive/src/records/validate.ts";

const root = new URL("..", import.meta.url).pathname;
export const RECORDS = "packages/naive/src/records";
export const CATALOG = `${RECORDS}/lifecycles.json`;
export const BLOCKS_FILE = "packages/naive/src/engine/kinds/blocks.ts";
export const COVERAGE = "packages/naive/src/checks/graph-coverage.json";

const read = (p: string): unknown => JSON.parse(readFileSync(join(root, p), "utf8"));
const isObj = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === "object" && !Array.isArray(x);

/** The record type each schema file belongs to, from the data model, so a block names no record type of its own. */
function recordTypes(): ReadonlyMap<string, string> {
  const model = read(`${RECORDS}/data-model.json`) as { records: { id: string; schema?: string }[] };
  const out = new Map<string, string>();
  for (const r of model.records) if (r.schema) out.set(r.schema.replace(/^.*\//, ""), r.id);
  return out;
}

/** The enum a status field declares, or null when the schema declares none there. */
export function statusEnum(schema: unknown, field: string): readonly string[] | null {
  const steps = parseFieldPath(field);
  if (!steps) return null;
  let node: unknown = schema;
  for (const s of steps) {
    if (s.k === "each") { node = isObj(node) ? node["items"] : null; continue; }
    if (s.k === "item") return null;
    node = isObj(node) && isObj(node["properties"]) ? node["properties"][s.name] : null;
  }
  if (!isObj(node)) return null;
  const values = Array.isArray(node["enum"]) ? node["enum"] : isObj(node["items"]) && Array.isArray(node["items"]["enum"]) ? node["items"]["enum"] : null;
  return values ? values.map(String) : null;
}

export const SHAPE = "lifecycle-catalog.schema.json";

/** Each block held to its published shape, so a block the other units author is refused here and not at a kind. */
export function shapeProblems(block: unknown, where: string, v: Validator): readonly string[] {
  const errs = v.validate(JSON.parse(JSON.stringify(block)) as Json, { $ref: `${SHAPE}#/$defs/block` }, SHAPE);
  return errs.map((e) => `${where}: ${e.path === "(root)" ? "" : `${e.path}: `}${e.message}`);
}

/** Every resolved block the schemas carry, in schema then field order, with every problem found on the way. */
export function readBlocks(): { readonly blocks: readonly ResolvedBlock[]; readonly problems: readonly string[] } {
  const catalog = read(CATALOG) as Catalog;
  const types = recordTypes();
  const validator = new Validator(registryOf(join(root, RECORDS)));
  const blocks: ResolvedBlock[] = [];
  const problems: string[] = [];
  for (const file of readdirSync(join(root, RECORDS)).filter((f) => f.endsWith(".schema.json")).sort()) {
    const schema = read(`${RECORDS}/${file}`);
    const raw = isObj(schema) ? schema["transitions"] : null;
    if (raw === undefined || raw === null) continue;
    if (!Array.isArray(raw)) { problems.push(`${file}: transitions is an array of blocks, one per status field`); continue; }
    const record = types.get(file);
    if (!record) { problems.push(`${file}: no record type of the data model names this schema, so its blocks have no record`); continue; }
    for (const [i, block] of (raw as Block[]).entries()) {
      const shape = shapeProblems(block, `${file} transitions[${i}]`, validator);
      if (shape.length) { problems.push(...shape); continue; }
      const out = resolve(block, catalog, record, file);
      if ("error" in out) { problems.push(out.error); continue; }
      problems.push(...blockProblems(out.block, statusEnum(schema, out.block.field)));
      blocks.push(out.block);
    }
  }
  const kinds = new Map<KindId, RegisteredKind>();
  for (const b of blocks) {
    const described = describeBlock(b);
    if (kinds.has(described.id)) problems.push(`${b.record}#${b.field}: two blocks want the kind id ${described.id}; name one with kind`);
    kinds.set(described.id, described);
  }
  problems.push(...kindProblems(kinds));
  return { blocks: blocks.sort((a, b) => (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0)), problems };
}

/** The generated module holding the resolved blocks. */
export function renderBlocks(blocks: readonly ResolvedBlock[]): string {
  return [
    "// Generated by `node scripts/record-kinds.ts` from the `transitions` blocks of",
    "// packages/naive/src/records/*.schema.json and the shared lifecycles in",
    "// packages/naive/src/records/lifecycles.json. Never edited by hand: `--check` fails when this file differs",
    "// from a fresh run. Each entry is one block with its lifecycle merged in, which `kindFrom` in record-kind.ts",
    "// turns into a node kind on the one machine.",
    "",
    'import type { ResolvedBlock } from "./record-kind.ts";',
    "",
    "/** Every record schema's transitions block, resolved, in kind id order. */",
    `export const BLOCKS: readonly ResolvedBlock[] = ${JSON.stringify(blocks, null, 2)};`,
    "",
  ].join("\n");
}

interface Coverage { says?: string; covered: Record<string, string>; exceptions: Record<string, string> }

/** The coverage file with every block's key under covered and out of exceptions, and nothing else touched. */
export function withCoverage(coverage: Coverage, blocks: readonly ResolvedBlock[]): Coverage {
  const covered: Record<string, string> = { ...coverage.covered };
  const exceptions: Record<string, string> = { ...coverage.exceptions };
  for (const b of blocks) {
    const key = coverageKey(b);
    covered[key] = b.kind;
    delete exceptions[key];
  }
  const sort = (o: Record<string, string>): Record<string, string> => Object.fromEntries(Object.entries(o).sort(([a], [c]) => (a < c ? -1 : a > c ? 1 : 0)));
  return { ...coverage, covered: sort(covered), exceptions: sort(exceptions) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const { blocks, problems } = readBlocks();
  if (problems.length) { for (const p of problems) console.error(p); process.exit(1); }
  const coverage = read(COVERAGE) as Coverage;
  const files: readonly (readonly [string, string])[] = [
    [BLOCKS_FILE, renderBlocks(blocks)],
    [COVERAGE, JSON.stringify(withCoverage(coverage, blocks), null, 2) + "\n"],
  ];
  if (process.argv.includes("--check")) {
    let stale = false;
    for (const [name, text] of files) {
      let committed = "";
      try { committed = readFileSync(join(root, name), "utf8"); } catch { committed = ""; }
      if (committed !== text) { console.error(`${name} is stale: run node scripts/record-kinds.ts`); stale = true; }
    }
    if (stale) process.exit(1);
    console.log(`${BLOCKS_FILE} and ${COVERAGE} match the ${blocks.length} transitions blocks`);
  } else {
    for (const [name, text] of files) writeFileSync(join(root, name), text);
    console.log(`wrote ${blocks.length} blocks to ${BLOCKS_FILE} and their keys to ${COVERAGE}`);
  }
}
