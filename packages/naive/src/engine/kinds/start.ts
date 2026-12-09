// The start of a business folder as a node kind (EE-300): the claim `naive new` (create-venture) and init-venture.ts
// take on a folder before they write a business into it, on the one machine of packages/naive/src/platform/graph/machine.ts.
//
//   transition("unclaimed", "claim", { owner: true, entries: [] })              // { to: "writing", refused: null }
//   transition("unclaimed", "claim", { owner: true, entries: ["venture.json"] }) // refused: the folder filled
//   transition("writing", "fail", { owner: false, entries: [] })                // refused: only the claimant fails it
//   transition("stale", "claim", { owner: true, entries: [] })                  // { to: "writing" }: the takeover
//   transition("stale", "claim", { owner: true, entries: ["venture.json"], pid: 4242 }) // refused: what the dead run wrote
//
// One node per business folder, keyed by the folder. Six states. Unclaimed is a folder that is absent or empty.
// Writing is a folder a run has claimed with its lock and is writing into. Done is a business the claiming run
// finished, and filled is a folder that holds files no run of this start made, someone's own or a business another
// run finished; both are absorbing, because the start never writes into a folder that holds anything. Undone is a
// folder whose run failed and removed what it wrote, which a rerun may claim again. Stale is a folder whose claimant
// died by a signal, which runs no exit handler, so its lock stays: `die` is the evidence that the pid the lock names
// is gone on this host. A later run takes a stale folder over when it holds nothing but the lock, and is refused,
// naming the dead run's pid, when it holds what that run wrote, which the start never removes.
//
// The start has no record: the folder is still being made, so the kind has no `stored`. Its state is observed from
// the folder itself (`observed`): the lock `.naive-init.lock` in it is writing, or stale when the pid it names is gone
// on this host, any other entry is filled, and nothing is unclaimed. Done and undone are what the run that finished or failed knows; observed later, a done
// business reads as filled and an undone folder as unclaimed.
//
// The table follows docs/design/models/start/Start.tla with StartFixed.cfg (Fix and Recheck TRUE), checked by TLC.
// The model's Check is the observation before the lock. Its Claim is `claim`, whose guard `empty` is the re-check: the
// folder is read again once the lock is taken, and a folder that holds anything but the lock is refused, which is
// what StartClaimOnly.cfg shows is needed (OnlyOneWriterEver). Finish and Fail are `finish` and `fail`, the party's
// whose `claimant` field names the run, because only the run holding the claim releases it or removes what it wrote.
// RunAgain is a claim from undone. Kill is `die`, and the model's Take is a claim from stale, whose `empty` guard is the
// folder read before the takeover (StartStale.cfg, Takeover "fixed"). Where the table differs from the model: the model keeps one state per run and
// this kind keeps one per folder, so the model's refused is a refusal and not a state; the model's Write is no event,
// since writing records and folders happens inside writing; and the model's theirs is the state filled.
//
// A lock that names another host, or that names no pid (an older run's empty lock, or a lock left as a folder), is
// never judged stale here, so it stays writing until a person removes it.

import type {
  Actor as GraphActor, EventSpec, Instant, KindId, NodeKind, Parsed, RegisteredKind, StepCtx,
} from "../../platform/graph/machine.ts";
import { describe } from "../../platform/graph/machine.ts";

const id = (s: string): KindId => s as KindId;

/** The lock a run makes inside the folder it claims. Only one process can make it, and it names the claimant's pid and host. */
export const LOCK = ".naive-init.lock";

export const PHASES = ["unclaimed", "writing", "done", "undone", "filled", "stale"] as const;
export type Phase = typeof PHASES[number];
export const EVENTS = ["claim", "finish", "fail", "die"] as const;
export type StartEvent = typeof EVENTS[number];

interface StartData { readonly claimant: string | null }
type StartEvents = {
  /** entries: what the folder holds besides the lock, read once the lock is taken. run: the claiming run. */
  claim: { readonly entries: readonly string[]; readonly run: string };
  finish: Record<string, never>;
  fail: Record<string, never>;
  die: Record<string, never>;
};

const asIs = <P,>(): ((_raw: unknown) => Parsed<P>) => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
const act = <P,>(spec: Omit<EventSpec<P>, "class" | "parse">): EventSpec<P> => ({ class: "act", parse: asIs<P>(), ...spec });
const claimant = { who: "party", field: "claimant" } as EventSpec<unknown>["by"];

const FILLED = "filled while this run was starting: another run made a business there first, and init never writes into an existing project";
const CLAIMED = `is claimed by ${LOCK}: another run is starting a business there. Wait for it, or remove ${LOCK} if no run is`;
const HOLDS = "already exists and is not empty: init creates new ventures only, and never writes into an existing project";
const OWNER = "only the run that holds the claim finishes it or removes what it wrote";
const stale = (pid: number): string => `was left part written by a run that is gone (pid ${pid}, which claimed it with ${LOCK}): the folder holds what that run wrote, so remove the folder and run again`;

const entriesOf = (payload: unknown): readonly string[] => {
  const e = payload && typeof payload === "object" ? (payload as { entries?: unknown }).entries : undefined;
  return Array.isArray(e) ? e.filter((x): x is string => typeof x === "string") : [];
};

export const start: NodeKind<Phase, StartData, StartEvents> = {
  id: id("start"),
  source: "events",
  states: {
    unclaimed: { stage: "absent" },
    writing: { stage: "open" },
    done: { stage: "done", absorbing: true },
    undone: { stage: "gone" },
    filled: { stage: "done", absorbing: true },
    stale: { stage: "open" },
  },
  initial: { s: "unclaimed", data: { claimant: null } },
  events: {
    claim: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "a run claims a folder that holds nothing with its lock" }),
    finish: act({ by: claimant, agent: "refuse", refuse_rule: "wrong-party", why: OWNER }),
    fail: act({ by: claimant, agent: "refuse", refuse_rule: "wrong-party", why: OWNER }),
    die: { class: "observation", by: { who: "system", id: "evidence" }, agent: "refuse", refuse_rule: "wrong-party", why: "the pid the lock names is gone on this host: its run died with no exit handler", parse: asIs() },
  },
  moves: [
    { from: ["unclaimed", "undone", "stale"], on: "claim", to: "writing", when: ["empty"] },
    { from: "writing", on: "die", to: "stale" },
    { from: "writing", on: "finish", to: "done" },
    { from: "writing", on: "fail", to: "undone" },
  ],
  guards: {
    empty: ({ payload }) => (entriesOf(payload).length ? FILLED : null),
  },
  // A claim names its run; a finish or a fail releases the claim, so the folder names no claimant after it. A dead run
  // still names the claim until a takeover names the run that took it.
  reduce: (data, event) => (event.kind === "die" ? data : { claimant: event.kind === "claim" ? event.payload.run : null }),
};

const described: RegisteredKind = describe(start);
/** The kind described, for the Lean generator and the registry. */
export const REGISTERED: readonly RegisteredKind[] = [described];

/** The state a folder shows: its lock (stale when its holder is gone), then any other entry, then nothing. */
export function observed(entries: readonly string[], holderGone = false): Phase {
  if (entries.includes(LOCK)) return holderGone ? "stale" : "writing";
  return entries.length ? "filled" : "unclaimed";
}

/**
 * Who asks: whether it is the run holding the claim, and what the folder holds besides the lock once it is taken.
 * pid: the dead claimant a stale lock names, for the refusal's sentence.
 */
export interface By { readonly owner: boolean; readonly entries: readonly string[]; readonly pid?: number }

/** No guard of this kind reads the clock. */
const NO_CLOCK = "" as Instant;
const RUN: GraphActor = { kind: "agent", id: "naive-init", session: null };
const ctxOf = (by: By): StepCtx => ({ actor: RUN, at: NO_CLOCK, depends: () => [], override: null, party: () => by.owner, admitted: false });

/** One step of the machine as the start asks it: total, and a refused move keeps the state with the sentence to print. */
export function transition(from: Phase, event: StartEvent, by: By): { to: Phase; refused: string | null } {
  const payload = event === "claim" ? { entries: by.entries, run: "this run" } : {};
  const out = described.stepRaw({ s: from, data: start.initial.data, causes: [] }, event, payload, ctxOf(by));
  if (out.moved) return { to: out.to.s as Phase, refused: null };
  if (event === "claim" && from === "writing") return { to: from, refused: CLAIMED };
  if (event === "claim" && (from === "filled" || from === "done")) return { to: from, refused: HOLDS };
  if (event === "claim" && from === "stale" && by.pid !== undefined) return { to: from, refused: stale(by.pid) };
  return { to: from, refused: out.refused?.why ?? start.events[event].why };
}
