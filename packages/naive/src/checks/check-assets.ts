#!/usr/bin/env node
// Checks each venture's public/ assets (packages/naive/src/engine/assets.ts): every file has a source, a license and a
// credit (J-2), facts read by code match the file (J-4), images have alt text and an agent's alt text
// is listed until a person confirms it (J-4), and remote images are links with a note in raw/ whose
// full copies need a license that allows them (J-3).
//
//   node packages/naive/src/checks/check-assets.ts <workspace or venture dir>
//
// It finds the ventures through VentureFs (EE-125), in name order, and the CLI runs that one Effect at the edge.
// The register itself is still read by packages/naive/src/engine/assets.ts.

import { Effect } from "effect";
import { join } from "node:path";
import { CannotRun } from "../core/effect/errors.ts";
import { VentureFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { checkAssets } from "../engine/assets.ts";

/** Every venture at or under d, the nearest one in each branch, skipping dot folders and node_modules. */
export const venturesUnder = (d: string): Effect.Effect<string[], never, "naive/VentureFs"> => Effect.gen(function* () {
  const fs = yield* VentureFs;
  if (yield* fs.exists(join(d, "venture.json"))) return [d];
  const out: string[] = [];
  for (const name of yield* fs.list(d).pipe(Effect.orElseSucceed((): string[] => []))) {
    if (name.startsWith(".") || name === "node_modules" || !(yield* fs.isDirectory(join(d, name)))) continue;
    out.push(...(yield* venturesUnder(join(d, name))));
  }
  return out;
});

/** The assets register of every venture under dir, with how many fail. */
export const checkAssetsUnder = Effect.fn("checkAssetsUnder")(function* (dir: string): Effect.fn.Return<number, CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  if (!(yield* fs.exists(dir))) return yield* new CannotRun({ message: "usage: node packages/naive/src/checks/check-assets.ts <workspace or venture dir>" });
  let failed = 0;
  for (const v of yield* venturesUnder(dir)) {
    const r = checkAssets(v);
    for (const e of r.errors) console.log(`error    ${v}: ${e}`);
    for (const p of r.pending) console.log(`pending  ${v}: ${p.path}: alt text by ${p.by}, not yet confirmed by a person`);
    if (!r.ok) failed++;
  }
  return failed;
});

const dir = process.argv[2];
if (!dir) { console.error("usage: node packages/naive/src/checks/check-assets.ts <workspace or venture dir>"); process.exit(2); }
await runMain(Effect.map(checkAssetsUnder(dir), (failed) => {
  console.log(failed ? `assets: ${failed} ventures fail` : "assets: ok");
  if (failed) process.exitCode = 1;
}).pipe(Effect.catchTag("CannotRun", (e) => Effect.sync(() => { console.error(e.message); process.exitCode = 2; }))));
