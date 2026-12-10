// The facts more than one strategy workflow turns on: how many lines the venture runs, and whether it has an idea
// graph. Each is read in one place so two workflows cannot disagree about the same fact.
//
// Everything here is an Effect over VentureFs and writes nothing (EE-125).

import { Effect } from "effect";
import { VentureFs } from "../../core/effect/fs.ts";
import { ventureFile } from "../../core/venture-paths.ts";
import { readRecord, recordsUnder } from "../../engine/workflow-facts.ts";
import type { IdeaGraph } from "../../records/types/records.d.ts";

/** Folders the scan for nested ventures never walks: the store's own, version control and installed packages. */
const SKIP = new Set([".naive", ".git", "node_modules", "_eval", "_private", "dist"]);

/**
 * Every nested venture under this one, by its path from it. A folder holding a `venture.json` is a venture, and the
 * scan does not walk into one, so a venture nested inside a nested venture belongs to that one and not to this.
 */
export const nestedVentures = Effect.fnUntraced(function* (dir: string) {
  const fs = yield* VentureFs;
  const out: string[] = [];
  const todo: { at: string; rel: string }[] = (yield* fs.exists(dir)) ? [{ at: dir, rel: "" }] : [];
  while (todo.length) {
    const { at, rel } = todo.shift()!;
    for (const name of (yield* fs.list(at)).toSorted()) {
      if (SKIP.has(name) || name.startsWith(".")) continue;
      const child = `${at}/${name}`;
      if (!(yield* fs.isDirectory(child))) continue;
      const here = rel ? `${rel}/${name}` : name;
      if (yield* fs.exists(`${child}/venture.json`)) out.push(here);
      else todo.push({ at: child, rel: here });
    }
  }
  return out;
});

/** Every line the venture runs: one entry per product card and one per nested venture. */
export const linesOf = Effect.fnUntraced(function* (dir: string) {
  const products = (yield* recordsUnder<{ id: string }>(dir, "products")).map(({ record, name }) => `product ${record.id || name.replace(/\.json$/, "")}`);
  const nested = (yield* nestedVentures(dir)).map((p) => `nested venture ${p}`);
  return [...products, ...nested];
});

/** The venture's idea graph, from either place the route serves it, or null when it has none. */
export const ideaGraphOf = Effect.fnUntraced(function* (dir: string) {
  const fs = yield* VentureFs;
  for (const path of ["ideas/graph.json", "purpose/ideas/graph.json"]) {
    if (yield* fs.exists(ventureFile(dir, path))) return yield* readRecord<IdeaGraph>(dir, path);
  }
  return null;
});
