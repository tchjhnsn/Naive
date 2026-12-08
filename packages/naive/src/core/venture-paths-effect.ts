// Is this folder a business, asked in Effect (EE-125). `isVentureDir` in venture-paths.ts is the synchronous
// question; this is the same one read through VentureFs, so a checker that walks a workspace in Effect and one
// that walks it synchronously cannot disagree about which folders are businesses.
//
// It sits apart from venture-paths.ts, as delegation.ts does, so that file imports no Effect: the release
// builder follows a command route's imports to decide whether it reads runtime data (H-4).
import { Effect } from "effect";
import { join } from "node:path";
import { VentureFs } from "./effect/fs.ts";
import { BUSINESS } from "./venture-paths.ts";

/** Its venture record is venture.json at the top, or .naive/business.json in the hidden layout. Untraced,
 *  because it is asked once per folder of a walk and its span would bury the walk's own. */
export const isVentureDirEffect = Effect.fnUntraced(function* (dir: string) {
  const fs = yield* VentureFs;
  return (yield* fs.exists(join(dir, "venture.json"))) || (yield* fs.exists(join(dir, BUSINESS)));
});
