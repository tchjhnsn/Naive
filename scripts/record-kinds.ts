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

import { join } from "node:path";
import { Effect } from "effect";
import { blockProblems, coverageKey, describeBlock, resolve, type Block, type Catalog, type ResolvedBlock } from "../packages/naive/src/engine/kinds/record-kind.ts";
import { kindProblems } from "../packages/naive/src/platform/graph/machine.ts";
import type { KindId, RegisteredKind } from "../packages/naive/src/platform/graph/machine.ts";
import { parseFieldPath } from "../packages/naive/src/core/field-path.ts";
import { registryOf, Validator, type Json } from "../packages/naive/src/records/validate.ts";
import { readJson, VentureFs } from "../packages/naive/src/core/effect/fs.ts";
import { runMain } from "../packages/naive/src/core/effect/run.ts";
import type { NaiveError } from "../packages/naive/src/core/effect/errors.ts";

const root = new URL("..", import.meta.url).pathname;
export const RECORDS = "packages/naive/src/records";
export const CATALOG = `${RECORDS}/lifecycles.json`;
export const BLOCKS_FILE = "packages/naive/src/engine/kinds/blocks.ts";
export const COVERAGE = "packages/naive/src/checks/graph-coverage.json";

const read = (p: string) => readJson(join(root, p));
const isObj = (x: unknown): x is Record<string, unknown> => x !== null && typeof x === "object" && !Array.isArray(x);

/** The record type each schema file belongs to, from the data model, so a block names no record type of its own. Pure. */
export function recordTypes(model: unknown): ReadonlyMap<string, string> {
  const records = isObj(model) && Array.isArray(model["records"]) ? model["records"] as { id: string; schema?: string }[] : [];
  const out = new Map<string, string>();
  for (const r of records) if (r.schema) out.set(r.schema.replace(/^.*\//, ""), r.id);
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

/**
 * Every resolved block a set of schemas carries, in kind id order, with every problem found on the way. Pure: the
 * caller hands it the catalog, the data model's schema-to-record map and each schema it read, so the rules are
 * testable with no file on disk.
 */
export function blocksFrom(catalog: Catalog, types: ReadonlyMap<string, string>, schemas: ReadonlyMap<string, unknown>, validator: Validator): {
  readonly blocks: readonly ResolvedBlock[]; readonly problems: readonly string[];
} {
  const blocks: ResolvedBlock[] = [];
  const problems: string[] = [];
  for (const file of [...schemas.keys()].sort()) {
    const schema = schemas.get(file);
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

/** Every resolved block the repository's schemas carry, read through VentureFs (EE-125). */
export const readBlocks = Effect.fnUntraced(function* (): Effect.fn.Return<
  { readonly blocks: readonly ResolvedBlock[]; readonly problems: readonly string[] }, NaiveError, "naive/VentureFs"
> {
  const fs = yield* VentureFs;
  const catalog = (yield* read(CATALOG)) as Catalog;
  const types = recordTypes(yield* read(`${RECORDS}/data-model.json`));
  const schemas = new Map<string, unknown>();
  for (const file of (yield* fs.list(join(root, RECORDS))).filter((f) => f.endsWith(".schema.json"))) {
    schemas.set(file, yield* read(`${RECORDS}/${file}`));
  }
  return blocksFrom(catalog, types, schemas, new Validator(registryOf(join(root, RECORDS))));
});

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
  await runMain(Effect.gen(function* () {
    const fs = yield* VentureFs;
    const { blocks, problems } = yield* readBlocks();
    if (problems.length) { for (const p of problems) console.error(p); process.exitCode = 1; return; }
    const coverage = (yield* read(COVERAGE)) as Coverage;
    const files: readonly (readonly [string, string])[] = [
      [BLOCKS_FILE, renderBlocks(blocks)],
      [COVERAGE, JSON.stringify(withCoverage(coverage, blocks), null, 2) + "\n"],
    ];
    if (process.argv.includes("--check")) {
      let stale = false;
      for (const [name, text] of files) {
        const committed = (yield* fs.exists(join(root, name))) ? yield* fs.readText(join(root, name)) : "";
        if (committed !== text) { console.error(`${name} is stale: run node scripts/record-kinds.ts`); stale = true; }
      }
      if (stale) { process.exitCode = 1; return; }
      console.log(`${BLOCKS_FILE} and ${COVERAGE} match the ${blocks.length} transitions blocks`);
      return;
    }
    for (const [name, text] of files) yield* fs.writeText(join(root, name), text);
    console.log(`wrote ${blocks.length} blocks to ${BLOCKS_FILE} and their keys to ${COVERAGE}`);
  }));
}
