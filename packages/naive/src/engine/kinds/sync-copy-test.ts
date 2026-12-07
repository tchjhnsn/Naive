// Tests the sync-copy kind (EE-178, EE-300, sync-copy.ts) over every state, event and actor, against the checked
// model docs/design/models/sync/SyncFixed.tla: the sync point moves only at the end of a pull, only forward and only
// once the pull's writes have landed, and an accepted push leaves it where the last pull put it (SeenUpToPoint). The
// model's shortest bug path, a push that takes the host's head as the point, is a refusal now.
//
//   node packages/naive/src/engine/kinds/sync-copy-test.ts

import { kindProblems } from "../../platform/graph/machine.ts";
import { ACTORS, EVENTS, MAX_RETRIES, PHASES, REGISTERED, phaseOf, pointMoves, syncCopy, transition, type Phase } from "./sync-copy.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };

const landed = { wrote: true, before: "4", after: "7", conflicts: 0 };
const all = PHASES.flatMap((p) => EVENTS.flatMap((e) => ACTORS.map((a) => ({ p, e, a, r: transition({ s: p, point: "4" }, e, a, landed) }))));

expect("the table breaks no rule every kind is held to", kindProblems(new Map(REGISTERED.map((k) => [k.id, k]))).length === 0, kindProblems(new Map(REGISTERED.map((k) => [k.id, k]))));
expect("the machine is total: every state, event and actor gives a state", all.every((x) => PHASES.includes(x.r.to)));
expect("a refused move leaves the state and the point as they were, with a reason", all.every((x) => x.r.refused === null || (x.r.to === x.p && x.r.point === "4" && x.r.refused.why.length > 0)));
expect("no state is absorbing: a copy can always link, pull or push again", REGISTERED[0]!.table.states.every((s) => !s.absorbing));

// Who fires what.
expect("only the sync client's own observations end a pull or a push: a person or an agent saying so is refused",
  all.filter((x) => ["pull-done", "pull-failed", "push-accepted", "push-stale", "push-failed", "conflicts-settled"].includes(x.e) && x.a !== "sync").every((x) => x.r.refused !== null));
expect("anyone links, starts a pull or starts a push", ["person", "agent"].every((a) => transition({ s: "unlinked", point: null }, "link", a as "person").to === "linked"
  && transition({ s: "linked", point: "4" }, "pull-start", a as "person").to === "pulling" && transition({ s: "conflicted", point: "4" }, "push-start", a as "person").to === "pushing"));

// The point.
const unlinkedPull = transition({ s: "unlinked", point: null }, "pull-start", "agent");
expect("an unlinked copy cannot pull or push", unlinkedPull.refused?.rule === "no-row" && transition({ s: "unlinked", point: null }, "push-start", "agent").refused?.rule === "no-row", unlinkedPull);
const done = transition({ s: "pulling", point: "4" }, "pull-done", "sync", landed);
expect("a pull that landed every record moves the point to the host's", done.to === "linked" && done.point === "7", done);
expect("a first pull moves the point from none", transition({ s: "pulling", point: null }, "pull-done", "sync", { ...landed, before: null }).point === "7");
const early = transition({ s: "pulling", point: "4" }, "pull-done", "sync", { ...landed, wrote: false });
expect("the point never moves before the pull's writes have landed", early.refused?.rule === "guard" && early.point === "4" && /has landed/.test(early.refused.why), early);
const back = transition({ s: "pulling", point: "7" }, "pull-done", "sync", { ...landed, before: "7", after: "4" });
expect("the point never moves backward", back.refused?.rule === "guard" && back.point === "7" && /forward/.test(back.refused.why), back);
expect("a pull that brought nothing new keeps the point", transition({ s: "pulling", point: "7" }, "pull-done", "sync", { ...landed, before: "7", after: "7" }).point === "7");
expect("a pull that filed a conflict leaves the copy conflicted", transition({ s: "pulling", point: "4" }, "pull-done", "sync", { ...landed, conflicts: 1 }).to === "conflicted");
expect("a pull that failed keeps the point, so it runs again from where it was", transition({ s: "pulling", point: "4" }, "pull-failed", "sync", { before: "4", after: "4", conflicts: 0 }).to === "linked"
  && transition({ s: "pulling", point: "4" }, "pull-failed", "sync", { before: "4", after: "7", conflicts: 0 }).refused?.rule === "guard");

// The model's shortest bug path (Sync.tla with PointRule = "head-before-push"): copy b pushes, the push is accepted,
// and the host answers its head before the push, which sits above a write b never pulled. The client passes that
// answer as it came; the push is accepted and the point stays where the last pull put it.
const bug = transition({ s: "pushing", point: "4" }, "push-accepted", "sync", { before: "4", after: "6", conflicts: 0 });
expect("an accepted push whose host answers a higher head is accepted and keeps the point (the model's bug path closed)", bug.refused === null && bug.to === "linked" && bug.point === "4", bug);
const lower = transition({ s: "pushing", point: "4" }, "push-accepted", "sync", { before: "4", after: "2", conflicts: 1 });
expect("an accepted push is never turned into a refusal, whatever point the host answers", lower.refused === null && lower.to === "conflicted" && lower.point === "4", lower);
const kept = transition({ s: "pushing", point: "4" }, "push-accepted", "sync", { before: "4", after: "4", conflicts: 0 });
expect("an accepted push keeps the point (SyncFixed.cfg)", kept.to === "linked" && kept.point === "4", kept);
expect("pointMoves names the events that move the point", pointMoves.join() === "pull-done,reset");

// A host whose point went back: only a person clears the copy's point.
const reset = transition({ s: "linked", point: "9" }, "reset", "person");
expect("a person's reset clears the point and leaves the copy linked", reset.refused === null && reset.to === "linked" && reset.point === null, reset);
const agentReset = transition({ s: "conflicted", point: "9" }, "reset", "agent");
expect("an agent's or the client's reset is refused and the point stays", agentReset.refused?.rule === "authority" && agentReset.point === "9"
  && transition({ s: "linked", point: "9" }, "reset", "sync").refused?.rule === "authority", agentReset);
expect("an unlinked copy has nothing to reset", transition({ s: "unlinked", point: null }, "reset", "person").refused?.rule === "no-row");

// A store that moved (409).
expect("a stale push pulls and tries again while retries are left", transition({ s: "pushing", point: "4" }, "push-stale", "sync", { retries: 0 }).to === "pulling"
  && transition({ s: "pushing", point: "4" }, "push-stale", "sync", { retries: MAX_RETRIES - 1 }).to === "pulling");
const spent = transition({ s: "pushing", point: "4" }, "push-stale", "sync", { retries: MAX_RETRIES });
expect("after the last retry a stale push is refused, and the push fails keeping the point", spent.refused?.rule === "guard" && /retr/.test(spent.refused.why)
  && transition({ s: "pushing", point: "4" }, "push-failed", "sync", { before: "4", after: "4", conflicts: 0 }).to === "linked", spent);

// Conflicts filed.
expect("a conflicted copy settles once no conflict decision is open, and not before", transition({ s: "conflicted", point: "4" }, "conflicts-settled", "sync", { conflicts: 0 }).to === "linked"
  && transition({ s: "conflicted", point: "4" }, "conflicts-settled", "sync", { conflicts: 2 }).refused?.rule === "guard");
const phase = (s: Parameters<typeof phaseOf>[0], n: number): Phase => phaseOf(s, n);
expect("the state a sync file and its open conflict decisions claim", phase(null, 0) === "unlinked" && phase({ host: "h", business: "b", point: "3" }, 0) === "linked" && phase({ host: "h", business: "b", point: "3" }, 1) === "conflicted" && phase({ business: "b" }, 0) === "unlinked");
expect("the record's bytes say which state and point they claim, and anything else claims none",
  JSON.stringify(syncCopy.stored?.read({ host: "h", business: "b", point: "9" })) === JSON.stringify({ s: "linked", data: { point: "9" } }) && syncCopy.stored?.read({ point: "9" }) === null && syncCopy.stored?.read("x") === null);

if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log("\nsync-copy kind: all passed");
