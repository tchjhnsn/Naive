#!/usr/bin/env node
// Checks each venture's public/ assets (packages/naive/src/engine/assets.ts): every file has a source, a license and a
// credit (J-2), facts read by code match the file (J-4), images have alt text and an agent's alt text
// is listed until a person confirms it (J-4), and remote images are links with a note in raw/ whose
// full copies need a license that allows them (J-3).
//
//   node packages/naive/src/checks/check-assets.ts <workspace or venture dir>
//
// It finds the ventures through VentureFs (EE-125), in name order, and the CLI runs that one Effect at the edge,
// which is also the only place that prints. The register itself is still read by packages/naive/src/engine/assets.ts.

import { Effect } from "effect";
import { join } from "node:path";
import { VentureFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { checkAssets } from "../engine/assets.ts";
import { isVentureDirEffect } from "../core/venture-paths-effect.ts";

/** Every venture at or under d, the nearest one in each branch, skipping dot folders and node_modules. */
const venturesUnder = Effect.fnUntraced(function* (d: string): Effect.fn.Return<string[], never, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  if (yield* isVentureDirEffect(d)) return [d];
  const out: string[] = [];
  for (const name of yield* fs.list(d).pipe(Effect.orElseSucceed((): string[] => []))) {
    if (name.startsWith(".") || name === "node_modules" || !(yield* fs.isDirectory(join(d, name)))) continue;
    out.push(...(yield* venturesUnder(join(d, name))));
  }
  return out;
});

/** The assets register of every venture under dir: one line per finding, and how many ventures fail. */
export const checkAssetsUnder = Effect.fn("checkAssetsUnder")(function* (dir: string): Effect.fn.Return<{ lines: string[], failed: number }, never, "naive/VentureFs"> {
  const lines: string[] = [];
  let failed = 0;
  for (const v of yield* venturesUnder(dir)) {
    const r = checkAssets(v);
    for (const e of r.errors) lines.push(`error    ${v}: ${e}`);
    for (const p of r.pending) lines.push(`pending  ${v}: ${p.path}: alt text by ${p.by}, not yet confirmed by a person`);
    if (!r.ok) failed++;
  }
  return { lines, failed };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2];
  const USAGE = "usage: node packages/naive/src/checks/check-assets.ts <workspace or venture dir>";
  await runMain(Effect.gen(function* () {
    const fs = yield* VentureFs;
    if (!dir || !(yield* fs.exists(dir))) { console.error(USAGE); process.exitCode = 2; return; }
    const { lines, failed } = yield* checkAssetsUnder(dir);
    for (const line of lines) console.log(line);
    console.log(failed ? `assets: ${failed} ventures fail` : "assets: ok");
    if (failed) process.exitCode = 1;
  }));
}
