// A working copy's sync with its business store as a node kind (EE-178, EE-300). The client in
// packages/naive/src/engine/sync.ts used to hold the rule for the sync point in a comment and a line of code; this
// file is the one table it asks now, at the start and the end of every pull and push.
//
//   transition({ s: "linked", point: "4" }, "pull-start", "agent")                                          // { to: "pulling" }
//   transition({ s: "pulling", point: "4" }, "pull-done", "sync", { before: "4", after: "7", conflicts: 0 })   // { to: "linked", point: "7" }
//   transition({ s: "pushing", point: "4" }, "push-accepted", "sync", { before: "4", after: "6", conflicts: 0 })  // { to: "linked", point: "4" }: a push keeps the point
//   transition({ s: "linked", point: "9" }, "reset", "person")                                              // { to: "linked", point: null }
//
// Five states. A copy is `unlinked` before `naive sync link` writes its `.naive/sync.json`, `linked` when it has
// a host and a business, `pulling` and `pushing` while a pull or a push runs, and `conflicted` while a same-field
// conflict a pull filed is still an open decision. No state is absorbing: a copy can always pull or push again.
// Who settles a conflict is the decision kind's rule (packages/naive/src/engine/kinds/decision.ts: only a person
// decides); this kind only reads whether any conflict decision is still open.
//
// Three acts start things, and anyone may fire them: link, pull-start and push-start. Link moves only an unlinked
// copy; signing a linked copy in again changes only the token in the keychain, so it is no move here. A fourth act,
// reset, is a person's alone: it clears the point after the host's own point went back (a store restored from a
// backup), so the next pull reads the store from the start; an agent's reset is refused (`person-originates`).
// Everything that ends a pull or a push is an observation the sync client itself fires (`system` `sync`), because it already happened at the
// host; a person or an agent claiming it is refused (`wrong-party`). The client fires `pull-done` only after its
// loop over the store's answer ends, so a pull that stopped halfway fails before it and keeps its point; that
// order is the client's, not a guard here. The guards are the sync point's rule:
//
//   - `point-forward`: the point never moves backward. A point is the host's opaque text; two points that are
//     both decimal counts compare as numbers, and any other point is taken as the host gives it;
//   - `point-kept`: a failed push and a failed pull leave the point where it was. An accepted push carries the
//     host's answer as it came, whatever point it names, and keeps the point because its `reduce` does, so the
//     host's head never reaches the copy's point through a push;
//   - `retries-left`: a push the store refused as stale (409) pulls and tries again at most `MAX_RETRIES` times;
//   - `position-held`: a pull lands only while the store still holds the row at the copy's point, and the row the
//     copy's last push wrote, as each one's anchor names it. A point that only moves forward is not enough: a store
//     restored from a backup that then took other writes past the old head has a larger point and different rows.
//
// docs/design/models/sync/SyncPosition.tla with SyncPosition.cfg checks that rule (PointRule "position", Holds
// guarding Pull and Push, Reset when it fails): SeenUpToPoint holds, and with SyncPositionCounter.cfg, the point as a
// bare counter, TLC finds the path where a copy's next pull skips another copy's write after a restore. The same
// model checks the run log (LogRule "origin": NoDuplicateRun; SyncPositionAppend.cfg finds a line imported twice).
//
// The reference is docs/design/models/sync/SyncFixed.tla with SyncFixed.cfg, which TLC checks: SeenUpToPoint, a
// copy has seen every store write at or below its point. The model has no states of its own; it has a point per
// copy and three actions. Pull is pull-start then pull-done, which sets the point to the head; PushAccepted with
// PointRule "keep" is push-accepted, whose reduce keeps the point; a refused push is push-stale, after which the model's own
// note says the client pulls and pushes again. The table adds what the model leaves out: linking, a failure, the
// retry bound and the conflicts a pull files, none of which moves the point, and a person's reset, which clears
// the point after the host's own point went back. Sync.tla, with PointRule
// "head-before-push", is the bug TLC found; that path cannot happen here, because no row of push-accepted moves the point.
//
// Not built: replay of a copy from the timeline, since a sync writes no events of its own yet, and a `stored`
// record, because `.naive/sync.json` is no record type of the data model and no route writes it, so the door never
// admits a write of it; `phaseOf` reads the file's host and business directly, as the gap kind reads its evidence.

import type { Actor, EventSpec, Instant, KindId, NodeKind, Parsed, RegisteredKind, StepCtx } from "../../platform/graph/machine.ts";
import { describe } from "../../platform/graph/machine.ts";

export type Phase = "unlinked" | "linked" | "pulling" | "pushing" | "conflicted";
export const PHASES: readonly Phase[] = ["unlinked", "linked", "pulling", "pushing", "conflicted"];

/** What the kind keeps: the sync point, the host's head as of the last pull that landed, or null before one. */
export interface SyncCopyData { readonly point: string | null }

/** What ends a pull or a push: the point before and the one the host offered, the open conflicts, and the retries spent. */
export interface Landing {
  readonly before?: string | null;
  readonly after?: string | null;
  readonly conflicts?: number;
  readonly retries?: number;
  /** Whether the store still holds the rows at the copy's position (SyncPosition.tla, Holds). Unsaid means it does. */
  readonly held?: boolean;
}
type Empty = Record<string, never>;
export type SyncCopyEvents = {
  link: Empty;
  "pull-start": Empty;
  "pull-done": Landing;
  "pull-failed": Landing;
  "push-start": Empty;
  "push-accepted": Landing;
  "push-stale": Landing;
  "push-failed": Landing;
  "conflicts-settled": Landing;
  reset: Empty;
};
export type SyncCopyEvent = keyof SyncCopyEvents;
export const EVENTS = ["link", "pull-start", "pull-done", "pull-failed", "push-start", "push-accepted", "push-stale", "push-failed", "conflicts-settled", "reset"] as const satisfies readonly SyncCopyEvent[];
/** Who fires an event as the sync commands know it: a person or an agent running the command, or the client itself. */
export type By = "person" | "agent" | "sync";
export const ACTORS: readonly By[] = ["person", "agent", "sync"];

/** How many times a push the store refused as stale pulls and tries again. */
export const MAX_RETRIES = 2;

const asIs = <P,>(): ((raw: unknown) => Parsed<P>) => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
const anyone = <P,>(why: string): EventSpec<P> => ({ class: "act", by: { who: "anyone" }, agent: "hold", refuse_rule: null, why, parse: asIs<P>() });
const seen = <P,>(why: string): EventSpec<P> =>
  ({ class: "observation", by: { who: "system", id: "sync" }, agent: "refuse", refuse_rule: "wrong-party", why, parse: asIs<P>() });

const DIGITS = /^\d+$/;
/** Is `after` at or past `before`? Decimal counts compare as numbers; any other point is the host's own text. */
export function forward(before: string | null | undefined, after: string | null | undefined): boolean {
  if (after === null || after === undefined) return before === null || before === undefined;
  if (before === null || before === undefined) return true;
  if (DIGITS.test(before) && DIGITS.test(after)) return BigInt(after) >= BigInt(before);
  return true;
}

const landing = (payload: unknown): Landing => (payload !== null && typeof payload === "object" ? payload as Landing : {});
const open = (payload: unknown): number => landing(payload).conflicts ?? 0;

export const syncCopy: NodeKind<Phase, SyncCopyData, SyncCopyEvents> = {
  id: "sync-copy" as KindId,
  source: "events",
  states: {
    unlinked: { stage: "absent" },
    linked: { stage: "open" },
    pulling: { stage: "open" },
    pushing: { stage: "open" },
    conflicted: { stage: "open" },
  },
  initial: { s: "unlinked", data: { point: null } },
  events: {
    link: anyone("anyone runs naive sync link; a signed-in member approves the code at the host"),
    "pull-start": anyone("anyone runs naive sync pull on a linked copy"),
    "pull-done": seen("the sync client ends a pull once its loop over the store's answer has ended"),
    "pull-failed": seen("the sync client ends a pull that stopped, leaving the point where it was"),
    "push-start": anyone("anyone runs naive sync push on a linked copy"),
    "push-accepted": seen("the sync client records a push the host accepted"),
    "push-stale": seen("the sync client records a push the host refused because the store moved"),
    "push-failed": seen("the sync client ends a push that could not finish"),
    "conflicts-settled": seen("the sync client sees that no conflict decision is open"),
    reset: { class: "act", by: { who: "person" }, agent: "refuse", refuse_rule: "person-originates", why: "only a person moves the sync point back, after the host's own point went back", parse: asIs<Empty>() },
  },
  moves: [
    { from: "unlinked", on: "link", to: "linked" },
    { from: ["linked", "conflicted"], on: "pull-start", to: "pulling" },
    { from: "pulling", on: "pull-done", to: "linked", when: ["point-forward", "position-held", "no-conflicts"] },
    { from: "pulling", on: "pull-done", to: "conflicted", when: ["point-forward", "position-held", "conflicts-open"] },
    { from: "pulling", on: "pull-failed", to: "linked", when: ["point-kept", "no-conflicts"] },
    { from: "pulling", on: "pull-failed", to: "conflicted", when: ["point-kept", "conflicts-open"] },
    { from: ["linked", "conflicted"], on: "push-start", to: "pushing" },
    { from: "pushing", on: "push-accepted", to: "linked", when: ["no-conflicts"] },
    { from: "pushing", on: "push-accepted", to: "conflicted", when: ["conflicts-open"] },
    { from: "pushing", on: "push-stale", to: "pulling", when: ["retries-left"] },
    { from: "pushing", on: "push-failed", to: "linked", when: ["point-kept", "no-conflicts"] },
    { from: "pushing", on: "push-failed", to: "conflicted", when: ["point-kept", "conflicts-open"] },
    { from: "conflicted", on: "conflicts-settled", to: "linked", when: ["no-conflicts"] },
    { from: ["linked", "conflicted"], on: "reset", to: "same" },
  ],
  guards: {
    "point-forward": ({ payload }) => (forward(landing(payload).before, landing(payload).after) ? null : "the sync point only moves forward"),
    "position-held": ({ payload }) => (landing(payload).held === false ? "the store no longer holds the rows at this copy's position: it went back, so a person resets the point" : null),
    "point-kept": ({ payload }) => ((landing(payload).after ?? null) === (landing(payload).before ?? null) ? null : "a failed pull or push leaves the point where it was"),
    "conflicts-open": ({ payload }) => (open(payload) > 0 ? null : "no conflict decision is open"),
    "no-conflicts": ({ payload }) => (open(payload) === 0 ? null : "a conflict decision is still open for a person"),
    "retries-left": ({ payload }) => ((landing(payload).retries ?? 0) < MAX_RETRIES ? null : `the store moved again after ${MAX_RETRIES} retries`),
  },
  // Only a pull that ended moves the point, to what the host offered, and only a person's reset clears it. Every
  // other event keeps it, an accepted push included, whatever point the host answered.
  reduce: (data, event): SyncCopyData => (event.kind === "pull-done" ? { point: event.payload.after ?? null } : event.kind === "reset" ? { point: null } : data),
};

/** The events that move the point, read off the table: the ones whose reduce sets it. */
export const pointMoves: readonly SyncCopyEvent[] = ["pull-done", "reset"];

/** The kind described, for the Lean generator and `transition`. */
const described: RegisteredKind = describe(syncCopy);
export const REGISTERED: readonly RegisteredKind[] = [described];

const NO_CLOCK = "" as Instant;
const actorOf = (by: By): Actor => (by === "person" ? { kind: "person", id: "a person", verified: true }
  : by === "agent" ? { kind: "agent", id: "an agent", session: null } : { kind: "system", id: "sync" });

/** The state a working copy's sync file and its open conflict decisions claim. `state` is the parsed sync file, or null. */
export function phaseOf(state: unknown, openConflicts: number): Phase {
  if (state === null || typeof state !== "object" || Array.isArray(state)) return "unlinked";
  const r = state as Record<string, unknown>;
  if (typeof r["host"] !== "string" || typeof r["business"] !== "string") return "unlinked";
  return openConflicts > 0 ? "conflicted" : "linked";
}

/**
 * One step of the machine as the sync commands ask it. Total: a move the table lacks, or a guard that fails, leaves
 * the state and the point as they were with the reason; the point after a move is the kind's own, from `reduce`.
 */
export function transition(from: { s: Phase; point: string | null }, event: SyncCopyEvent, by: By, payload: Landing = {}):
  { to: Phase; point: string | null; refused: { rule: string; why: string } | null } {
  const ctx: StepCtx = { actor: actorOf(by), at: NO_CLOCK, depends: () => [], override: null, party: () => false, admitted: false };
  const out = described.stepRaw({ s: from.s, data: { point: from.point }, causes: [] }, event, payload, ctx);
  if (out.moved) return { to: out.to.s as Phase, point: (out.to.data as SyncCopyData).point, refused: null };
  return { to: from.s, point: from.point, refused: { rule: out.refused?.rule ?? (out.held ? "held" : "no-row"), why: out.refused?.why ?? syncCopy.events[event].why } };
}
