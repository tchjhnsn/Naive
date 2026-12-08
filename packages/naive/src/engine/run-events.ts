// The run event stream (EE-227, EE-300, docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, build item 8):
// every event of one workflow run, in the order the venture's one timeline holds them, streamed to watchers. It is
// read-only. Nothing here writes a record, a journal line or a file.
//
// A run's events come from the two journals that hold them:
//
//   provenance.jsonl              every line a step wrote under the session `run:<run>/<step>` (sessionOf in
//                                 run-proof.ts). Each one is a `wrote` event: the step put work down. These are what
//                                 the timeline holds while the run is still going.
//   .naive/workflow-runs.jsonl    the run's own line, written once the run ends. Its outcome and run-proof's verdict
//                                 on each step are folded through the workflow-run kind (engine/kinds/workflow-run.ts)
//                                 into that kind's own events: start, step-done, await-person, step-fail, finish and
//                                 abandon, each with the state it left.
//
// So a watcher sees each step's evidence land as it lands, and then, at the run line, the kind's events in one burst
// with the run's state. That is what the journals say today: the runner records a run only when it ends
// (engine/workflow-run.ts), so nothing records a run's start, and a run's `start` event carries the run line's time.
// A run that waits on a person with `--wait` records no line until `naive workflow resume` settles it, so until then
// its stream is its `wrote` events alone and the run reads as absent, as the kind reads it.
//
//   readRunEvents(dir, run, after?)       one page: the events past `after`, the run's state, and whether it ended
//   runEventStream(dir, run, options)     the same page as an Effect Stream, following until the run is recorded
//
// Cursors are 1-based positions in this run's own list, and they only grow: the `wrote` events are in journal order
// and the kind's events come after them, so a watcher resumes with `after` and misses nothing. Each poll while
// following reads both journals again, and the run's verdict is computed once, when the run line lands.
//
// Not built: a judge answer line (.naive/judge-answers.jsonl) carries no run, so a judge's answer is an event of the
// run only through the step result that cites it, which arrives with the run line; a heartbeat while nothing
// happens; and events of a child run, which are the child's own stream.

import { Effect, Option, Stream } from "effect";
import type { NaiveError } from "../core/effect/errors.ts";
import { entriesEffect, type Entry } from "../core/provenance.ts";
import { readRuns, workflowsOf, type WorkflowRun } from "./due.ts";
import { runEnded, runTrace, type RunState } from "./kinds/workflow-run.ts";
import { proofFacts, runSeen, verifyRun, type RunCheck } from "./run-proof.ts";

/** The journal one event was read from. */
export type RunJournal = "provenance" | "runs";

/** One event of one run, as a watcher receives it. */
export interface RunEvent {
  /** Its 1-based place in this run's own list. A watcher resumes with the last one it saw. */
  readonly cursor: number;
  /** Its place on the venture's one timeline, or null on a line written before the counter. */
  readonly seq: number | null;
  readonly at: string;
  readonly journal: RunJournal;
  /** `wrote` for a line a step put down, else one of the workflow-run kind's own events. */
  readonly event: string;
  readonly step: string | null;
  /** The run's state on the machine after this event, or null for a `wrote`, which moves nothing. */
  readonly state: RunState | null;
  /** Who fired it: the role or person a provenance line names, or the actor the kind's event carries. */
  readonly by: string | null;
  /** For `wrote`: the route written, the provenance activity, and the line's hash. */
  readonly route: string | null;
  readonly activity: string | null;
  readonly line: string | null;
  /** Why a step failed, or why a person abandoned the run. */
  readonly why: string | null;
}

/** One run's line and the verdict on it, or null while the run log holds no line for it. */
export interface Recorded { readonly line: WorkflowRun; readonly check: RunCheck }

/** What one read of a run's events gives back. */
export interface RunEventPage {
  readonly run: string;
  /** `<function>/<workflow>`, once the run line names it. */
  readonly workflow: string | null;
  readonly state: RunState;
  /** True once the run reached a state it never leaves, so no more events are coming. */
  readonly done: boolean;
  /** The last cursor in this run's whole list, which is 0 before anything has happened. */
  readonly cursor: number;
  /** The events past the `after` the caller gave, in timeline order. */
  readonly events: readonly RunEvent[];
}

/** The step a session names, or null when that session is not this run's. Pure. */
export const stepOfSession = (run: string, session: string | undefined): string | null => {
  const prefix = `run:${run}/`;
  return typeof session === "string" && session.startsWith(prefix) && session.length > prefix.length ? session.slice(prefix.length) : null;
};

const seqOf = (line: unknown): number | null => {
  const seq = (line as { seq?: unknown }).seq;
  return typeof seq === "number" && Number.isInteger(seq) ? seq : null;
};
const payloadOf = (raw: unknown): Record<string, unknown> => (raw !== null && typeof raw === "object" ? raw as Record<string, unknown> : {});
const text = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

/**
 * Every event of one run, in timeline order, from what the journals hold. Pure: the provenance lines and the run's
 * checked line are the whole input, and the cursors are their positions in this list.
 */
export function runEventsOf(run: string, lines: readonly Entry[], recorded: Recorded | null): readonly RunEvent[] {
  const out: RunEvent[] = [];
  const push = (e: Omit<RunEvent, "cursor">): void => { out.push({ ...e, cursor: out.length + 1 }); };
  for (const l of lines) {
    const step = stepOfSession(run, l.agent?.session);
    if (step === null) continue;
    push({
      seq: seqOf(l), at: l.at, journal: "provenance", event: "wrote", step, state: null,
      by: text(l.agent?.id) ?? text(l.agent?.kind), route: text(l.route), activity: l.activity, line: text(l.hash), why: null,
    });
  }
  if (!recorded) return out;
  const { line, check } = recorded;
  const seq = seqOf(line);
  for (const moved of runTrace(runSeen(line, check.steps))) {
    const p = payloadOf(moved.event.payload);
    push({
      seq, at: line.at, journal: "runs", event: moved.event.kind, step: text(p.step), state: moved.to.s,
      by: moved.actor.id, route: null, activity: null, line: text((line as { hash?: unknown }).hash),
      why: text(p.why) ?? text(p.reason),
    });
  }
  return out;
}

/** The page the events make, given the run's own state. Pure. */
export function pageOf(run: string, events: readonly RunEvent[], recorded: Recorded | null, after = 0): RunEventPage {
  const state = recorded?.check.state.s ?? "absent";
  return {
    run,
    workflow: recorded?.line.workflow ?? null,
    state,
    done: runEnded(state),
    cursor: events.length,
    events: events.filter((e) => e.cursor > after),
  };
}

/**
 * One run's line and its verdict, or null while the run log holds no line for it. A run picked up again records
 * another line under the same id (`naive workflow resume`), and the last one is the run as it stands, which is the
 * line `verifyRunById` reads too.
 */
const recordedRun = Effect.fnUntraced(function* (dir: string, run: string): Effect.fn.Return<Recorded | null, NaiveError, "naive/VentureFs"> {
  const line = (yield* readRuns(dir)).filter((r) => r.run === run).at(-1);
  if (!line) return null;
  const flows = new Map((yield* workflowsOf(dir)).map((w) => [`${w.function}/${w.id}`, w]));
  return { line, check: verifyRun(line, flows.get(line.workflow), yield* proofFacts(dir)) };
});

/**
 * One page of a run's events: the ones past `after`, the run's state, and whether it ended. It reads the two
 * journals and, once the run line is there, verifies the run once to get each step's verdict.
 */
export const readRunEvents = Effect.fnUntraced(function* (dir: string, run: string, after = 0): Effect.fn.Return<RunEventPage, NaiveError, "naive/VentureFs"> {
  const recorded = yield* recordedRun(dir, run);
  return pageOf(run, runEventsOf(run, yield* entriesEffect(dir), recorded), recorded, after);
});

/** How a watcher follows a run. */
export interface RunEventOptions {
  /** Send only the events past this cursor. */
  readonly after?: number;
  /** Keep reading until the run is recorded. Off by default, which reads the journals once. */
  readonly follow?: boolean;
  /** Milliseconds between reads while following. */
  readonly every?: number;
  /**
   * About how long to follow, in milliseconds, after which the stream ends with the run still open. It is read as a
   * number of reads `every` apart, so a slow read makes the wait longer; nothing here reads a clock.
   */
  readonly for?: number;
}

/** How long a follower waits between reads, and at most, when it says nothing. */
export const EVERY = 250;
export const FOR = 300_000;

/**
 * One run's events as they land, in timeline order. Read-only: it writes nothing, and a read that finds no new
 * event emits nothing. Following ends when the run reaches a state it never leaves, or when `for` has passed.
 */
export const runEventStream = (dir: string, run: string, options: RunEventOptions = {}): Stream.Stream<RunEvent, NaiveError, "naive/VentureFs"> => {
  const every = Math.max(Math.trunc(options.every ?? EVERY), 1);
  const reads = options.follow === true ? Math.max(Math.ceil(Math.max(options.for ?? FOR, 0) / every), 1) : 1;
  return Stream.paginate({ after: Math.max(Math.trunc(options.after ?? 0), 0), left: reads, first: true }, (s) =>
    Effect.gen(function* () {
      if (!s.first) yield* Effect.sleep(every);
      const page = yield* readRunEvents(dir, run, s.after);
      const next = page.done || s.left <= 1
        ? Option.none<typeof s>()
        : Option.some({ after: page.cursor, left: s.left - 1, first: false });
      return [page.events, next] as const;
    }));
};
