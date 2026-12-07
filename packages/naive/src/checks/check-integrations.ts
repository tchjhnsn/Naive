// Checks every layer's tooling/integrations.json for the rules one entry's schema cannot
// state: ids are unique within a layer, each entry's layer matches its folder, and every
// entry under interface/ is an interface: it names its kind and reaches at least three of
// the five other layers in one session (four of six before execution folded into operations, EE-038). A tool that serves one or two layers is an
// integration of those layers (Obsidian under knowledge), however good its screen is.
//
//   node packages/naive/src/checks/check-integrations.ts
//
// It reads the layers through VentureFs (EE-125), which lists a folder in name order, and the CLI runs that one
// Effect at the edge. A file that is not JSON fails with a ParseError naming it.

import { Effect } from "effect";
import { join } from "node:path";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import type { IoError, NotFound, ParseError } from "../core/effect/errors.ts";
import type { Integration } from "../records/types/records.d.ts";

// EE_ROOT points the check at another copy of the repository (used by packages/naive/src/checks/test.ts).
const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;
export const MIN_REACH = 3;

/** Every layer's integrations, with what is wrong across the entries one schema cannot see. */
export const checkIntegrations = Effect.fn("checkIntegrations")(function* (dir: string): Effect.fn.Return<{ errors: string[], count: number }, IoError | NotFound | ParseError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const errors: string[] = [];
  let count = 0;
  const LAYERS = join(dir, "packages/naive/src/records/layers");
  for (const layer of yield* fs.list(LAYERS)) {
    const f = join(LAYERS, layer, "tooling/integrations.json");
    if (!(yield* fs.exists(f))) continue;
    const ids = new Set<string>();
    for (const t of (yield* readJson(f)) as Integration[]) {
      count++;
      if (ids.has(t.id)) errors.push(`${layer}: duplicate id ${t.id}`);
      ids.add(t.id);
      if (t.layer !== layer) errors.push(`${layer}/${t.id}: layer says ${t.layer}`);
      if (layer === "interface") {
        if (!t.interface_kind) errors.push(`interface/${t.id}: no interface_kind`);
        if ((t.reach ?? []).length < MIN_REACH) errors.push(`interface/${t.id}: reaches ${(t.reach ?? []).length} layers; an interface reaches at least ${MIN_REACH}, so list it under the layers it serves`);
      } else if (t.reach || t.interface_kind) errors.push(`${layer}/${t.id}: reach and interface_kind belong to interface entries only`);
    }
  }
  return { errors, count };
});

await runMain(Effect.map(checkIntegrations(root), ({ errors, count }) => {
  if (errors.length) { console.error(errors.join("\n")); process.exitCode = 1; return; }
  console.log(`${count} integrations: every interface reaches at least ${MIN_REACH} layers.`);
}));
