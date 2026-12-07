// The start of a business folder as a node kind (EE-300): the claim `naive new` (create-venture) and init-venture.ts
// take on a folder before they write a business into it, on the one machine of packages/naive/src/platform/graph/machine.ts.
//
//   transition("unclaimed", "claim", { owner: true, entries: [] })              // { to: "writing", refused: null }
//   transition("unclaimed", "claim", { owner: true, entries: ["venture.json"] }) // refused: the folder filled
//   transition("writing", "fail", { owner: false, entries: [] })                // refused: only the claimant fails it
//
// One node per business folder, keyed by the folder. Five states. Unclaimed is a folder that is absent or empty.
// Writing is a folder a run has claimed with its lock and is writing into. Done is a business the claiming run
// finished, and filled is a folder that holds files no run of this start made, someone's own or a business another
// run finished; both are absorbing, because the start never writes into a folder that holds anything. Undone is a
// folder whose run failed and removed what it wrote, which a rerun may claim again.
//
// The start has no record: the folder is still being made, so the kind has no `stored`. Its state is observed from
// the folder itself (`observed`): the lock `.naive-init.lock` in it is writing, any other entry is filled, and
// nothing is unclaimed. Done and undone are what the run that finished or failed knows; observed later, a done
// business reads as filled and an undone folder as unclaimed.
//
// The table follows docs/design/models/start/Start.tla with StartFixed.cfg (Fix and Recheck TRUE), checked by TLC.
// The model's Check is the observation before the lock. Its Claim is `claim`, whose guard `empty` is the re-check: the
// folder is read again once the lock is taken, and a folder that holds anything but the lock is refused, which is
// what StartClaimOnly.cfg shows is needed (OnlyOneWriterEver). Finish and Fail are `finish` and `fail`, the party's
// whose `claimant` field names the run, because only the run holding the claim releases it or removes what it wrote.
// RunAgain is a claim from undone. Where the table differs from the model: the model keeps one state per run and
// this kind keeps one per folder, so the model's refused is a refusal and not a state; the model's Write is no event,
// since writing records and folders happens inside writing; and the model's theirs is the state filled.
//
// Not built: a run killed by a signal runs no exit handler, so its lock stays and every later run is refused until a
// person removes it, because nothing detects a stale lock.

import type {
  Actor as GraphActor, EventSpec, Instant, KindId, NodeKind, Parsed, RegisteredKind, StepCtx,
} from "../../platform/graph/machine.ts";
import { describe } from "../../platform/graph/machine.ts";

const id = (s: string): KindId => s as KindId;

/** The lock a run makes inside the folder it claims. Only one process can make it, and it holds no bytes. */
export const LOCK = ".naive-init.lock";

export const PHASES = ["unclaimed", "writing", "done", "undone", "filled"] as const;
export type Phase = typeof PHASES[number];
export const EVENTS = ["claim", "finish", "fail"] as const;
export type StartEvent = typeof EVENTS[number];

interface StartData { readonly claimant: string | null }
type StartEvents = {
  /** entries: what the folder holds besides the lock, read once the lock is taken. run: the claiming run. */
  claim: { readonly entries: readonly string[]; readonly run: string };
  finish: Record<string, never>;
  fail: Record<string, never>;
};

const asIs = <P,>(): ((_raw: unknown) => Parsed<P>) => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
const act = <P,>(spec: Omit<EventSpec<P>, "class" | "parse">): EventSpec<P> => ({ class: "act", parse: asIs<P>(), ...spec });
const claimant = { who: "party", field: "claimant" } as EventSpec<unknown>["by"];

const FILLED = "filled while this run was starting: another run made a business there first, and init never writes into an existing project";
const CLAIMED = `is claimed by ${LOCK}: another run is starting a business there. Wait for it, or remove ${LOCK} if no run is`;
const HOLDS = "already exists and is not empty: init creates new ventures only, and never writes into an existing project";
const OWNER = "only the run that holds the claim finishes it or removes what it wrote";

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
  },
  initial: { s: "unclaimed", data: { claimant: null } },
  events: {
    claim: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "a run claims a folder that holds nothing with its lock" }),
    finish: act({ by: claimant, agent: "refuse", refuse_rule: "wrong-party", why: OWNER }),
    fail: act({ by: claimant, agent: "refuse", refuse_rule: "wrong-party", why: OWNER }),
  },
  moves: [
    { from: ["unclaimed", "undone"], on: "claim", to: "writing", when: ["empty"] },
    { from: "writing", on: "finish", to: "done" },
    { from: "writing", on: "fail", to: "undone" },
  ],
  guards: {
    empty: ({ payload }) => (entriesOf(payload).length ? FILLED : null),
  },
  // A claim names its run; a finish or a fail releases the claim, so the folder names no claimant after it.
  reduce: (_data, event) => ({ claimant: event.kind === "claim" ? event.payload.run : null }),
};

const described: RegisteredKind = describe(start);
/** The kind described, for the Lean generator and the registry. */
export const REGISTERED: readonly RegisteredKind[] = [described];

/** The state a folder shows: its lock, then any other entry, then nothing. */
export function observed(entries: readonly string[]): Phase {
  if (entries.includes(LOCK)) return "writing";
  return entries.length ? "filled" : "unclaimed";
}

/** Who asks: whether it is the run holding the claim, and what the folder holds besides the lock once it is taken. */
export interface By { readonly owner: boolean; readonly entries: readonly string[] }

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
  return { to: from, refused: out.refused?.why ?? start.events[event].why };
}
