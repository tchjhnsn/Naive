// The pattern library as a route (EE-268): every catalog of packages/naive/library/patterns/ with its blocks, one
// catalog whole, or one block with the blocks that require it. The library is the framework's, not a business's, so
// the answer is the same in every venture; the route `foundation/target/patterns` serves it beside the target the blocks
// are adopted into, and `naive target patterns` prints it. It reads only.
//
//   node packages/naive/src/engine/patterns.ts <venture dir> [<catalog> | <catalog>/<block>] [--json]
//
// The venture dir is the router's first argument to every command route, and is not read.

import { Effect } from "effect";
import { NotFound, type NaiveError } from "../core/effect/errors.ts";
import { runMain } from "../core/effect/run.ts";
import { catalogsEffect } from "./target.ts";
import type { PatternCatalog } from "../records/types/records.d.ts";

type Catalog = Partial<PatternCatalog>;
type Block = PatternCatalog["blocks"][number];

/** The whole library: each catalog's header and its blocks, each with its key, slot and summary. */
export type LibraryView = { catalogs: { id: string; title: string; source: string; blocks: { key: string; name: string; slot: Block["slot"]; summary: string }[] }[] };
/** One block, keyed <catalog>/<block>, with the blocks of its catalog that require it. */
export type BlockView = { key: string; catalog: string; block: Block; required_by: string[] };
export type PatternsView = LibraryView | Catalog | BlockView;

const blocksOf = (c: Catalog): Block[] => (Array.isArray(c.blocks) ? c.blocks : []);

/**
 * What the route answers for a reference: nothing names the whole library, a catalog id names that catalog whole, and
 * `<catalog>/<block>` names one block. Null when the reference names nothing the library has. Pure.
 */
export function patternsView(catalogs: readonly Catalog[], ref?: string): PatternsView | null {
  if (!ref) return {
    catalogs: catalogs.map((c) => ({
      id: c.id ?? "", title: c.title ?? "", source: c.source ?? "",
      blocks: blocksOf(c).map((b) => ({ key: `${c.id}/${b.id}`, name: b.name, slot: b.slot, summary: b.summary })),
    })),
  };
  const [catalogId, blockId, ...more] = ref.split("/");
  const catalog = catalogs.find((c) => c.id === catalogId);
  if (!catalog || more.length) return null;
  if (blockId === undefined) return catalog;
  const block = blocksOf(catalog).find((b) => b.id === blockId);
  if (!block) return null;
  return { key: ref, catalog: catalogId, block, required_by: blocksOf(catalog).filter((b) => b.requires.includes(blockId)).map((b) => `${catalogId}/${b.id}`) };
}

/** The view for a reference, read from the library on disk; a reference that names nothing fails NotFound. */
export const patternsEffect = Effect.fnUntraced(function* (ref?: string): Effect.fn.Return<PatternsView, NaiveError, "naive/VentureFs"> {
  const view = patternsView(yield* catalogsEffect(), ref);
  if (!view) return yield* new NotFound({ what: "pattern catalog or block (<catalog> or <catalog>/<block>)", path: ref });
  return view;
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const [, ref] = process.argv.slice(2).filter((a) => !a.startsWith("--"));
  const json = process.argv.includes("--json");
  void runMain(Effect.map(patternsEffect(ref), (view) => {
    if (json) return console.log(JSON.stringify(view, null, 2));
    if ("catalogs" in view && Array.isArray(view.catalogs)) {
      for (const c of view.catalogs) console.log(`${c.id}: ${c.title} (${c.blocks.length} blocks)\n${c.blocks.map((b) => `  ${b.key.padEnd(48)} ${b.slot.submatrix}${b.slot.aspect ? `/${b.slot.aspect}` : ""}`).join("\n")}`);
    } else if ("block" in view && view.block) {
      const b = view.block;
      console.log(`${view.key}: ${b.name} (${b.slot.submatrix}${b.slot.aspect ? `/${b.slot.aspect}` : ""})\n  ${b.summary}\n  requires: ${b.requires.join(", ") || "none"}\n  conflicts: ${b.conflicts.join(", ") || "none"}\n  required by: ${view.required_by.join(", ") || "none"}`);
    } else console.log(JSON.stringify(view, null, 2));
  }));
}
