// The workflow run as a node kind (EE-227, EE-300): the lifecycle of one run of one function workflow, on the one
// machine every node kind runs (packages/naive/src/platform/graph/machine.ts). This file is the table and the fold
// that admits a run's events; the runner is packages/naive/src/engine/workflow-run.ts and the verdict on each step is
// packages/naive/src/engine/run-proof.ts, which reads a run's state from here.
//
//   runStateOf({ outcome: "done", steps: [{ step: "a", verdict: "proven", person: false }], at })
//     // { s: "finished", data: { settled: ["a"], waiting: [], failed: null, reason: null, children: [] } }
//   runStateOf({ outcome: "done", steps: [{ step: "ask", verdict: "skipped", person: true }], at })
//     // { s: "waiting", data: { waiting: ["ask"], ... } }
//
// Six states. A run is `absent` until it starts, `running` while its steps settle, `waiting` while a person's step it
// reached has no answer, `finished` when every step settled, `failed` when a step that is not a person's did not
// settle, and `abandoned` when a person gave it up with a reason. The three end states are absorbing: a new attempt is
// a new run, never a reopened one.
//
// A parallel step group is steps as data (`group` in function-workflow.schema.json, read by
// packages/naive/src/engine/workflow-group.ts): the steps of one group run side by side, and the step after them
// starts only when every one of them has settled, which is the `group-joined` guard on `step-start`. That guard is
// the join, and the model's JoinHolds (docs/design/models/workflows-as-effect/RunPlus.tla).
//
// A step may call another workflow (`calls` in function-workflow.schema.json): the child is a run node of its own,
// and the parent waits on its end state. `child-started` and `child-ended` are the runner's, one child to a step
// (`one-child-per-step`), because the child's id is derived from the parent run and the step and never minted per
// attempt, so a step picked up again finds the child it already started. A parent that ends leaves no child running:
// a run abandoned or failed abandons its running children, and `finish` holds only when every child finished
// (`children-finished`), which is the model's NoOrphanChild and FinishedMeansChildFinished.
//
// A person may rerun a run from a step (`naive workflow rerun <run> --from <step> --by <person>`): a new run node,
// begun by `rerun` in place of `start`, which carries the steps before that one that the run it reran proved and
// runs the rest. `rerun` is a person's act, and it carries only steps that still prove in the new run's own check
// (`carries-only-proven`), which is the model's RerunCarriesOnlyProven. A carried step fires no step-start of its
// own, because this run never reached it: the rerun settled it.
//
// A step settles when run-proof gives it proven, considered or reasoned. A person's step the runner reached is
// skipped for a person, which moves the run to waiting; the later steps go on while it waits, because nothing in them
// depends on the answer until a person gives it, so `step-done` keeps a waiting run waiting. `finish` holds only from
// running, so a run with a person's step unanswered never finishes. That makes finished the same claim as a verified
// run with nothing waiting, which `naive runs verify` checks after the fact.
//
// Who fires what. The runner's events (start's admission aside) are reactions the runner fires and nobody may refuse:
// a step's verdict already happened. `start` is anyone's, under the guard that the workflow's prerequisites are met
// (EE-217). `answer` and `abandon` are a person's, and an agent is refused rather than held: a held answer would leave
// the run waiting anyway, and the answer itself is given on the step's decision record (`person-originates`).
//
// How a run becomes events. Nothing stores a run's state: the run line in .naive/workflow-runs.jsonl and run-proof's
// verdict on each step are read on every call, and `runEvents` turns them into the events they imply, in step order,
// which `runStateOf` admits one by one through `step`. The events are admitted and not replayed, because they are
// not on the timeline yet (EE-300, the timeline unit).
//
// Not built: a run waiting on a person with `--wait` records no run line until `naive workflow resume` settles it, so
// this kind reads such a run as absent rather than waiting and no logged run fires `answer` yet; and the run's events
// on the timeline.

import type {
  Actor, EventOf, EventSpec, Instant, KindId, NodeKind, NodeState, Parsed, StepCtx,
} from "../../platform/graph/machine.ts";
import { describe, step } from "../../platform/graph/machine.ts";

/** The six states of a run. */
export type RunState = "absent" | "running" | "waiting" | "finished" | "failed" | "abandoned";
export const RUN_STATES: readonly RunState[] = ["absent", "running", "waiting", "finished", "failed", "abandoned"];
/** How a child run of one step stands: running until the parent read its end. */
export type ChildEnd = "running" | "finished" | "failed" | "abandoned";
/** One child run a step started: the step, the child's derived id, and where it stands. */
export interface ChildSeen {
  readonly step: string;
  readonly child: string;
  readonly end: ChildEnd;
}
/** What a run's own events leave behind: the steps settled, the person's steps waiting, the step it failed on, why it was abandoned, and the children its steps started. */
export interface RunData {
  readonly settled: readonly string[];
  readonly waiting: readonly string[];
  readonly failed: string | null;
  readonly reason: string | null;
  readonly children: readonly ChildSeen[];
}
export type RunEvents = {
  start: { readonly prerequisites: boolean };
  "step-start": { readonly step: string; readonly after: readonly string[] };
  "step-done": { readonly step: string };
  "await-person": { readonly step: string };
  "step-fail": { readonly step: string; readonly why: string };
  "child-started": { readonly step: string; readonly child: string };
  "child-ended": { readonly step: string; readonly child: string; readonly end: ChildEnd };
  rerun: { readonly from: string; readonly step: string; readonly carried: readonly string[]; readonly proven: readonly string[] };
  answer: { readonly step: string };
  finish: { readonly steps: readonly string[] };
  abandon: { readonly reason: string };
};
export type RunEvent = keyof RunEvents;

/** The payload a caller hands in is taken as it stands: these events are built here, never read from a file. */
const asIs = <P,>(): ((raw: unknown) => Parsed<P>) => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
/** A verdict the runner reports. It already happened, so nobody may refuse it. */
const react = <P,>(why: string): EventSpec<P> =>
  ({ class: "reaction", by: { who: "system", id: "runner" }, agent: "refuse", refuse_rule: "wrong-party", why, parse: asIs<P>() });
/** An act only a person makes. */
const persons = <P,>(why: string): EventSpec<P> =>
  ({ class: "act", by: { who: "person" }, agent: "refuse", refuse_rule: "person-originates", why, parse: asIs<P>() });

const payloadOf = (raw: unknown): Record<string, unknown> => (raw !== null && typeof raw === "object" ? raw as Record<string, unknown> : {});

export const workflowRun: NodeKind<RunState, RunData, RunEvents> = {
  id: "workflow-run" as KindId,
  source: "events",
  states: {
    absent: { stage: "absent" },
    running: { stage: "open" },
    waiting: { stage: "open" },
    finished: { stage: "done", absorbing: true },
    failed: { stage: "gone", absorbing: true },
    abandoned: { stage: "gone", absorbing: true },
  },
  initial: { s: "absent", data: { settled: [], waiting: [], failed: null, reason: null, children: [] } },
  events: {
    start: { class: "act", by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "a person or the function's agent starts a run once its prerequisites are met", parse: asIs() },
    "step-start": react("the runner reached a step, and every step of the group before it had settled"),
    "step-done": react("the step's verdict is proven, considered or reasoned"),
    "await-person": react("the runner reached a person's step, which no agent runs"),
    "step-fail": react("a step that is not a person's did not settle"),
    "child-started": react("a step that calls another workflow started its child run, whose id is derived from this run and the step"),
    "child-ended": react("the child run of a step reached an end state, which the parent read"),
    rerun: persons("only a person reruns a run from a step, and the new run carries only the steps before it that still prove"),
    answer: persons("only a person answers a person's step, on its decision record"),
    finish: react("every step of the workflow settled"),
    abandon: persons("only a person abandons a run, with a reason"),
  },
  moves: [
    { from: "absent", on: "start", to: "running", when: ["prerequisites-met"] },
    { from: "absent", on: "rerun", to: "running", when: ["carries-only-proven"] },
    { from: ["running", "waiting"], on: "step-start", to: "same", when: ["group-joined"] },
    { from: ["running", "waiting"], on: "step-done", to: "same" },
    { from: ["running", "waiting"], on: "await-person", to: "waiting" },
    { from: ["running", "waiting"], on: "step-fail", to: "failed" },
    { from: ["running", "waiting"], on: "child-started", to: "same", when: ["one-child-per-step"] },
    { from: ["running", "waiting"], on: "child-ended", to: "same", when: ["child-running"] },
    { from: "waiting", on: "answer", to: "running", when: ["answers-the-last"] },
    { from: "waiting", on: "answer", to: "same", when: ["answers-one-waiting"] },
    { from: "running", on: "finish", to: "finished", when: ["every-step-settled", "children-finished"] },
    { from: ["running", "waiting"], on: "abandon", to: "abandoned", when: ["has-reason"] },
  ],
  guards: {
    "prerequisites-met": (ctx) => (payloadOf(ctx.payload)["prerequisites"] === true ? null : "the workflow's prerequisites are not met (naive blocked)"),
    "group-joined": (ctx) => {
      const after = payloadOf(ctx.payload)["after"];
      const left = (Array.isArray(after) ? after.map(String) : []).filter((s) => !ctx.state.data.settled.includes(s));
      return left.length ? `the step after a parallel group starts only when every step of the group has settled, and ${left.join(", ")} has not` : null;
    },
    // One child to a step: the child's id is derived from this run and the step, so a step picked up again finds the
    // child it already started rather than starting a second one (the model's OneChildPerStep).
    "one-child-per-step": (ctx) => {
      const named = String(payloadOf(ctx.payload)["step"]);
      const had = ctx.state.data.children.find((c) => c.step === named);
      return had ? `${named} already started the child run ${had.child}, and a step starts one child` : null;
    },
    "child-running": (ctx) => {
      const named = String(payloadOf(ctx.payload)["step"]);
      const had = ctx.state.data.children.find((c) => c.step === named);
      return had?.end === "running" ? null : had ? `the child run of ${named} already ended as ${had.end}` : `${named} started no child run`;
    },
    "children-finished": (ctx) => {
      const left = ctx.state.data.children.filter((c) => c.end !== "finished");
      return left.length ? `a child run did not finish: ${left.map((c) => `${c.step} (${c.end})`).join(", ")}` : null;
    },
    // A rerun from a step starts a new run that counts the steps before it as settled without running them again.
    // It may carry only the ones that still prove in the new run's own check, so work nobody can prove is never
    // carried forward by writing it into a run line (the model's RerunCarriesOnlyProven).
    "carries-only-proven": (ctx) => {
      const p = payloadOf(ctx.payload);
      const proven = new Set((Array.isArray(p["proven"]) ? p["proven"] : []).map(String));
      const left = (Array.isArray(p["carried"]) ? p["carried"] : []).map(String).filter((s) => !proven.has(s));
      return left.length ? `a rerun carries only the steps that still prove, and ${left.join(", ")} does not` : null;
    },
    "answers-one-waiting": (ctx) => (ctx.state.data.waiting.includes(String(payloadOf(ctx.payload)["step"])) ? null : "the answer names no step the run waits on"),
    "answers-the-last": (ctx) => {
      const named = String(payloadOf(ctx.payload)["step"]);
      return ctx.state.data.waiting.length === 1 && ctx.state.data.waiting[0] === named ? null : "the run still waits on another person's step";
    },
    "every-step-settled": (ctx) => {
      const steps = payloadOf(ctx.payload)["steps"];
      const left = (Array.isArray(steps) ? steps.map(String) : []).filter((s) => !ctx.state.data.settled.includes(s));
      return left.length ? `not settled: ${left.join(", ")}` : null;
    },
    "has-reason": (ctx) => {
      const reason = payloadOf(ctx.payload)["reason"];
      return typeof reason === "string" && reason.trim().length > 0 ? null : "abandoning a run needs a reason";
    },
  },
  reduce: (data, event): RunData => {
    // A run that ends while a child is still running abandons it with the parent, so no child is left running under
    // an ended parent (the model's NoOrphanChild).
    const orphansAbandoned = () => data.children.map((c) => (c.end === "running" ? { ...c, end: "abandoned" as const } : c));
    switch (event.kind) {
      case "rerun": return { ...data, settled: [...data.settled, ...event.payload.carried] };
      case "step-done": return { ...data, settled: [...data.settled, event.payload.step] };
      case "await-person": return { ...data, waiting: [...data.waiting, event.payload.step] };
      case "answer": return { ...data, waiting: data.waiting.filter((s) => s !== event.payload.step), settled: [...data.settled, event.payload.step] };
      case "step-fail": return { ...data, failed: event.payload.step, children: orphansAbandoned() };
      case "child-started": return { ...data, children: [...data.children, { step: event.payload.step, child: event.payload.child, end: "running" }] };
      case "child-ended": return { ...data, children: data.children.map((c) => (c.step === event.payload.step ? { ...c, end: event.payload.end } : c)) };
      case "abandon": return { ...data, reason: event.payload.reason, children: orphansAbandoned() };
      default: return data;
    }
  },
};

/** Whether a run's state is one it never leaves. Read from the table, so the three end states are named once. */
export const runEnded = (s: RunState): boolean => workflowRun.states[s].absorbing === true;

/** The workflow-run kind as the Lean generator and `kindProblems` read it. */
export const WORKFLOW_RUN = describe(workflowRun);
/** The kinds this module offers the Lean generator, described. */
export const REGISTERED = [WORKFLOW_RUN] as const;

/** One step as the fold reads it: its verdict from run-proof, and whether it is a person's step the runner skipped for a person. */
export interface StepSeen {
  readonly step: string;
  readonly verdict: string;
  readonly person: boolean;
  /** The steps of the parallel group before it, which must have settled before it starts (joinsOf in ../workflow-group.ts). */
  readonly after?: readonly string[];
  /** The child run this step called, as its result names it: the derived id and how the child ended. */
  readonly child?: { readonly run: string; readonly end: Exclude<ChildEnd, "running"> };
  /** Whether a rerun carried this step from the run it reran, rather than running it again. */
  readonly carried?: boolean;
}
/** The verdicts that settle a step (OK in run-proof.ts). */
const SETTLES = new Set(["proven", "considered", "reasoned"]);

const RUNNER: Actor = { kind: "system", id: "runner" };
const STARTER: Actor = { kind: "agent", id: "the runner's role", session: null };
const PERSON: Actor = { kind: "person", id: "a person", verified: true };
type Fired = { readonly event: EventOf<RunEvents>; readonly actor: Actor };
/** What a run line and the verdicts on its steps say the run did, which `runEvents` turns into the events it implies. */
export interface RunSeen {
  readonly outcome: "done" | "failed" | "skipped";
  readonly steps: readonly StepSeen[];
  readonly why?: string | null;
  /** For a run a person reran from a step: the run it reran and that step. Its carried steps are settled by the rerun itself. */
  readonly rerun?: { readonly from: string; readonly step: string } | null;
  /** A run still open in `.naive/durable-runs/` with no line of its own: it has not finished, so no finish is fired. */
  readonly open?: boolean;
}
/** One of a run's events, who fired it, and the state it left. */
export interface RunMoved extends Fired { readonly to: NodeState<RunState, RunData> }

/**
 * What a run line and run-proof's verdict on its steps say happened, in step order. Pure. A run line is written only
 * once its prerequisites were met, so its start is admitted with them met. A run whose outcome is failed stopped at
 * its last result; one a person skipped (`naive due record --outcome skipped`) is abandoned with that as the reason.
 */
export function runEvents(opts: RunSeen): readonly Fired[] {
  // A rerun is how this run began, in place of a start: a person's act, carrying the steps the run it reran proved.
  const out: Fired[] = opts.rerun
    ? [{
      event: {
        kind: "rerun",
        payload: {
          from: opts.rerun.from,
          step: opts.rerun.step,
          carried: opts.steps.filter((s) => s.carried).map((s) => s.step),
          proven: opts.steps.filter((s) => SETTLES.has(s.verdict)).map((s) => s.step),
        },
      },
      actor: PERSON,
    }]
    : [{ event: { kind: "start", payload: { prerequisites: true } }, actor: STARTER }];
  if (opts.outcome === "skipped") {
    out.push({ event: { kind: "abandon", payload: { reason: opts.why?.trim() || "a person skipped this occurrence" } }, actor: PERSON });
    return out;
  }
  for (const s of opts.steps) {
    // A carried step did not run in this run, so the runner reached no step of its own: the rerun settled it.
    if (s.carried) continue;
    out.push({ event: { kind: "step-start", payload: { step: s.step, after: s.after ?? [] } }, actor: RUNNER });
    // A step that called another workflow started one child, whose id this run and the step derive, and read its end.
    if (s.child) {
      out.push({ event: { kind: "child-started", payload: { step: s.step, child: s.child.run } }, actor: RUNNER });
      out.push({ event: { kind: "child-ended", payload: { step: s.step, child: s.child.run, end: s.child.end } }, actor: RUNNER });
    }
    if (SETTLES.has(s.verdict)) out.push({ event: { kind: "step-done", payload: { step: s.step } }, actor: RUNNER });
    else if (s.person) out.push({ event: { kind: "await-person", payload: { step: s.step } }, actor: RUNNER });
    else { out.push({ event: { kind: "step-fail", payload: { step: s.step, why: s.verdict } }, actor: RUNNER }); return out; }
  }
  if (opts.outcome === "failed") {
    const last = opts.steps.at(-1)?.step ?? "the first step";
    out.push({ event: { kind: "step-fail", payload: { step: last, why: "the runner stopped the run" } }, actor: RUNNER });
    return out;
  }
  // A run still open recorded no line, because a line is written only once every step has a result, so it has not
  // finished: it is waiting when a person's step waits on them, and running otherwise.
  if (opts.open) return out;
  out.push({ event: { kind: "finish", payload: { steps: opts.steps.map((s) => s.step) } }, actor: RUNNER });
  return out;
}

/** The state a run is in before anything has started it. Pure. */
export const runInitial = (): NodeState<RunState, RunData> => ({ s: workflowRun.initial.s, data: workflowRun.initial.data, causes: [] });

/**
 * Each event a run's line and verdicts imply, admitted one by one through the machine, with the state it left. Pure.
 * An event the machine refuses or holds leaves the state as it was, so its entry carries the state it did not change:
 * that is how a `finish` on a run still waiting on a person leaves the run waiting.
 */
export function runTrace(opts: RunSeen & { readonly at: Instant }): readonly RunMoved[] {
  let state = runInitial();
  const out: RunMoved[] = [];
  for (const { event, actor } of runEvents(opts)) {
    const ctx: StepCtx = { actor, at: opts.at, depends: () => [], override: null, party: () => false, admitted: false };
    state = step(workflowRun, state, event, ctx).to;
    out.push({ event, actor, to: state });
  }
  return out;
}

/** A run's own state now: the last state its trace left. Pure. */
export function runStateOf(opts: RunSeen & { readonly at: Instant }): NodeState<RunState, RunData> {
  return runTrace(opts).at(-1)?.to ?? runInitial();
}
