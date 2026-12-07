#!/usr/bin/env node
// The check for reasons with citations (packages/naive/src/engine/reasons.ts): for each decided decision, any cited
// local file whose sha256 differs from the one frozen at approval is reported as "the reason you
// decided <id> changed: <ref>"; the decision renders stale in packages/naive/src/engine/decisions.ts.
//
//   node packages/naive/src/checks/check-reasons.ts <venture or workspace dir> [--json]
//
// Exit 1 when any decided decision's reasons changed. A folder that does not exist exits 2.
//
// It finds the ventures through VentureFs (EE-125), in name order, and the CLI runs that one Effect at the edge.
// The decisions themselves are still read by packages/naive/src/engine/decisions.ts.

import { Effect } from "effect";
import { join, relative } from "node:path";
import { CannotRun } from "../core/effect/errors.ts";
import { VentureFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { decisions } from "../engine/decisions.ts";

/** A decision as decisions() lists it, with the cited reasons that changed since approval. */
type Decided = { id: string, reasons_changed?: { ref: string }[] };
/** One changed reason, with the venture it was decided in. */
export type Stale = { readonly dir: string, readonly id: string, readonly ref: string };

/** Every venture at or under d, the nearest one in each branch, skipping dot and underscore folders. */
const venturesUnder = (d: string): Effect.Effect<string[], never, "naive/VentureFs"> => Effect.gen(function* () {
  const fs = yield* VentureFs;
  if (yield* fs.exists(join(d, "venture.json"))) return [d];
  const out: string[] = [];
  for (const name of yield* fs.list(d).pipe(Effect.orElseSucceed((): string[] => []))) {
    if (name.startsWith(".") || name.startsWith("_") || !(yield* fs.isDirectory(join(d, name)))) continue;
    out.push(...(yield* venturesUnder(join(d, name))));
  }
  return out;
});

/** The reasons that changed since approval, across every venture under dir. */
export const checkReasons = Effect.fn("checkReasons")(function* (dir: string): Effect.fn.Return<Stale[], CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  if (!(yield* fs.exists(dir))) return yield* new CannotRun({ message: `no such folder: ${dir}` });
  return (yield* venturesUnder(dir)).flatMap((v) => decisions(v).decisions
    .filter((d: Decided) => d.reasons_changed?.length)
    .flatMap((d: Decided) => (d.reasons_changed ?? []).map((c) => ({ dir: relative(process.cwd(), v) || ".", id: d.id, ...c }))));
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const arg = process.argv[2];
  if (!arg) { console.error("usage: node packages/naive/src/checks/check-reasons.ts <venture or workspace dir> [--json]"); process.exit(2); }
  const json = process.argv.includes("--json");
  await runMain(Effect.map(checkReasons(arg), (found) => {
    if (json) console.log(JSON.stringify(found, null, 2));
    else for (const f of found) console.log(`STALE  ${f.dir}: the reason you decided ${f.id} changed: ${f.ref}`);
    if (!found.length && !json) console.log("no decided decision's reasons changed");
    if (found.length) process.exitCode = 1;
  }).pipe(Effect.catchTag("CannotRun", (e) => Effect.sync(() => { console.error(e.message); process.exitCode = 2; }))));
}
