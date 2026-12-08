#!/usr/bin/env node
// The loop (EE-183): starts the function workflows that are due (packages/naive/src/engine/due.ts), as far as the
// venture's loop mode allows. A mode says how far the loop goes on its own:
//
//   manual  the loop starts nothing. A person starts a due workflow. This is the default.
//   ask     the loop files one open decision per due occurrence, "start it now?", and starts it once a person
//           answers start. An answer of skip records the occurrence as skipped.
//   auto    the loop starts it as its function agent.
//
// The mode is set in naive.config.json under `loops`: for the venture (`mode`), per function (`functions`) and per
// workflow (`workflows`). An open campaign or sprint (operations/time-boxes/<id>.json, EE-186) that covers a workflow
// and names a `loop_mode`, with the person who set it, sets the mode while it is open. The most specific one wins:
// workflow, then time box, then function, then venture, then manual. A workflow the venture's phase does not list as
// active is left alone unless a mode is set for that workflow by name or by a time box that covers it.
//
// No mode goes past the gate. Starting a workflow runs it through the observed runner (naive workflow run,
// packages/naive/src/engine/workflow-run.ts, EE-256) as its function agent: each step goes to its engine, a judge step
// through the judge seam, a generate step through NAIVE_AGENT_CMD, a person's step left for a person, and the runner
// records the run with its proof. Every write the agent makes still meets the gate as that role, a write the gate holds
// still waits as a draft for a person, and a one-way door is still a person's. There is no mode that skips this.
//
// A workflow whose last run failed is not started again on the loop's own word, in any mode but manual: the loop
// asks first. A workflow whose prerequisites are not met (EE-217) is blocked: no mode starts it, and only a person
// opens the lock. A tick holds a lock file, so two loops do not start the same workflow, and the runner holds one claim
// per workflow and subject, so a tick never starts a run a person is already running: that start exits 5 and records
// nothing (started-elsewhere).
//
// A start the harness refused (exit 3) ran nothing, so the tick asks again, on an exponential schedule from
// `loops.retry` in naive.config.json over Naive's priors in packages/naive/src/engine/loop.json: `attempts` asks in
// all, the first wait `first`, each wait multiplied by `factor` and never longer than `cap`. A run that ran and
// failed is a different thing and is never asked again inside the tick: its occurrence moves to failed and the next
// tick asks a person first.
//
// The watch survives a restart. Each start is written to the journal `.naive/loop-watch.json`
// (packages/naive/src/engine/loop-journal.ts) before the harness is asked and dropped once its outcome is known, and
// every tick settles what a stopped tick left there before it plans anything: a start whose run was recorded is
// dropped, and one with no run is recorded failed, so nothing is started twice and nothing is lost. The journal also
// keeps the position, so a watch that starts again waits out what is left of its interval instead of ticking at once.
//
//   node packages/naive/src/engine/loop.ts <venture dir> [plan] [--at <iso>] [--json]   what a tick would do, ending with
//                                                                                       how much skipped work waits; writes nothing
//   node packages/naive/src/engine/loop.ts <venture dir> tick [--max <n>] [--at <iso>] [--json]
//   node packages/naive/src/engine/loop.ts <venture dir> watch [--every <duration>] [--max <n>]
//   node packages/naive/src/engine/loop.ts <venture dir> mode [<manual|ask|auto> [--function <id> | --workflow <function>/<workflow>] --by <person>]
//   naive loop [plan|tick|watch|mode ...]
//
// plan() and modeFor() are pure. Whether to ask, start, skip or wait is the loop occurrence kind's table
// (packages/naive/src/engine/kinds/loop-occurrence.ts, EE-300), which plan() and tick() ask, with each occurrence's
// state read from its question and its run log lines, so it holds across ticks. The loop's own reads and writes (the
// config, the run log, the decisions it reads, the lock) are Effects through VentureFs (EE-125). Three calls still are
// not: filing a question goes through decisions.ts's sync `propose` and `decisionFile`, which write and read outside
// VentureFs, and starting a workflow is `startAgent`'s spawnSync, which blocks the fiber while the run lasts.

import { Duration, Effect, Option, Schedule } from "effect";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { VentureFs, readJson } from "../core/effect/fs.ts";
import { CannotRun, Refused } from "../core/effect/errors.ts";
import type { IoError, NaiveError, ParseError } from "../core/effect/errors.ts";
import { NaiveConfig, configOf } from "../core/effect/config.ts";
import type { NaiveConfig as NaiveConfigRecord } from "../records/types/records.d.ts";
import { runMain } from "../core/effect/run.ts";
import { actingAgent, agentFromEnv, recordEffect, withLockFileEffect } from "../core/provenance.ts";
import { envCommand } from "../core/runtime.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { decisionFile, propose } from "./decisions.ts";
import { dueFor, readRuns, recordRun, workflowsOf } from "./due.ts";
import type { CoveringBox, DueEntry } from "./due.ts";
import { EMPTY, beginStart, dueIn, endStart, noteTick, readJournal, recoverStarts } from "./loop-journal.ts";
import type { Recovered } from "./loop-journal.ts";
import { CONFIG, writeConfigEffect } from "./naive-config.ts";
import { functionsOfEffect } from "./research-programs.ts";
import { skippedFor } from "./skipped.ts";
import { now as clockNow, nowMs } from "../platform/clock.ts";
import { nextEvent, occurrenceState, transition } from "./kinds/loop-occurrence.ts";
import type { OccurrenceRun } from "./kinds/loop-occurrence.ts";
import type { OccurrenceEvent, OccurrencePayload, OccurrenceState } from "./kinds/loop-occurrence.ts";

export const MODES = ["manual", "ask", "auto"] as const;
export type LoopMode = typeof MODES[number];
/** How often a start the harness refused is asked again, and how long the tick waits between asks. */
export type RetryConfig = { attempts: number; first: string; cap: string; factor: number };
/** `loops` in naive.config.json. */
export type LoopConfig = { mode?: LoopMode; functions?: Record<string, LoopMode>; workflows?: Record<string, LoopMode>; retry?: Partial<RetryConfig>; set_by?: { person: string; at: string } };
export type ModeFrom = "workflow" | "time-box" | "function" | "venture" | "default";
/** What a person said to the loop's question about one occurrence: the decision's status and answer. */
export type Asked = { status: string; answer: string | null };
export type LoopAction = "start" | "ask" | "wait" | "skip" | "leave" | "blocked";
export interface LoopStep {
  /** `<function>/<workflow>`. */
  readonly workflow: string,
  readonly role: string,
  readonly mode: LoopMode,
  /** Where the mode comes from. */
  readonly from: ModeFrom,
  readonly action: LoopAction,
  /** One sentence a person can read. */
  readonly why: string,
  /** The decision that asks about this occurrence, when the loop asks or has asked. */
  readonly decision: string | null,
  /** Why the workflow is due, from naive due. */
  readonly due: string,
}
/** A step and what the tick did with it. `attempts` is how many times a start was asked of the harness. */
export interface LoopResult extends LoopStep { readonly did: "started-done" | "started-failed" | "started-waiting" | "started-elsewhere" | "asked" | "skipped" | "nothing"; readonly attempts?: number }
/** Starts one due workflow and returns its exit code. */
/**
 * Starts one due workflow and returns its exit code. A starter whose `records` is true records the run itself (the
 * observed runner does), so the loop records only a start that did not run (exit 3); any other starter's run is
 * recorded by the loop, done on exit 0 and failed otherwise.
 */
export type Starter = ((dir: string, step: LoopStep) => number) & { records?: boolean };

export const LOCK = ".naive/loop.lock";
/** The runner's exit code when another process is running the workflow for that subject (workflow-run.ts). */
export const ELSEWHERE = 5;
export const ASKER = "loop";
/** Naive's priors for the loop: unvalidated, and overridden under `loops.retry` in naive.config.json. */
export const DEFAULTS = "packages/naive/src/engine/loop.json";
/** The exit code of a start the harness refused: nothing ran, so the tick asks again. */
export const DID_NOT_START = 3;
export const isMode = (m: unknown): m is LoopMode => typeof m === "string" && (MODES as readonly string[]).includes(m);

/** The mode for one workflow: workflow, then the open time box that covers it, then function, then venture, then manual. A time box's mode counts only with the person who set it. */
export function modeFor(cfg: LoopConfig | undefined, workflow: string, box: CoveringBox | null = null): { mode: LoopMode; from: ModeFrom } {
  const fn = workflow.split("/")[0];
  const w = cfg?.workflows?.[workflow], f = cfg?.functions?.[fn];
  if (isMode(w)) return { mode: w, from: "workflow" };
  if (box && isMode(box.loop_mode) && box.set_by) return { mode: box.loop_mode, from: "time-box" };
  if (isMode(f)) return { mode: f, from: "function" };
  if (isMode(cfg?.mode)) return { mode: cfg.mode, from: "venture" };
  return { mode: "manual", from: "default" };
}

/**
 * The decision id that asks about one occurrence of a due workflow. A new run, finished or failed, makes a new
 * occurrence, so the id keeps the run's whole time, to the millisecond: an id cut to the minute named a run that
 * failed again within the minute after a person answered start by the same id, and the loop started it again on
 * that old answer (the TLA+ model in docs/design/models/loop/).
 */
export function askId(e: Pick<DueEntry, "workflow" | "last_done" | "last_failed">): string {
  const at = e.last_failed ?? e.last_done;
  return `run-${e.workflow.replace("/", "-")}-${at ? new Date(at).toISOString().replace(/[^0-9t]/gi, "").toLowerCase() : "first"}`;
}

/**
 * What a tick would do with each due workflow, in the order given. `canStart` is whether a harness is named to start an
 * agent with. Whether to ask, start, skip or wait is the loop occurrence kind's table
 * (packages/naive/src/engine/kinds/loop-occurrence.ts): the occurrence's state is read from its question, and the
 * first move the table allows is the action.
 */
export function plan(entries: readonly DueEntry[], cfg: LoopConfig | undefined, asked: ReadonlyMap<string, Asked>, canStart: boolean, runs: readonly LoopRun[] = [], now: string = ""): LoopStep[] {
  return entries.filter((e) => e.status === "due" || e.status === "blocked").map((e): LoopStep => {
    const { mode, from } = modeFor(cfg, e.workflow, e.time_box);
    const base = { workflow: e.workflow, role: e.role, mode, from, due: e.why };
    // Prerequisites (EE-217): a blocked workflow is never started, in any mode. Nothing here opens a lock.
    if (e.status === "blocked") return { ...base, action: "blocked", decision: null, why: `Its prerequisites are not met, so nothing was started: ${e.missing.map((m) => m.why).join("; ")}. Run naive blocked.` };
    const where = from === "default" ? "no mode is set" : from === "time-box" && e.time_box ? `set by ${e.time_box.set_by ?? "a person"} for the ${e.time_box.kind} ${e.time_box.id}` : `set for the ${from}`;
    if (!e.in_phase && from !== "workflow" && from !== "time-box") return { ...base, action: "leave", decision: null, why: "The venture's phase does not list it as active, and no mode is set for this workflow by name or by an open time box." };
    const decision = askId(e);
    const said = asked.get(decision);
    const state = occurrenceState(said, occurrenceRuns(runs, e));
    const next = nextEvent(state, payloadOf(mode, e, said, now));
    const reason = e.last_failed ? `Its last run failed on ${e.last_failed.slice(0, 10)}, so the loop asks before it starts it again.` : `Its mode is ask (${where}).`;
    const start = (decision: string | null, why: string): LoopStep => canStart
      ? { ...base, action: "start", decision, why }
      : { ...base, action: "blocked", decision, why: `${why} NAIVE_AGENT_CMD names no agent harness, so nothing was started.` };
    if (next?.event === "start") return said?.status === "decided" && said.answer === "start" ? start(decision, `A person answered start on ${decision}.`) : start(null, `Its mode is auto (${where}).`);
    if (next?.event === "skip") return { ...base, action: "skip", decision, why: `A person answered skip on ${decision}.` };
    if (next?.event === "ask") return { ...base, action: "ask", decision, why: reason };
    if (state === "started" || state === "failed" || state === "skipped") return { ...base, action: "leave", decision, why: `The run log says this occurrence (${decision}) is already ${state}, so its answer does not act again.` };
    if (said?.status === "decided" && said.answer === "skip") return { ...base, action: "wait", decision, why: `A person answered skip on ${decision}, and a skip lands only after the last run${e.last_failed ?? e.last_done ? ` (${e.last_failed ?? e.last_done})` : ""}.` };
    if (mode === "manual" || !said) return { ...base, action: "leave", decision: null, why: `Its mode is manual (${where}): a person starts it.` };
    if (said.status !== "decided") return { ...base, action: "wait", decision, why: `${reason} The decision ${decision} is ${said.status}.` };
    return { ...base, action: "wait", decision, why: `The decision ${decision} is answered "${said.answer ?? ""}", which is neither start nor skip.` };
  });
}

/** What the occurrence kind reads: the mode, whether the last run failed, a person's answer once the question is decided, the tick's time and the last run's. */
const payloadOf = (mode: LoopMode, e: Pick<DueEntry, "last_failed" | "last_done">, said: Asked | undefined, at: string): OccurrencePayload =>
  ({ mode, failed: e.last_failed !== null, answer: said?.status === "decided" ? said.answer : null, at, lastRun: e.last_failed ?? e.last_done });

/** A run log line as the loop reads it for an occurrence. */
export type LoopRun = OccurrenceRun & { readonly workflow: string; readonly by: string };

/**
 * The run log lines of one occurrence: a line that names its askId (a skip is recorded `by: decision <askId>`), or any
 * line of the workflow written after the run the askId keeps (every line, for an occurrence before any run). Read with
 * no regard to the tick's time, so a run recorded after an earlier --at still settles the occurrence it started.
 */
export function occurrenceRuns(runs: readonly LoopRun[], e: Pick<DueEntry, "workflow" | "last_done" | "last_failed">): LoopRun[] {
  const id = askId(e), base = e.last_failed ?? e.last_done;
  return runs.filter((r) => r.workflow === e.workflow && (r.by === `decision ${id}` || base === null || Date.parse(r.at) > Date.parse(base)));
}

/** `loops` from the venture's naive.config.json. */
export const loopConfig = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<LoopConfig | undefined, IoError | ParseError, "naive/NaiveConfig"> {
  return ((yield* configOf(dir)) as { loops?: LoopConfig }).loops;
});

/** Naive's shipped priors for the loop, from `packages/naive/src/engine/loop.json`. */
export const shippedRetry = Effect.fnUntraced(function* (): Effect.fn.Return<RetryConfig, NaiveError, "naive/VentureFs"> {
  const d = (yield* readJson(fileURLToPath(new URL("./loop.json", import.meta.url)))) as { retry?: Partial<RetryConfig> };
  return { attempts: 3, first: "5 seconds", cap: "1 minute", factor: 2, ...(d.retry ?? {}) };
});

/** The venture's retry lines: `loops.retry` in naive.config.json over Naive's priors. */
export const retryFor = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<RetryConfig, NaiveError, "naive/VentureFs" | "naive/NaiveConfig"> {
  const base = yield* shippedRetry();
  const own = (yield* loopConfig(dir))?.retry ?? {};
  return {
    attempts: Number.isInteger(own.attempts) && (own.attempts as number) >= 1 ? own.attempts as number : base.attempts,
    first: typeof own.first === "string" && own.first.trim() ? own.first.trim() : base.first,
    cap: typeof own.cap === "string" && own.cap.trim() ? own.cap.trim() : base.cap,
    factor: typeof own.factor === "number" && own.factor >= 1 ? own.factor : base.factor,
  };
});

const duration = (s: string): Duration.Duration | null => Option.getOrNull(Duration.fromInput(s as Duration.Input));

/**
 * The schedule a refused start is asked again on: exponential from `first`, multiplied by `factor`, never waiting
 * longer than `cap`, and at most `attempts - 1` times, because `attempts` counts the first ask. Pure.
 */
export function retrySchedule(cfg: RetryConfig): Schedule.Schedule<Duration.Duration> {
  const first = duration(cfg.first) ?? Duration.seconds(5), cap = duration(cfg.cap) ?? Duration.minutes(1);
  return Schedule.exponential(first, cfg.factor).pipe(
    Schedule.modifyDelay(({ duration: d }) => Effect.succeed(Duration.min(d, cap))),
    Schedule.upTo({ times: Math.max(0, cfg.attempts - 1) }),
  );
}

/** Problems in `loops.retry`: a bound below one, a wait that is not a duration, and a cap shorter than the first wait. */
export function retryProblems(retry: Partial<RetryConfig> | undefined): string[] {
  if (!retry) return [];
  const out: string[] = [];
  if (retry.attempts !== undefined && !(Number.isInteger(retry.attempts) && retry.attempts >= 1)) out.push(`loops: retry.attempts is ${JSON.stringify(retry.attempts)}, and a whole number of 1 or more is how many times a refused start is asked, the first ask included`);
  if (retry.factor !== undefined && !(typeof retry.factor === "number" && retry.factor >= 1)) out.push(`loops: retry.factor is ${JSON.stringify(retry.factor)}, and a number of 1 or more is what each wait is multiplied by`);
  const waits: [string, string | undefined][] = [["first", retry.first], ["cap", retry.cap]];
  for (const [k, v] of waits) if (v !== undefined && (typeof v !== "string" || duration(v) === null)) out.push(`loops: retry.${k} is ${JSON.stringify(v)}, not a duration such as "5 seconds"`);
  const first = typeof retry.first === "string" ? duration(retry.first) : null, cap = typeof retry.cap === "string" ? duration(retry.cap) : null;
  if (first && cap && Duration.toMillis(cap) < Duration.toMillis(first)) out.push(`loops: retry.cap (${retry.cap}) is shorter than retry.first (${retry.first}), and the cap is the longest wait between two asks`);
  return out;
}

/** What a person has said to each question the loop could ask about these entries, each read through VentureFs. */
const askedFor = Effect.fnUntraced(function* (dir: string, entries: readonly DueEntry[]): Effect.fn.Return<Map<string, Asked>, NaiveError, "naive/VentureFs"> {
  const out = new Map<string, Asked>();
  for (const e of entries.filter((x) => x.status === "due")) {
    const id = askId(e);
    // Still sync: decisions.ts's decisionFile reads the decisions folder outside VentureFs, and has no Effect form.
    const file = yield* Effect.try({ try: () => decisionFile(dir, id), catch: (cause) => new CannotRun({ message: `cannot find the loop's decision ${id} in ${dir}`, cause }) });
    if (!file) continue;
    const d = (yield* readJson(ventureFile(dir, file))) as { status?: string; answer?: string | null };
    out.set(id, { status: d.status ?? "open", answer: d.answer ?? null });
  }
  return out;
});

/** What a tick would do at `now`. Writes nothing. */
export const planFor = Effect.fnUntraced(function* (dir: string, now: string, canStart: boolean = envCommand("NAIVE_AGENT_CMD") !== undefined): Effect.fn.Return<LoopStep[], NaiveError, "naive/VentureFs" | "naive/NaiveConfig"> {
  const entries = yield* dueFor(dir, now);
  return plan(entries, yield* loopConfig(dir), yield* askedFor(dir, entries), canStart, yield* readRuns(dir), now);
});

/**
 * Starts the workflow as its function agent through the observed runner (EE-256), in its own process, which records the
 * run with its proof. Exit 0 when the run verifies, 1 when it failed or does not verify, 3 when it did not start, and
 * 5 when another process is already running this workflow (a person's naive workflow run, say): the runner holds one
 * claim per workflow and subject and refuses the second at once, so the loop records no run for it and reports it as
 * started-elsewhere, and the run that holds the claim records its own.
 * It passes no --wait, so a person's step is skipped for a person and this starter never reports a waiting run; a
 * starter of a caller's own that passes it is reported as started-waiting, and no run is recorded for it.
 * Still sync: spawnSync blocks the fiber for as long as the run lasts. Naive has no Effect path for starting a
 * process, and the Starter type is a plain callable the tests hand in.
 */
export const startAgent: Starter = Object.assign((dir: string, step: LoopStep) => {
  const p = spawnSync(process.execPath, [fileURLToPath(new URL("./workflow-run.ts", import.meta.url)), dir, step.workflow, "--as", step.role], { stdio: ["ignore", "inherit", "inherit"] });
  return p.error ? 3 : p.status ?? 3;
}, { records: true });

/**
 * One move of an occurrence on the loop occurrence kind. It fails when the table refuses, before anything is written
 * for that move: the plan and the table read the same rows, so a refusal here is a defect, not a choice.
 */
const occurrenceMove = Effect.fnUntraced(function* (s: LoopStep, from: OccurrenceState, event: OccurrenceEvent, payload: OccurrencePayload, by: "loop" | "evidence" = "loop"): Effect.fn.Return<OccurrenceState, CannotRun> {
  const r = transition(from, event, payload, by);
  if (!r.moved) return yield* new CannotRun({ message: `the loop occurrence kind refuses ${event} on a ${from} occurrence of ${s.workflow}: ${r.refused?.why ?? ""}` });
  return r.to;
});

/**
 * One tick: recover what a stopped tick left in its journal, plan, then ask, skip and start, each a move the loop
 * occurrence kind allows. Each started workflow is recorded in the run log as done or failed, by its exit code, at the
 * time `clock` gives when it ends, and a failed one moves its occurrence to failed. A start the harness refused (exit
 * 3) is asked again on the retry schedule (`loops.retry`), and a run that ran and failed is never asked again: the
 * next tick asks a person. At most `max` workflows are started in one tick; the rest wait for the next.
 */
export const tick = Effect.fnUntraced(function* (dir: string, now: string, opts: { start?: Starter; max?: number; canStart?: boolean; clock?: () => string; onRecover?: (r: readonly Recovered[]) => void } = {}): Effect.fn.Return<LoopResult[], NaiveError, "naive/VentureFs" | "naive/NaiveConfig"> {
  const start = opts.start ?? startAgent, max = opts.max ?? Infinity;
  const clock = opts.clock ?? (() => new Date(Math.max(Date.parse(now), nowMs())).toISOString());
  const work = Effect.gen(function* () {
    // Before anything is planned: a start a stopped tick left behind is settled, so it is never started twice.
    const recovered = yield* recoverStarts(dir, now);
    if (recovered.length) opts.onRecover?.(recovered);
    const schedule = retrySchedule(yield* retryFor(dir));
    const entries = yield* dueFor(dir, now);
    const asked = yield* askedFor(dir, entries);
    const runs = yield* readRuns(dir);
    const steps = plan(entries, yield* loopConfig(dir), asked, opts.canStart ?? (opts.start !== undefined || envCommand("NAIVE_AGENT_CMD") !== undefined), runs, now);
    const byWorkflow = new Map(entries.map((e) => [e.workflow, e]));
    const out: LoopResult[] = [];
    let started = 0;
    for (const s of steps) {
      const e = byWorkflow.get(s.workflow);
      const said = e ? asked.get(askId(e)) : undefined;
      const from = occurrenceState(said, e ? occurrenceRuns(runs, e) : []);
      const payload = payloadOf(s.mode, e ?? { last_failed: null, last_done: null }, said, now);
      if (s.action === "ask" && s.decision) {
        const id = s.decision;
        yield* occurrenceMove(s, from, "ask", payload);
        // Still sync: decisions.ts's propose writes the decision record outside VentureFs, and has no Effect form.
        const filed = yield* Effect.try({
          try: () => propose(dir, { id, question: `Start ${s.workflow} now?`, note: `${s.due} ${s.why} Answer start and the loop starts it as ${s.role} on its next tick. Answer skip and this occurrence is recorded as skipped.`, options: ["start", "skip"] }, { agentId: ASKER, via: "cli" }),
          catch: (cause) => new CannotRun({ message: `cannot file ${id}`, cause }),
        });
        if (!filed.ok) return yield* new CannotRun({ message: `cannot file ${id}: ${filed.error}` });
        out.push({ ...s, did: "asked" });
      } else if (s.action === "skip") {
        yield* occurrenceMove(s, from, "skip", payload);
        yield* recordRun(dir, { workflow: s.workflow, at: now, outcome: "skipped", by: `decision ${s.decision}` });
        out.push({ ...s, did: "skipped" });
      } else if (s.action === "start" && started < max) {
        const at = yield* occurrenceMove(s, from, "start", payload);
        started++;
        const occurrence = e ? askId(e) : s.workflow;
        // The journal holds this start until the loop knows its outcome, so a tick that stops here leaves it behind
        // for the next tick to settle instead of starting it again (packages/naive/src/engine/loop-journal.ts).
        yield* beginStart(dir, { workflow: s.workflow, occurrence, at: now, role: s.role });
        let attempts = 0;
        // A start the harness refused ran nothing, so asking again runs the workflow at most once. Any other exit is
        // the run's own outcome and is never asked again.
        const attempt: Effect.Effect<number, number> = Effect.suspend(() => {
          attempts++;
          return Effect.try({ try: () => start(dir, s), catch: () => DID_NOT_START }).pipe(
            Effect.flatMap((code) => (code === DID_NOT_START ? Effect.fail(DID_NOT_START) : Effect.succeed(code))),
          );
        });
        const code = yield* attempt.pipe(Effect.retry(schedule), Effect.orElseSucceed(() => DID_NOT_START));
        // The run is recorded when it ends, so the agent's own writes do not make its event workflow due again. The
        // observed runner records its own run; a start that did not run is recorded here as failed. A run that waits
        // on a person (exit 4) recorded nothing and is still open, so nothing is recorded for it and its occurrence
        // stays started. A start another process was already running (exit 5) ran nothing here: the run that holds the
        // workflow's claim records its own, so nothing is recorded for it either.
        const elsewhere = code === ELSEWHERE;
        if ((!start.records && code !== 4 && !elsewhere) || code === DID_NOT_START) yield* recordRun(dir, { workflow: s.workflow, at: clock(), outcome: code === 0 ? "done" : "failed", by: s.role });
        yield* endStart(dir, occurrence);
        const end = code === 0 || code === 4 || elsewhere ? at : yield* occurrenceMove(s, at, "run-failed", payload, "evidence");
        out.push({ ...s, attempts, did: code === 4 ? "started-waiting" : elsewhere ? "started-elsewhere" : end === "failed" ? "started-failed" : "started-done" });
      } else out.push({ ...s, did: "nothing" });
    }
    return out;
  });
  const fs = yield* VentureFs;
  if (!(yield* fs.exists(ventureFile(dir, "venture.json")))) return yield* new CannotRun({ message: `no venture.json in ${dir}` });
  // The lock's scope runs on VentureFs alone, so the config service is handed to the work inside it.
  const config = yield* NaiveConfig;
  return yield* withLockFileEffect(ventureFile(dir, LOCK), Effect.provideService(work, NaiveConfig, config)).pipe(
    Effect.mapError((e): NaiveError => e._tag === "IoError" && e.op === "lock" ? new Refused({ rule: "one-loop", message: "another loop tick is running in this venture", hint: `It holds ${LOCK}.` }) : e),
  );
});

/**
 * Ticks and then again every `every`, until the process is stopped. A tick that fails is reported and the loop goes
 * on. It survives a restart: the journal (`.naive/loop-watch.json`) keeps the position, so a watch that starts again
 * waits out what is left of the interval instead of ticking at once, and each tick settles the starts a stopped tick
 * left behind before it plans anything.
 */
export const watch = Effect.fnUntraced(function* (dir: string, every: Duration.Input, opts: { start?: Starter; max?: number; report?: (r: LoopResult[] | string) => void } = {}): Effect.fn.Return<void, never, "naive/VentureFs" | "naive/NaiveConfig"> {
  const span = Option.getOrElse(Duration.fromInput(every), () => Duration.minutes(15));
  const round = Effect.gen(function* () {
    const at = clockNow().toISOString();
    const done = yield* tick(dir, at, { ...opts, onRecover: (r) => { for (const x of r) opts.report?.(`${x.workflow}: ${x.why}`); } });
    yield* noteTick(dir, at, span);
    return done;
  }).pipe(Effect.match({ onSuccess: (r) => opts.report?.(r), onFailure: (e) => opts.report?.(e.message) }));
  const journal = yield* readJournal(dir).pipe(Effect.orElseSucceed(() => EMPTY));
  const waiting = dueIn(journal, span, clockNow().toISOString());
  if (Duration.toMillis(waiting) > 0) {
    opts.report?.(`the last tick was ${journal.last_tick ?? "never"}, so the next one is in ${Duration.format(waiting)}`);
    yield* Effect.sleep(waiting);
  }
  yield* round.pipe(Effect.repeat(Schedule.spaced(span)), Effect.asVoid);
});

/** A person sets a mode: for the venture, a function or a workflow. Refused for an acting agent and for a name the venture does not have. */
export const setMode = Effect.fnUntraced(function* (dir: string, mode: string, o: { function?: string; workflow?: string; by?: string; at?: string }): Effect.fn.Return<LoopConfig, NaiveError, "naive/VentureFs" | "naive/NaiveConfig"> {
  if (!isMode(mode)) return yield* new CannotRun({ message: `a mode is one of ${MODES.join(", ")}` });
  const by = o.by?.trim();
  if (!by) return yield* new Refused({ rule: "person-sets-mode", message: "a person sets the loop's mode", hint: "Name the person with --by." });
  const agent = actingAgent(by);
  if (agent) return yield* new Refused({ rule: "person-sets-mode", message: `a person sets the loop's mode, and ${agent} is acting` });
  if (o.function && o.workflow) return yield* new CannotRun({ message: "name a function or a workflow, not both" });
  if (o.function) {
    const functions = yield* functionsOfEffect(dir);
    if (!functions.includes(o.function)) return yield* new Refused({ rule: "known-function", message: `${o.function} is not a function this venture lists`, hint: `one of: ${functions.join(", ") || "none"}` });
  }
  if (o.workflow) {
    const known = (yield* workflowsOf(dir)).map((w) => `${w.function}/${w.id}`);
    if (!known.includes(o.workflow)) return yield* new Refused({ rule: "known-workflow", message: `${o.workflow} is not a workflow of a function this venture lists`, hint: `one of: ${known.join(", ") || "none"}` });
  }
  const cfg = (yield* configOf(dir)) as NaiveConfigRecord & { loops?: LoopConfig };
  const loops: LoopConfig = { ...(cfg.loops ?? {}) };
  if (o.workflow) loops.workflows = { ...(loops.workflows ?? {}), [o.workflow]: mode };
  else if (o.function) loops.functions = { ...(loops.functions ?? {}), [o.function]: mode };
  else loops.mode = mode;
  loops.set_by = { person: by, at: o.at ?? clockNow().toISOString() };
  yield* writeConfigEffect(dir, { ...cfg, loops } as NaiveConfigRecord);
  yield* recordEffect(dir, { entity: CONFIG, route: "system/naive-config", activity: "write", agent: agentFromEnv("person", "cli", { id: by }), note: `loop mode ${mode} for ${o.workflow ?? o.function ?? "the venture"}` } as Parameters<typeof recordEffect>[1]);
  return loops;
});

/**
 * Problems in `loops`: a mode outside the three, a function or workflow the venture does not have, a mode past manual
 * with no person named, and a retry line that is not a bound or a duration.
 */
export function loopProblems(loops: LoopConfig | undefined, functions: readonly string[], workflows: readonly string[]): string[] {
  if (!loops) return [];
  const out: string[] = [];
  const all: [string, unknown][] = [["mode", loops.mode], ...Object.entries(loops.functions ?? {}).map(([k, v]): [string, unknown] => [`functions.${k}`, v]), ...Object.entries(loops.workflows ?? {}).map(([k, v]): [string, unknown] => [`workflows.${k}`, v])];
  for (const [k, v] of all) if (v !== undefined && !isMode(v)) out.push(`loops: ${k} is ${JSON.stringify(v)}, not one of ${MODES.join(", ")}`);
  for (const f of Object.keys(loops.functions ?? {})) if (!functions.includes(f)) out.push(`loops: functions names ${f}, which is not a function this venture lists`);
  for (const w of Object.keys(loops.workflows ?? {})) if (!workflows.includes(w)) out.push(`loops: workflows names ${w}, which is not a workflow of a function this venture lists`);
  if (all.some(([, v]) => v === "ask" || v === "auto") && !loops.set_by?.person?.trim()) out.push("loops: a mode of ask or auto counts only with set_by naming the person who set it");
  out.push(...retryProblems(loops.retry));
  return out;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const flag = (name: string): string | undefined => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
  const valued = ["--at", "--max", "--every", "--function", "--workflow", "--by"];
  const [dir, cmd = "plan", arg] = args.filter((a, i) => !a.startsWith("--") && !valued.includes(args[i - 1]));
  const json = args.includes("--json");
  const at = flag("--at") ?? clockNow().toISOString();
  const max = flag("--max") === undefined ? undefined : Number(flag("--max"));
  const usage = "usage: node packages/naive/src/engine/loop.ts <venture dir> [plan] [--at <iso>] [--json]\n       node packages/naive/src/engine/loop.ts <venture dir> tick [--max <n>] [--at <iso>] [--json]\n       node packages/naive/src/engine/loop.ts <venture dir> watch [--every <duration>] [--max <n>]\n       node packages/naive/src/engine/loop.ts <venture dir> mode [<manual|ask|auto> [--function <id> | --workflow <function>/<workflow>] --by <person>]";
  const line = (s: LoopStep, did?: string): string => `${(did && did !== "nothing" ? did : s.action).padEnd(15)} ${s.workflow.padEnd(44)} ${s.why}`;
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs" | "naive/NaiveConfig"> = Effect.gen(function* () {
    if (!dir || Number.isNaN(Date.parse(at)) || (max !== undefined && !(Number.isInteger(max) && max >= 0))) return yield* new CannotRun({ message: usage });
    const now = new Date(at).toISOString();
    if (cmd === "plan") {
      const steps = yield* planFor(dir, now);
      // Work the loop passed over is not due, so plan ends by naming it (EE-213): the loop never acts on it.
      const left = yield* skippedFor(dir, now);
      if (json) console.log(JSON.stringify({ at: now, steps, skipped: left.length }, null, 2));
      else {
        if (!steps.length) console.log("Nothing is due.");
        else for (const s of steps) console.log(line(s));
        if (left.length) console.log(`${"skipped".padEnd(15)} ${String(left.length).padEnd(44)} ${left.length === 1 ? "one item" : `${left.length} items`} of skipped work waiting: naive skipped lists them in hierarchical order.`);
      }
    } else if (cmd === "tick") {
      const done = yield* tick(dir, now, { max });
      if (json) console.log(JSON.stringify({ at: now, results: done }, null, 2));
      else if (!done.length) console.log("Nothing is due.");
      else for (const s of done) console.log(line(s, s.did));
    } else if (cmd === "watch") {
      const every = yield* Effect.fromOption(Duration.fromInput((flag("--every") ?? "15 minutes") as Duration.Input)).pipe(Effect.mapError(() => new CannotRun({ message: `--every takes a duration such as "15 minutes" or "1 hour"` })));
      yield* watch(dir, every, { max, report: (r) => { const t = clockNow().toISOString(); if (typeof r === "string") console.error(`${t} ${r}`); else for (const s of r) console.log(`${t} ${line(s, s.did)}`); } });
    } else if (cmd === "mode") {
      if (arg === undefined) {
        const cfg = yield* loopConfig(dir);
        if (json) { console.log(JSON.stringify(cfg ?? {}, null, 2)); return; }
        for (const w of yield* workflowsOf(dir)) { const m = modeFor(cfg, `${w.function}/${w.id}`); console.log(`${m.mode.padEnd(7)} ${`${w.function}/${w.id}`.padEnd(44)} ${m.from === "default" ? "no mode is set" : `set for the ${m.from}`}`); }
        return;
      }
      const loops = yield* setMode(dir, arg, { function: flag("--function"), workflow: flag("--workflow"), by: flag("--by") });
      console.log(json ? JSON.stringify(loops, null, 2) : `loop mode ${arg} for ${flag("--workflow") ?? flag("--function") ?? "the venture"}, set by ${loops.set_by?.person}`);
    } else return yield* new CannotRun({ message: usage });
  });
  await runMain(program);
}
