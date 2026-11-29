// Record generator for a pattern catalog (EE-268), packages/naive/library/patterns/<catalog>.json. A catalog is framework
// data, so the generator adds one block to a catalog the file holds now, with an id unique in it. It is a change to the
// framework (a pull request), not a venture route. packages/naive/src/checks/check-patterns.ts checks the result across
// files (requires and conflicts, symmetry, slots and references).
import { join } from "node:path";
import { cli, drop, questions, readJson, repo, schemaOf, slug, validate } from "./generate.ts";
import type { PatternCatalog } from "../../records/types/records.d.ts";

export const record = "pattern-catalog";
export const DIR = "packages/naive/library/patterns";
type Block = PatternCatalog["blocks"][number];
export const describe = () => ({ record, ask: [{ field: "catalog", required: true, type: "string", says: `a catalog id, a file in ${DIR}` }, ...questions(schemaOf(record).properties.blocks.items, "blocks[].")],
  derived: { id: "a slug of the name unless given; a block already in the catalog is refused", requires: "[] unless given", conflicts: "[] unless given", instances: "[] unless given" } });

export function draft(a: Partial<Block> & { catalog?: string }, { root = repo }: { root?: string } = {}) {
  if (!a.catalog || !a.name || !a.slot || !a.summary || !a.pointer) return { ok: false, record, errors: ["a block needs its catalog, a name, the slot it fills, a summary in Naive's own words and a pointer to the source's entry"] };
  const file = `${DIR}/${slug(a.catalog)}.json`;
  const now = readJson(join(root, file)) as PatternCatalog | null;
  if (!now) return { ok: false, record, errors: [`${file} is missing`] };
  const id = slug(a.id ?? a.name);
  if (now.blocks.some((b) => b.id === id)) return { ok: false, record, errors: [`the catalog already has a block ${id}`] };
  const block = drop({ id, name: a.name, slot: a.slot, summary: a.summary, requires: a.requires ?? [], conflicts: a.conflicts ?? [], instances: a.instances ?? [], pointer: a.pointer }) as Block;
  const rec = { ...now, blocks: [...now.blocks, block] };
  const v = validate(record, rec);
  return { ok: v.ok, record, file, draft: rec, added: id, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
