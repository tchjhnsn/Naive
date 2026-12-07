// Tests the start kind (EE-300, start.ts) over every state, event and actor, against the invariants of the checked
// model docs/design/models/start/Start.tla with StartFixed.cfg: a filled folder is never claimed (NeverWritesTheirs),
// a claimed folder is not claimed again (OneRunPerFolder), only the run holding the claim finishes or fails it, and
// the bug path StartClaimOnly.cfg shows (a run takes the lock after another run finished a business there) is now
// refused by the claim's guard. Then the claim, the undo and the release in ../start-claim.ts, which ask this kind,
// on an in-memory file system.
//
//   node packages/naive/src/engine/kinds/start-test.ts

import { Effect } from "effect";
import { MemoryFs, VentureFs } from "../../core/effect/fs.ts";
import { kindProblems } from "../../platform/graph/machine.ts";
import { LOCK, claimFolder, observe, release, undo } from "../start-claim.ts";
import { EVENTS, PHASES, REGISTERED, observed, transition } from "./start.ts";
import type { By } from "./start.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };

const owner: By = { owner: true, entries: [] };
const other: By = { owner: false, entries: [] };
const filledBy: By = { owner: true, entries: ["venture.json"] };
const BYS = [owner, other, filledBy];
const all = PHASES.flatMap((p) => EVENTS.flatMap((e) => BYS.map((b) => ({ p, e, b, r: transition(p, e, b) }))));

// The machine, over every state, event and actor.
expect("the machine is total: every state, event and actor gives a state", all.length === 45 && all.every((x) => PHASES.includes(x.r.to)));
expect("a refused move leaves the state as it was, with a reason", all.every((x) => x.r.refused === null || (x.r.to === x.p && x.r.refused.length > 0)));
expect("a claim on an unclaimed folder that holds nothing takes it", transition("unclaimed", "claim", owner).to === "writing");
expect("the re-check: a claim on a folder that filled since the check is refused, naming why", transition("unclaimed", "claim", filledBy).to === "unclaimed"
  && /filled while this run was starting/.test(transition("unclaimed", "claim", filledBy).refused ?? ""));
expect("OneRunPerFolder: a folder another run is writing is not claimed again", transition("writing", "claim", owner).to === "writing"
  && /another run is starting a business there/.test(transition("writing", "claim", owner).refused ?? ""));
expect("NeverWritesTheirs: a filled folder is never claimed", transition("filled", "claim", owner).refused !== null && /never writes into an existing project/.test(transition("filled", "claim", owner).refused ?? ""));
expect("only the run holding the claim finishes it", transition("writing", "finish", owner).to === "done" && transition("writing", "finish", other).to === "writing"
  && /only the run that holds the claim/.test(transition("writing", "finish", other).refused ?? ""));
expect("only the run holding the claim fails it, so a refused run removes nothing", transition("writing", "fail", owner).to === "undone" && transition("writing", "fail", other).refused !== null);
expect("NoHalfBusiness: a failed run's folder may be claimed again, and the rerun takes it", transition("undone", "claim", owner).to === "writing");
expect("a finished business is absorbing: nothing claims, finishes or fails it", all.filter((x) => x.p === "done").every((x) => x.r.to === "done" && x.r.refused !== null));
expect("a filled folder is absorbing for the start", all.filter((x) => x.p === "filled").every((x) => x.r.to === "filled" && x.r.refused !== null));
expect("only finish reaches done, and only fail reaches undone", all.filter((x) => x.p !== x.r.to && x.r.to === "done").every((x) => x.e === "finish")
  && all.filter((x) => x.p !== x.r.to && x.r.to === "undone").every((x) => x.e === "fail"));
expect("nothing finishes or fails a start that holds no claim", ["unclaimed", "undone"].every((p) => transition(p as "unclaimed", "finish", owner).refused !== null && transition(p as "unclaimed", "fail", owner).refused !== null));

// What the folder shows: the lock, other entries, or nothing.
expect("the folder is observed by its lock and its contents", observed([]) === "unclaimed" && observed([LOCK]) === "writing" && observed([LOCK, "venture.json"]) === "writing"
  && observed(["notes.txt"]) === "filled");

// The bug path of StartClaimOnly.cfg: runs a and b both pass the check (each saw unclaimed); a claims, writes and
// finishes, dropping its lock; then b takes the lock. Its check said unclaimed, and the claim's guard reads the folder.
const a1 = transition("unclaimed", "claim", owner), a2 = transition(a1.to, "finish", owner);
const b1 = transition("unclaimed", "claim", { owner: true, entries: ["venture.json", "profile.md"] });
expect("OnlyOneWriterEver: after a finishes, b's claim is refused and b never writes", a2.to === "done" && b1.to === "unclaimed" && b1.refused !== null);

// The kind itself.
const described = REGISTERED[0]!;
expect("the kind's table breaks none of the machine's rules", kindProblems(new Map([[described.id, described]])).length === 0, kindProblems(new Map([[described.id, described]])));
expect("finish and fail are the claimant's, and refuse anyone else", described.table.events.filter((e) => e.kind !== "claim").every((e) => e.by.who === "party" && e.agent === "refuse" && e.refuse_rule === "wrong-party"));
expect("done and filled are absorbing, and the start keeps no record", described.table.states.filter((s) => s.absorbing).map((s) => s.s).sort().join() === "done,filled" && described.stored === null);

// The claim, the undo and the release, through VentureFs on an in-memory file system.
const run = <A>(fs: Record<string, string>, e: Effect.Effect<A, unknown, "naive/VentureFs">) => Effect.runSync(Effect.gen(function* () {
  const out = yield* e;
  const files = yield* (yield* VentureFs).list("/w/biz");
  return { out, files };
}).pipe(Effect.provide(MemoryFs(fs))));
const fresh = run({}, Effect.gen(function* () {
  const c = yield* claimFolder("/w/biz");
  const seen = yield* observe("/w/biz");
  return { c, seen };
}));
expect("a claim on a missing folder takes it, made the folder, and the folder shows the lock", fresh.out.c.claim !== null && fresh.out.c.claim.made.includes("/w/biz") && fresh.out.seen === "writing" && fresh.files.join() === LOCK, fresh);
const taken = run({ [`/w/biz/${LOCK}`]: "" }, claimFolder("/w/biz"));
expect("a claim on a folder whose lock is taken is refused as claimed", taken.out.claim === null && taken.out.refused === "claimed" && /another run/.test(taken.out.why ?? ""), taken.out);
const late = run({ "/w/biz/venture.json": "{}" }, claimFolder("/w/biz"));
expect("a claim taken after the folder filled is refused and leaves only what was there", late.out.claim === null && late.out.refused === "filled" && late.files.join() === "venture.json", late);
const undone = run({ "/w/keep.txt": "mine" }, Effect.gen(function* () {
  const c = yield* claimFolder("/w/biz");
  if (!c.claim) return null;
  yield* (yield* VentureFs).writeText("/w/biz/venture.json", "{}");
  return yield* undo(c.claim);
}));
expect("undo removes what the claiming run wrote and its lock, and the start is undone", undone.out === "undone" && undone.files.length === 0, undone);
const finished = run({}, Effect.gen(function* () {
  const c = yield* claimFolder("/w/biz");
  if (!c.claim) return null;
  yield* (yield* VentureFs).writeText("/w/biz/venture.json", "{}");
  const to = yield* release(c.claim);
  return { to, seen: yield* observe("/w/biz") };
}));
expect("release drops the lock, the start is done, and the folder then shows filled", finished.out?.to === "done" && finished.out.seen === "filled" && finished.files.join() === "venture.json", finished);

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
