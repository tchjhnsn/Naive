#!/usr/bin/env node
// Checks each venture's brand (packages/naive/src/engine/brand.ts): colors, licensed and self-hosted typefaces (T-1),
// font roles and scopes (T-2, Y-5), marks of the right type and size (P-24), design systems linked
// and not copied (Y-4), package glossaries (Y-2), and marketing content held to the voice rules (Y-3).
// A venture with no brand record passes.
//
//   node packages/naive/src/checks/check-brand.ts <workspace or venture dir>
//
// It finds the ventures through VentureFs (EE-125), in name order, and the CLI runs that one Effect at the edge,
// which is also the only place that prints. The brand record itself is still read by packages/naive/src/engine/brand.ts.

import { Effect } from "effect";
import { join } from "node:path";
import { VentureFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { checkBrand } from "../engine/brand.ts";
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

/** The brand record of every venture under dir: one line per finding, and how many ventures fail. */
export const checkBrandUnder = Effect.fn("checkBrandUnder")(function* (dir: string): Effect.fn.Return<{ lines: string[], failed: number }, never, "naive/VentureFs"> {
  const lines: string[] = [];
  let failed = 0;
  for (const v of yield* venturesUnder(dir)) {
    const r = checkBrand(v);
    for (const e of r.errors) lines.push(`error  ${v}: ${e}`);
    for (const w of r.warnings) lines.push(`warn   ${v}: ${w}`);
    if (!r.ok) failed++;
  }
  return { lines, failed };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2];
  const USAGE = "usage: node packages/naive/src/checks/check-brand.ts <workspace or venture dir>";
  await runMain(Effect.gen(function* () {
    const fs = yield* VentureFs;
    if (!dir || !(yield* fs.exists(dir))) { console.error(USAGE); process.exitCode = 2; return; }
    const { lines, failed } = yield* checkBrandUnder(dir);
    for (const line of lines) console.log(line);
    console.log(failed ? `brand: ${failed} ventures fail` : "brand: ok");
    if (failed) process.exitCode = 1;
  }));
}
