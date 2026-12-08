// The claim on a new business's folder, which init-venture.ts takes before it writes anything and create-venture can
// hold until its own writes are done. The state is the start kind (kinds/start.ts) on the venture graph's one machine,
// and every move here asks its table; this module does the file work the table allows, through VentureFs (EE-125).
//
// `checkFolder` reads what the folder shows and asks the kind whether a run may claim it, and `observe` is its state.
// `claimFolder` makes the folder and the lock, a file only one process can make, writes the claimant's pid and host
// into it, then reads the folder again and asks the kind for the claim: a run that took the lock after another run
// filled the folder is refused, and only its lock is removed. A lock whose pid is gone on this host is stale (a run
// killed by a signal runs no exit handler): a folder that holds nothing but that lock is taken over, through
// `stealDeadLockEffect` in ../core/provenance.ts, which removes the lock only while it is still the dead one, and then
// claimed as any folder is; a folder that holds what the dead run wrote is refused, and nothing in it is removed.
// `undo` asks the kind for the claimant's fail and removes what the run made: every entry but the lock, then the lock,
// then each parent folder the run made, only while it is empty, so nothing a person or another run put beside the
// folder is removed. `release` asks for the finish and drops the lock.

import { Effect } from "effect";
import { join, dirname } from "node:path";
import { VentureFs } from "../core/effect/fs.ts";
import type { IoError } from "../core/effect/errors.ts";
import { holderGone, lockHolderEffect, nameHolderEffect, stealDeadLockEffect } from "../core/provenance.ts";
import { LOCK, observed, transition } from "./kinds/start.ts";
import type { Phase } from "./kinds/start.ts";

export { LOCK };

// made: the folders this run created, the deepest first, so made[0] is dir when the run created it.
export type Claim = { readonly dir: string; readonly made: readonly string[] };
// refused: why the run may not write, with claim null and the kind's sentence in why; or null, with the claim held.
export type ClaimResult = { readonly claim: Claim | null; readonly refused: "claimed" | "filled" | "stale" | null; readonly why: string | null };
// from: the state the folder shows; refused: the kind's sentence when a run may not claim it, else null.
export type Checked = { readonly from: Phase; readonly refused: string | null };

const CLAIMED: ClaimResult = { claim: null, refused: "claimed", why: transition("writing", "claim", { owner: true, entries: [] }).refused };

/** What the folder shows now (its lock, stale when the pid it names is gone here, any other entry, or nothing), asked of the kind. */
export const checkFolder = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<Checked, IoError, "naive/VentureFs"> {
  const all = yield* (yield* VentureFs).list(dir);
  const holder = all.includes(LOCK) ? yield* lockHolderEffect(join(dir, LOCK)) : null;
  const from = observed(all, holder !== null && holderGone(holder));
  const entries = all.filter((f) => f !== LOCK);
  return { from, refused: transition(from, "claim", { owner: true, entries, ...(holder ? { pid: holder.pid } : {}) }).refused };
});

/** The state the folder shows now. */
export const observe = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<Phase, IoError, "naive/VentureFs"> {
  return (yield* checkFolder(dir)).from;
});

/**
 * Takes the lock on dir, whose check found it `from` (unclaimed by default), and asks the kind for the claim. pid is
 * the claimant the lock names: this process, or the parent that holds the claim after this process exits (--hold).
 */
export const claimFolder = Effect.fnUntraced(function* (dir: string, from: Phase = "unclaimed", pid: number = process.pid): Effect.fn.Return<ClaimResult, IoError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const lock = join(dir, LOCK);
  const made: string[] = [];
  for (let p = dir; !(yield* fs.exists(p)) && dirname(p) !== p; p = dirname(p)) made.push(p);
  let start = from;
  if (!(yield* fs.createExclusive(lock))) {
    // Another run's lock. A live claimant, one on another host, or a lock that names no pid keeps the folder.
    const holder = yield* lockHolderEffect(lock);
    if (holder === null || !holderGone(holder)) return CLAIMED;
    // Its claimant is gone. A folder that holds what that run wrote is refused, and nothing in it is removed.
    const left = (yield* fs.list(dir)).filter((f) => f !== LOCK);
    const asked = transition("stale", "claim", { owner: true, entries: left, pid: holder.pid });
    if (asked.refused) return { claim: null, refused: "stale", why: asked.refused };
    // The takeover: the dead lock goes only while it is still the one judged, and of two runs taking over one wins.
    if (!(yield* stealDeadLockEffect(lock)) || !(yield* fs.createExclusive(lock))) return CLAIMED;
    start = "stale";
  }
  yield* nameHolderEffect(lock, pid);
  // The re-check: between the check and the lock, another run may have finished a business here and dropped its lock.
  const entries = (yield* fs.list(dir)).filter((f) => f !== LOCK);
  const asked = transition(start, "claim", { owner: true, entries });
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
