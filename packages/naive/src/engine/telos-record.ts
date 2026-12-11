// Where a venture holds its telos. This stays out of canonical.ts: foundation.ts imports that module, and the
// release builder follows relative imports to decide whether a command reads the clock (H-4). VentureFs carries
// Date.now in its memory filesystem, so an import of it from canonical.ts would make purpose/foundation a live hole.

import { Effect } from "effect";
import { VentureFs, readJson } from "../core/effect/fs.ts";
import { ventureFile } from "../core/venture-paths.ts";

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The route a linked part names for the telos. */
export const TELOS_ROUTE = "foundation/telos";

/**
 * Where a venture holds its telos: an unmigrated foundation/telos.json, which keeps no status (status null), else the
 * goal of kind venture that the telos framework renders the foundation/telos route from (frameworks/telos/adapter.ts),
 * the first by file name as the adapter reads it, whose status a person sets (EE-210; a goal with none is proposed).
 * null when the venture holds neither.
 */
export const telosRecord = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<{ file: string; status: string | null } | null, never, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  if (yield* fs.exists(ventureFile(dir, `${TELOS_ROUTE}.json`))) return { file: `${TELOS_ROUTE}.json`, status: null };
  const names = (yield* Effect.orElseSucceed(fs.list(ventureFile(dir, "foundation/goals")), (): string[] => [])).filter((f) => f.endsWith(".json")).sort();
  for (const name of names) {
    const file = `foundation/goals/${name}`;
    const goal = yield* Effect.orElseSucceed(readJson(ventureFile(dir, file)), (): unknown => null);
    if (isObject(goal) && goal.kind === "venture") return { file, status: typeof goal.status === "string" ? goal.status : "proposed" };
  }
  return null;
});
