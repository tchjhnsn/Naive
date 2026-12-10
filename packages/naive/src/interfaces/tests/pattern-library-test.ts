// Tests the route that serves the pattern library (EE-268, packages/naive/src/engine/patterns.ts): the pure view of the
// whole library, one catalog and one block with the blocks that require it, a reference that names nothing, and the
// route foundation/target/patterns through the router on a copy of the example software workspace, the same answer in
// any venture. Run: node packages/naive/src/interfaces/tests/pattern-library-test.ts
import assert from "node:assert/strict";
import { cpSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runPromise } from "../../core/effect/run.ts";
import { patternsEffect, patternsView, type BlockView, type LibraryView } from "../../engine/patterns.ts";
import { call } from "../../router/router.ts";
import type { PatternCatalog } from "../../records/types/records.d.ts";

const block = (id: string, requires: string[] = []): PatternCatalog["blocks"][number] => ({
  id, name: id, slot: { submatrix: "business-model" }, summary: `${id} in one sentence.`, requires, conflicts: [], instances: [], pointer: { ref: "src", url: "https://example.com" },
});
const catalogs = [{ id: "cat", title: "A catalog", source: "src", blocks: [block("base"), block("on-top", ["base"]), block("alone")] }];

const all = patternsView(catalogs) as LibraryView;
assert.deepEqual(all.catalogs.map((c) => [c.id, c.blocks.map((b) => b.key)]), [["cat", ["cat/base", "cat/on-top", "cat/alone"]]]);
assert.equal(patternsView(catalogs, "cat"), catalogs[0], "a catalog id names the catalog whole");
const one = patternsView(catalogs, "cat/base") as BlockView;
assert.deepEqual([one.key, one.block.id, one.required_by], ["cat/base", "base", ["cat/on-top"]]);
assert.deepEqual((patternsView(catalogs, "cat/alone") as BlockView).required_by, []);
for (const ref of ["nope", "cat/nope", "cat/base/more"]) assert.equal(patternsView(catalogs, ref), null, `${ref} names nothing`);

// The library on disk: the St. Gallen catalog's 55 blocks, and a reference that names nothing fails NotFound.
const shipped = (await runPromise(patternsEffect())) as LibraryView;
assert.equal(shipped.catalogs.find((c) => c.id === "st-gallen-business-models")?.blocks.length, 55);
await assert.rejects(runPromise(patternsEffect("st-gallen-business-models/nope")), (e: { _tag?: string }) => e._tag === "NotFound");

// The route, on a copy so nothing the router logs lands in the repository.
const root = mkdtempSync(join(tmpdir(), "pattern-library-test-"));
try {
  const ws = join(root, "ws");
  cpSync(join(import.meta.dirname, "../../records/examples/software"), ws, { recursive: true });
  const r = await call({ venture: "relay", route: "foundation/target/patterns", action: "run", input: { value: "st-gallen-business-models/freemium" }, workspace: ws, via: "cli" });
  assert.ok(r.ok, JSON.stringify(r));
  const got = r.result as BlockView;
  assert.equal(got.block.name, "Freemium");
  assert.equal(got.block.slot.submatrix, "business-model");
  const whole = await call({ venture: "relay", route: "foundation/target/patterns", action: "run", workspace: ws, via: "cli" });
  assert.ok(whole.ok && (whole.result as LibraryView).catalogs.length >= 1);
  const missing = await call({ venture: "relay", route: "foundation/target/patterns", action: "run", input: { value: "nope" }, workspace: ws, via: "cli" });
  assert.equal(missing.ok, false);
  console.log("pattern-library-test: ok");
} finally { rmSync(root, { recursive: true, force: true }); }
