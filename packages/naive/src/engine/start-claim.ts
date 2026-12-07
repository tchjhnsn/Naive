// The claim on a new business's folder (docs/design/models/start/Start.tla), which init-venture.ts takes before it
// writes anything. `claimFolder` makes the folder, makes the lock as a folder inside it with mkdir (not recursive),
// which only one process can do and which writes no bytes, and then reads the folder again: a run that took the lock
// after another run filled the folder is refused, and only its lock is removed. `undo` removes what the claim's owner made after a failure: the folder when the run made
// it, else every entry in a folder that held only the lock at the claim, and then each parent the run made, only
// while it is empty, so nothing a person or another run put beside the folder is removed. `release` drops the lock.

import { mkdirSync, readdirSync, rmSync, rmdirSync } from "node:fs";
import { dirname, join } from "node:path";

export const LOCK = ".naive-init.lock";

// made: the folders this run created, the deepest first, so made[0] is dir when the run created it.
export type Claim = { dir: string; made: string[] };
// refused: why the run may not write, with claim null; or null, with the claim this run holds.
export type ClaimResult = { claim: Claim | null; refused: "claimed" | "filled" | null };

export const claimFolder = (dir: string): ClaimResult => {
  const root = mkdirSync(dir, { recursive: true });
  const made: string[] = [];
  if (root !== undefined) for (let p = dir; ; p = dirname(p)) { made.push(p); if (p === root || dirname(p) === p) break; }
  try { mkdirSync(join(dir, LOCK)); } catch (e) {
    if ((e as NodeJS.ErrnoException).code === "EEXIST") return { claim: null, refused: "claimed" };
    throw e;
  }
  // The re-check: between the empty check and the lock, another run may have finished a business here and dropped its lock.
  if (readdirSync(dir).some((f) => f !== LOCK)) { rmSync(join(dir, LOCK), { recursive: true, force: true }); return { claim: null, refused: "filled" }; }
  return { claim: { dir, made }, refused: null };
};

export const release = (claim: Claim): void => rmSync(join(claim.dir, LOCK), { recursive: true, force: true });

export const undo = (claim: Claim): void => {
  const { dir, made } = claim;
  // The lock goes last, so no other run can claim the folder while this run is still emptying it.
  for (const f of readdirSync(dir)) if (f !== LOCK) rmSync(join(dir, f), { recursive: true, force: true });
  rmSync(join(dir, LOCK), { recursive: true, force: true });
  for (const p of made) try { rmdirSync(p); } catch { /* not empty, or gone: someone else's now */ }
};
