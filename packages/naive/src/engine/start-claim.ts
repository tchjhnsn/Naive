// The claim on a new business's folder, which init-venture.ts takes before it writes anything and create-venture can
// hold until its own writes are done. The state is the start kind (kinds/start.ts) on the venture graph's one machine,
// and every move here asks its table; this module does the file work the table allows, through VentureFs (EE-125).
//
// `observe` reads what the folder shows. `claimFolder` makes the folder and the lock, an empty file only one process
// can make, then reads the folder again and asks the kind for the claim: a run that took the lock after another run
// filled the folder is refused, and only its lock is removed. `undo` asks the kind for the claimant's fail and removes
// what the run made: every entry but the lock, then the lock, then each parent folder the run made, only while it is
// empty, so nothing a person or another run put beside the folder is removed. `release` asks for the finish and drops
// the lock.

import { Effect } from "effect";
import { join, dirname } from "node:path";
import { VentureFs } from "../core/effect/fs.ts";
import type { IoError } from "../core/effect/errors.ts";
import { LOCK, observed, transition } from "./kinds/start.ts";
import type { Phase } from "./kinds/start.ts";

export { LOCK };

// made: the folders this run created, the deepest first, so made[0] is dir when the run created it.
export type Claim = { readonly dir: string; readonly made: readonly string[] };
// refused: why the run may not write, with claim null and the kind's sentence in why; or null, with the claim held.
export type ClaimResult = { readonly claim: Claim | null; readonly refused: "claimed" | "filled" | null; readonly why: string | null };

/** The state the folder shows now: its lock, any other entry, or nothing. */
export const observe = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<Phase, IoError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  return observed(yield* fs.list(dir));
});

/** Takes the lock on dir, whose check found it `from` (unclaimed by default), and asks the kind for the claim. */
export const claimFolder = Effect.fnUntraced(function* (dir: string, from: Phase = "unclaimed"): Effect.fn.Return<ClaimResult, IoError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const made: string[] = [];
  for (let p = dir; !(yield* fs.exists(p)) && dirname(p) !== p; p = dirname(p)) made.push(p);
  // Another run's lock: the folder moved to writing between the check and here.
  if (!(yield* fs.createExclusive(join(dir, LOCK)))) return { claim: null, refused: "claimed", why: transition("writing", "claim", { owner: true, entries: [] }).refused };
  // The re-check: between the check and the lock, another run may have finished a business here and dropped its lock.
  const entries = (yield* fs.list(dir)).filter((f) => f !== LOCK);
  const asked = transition(from, "claim", { owner: true, entries });
  if (asked.refused) {
    yield* fs.remove(join(dir, LOCK));
    return { claim: null, refused: entries.length ? "filled" : "claimed", why: asked.refused };
  }
  return { claim: { dir, made }, refused: null, why: null };
});

/** The claimant's fail: removes what the run made, the lock last, so no other run claims the folder while it empties. */
export const undo = Effect.fnUntraced(function* (claim: Claim): Effect.fn.Return<Phase, IoError, "naive/VentureFs"> {
  const asked = transition("writing", "fail", { owner: true, entries: [] });
  if (asked.refused) return "writing";
  const fs = yield* VentureFs;
  for (const f of yield* fs.list(claim.dir)) if (f !== LOCK) yield* fs.remove(join(claim.dir, f));
  yield* fs.remove(join(claim.dir, LOCK));
  // A parent that holds anything is someone else's now and stays.
  for (const p of claim.made) yield* fs.removeEmptyDir(p);
  return asked.to;
});

/** The claimant's finish: the business is written, so the lock goes. */
export const release = Effect.fnUntraced(function* (claim: Claim): Effect.fn.Return<Phase, IoError, "naive/VentureFs"> {
  const asked = transition("writing", "finish", { owner: true, entries: [] });
  if (asked.refused) return "writing";
  yield* (yield* VentureFs).remove(join(claim.dir, LOCK));
  return asked.to;
});
