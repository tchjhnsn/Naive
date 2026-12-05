// The digital worker as a node kind (EE-235, EE-300): the first real kind on the one machine of
// packages/naive/src/platform/graph/machine.ts. It replaces the hand-written statechart that was
// packages/naive/src/engine/agents/worker-state.ts, so a worker's states, events and rows are one table the
// interpreter reads, the Lean generator writes out and `kindProblems` holds to the rules every kind is held to.
//
//   transition("proposed", "activate", "person")   // { to: "active", refused: null }
//   transition("proposed", "activate", "agent")    // { to: "proposed", refused: "only a person activates a worker" }
//   reachOf("active", ["a/*"])                     // ["a/*"]; any other status gives []
//
// The rules are the ones that shipped, unchanged. The machine is total: every status, event and actor gives a
// status, and an event the status has no row for leaves it as it was with the reason. Ended is absorbing, so the
// table itself is what keeps an ended worker ended. Only a person moves a worker into active, by activate or by
// resume, which is the hook the staffing gate (EE-236) uses: those two refuse an agent rather than holding its
// attempt as a draft, because activating grants the worker reach (`grants-reach`). No event changes a worker's
// writes, and only an active worker has any reach, so no move ever widens what a worker may write.
//
// An expiry is a timer: the clock reaching the time the record's `expires` field names. It is the clock's event
// whoever runs the command, which is why `transition` fires a timer as the clock, and why `movePlan` in
// packages/naive/src/engine/agents/workers.ts checks that the expiry has passed before firing it.
//
// Not built here, each with the unit of the venture graph's build that owns it: `timers`, so nothing fires the
// expiry on its own yet (the eleventh unit); `stored.intents`, so a write is not yet decoded into events, and
// `stored.write` projects the status alone while `movePlan` still stamps who activated or ended a worker and when
// (the tenth); and the guard on `propose` that a deployer deploys only its own role or below, which is
// `deployPlan`'s rule until the door lands (the seventh).

import type {
  Actor as GraphActor, EventSpec, FieldPath, Instant, KindId, Move, NodeKind, NodeState, Parsed,
  Principal, RegisteredKind, StepCtx,
} from "../../platform/graph/machine.ts";
import { describe } from "../../platform/graph/machine.ts";

const id = (s: string): KindId => s as KindId;
const f = (s: string): FieldPath => s as FieldPath;

/** The four statuses a worker record holds. */
export const STATUSES = ["proposed", "active", "suspended", "ended"] as const;
export type WorkerStatus = typeof STATUSES[number];
/** A state of the machine: a status, or absent before the worker is proposed. */
export type Phase = "absent" | WorkerStatus;
export const PHASES: readonly Phase[] = ["absent", ...STATUSES];
/** The six events. */
export const EVENTS = ["propose", "activate", "suspend", "resume", "end", "expire"] as const;
export type WorkerEvent = typeof EVENTS[number];
/**
 * Who causes an event, as a worker's commands know it: a person, or an agent (a lead, a function agent, the worker
 * itself, or the clock's sweep). It is the graph's `Principal` without `system`, because no command acts as one.
 */
export type Actor = Exclude<Principal, "system">;
export const ACTORS: readonly Actor[] = ["person", "agent"];

/** What a worker's own events carry. The payloads are taken as they stand: nothing parses one yet. */
export interface WorkerData {
  readonly role: string;
  readonly sponsor: string;
  readonly writes: readonly string[];
  readonly expires: Instant | null;
  readonly deployed_by: string;
}
export type WorkerEvents = {
  propose: WorkerData;
  activate: { readonly decision: string | null };
  suspend: Record<string, never>;
  resume: Record<string, never>;
  end: { readonly how: "finished" | "revoked" };
  expire: Record<string, never>;
};

/** Nothing is parsed yet: the payload a caller hands in is taken as it stands, so a parse never refuses. */
const asIs = <P,>(): ((raw: unknown) => Parsed<P>) => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
const act = <P,>(spec: Omit<EventSpec<P>, "class" | "parse">): EventSpec<P> => ({ class: "act", parse: asIs<P>(), ...spec });

/**
 * The fields a worker's record keeps once it is proposed: what it was deployed as never changes, its writes never
 * widen, and only a person moves when it expires. The element it was deployed for (EE-302) is one of those fields.
 * `workerWriteRefusal` in packages/naive/src/engine/agents/workers.ts reads these, so the names are written once.
 * The table of states, events and rows is unchanged, and so is the Lean worker model.
 */
const FIXED = {
  frozen: ["id", "role", "mode", "level", "sponsor", "started_at", "deployed_by", "task", "skills", "plan", "team", "element"].map(f),
  never_widens: [f("writes")],
  person_only: { fields: [f("expires")], agent: "refuse" as const, refuse_rule: "grants-reach" as const },
};

export const worker: NodeKind<Phase, WorkerData, WorkerEvents> = {
  id: id("worker"),
  source: "events",
  states: {
    absent: { stage: "absent" },
    proposed: { stage: "proposed" },
    active: { stage: "open" },
    suspended: { stage: "open" },
    ended: { stage: "gone", absorbing: true },
  },
  initial: { s: "absent", data: { role: "", sponsor: "", writes: [], expires: null, deployed_by: "" } },
  events: {
    propose: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "a function agent deploys only itself, a lead or a person any agent role" }),
    activate: act({ by: { who: "person" }, agent: "refuse", refuse_rule: "grants-reach", why: "only a person activates a worker" }),
    suspend: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "its deployer, the worker itself or a person suspends it" }),
    resume: act({ by: { who: "person" }, agent: "refuse", refuse_rule: "grants-reach", why: "only a person resumes a worker" }),
    end: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "its deployer, the worker itself or a person ends it" }),
    expire: { class: "timer", by: { who: "system", id: "clock" }, agent: "refuse", refuse_rule: "wrong-party", why: "a worker expires when business time passes its expires field", parse: asIs() },
  },
  moves: [
    { from: "absent", on: "propose", to: "proposed" },
    { from: "proposed", on: "activate", to: "active" },
    { from: "active", on: "suspend", to: "suspended" },
    { from: "suspended", on: "resume", to: "active" },
    { from: ["proposed", "active", "suspended"], on: "end", to: "ended" },
    { from: ["proposed", "active", "suspended"], on: "expire", to: "ended" },
  ],
  reduce: (data, event): WorkerData => (event.kind === "propose" ? { ...data, ...event.payload } : data),
  fields: { proposed: FIXED, active: FIXED, suspended: FIXED },
  stored: {
    record: "worker",
    read: (record: unknown): { s: Phase; data: WorkerData } | null => {
      if (record === null || typeof record !== "object") return null;
      const r = record as Record<string, unknown>;
      const s = r["status"];
      if (typeof s !== "string" || !STATUSES.includes(s as WorkerStatus)) return null;
      const text = (k: string): string => (typeof r[k] === "string" ? r[k] : "");
      const writes = Array.isArray(r["writes"]) ? r["writes"].filter((w): w is string => typeof w === "string") : [];
      return {
        s: s as Phase,
        data: { role: text("role"), sponsor: text("sponsor"), writes, expires: (typeof r["expires"] === "string" ? r["expires"] : null) as Instant | null, deployed_by: text("deployed_by") },
      };
    },
    // The status is the one field the machine decides today. Who activated or ended a worker, and when, are the
    // command's stamps until the tenth unit moves them here and has the router write them.
    write: (state: NodeState<Phase, WorkerData>): Readonly<Record<string, unknown>> => ({ status: state.s }),
  },
};

/** The kind described: its table, its sha and its raw step. The Lean generator and `transition` share this one. */
const described: RegisteredKind = describe(worker);
/** The kinds this module offers the Lean generator, described. */
export const REGISTERED: readonly RegisteredKind[] = [described];

/** No guard of this kind reads the clock, so one step of it answers the same at every instant. */
const NO_CLOCK = "" as Instant;
const asActor = (by: Actor): GraphActor =>
  (by === "person" ? { kind: "person", id: "a person", verified: true } : { kind: "agent", id: "an agent", session: null });
/** A timer is the clock's event whoever ran the command, so `expire` is fired as the clock. */
const ctxOf = (event: WorkerEvent, by: Actor): StepCtx => ({
  actor: worker.events[event].class === "timer" ? { kind: "system", id: "clock" } : asActor(by),
  at: NO_CLOCK, depends: () => [], override: null, party: () => false, admitted: false,
});

/**
 * One step of the machine, as a worker's commands ask it: total, and a move the table lacks, or one only a person
 * may make, leaves the status as it was with the reason. This is `step` of the one machine over the table above.
 */
export function transition(from: Phase, event: WorkerEvent, by: Actor): { to: Phase; refused: string | null } {
  const out = described.stepRaw({ s: from, data: worker.initial.data, causes: [] }, event, {}, ctxOf(event, by));
  if (out.moved) return { to: out.to.s as Phase, refused: null };
  // Ended is absorbing, so every event of an ended worker reaches the machine's no-row rule; the worker says what
  // to do instead. Held is unreachable here, because activate and resume refuse, and the rest are anyone's.
  if (from === "ended") return { to: from, refused: "an ended worker stays ended: deploy a new one" };
  return { to: from, refused: out.refused?.why ?? worker.events[event].why };
}

// `Array.isArray` does not narrow a readonly array out of the union, so the one state is named as one.
const froms = (m: Move<Phase, WorkerEvents>): readonly Phase[] => (Array.isArray(m.from) ? m.from : [m.from as Phase]);

/** The event that moves a worker from one status to another, or null when no row does. */
export function eventBetween(from: Phase, to: Phase): WorkerEvent | null {
  const hit = worker.moves.find((m) => froms(m).includes(from) && (m.to === "same" ? from : m.to) === to);
  return hit ? hit.on : null;
}

/** What a worker may write in a status: its writes while active, and nothing otherwise. */
export const reachOf = (phase: Phase, writes: readonly string[]): string[] => (phase === "active" ? [...writes] : []);

/** The field rules a worker's record is held to in a status, or none. `FIXED` is the same object in all three. */
export const fieldRules = (phase: Phase): NonNullable<NodeKind<Phase, WorkerData, WorkerEvents>["fields"]>[Phase] => worker.fields?.[phase];
