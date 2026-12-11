#!/usr/bin/env node
// Running a function workflow step by step, observed (EE-227, docs/design/PROVING_WORK_2026-11-27.md). Each step of the
// workflow is one activity of an Effect workflow (effect/workflow), keyed by the venture, the workflow and the run, and
// goes to its engine (EE-254, EE-256): a judge step through the judge seam (packages/naive/src/engine/step-judge.ts),
// which hands its call to the step named <id>-write; a person's step to no agent, skipped for a person so it stays on
// the skipped ledger, or, with --wait, waited for (packages/naive/src/engine/workflow-wait.ts); a step the workflow's
// TypeScript module settles by rule (packages/naive/src/engine/workflow-module.ts: a code step's body, or the test
// that says whether a step to consider's `when` holds) to no agent and no judge; a code step whose workflow holds no
// body for it to the agent; and a generate step, or a
// judge step the judge cannot answer (no judge, no consent, a site the runner builds no state for), to the agent,
// each result saying what ran it and why. For a step the agent runs, the runner starts the agent harness
// (NAIVE_AGENT_CMD) on that one step under the session `run:<run>/<step>`,
// notes when the step started and ended, and when the harness returns it gathers the step's evidence from the
// provenance log itself, every line written under that session. The agent says only what it did (done, not-needed,
// nothing-to-record or skipped, with why) in the file NAIVE_STEP_RESULT names; it never lists its own evidence.
// When every step has returned, the run and its package go into the run log (.naive/workflow-runs.jsonl) as one more
// activity, and the run is checked (packages/naive/src/engine/run-proof.ts).
//
// With durable.engine sqlite or postgres in naive.config.json, a run that dies resumes: a finished step is not run
// again, and the open run stays in .naive/durable-runs/ until the run is recorded. With memory, the default, no step
// result outlives the process, so a run picked up again walks every step; the evidence-first rule below and the start
// each step keeps (stepBegan) are what stop that from running finished work again or losing its evidence.
//
//   node packages/naive/src/engine/workflow-run.ts <venture dir> <function>/<workflow> [--wait] [--for <subject>] [--as <role>] [--print] [--json]
//   node packages/naive/src/engine/workflow-run.ts <venture dir> resume [<run>] [--by <person>] [--json]
//   naive workflow run <function>/<workflow> [--wait] [--for <subject>]
//   naive workflow resume [<run>] [--by <person>]
//
// A person's step waits with --wait (packages/naive/src/engine/workflow-wait.ts): the runner files one decision for
// the step, keyed by the run and the step, and suspends the run on a DurableDeferred of the same key, so nothing
// after that step runs until a person has answered. `naive workflow resume` completes the wait point from their
// answer and carries the run on from that step, running no finished step again. Without --wait a person's step is
// skipped for a person, as it was, because the shipped workflows are written to be run again once the person has
// acted, and because a waiting run records no run line, so the workflow is still due and `naive loop` would start it
// again. Waiting by default waits on the workflow-run node kind, which is what would let `naive due` and `naive loop`
// tell a waiting run from one that never ran (docs/design, workflows as Effect programs, PR 2; not built).
//
// The steps of a parallel group (`group` in the workflow's definition, packages/naive/src/engine/workflow-group.ts)
// run at once, with Effect's own concurrency, and the step after the group starts only when every step of the group
// has settled, which is the `group-joined` guard on the workflow run kind. A group's results are read back in the
// order the group was written, so the run log and the proof keep step order, and a group step that fails stops the
// run after the group. A step the agent runs starts its harness with spawnSync, which blocks this process, so two
// such steps of one group still take their turns; a code step the module holds a body for and a judge step do
// overlap. Starting a harness without blocking is not built.
//
// A step may call another workflow (`calls` in the step's definition): `callChild` runs it as a child run of its
// own, under the id this run and the step derive (`childRunId` in run-proof.ts, `<parent run>/<step>`), never minted
// per attempt, so a step picked up again finds the child it already started. The parent waits on the child's end
// state: a child that verified settles the step as nothing to record, because the evidence is the child's own run
// line, and a child that failed fails the step and stops the run. The child's run line names its parent, and a
// child is picked up with its parent and never named to `naive workflow resume`. A child that waits on a person
// does not suspend the parent: the step is skipped naming the question to answer. Suspending a parent on a waiting
// child is not built.
//
// A workflow that runs once per thing (`subject` in its definition, packages/naive/src/engine/workflow-subject.ts)
// is run about one of them: --for names it by id, every step's task names it, the run is keyed by it, so several
// subjects of one workflow run at once and never share a run, and the run log line carries it as `for`. A run with
// no subject named, or one the list does not hold, is refused before it starts.
//
// A blocked workflow is refused (EE-217), and so is a run with no NAIVE_AGENT_CMD, which prints each step's prompt
// with --print instead. A harness that exits non-zero without writing a result fails the run, which keeps the steps
// before it. Exit 0 when the run verifies, 1 when it does not or failed, 2 on a bad call, 3 when the run did not start
// (a blocked workflow, no harness, an error before the run was recorded), which the loop records as a failed start,
// 4 when the run waits on a person, which records no run: the run stays open until it is picked up again, and 5 when
// another process is running this workflow for this subject, which opens and records nothing.
//
// One process at a time runs one workflow for one subject. The runner takes the run's claim
// (.naive/durable-runs/workflows-<key>.lock, claimRun in packages/naive/src/core/effect/durable.ts) before it opens
// the run and lets it go when it is done with it: recorded, waiting on a person, or failed. A second process, a
// person's naive workflow run beside a loop tick say, is refused at once rather than queued, and a claim whose
// process died is taken by the next one (docs/design/models/workflow-run/WorkflowRun.tla, ConcurrentClaimed.cfg).

import { spawnSync } from "node:child_process";
import { Effect } from "effect";
import { mkdirSync } from "node:fs";
import { join, resolve } from "node:path";
import { activityStep, claimRun, closeRunEffect, engineLayer, openRunEffect, openRuns, runDurable, stepBegan, type DurableEngine } from "../core/effect/durable.ts";
import { CannotRun, Refused, type NaiveError } from "../core/effect/errors.ts";
import { NodeFs, VentureFs } from "../core/effect/fs.ts";
import { runPromise, runSync } from "../core/effect/run.ts";
import { actingAgent, entriesEffect } from "../core/provenance.ts";
import { envCommand } from "../core/runtime.ts";
import { theRouter, type RouterCall } from "../core/effect/router-port.ts";
import { DEFAULT_BUDGET, loopRuns, reasoningLoop, toolsForStep } from "./agents/loop.ts";
import { agentBrief } from "./agents/brief.ts";
import { agentPrompt } from "./agents/run.ts";
import { readRuns, recordRun, workflowsOf, type DueWorkflow, type WorkflowRun } from "./due.ts";
import { prerequisitesOf } from "./prerequisites.ts";
import { judgeStepEffect, type Handoff } from "./step-judge.ts";
import { subjectKey, subjectLine, subjectRefusal, subjectsOf } from "./workflow-subject.ts";
import { moduleOf, ruledStep, type WorkflowModule } from "./workflow-module.ts";
import { blocksOf } from "./workflow-group.ts";
import { carriedSteps, childRunId, evidenceFor, runText, sessionOf, verifyRunById, type RunCheck, type Step, type StepResult } from "./run-proof.ts";
import { answerFields, answerOf, answerStatus, askedState, askPerson, personSteps, waitDecisionId, waitName, type Answered, type Waiting } from "./workflow-wait.ts";
import { now } from "../platform/clock.ts";

export type WorkflowRunOptions = {
  role?: string; harness?: string | null; engine?: DurableEngine; log?: (_line: string) => void; for?: string;
  /**
   * The router Naive's own reasoning loop calls its tools through, when there is no harness. The registered one
   * (packages/naive/src/core/effect/router-port.ts) when nothing is given, which a process that loaded the router
   * has and `node packages/naive/src/engine/workflow-run.ts` on its own command line does not.
   */
  call?: RouterCall;
  /** Wait for a person's step instead of skipping it (--wait). The resume path always waits. */
  wait?: boolean;
  /**
   * For a child run: the parent run and the step that calls it. The child's id is then `<parent run>/<step>`
   * (`childRunId`), derived and never minted, so a step picked up again finds the child it already started, and the
   * child's run line names its parent.
   */
  child?: { run: string; step: string };
  /**
   * For a run a person reran from a step (`rerunWorkflow`): the run it reran, that step, and the results it carries
   * forward, the ones that run recorded for the steps before it. A carried step is not run again.
   */
  rerun?: { from: string; step: string; carried: readonly StepResult[] };
  /** Called once while the run waits on a person, for a caller that can answer without a new process. */
  onWait?: (_waiting: Waiting) => void;
};
/** What a run gives back: the recorded run with its verdict, or the person's step it waits on. */
export type WorkflowRunResult = { run: WorkflowRun; check: RunCheck; waiting?: undefined } | { run?: undefined; check?: undefined; waiting: Waiting };

/**
 * The recorded run, for a caller that expects a finished one: a run waiting on a person is an error to it. It throws
 * the tagged error itself, the way `runSync` hands one to a caller that is not an Effect yet (core/effect/run.ts).
 */
export function finished(r: WorkflowRunResult): { run: WorkflowRun; check: RunCheck } {
  if (r.waiting) throw new CannotRun({ message: `the run waits on ${r.waiting.step}: answer ${r.waiting.decision} and resume it` });
  return { run: r.run, check: r.check };
}

const STATUSES = new Set(["done", "not-needed", "nothing-to-record", "skipped"]);

/** The task one step hands the agent: the workflow, its goal, what the run is about, the step, and how to report it. Pure. */
export function stepTask(flow: DueWorkflow & { goal?: string }, step: Step, session: string, judged?: string, about?: string | null): string {
  return [
    `Run one step of ${flow.function}/${flow.id}, "${flow.title}"${flow.goal ? `, whose goal is: ${flow.goal}` : ""}.`,
    about ?? "",
    `The step is ${step.id}${step.activity ? ` (APQC ${step.activity})` : ""}: ${step.do}`,
    step.skill ? `Its skill is ${step.skill}.` : "",
    step.consider ? `This step is one to consider: ${step.consider.why} Do it when ${step.consider.when}` : "",
    judged ?? "",
    `Proof of work: this step is checked against the venture's provenance log, not against your word. Every record you write through naive in this step is written under the session ${session}, which this run sets for you, and only those writes count as its evidence. Write the step's output as records (the routes the step names, else a handoff or a decision), or it is not proven.`,
    `When you finish, write a JSON object to the file named by NAIVE_STEP_RESULT: {"status": "done"} when you did the step, {"status": "not-needed", "why": "..."} when it is a step to consider and its when does not hold for this business, {"status": "nothing-to-record", "why": "..."} when the step only feeds decisions and none was needed, or {"status": "skipped", "why": "..."} when you could not do it. Never claim done for work you did not write down.`,
  ].filter(Boolean).join("\n\n");
}

/**
 * One step: the harness run under the step's session, or Naive's own reasoning loop when there is no harness, timed
 * by the runner, its evidence read from the log either way. It returns the promise the step's Effect gives, so the
 * runner gains no async function of its own (`check-effect-foundation.ts`).
 */
export function runStep(dir: string, flow: DueWorkflow, step: Step, run: string, role: string, harness: string | null, judged?: string, about?: string | null, subject?: string, began?: string, call?: RouterCall): Promise<StepResult & { failed?: string }> {
  // The run's folder exists before the harness starts, so the agent can write its result file into it.
  mkdirSync(join(dir, ".naive", "runs", run), { recursive: true });
  return runPromise(stepEffect(dir, flow, step, run, role, harness, judged, about, subject, began, call));
}

/**
 * The step as one Effect program: files through VentureFs, and either the harness, the one synchronous call it waits
 * on, or Naive's own reasoning loop when there is no harness (packages/naive/src/engine/agents/loop.ts). Both are
 * given the same prompt and the same session, so the step's evidence is gathered the same way.
 */
export const stepEffect = Effect.fn("stepEffect")(function* (dir: string, flow: DueWorkflow, step: Step, run: string, role: string, harness: string | null, judged?: string, about?: string | null, subject?: string, began?: string, call?: RouterCall) {
  const fs = yield* VentureFs;
  const session = sessionOf(run, step.id);
  const file = join(dir, ".naive", "runs", run, `${step.id}.json`);
  // The run's folder has to exist before the harness writes its result. runEngineStep calls this program
  // directly, so the folder is made here and not only in runStep.
  yield* fs.makeDirectory(join(dir, ".naive", "runs", run));
  // Evidence first on resume (docs/design/models/workflow-run/WorkflowRun.tla): a run id is new for every run, so a
  // result file already under this run is from this step's attempt before a crash. The agent finished and wrote
  // it, so the step is settled from that file and the log, and the agent is not started again.
  const before = yield* readResult(file);
  if (before.said && before.at) return (yield* settle(dir, step.id, session, before.said, began ?? before.at, before.at)) as StepResult & { failed?: string };
  yield* fs.remove(file);
  const b = agentBrief(role, dir);
  if (b instanceof Error) return { step: step.id, status: "skipped", why: `no brief for ${role}: ${b.message}`, session, failed: b.message } as StepResult & { failed?: string };
  // An attempt that died midway left lines under this session and no result: the agent is told what it already
  // wrote, so it carries on from there instead of writing the step a second time.
  const written = (yield* entriesEffect(dir)).filter((l) => l.agent?.session === session && l.hash);
  const resumeNote = written.length ? `This step was started before and stopped before it finished. Under this session you already wrote: ${written.map((l) => `${l.activity} ${l.route ?? l.entity ?? ""}`.trim()).join("; ")}. Carry on from there; do not write those records again unless they need to change.` : "";
  const prompt = agentPrompt({ ...b, workflows: (b.workflows ?? []).filter((w) => w.id === flow.id) }, [stepTask(flow, step, session, judged, about), resumeNote].filter(Boolean).join("\n\n"), dir);
  // A step run again after a crash keeps the start it had (began, stored as its own activity), so the lines its first
  // attempt wrote under the same session stay inside its window.
  const started = began ?? now().toISOString();
  // No harness: the step runs through Naive's own reasoning loop, which is the `agent` hook `runWorkflow` checked
  // (EE-300, the design's "A reasoning loop of our own"). Its tools are the routes this step writes and this
  // workflow reads, its calls go to the router as this role under this session, and a loop that ends out of budget
  // or stopped fails the step.
  if (!harness) {
    const loop = loopRuns();
    const budget = loop?.budget ?? DEFAULT_BUDGET;
    const ran = yield* reasoningLoop({ dir, run, step: step.id, role, prompt, tools: toolsForStep(flow, step), budget, ...(call ? { call } : {}) })
      .pipe(Effect.catch((e) => Effect.succeed(e)));
    const ended = now().toISOString();
    if (!("state" in ran)) return { step: step.id, status: "skipped", why: `the reasoning loop could not run: ${ran.message}`, session, started, ended, failed: ran.message } as StepResult & { failed?: string };
    if (ran.state !== "done") {
      const why = `the reasoning loop ended ${ran.state} after ${ran.calls} model call${ran.calls === 1 ? "" : "s"}${ran.why ? `: ${ran.why}` : ""}`;
      return { step: step.id, status: "skipped", why, session, started, ended, failed: why } as StepResult & { failed?: string };
    }
    return (yield* settle(dir, step.id, session, ran.output as Said, started, ended)) as StepResult & { failed?: string };
  }
  const [bin, ...args] = harness.trim().split(/\s+/);
  const p = spawnSync(bin, args, { input: prompt, stdio: ["pipe", "inherit", "inherit"], cwd: dir, env: { ...process.env, MENTURA_ACTOR_ID: role, MENTURA_SESSION: session, NAIVE_RUN: run, NAIVE_STEP: step.id, NAIVE_STEP_RESULT: file, ...(subject ? { NAIVE_SUBJECT: subject } : {}) } });
  const ended = now().toISOString();
  if (p.error) return { step: step.id, status: "skipped", why: `the harness did not start: ${p.error.message}`, session, started, ended, failed: p.error.message } as StepResult & { failed?: string };
  const after = yield* readResult(file);
  const said: Said | null = after.at ? after.said ?? { status: "skipped", why: "the step's result file is not JSON" } : null;
  if (!said && p.status !== 0) return { step: step.id, status: "skipped", why: `the harness exited with ${p.status} and reported no result`, session, started, ended, failed: `exit ${p.status}` } as StepResult & { failed?: string };
  return (yield* settle(dir, step.id, session, said, started, ended)) as StepResult & { failed?: string };
});

type Said = { status?: unknown; why?: unknown };

/**
 * The step's result file as the agent wrote it, with when it was last written: `said` null when there is no file,
 * `parsed` false when there is one that is not a JSON object.
 */
export const readResult = Effect.fn("readResult")(function* (file: string) {
  const fs = yield* VentureFs;
  const stat = yield* fs.stat(file);
  if (!stat) return { said: null, parsed: false, at: null };
  const text = yield* fs.readText(file).pipe(Effect.orElseSucceed(() => ""));
  const said = yield* Effect.try({ try: (): unknown => JSON.parse(text), catch: () => null }).pipe(Effect.orElseSucceed((): unknown => null));
  const ok = said !== null && typeof said === "object";
  return { said: ok ? said as Said : null, parsed: ok, at: new Date(stat.mtimeMs).toISOString() };
});

/** A step's result from what the agent said, with its evidence gathered from the log under its session. */
export const settle = Effect.fn("settle")(function* (dir: string, id: string, session: string, said: Said | null, started: string, ended: string) {
  const status = (said && STATUSES.has(String(said.status)) ? said.status : said ? "skipped" : "done") as StepResult["status"];
  const why = typeof said?.why === "string" ? said.why : said && !STATUSES.has(String(said.status)) ? `the result named no known status (${String(said.status)})` : undefined;
  const evidence = status === "done" ? evidenceFor(yield* entriesEffect(dir), session) : [];
  const result: StepResult = { step: id, status, ...(why ? { why } : {}), session, started, ended, ...(status === "done" ? { evidence } : {}) };
  return result;
});

/** A person's step settled from their answer on its decision, with whatever they wrote under its session. */
export const settlePerson = Effect.fn("settlePerson")(function* (dir: string, step: Step, run: string, w: Waiting, a: Answered, began: string) {
  const { status, why } = answerStatus(step, w, a);
  const result: StepResult = { ...(yield* settle(dir, step.id, sessionOf(run, step.id), { status, why }, began, now().toISOString())), engine: { declared: "person", by: "person" } };
  return result;
});

/**
 * What a run of one workflow needs before it starts: the workflow, the sentence every step carries naming what the
 * run is about (workflow-subject.ts, null for a workflow that runs once for the venture) and the workflow's TypeScript
 * module, or null when it is JSON alone. It fails with the refusal when the venture lists no such workflow, when no
 * subject is named for a workflow that takes one, when one is named for a workflow that takes none, or when the list
 * does not hold it, so a run about nothing, or about a subject that does not exist, never starts.
 */
export const planRun = Effect.fn("planRun")(function* (dir: string, key: string, given?: string) {
  const flow = (yield* workflowsOf(dir)).find((w) => `${w.function}/${w.id}` === key);
  if (!flow) return yield* new CannotRun({ message: `${key} is not a workflow of a function this venture lists` });
  const items = flow.subject ? yield* subjectsOf(flow.subject) : [];
  const refusal = subjectRefusal(key, flow.subject, given, items);
  if (refusal) return yield* new CannotRun({ message: refusal });
  const item = items.find((i) => i.id === given);
  return { flow, about: flow.subject && item ? subjectLine(flow.subject, item) : null, module: yield* moduleOf(flow.function, flow.id) };
});

/** One step's outcome in a run: its result, why the run must stop, and the call a judge step hands on. */
export type StepOutcome = StepResult & { failed?: string; handoff?: Handoff };

/** The judge's call this step takes: the handoff still running, or the one made for this step. Pure. */
export const takenBy = (prior: Handoff | null, id: string): Handoff | null => (prior && (prior.rest || id === prior.to) ? prior : null);

/** Whether this step waits for a person: its engine is person, waiting is on, and no judge's none settled it. */
export const waitsForPerson = (step: Step, prior: Handoff | null, wait: boolean): boolean =>
  wait && step.engine === "person" && takenBy(prior, step.id)?.call !== "none";

/**
 * One step by its engine (EE-254, EE-256). judge: through the judge seam (step-judge.ts), else the agent, saying why.
 * person: no agent runs it; it is skipped for a person, so it stays on the skipped ledger. code: the agent, when the
 * workflow's module holds no body for it. generate: the agent, told the judge's call when it takes a judge step's call. A
 * call of none settles the step that takes it as nothing to record and starts no agent; a screen's none settles every
 * later step (EE-263). `prior` is the latest handoff that may still apply. Before any of that, a step the workflow's
 * module holds a rule for is settled by it (`ruledStep`): a test that does not hold makes it not needed, and a code
 * body makes it nothing to record or fails it, with no agent and no judge.
 */
export const runEngineStep = Effect.fn("runEngineStep")(function* (dir: string, flow: DueWorkflow, step: Step, run: string, role: string, harness: string | null, prior: Handoff | null, about?: string | null, subject?: string, began?: string, rules?: WorkflowModule | null, call?: RouterCall): Effect.fn.Return<StepOutcome, Effect.Error<ReturnType<typeof ruledStep>> | Effect.Error<ReturnType<typeof stepEffect>>, Effect.Services<ReturnType<typeof ruledStep>> | Effect.Services<ReturnType<typeof stepEffect>> | "naive/VentureFs" | "naive/Judge"> {
  const session = sessionOf(run, step.id);
  const engine = step.engine ?? "generate";
  const takes = takenBy(prior, step.id);
  const cite = takes?.line ? `, answer line ${takes.line.slice(0, 12)}` : "";
  if (takes?.call === "none") return { step: step.id, status: "nothing-to-record", why: `${takes.why} (judge step ${takes.from}${cite}), so there is nothing to ${takes.rest ? "do" : "attach"} and no agent was started`, session, engine: { declared: engine, by: "rule" }, ...(takes.line ? { judged: { site: takes.site, line: takes.line, call: "none" } } : {}) };
  if (rules && (rules.tests.has(step.id) || rules.bodies.has(step.id))) {
    const ruled = yield* ruledStep(rules, { dir, workflow: `${flow.function}/${flow.id}`, run, step: step.id }, session);
    if (ruled) return ruled;
  }
  if (engine === "person") return { step: step.id, status: "skipped", why: `a person's step (engine person): no agent runs it, so it waits for a person on naive skipped${takes ? `. ${takes.task || takes.why} (judge step ${takes.from}${cite})` : ""}`, session, engine: { declared: "person", by: "person" } };
  if (engine === "judge") {
    const o = yield* judgeStepEffect(dir, step, run, session, flow);
    if (o.kind === "judged") return { ...o.result, handoff: o.handoff };
    // The judge's call needs the step's own writes, so its agent runs it with the task and the result cites the answer line.
    if (o.kind === "act") return { ...(yield* stepEffect(dir, flow, step, run, role, harness, o.task || undefined, about, subject, began, call)), engine: { declared: "judge", by: "agent", why: `the agent ran this judge step to act on the judge's call: ${o.why}` }, ...(o.judged ? { judged: o.judged } : {}) };
    return { ...(yield* stepEffect(dir, flow, step, run, role, harness, undefined, about, subject, began, call)), engine: { declared: "judge", by: "agent", why: `the agent ran this judge step because ${o.why}` } };
  }
  if (engine === "code") return { ...(yield* stepEffect(dir, flow, step, run, role, harness, undefined, about, subject, began, call)), engine: { declared: "code", by: "agent", why: "the workflow's module holds no body for this code step, so the agent ran it" } };
  return { ...(yield* stepEffect(dir, flow, step, run, role, harness, takes?.task || undefined, about, subject, began, call)), engine: { declared: engine, by: "agent" } };
});

/**
 * A step that calls another workflow (`calls`): the child is a run of its own, started under the id this run and
 * this step derive (`childRunId`), so a step picked up again finds the child it already started rather than starting
 * a second one. The parent waits here on the child's end state: a child that verified settles the step as nothing to
 * record, because the work and its evidence are the child's own run line, and a child that failed fails the step and
 * stops the run. A child that waits on a person does not suspend the parent: the step is skipped naming the question
 * to answer, and suspending the parent on a waiting child is not built.
 */
export function callChild(dir: string, step: Step, run: string, opts: { role?: string; harness?: string | null; engine?: DurableEngine; log?: (_line: string) => void }): Promise<StepOutcome> {
  const session = sessionOf(run, step.id);
  const key = String(step.calls);
  const child = childRunId(run, step.id);
  const by = { declared: "code", by: "child" as const, why: `the child run ${child} of ${key} did this step's work` };
  const settled = (r: WorkflowRunResult): StepOutcome => {
    if (r.waiting) {
      const why = `the child run ${child} of ${key} waits on a person for ${r.waiting.step}: answer ${r.waiting.decision}, pick the child up with naive workflow resume, and run this workflow again`;
      return { step: step.id, status: "skipped", why, session, engine: by, failed: why };
    }
    const ok = r.check.verdict === "verified";
    const why = ok
      ? `the child run ${child} of ${key} finished and verified, so this step records nothing of its own and the child's run line holds its evidence`
      : `the child run ${child} of ${key} ${r.run.outcome === "failed" ? "failed" : `did not verify: ${r.check.problems[0] ?? "no step was proven"}`}`;
    return { step: step.id, status: "nothing-to-record", why, session, engine: by, child: { run: child, workflow: key, end: ok ? "finished" : "failed" }, ...(ok ? {} : { failed: why }) };
  };
  const missed = (e: unknown): StepOutcome => {
    const why = e instanceof Error ? e.message : String(e);
    return { step: step.id, status: "skipped", why: `the child run ${child} of ${key} did not start: ${why}`, session, engine: by, failed: why };
  };
  // The child is started as a promise and read in `settled`, with no async function of this file's own: the runner
  // is Promise code at this seam until it is an Effect program throughout (EE-125, check-effect-foundation.ts).
  return runWorkflow(dir, key, { ...opts, child: { run, step: step.id } }).then(settled, missed);
}

/** Runs one workflow of the venture step by step through the harness, records the run with its package, and checks it. */
export async function runWorkflow(dir: string, key: string, { role, harness = envCommand("NAIVE_AGENT_CMD"), engine, log = console.log, for: given, wait = false, onWait, child: childOf, rerun: reranFrom, call = theRouter() ?? undefined }: WorkflowRunOptions = {}): Promise<WorkflowRunResult> {
  dir = resolve(dir);
  const { flow, about, module: rules } = await runPromise(planRun(dir, key, given));
  const prereq = prerequisitesOf(dir, key);
  if (!prereq.met) throw new Error(`${key} is blocked, so it was not run: ${prereq.missing.map((m) => m.why).join("; ")}. Run naive blocked to see what unblocks it first.`);
  // With no harness the steps run through Naive's own reasoning loop, and only when the host registered the `agent`
  // hook as the loop (packages/naive/src/engine/agents/loop.ts). NAIVE_AGENT_CMD is unchanged: where it is set, the
  // harness runs the steps as before, and the loop is not consulted.
  if (!harness && !loopRuns()) throw new Error("no NAIVE_AGENT_CMD is set, so no agent can run the steps: set it (for example \"claude -p\"), register the agent hook as Naive's own reasoning loop, or pass --print to see each step's prompt");
  const actor = role ?? `${flow.function}-agent`;
  const { Layer, Option, Schema } = await import("effect");
  const Workflow = await import("effect/workflow/Workflow");
  const DurableDeferred = await import("effect/workflow/DurableDeferred");
  const toStep = await activityStep();
  // The run is keyed by the subject too, so two subjects of one workflow are two runs and never share one. A child
  // run is keyed by the parent run and the step that calls it, and takes the id they derive, so the same step picked
  // up again is the same child and two parents calling one workflow are two children.
  const held = childOf ? `child:${childRunId(childOf.run, childOf.step)}` : subjectKey(key, given);
  // The run's id and the workflow's payload, set by the driver once it holds the run's claim and has opened the run,
  // before the workflow executes, so the body and the wait points read them only after they are set.
  let run = "";
  let payload = { dir, workflow: held, run };
  const Flow = Workflow.make("naive/workflow-run", {
    payload: { dir: Schema.String, workflow: Schema.String, run: Schema.String },
    success: Schema.String,
    idempotencyKey: (p) => `${p.dir}#${p.workflow}#${p.run}`,
  });
  // One wait point per step of this run: the run is the workflow execution, so the pair (run, step) keys it.
  const point = (id: string) => DurableDeferred.make(waitName(id), { success: Schema.Struct(answerFields) });
  // The step the run is waiting on, set by the body just before it suspends and read once it has.
  let waiting: Waiting | null = null;
  // The workflow declares no error of its own, so `Effect.orDie` makes a failure inside the body a defect: a decision
  // record or an open run that cannot be read mid-run is nothing the run can carry on from, and it ends saying so.
  const FlowLive = Flow.toLayer(Effect.fn(function* () {
    const context = yield* Effect.context<import("effect/workflow/WorkflowEngine").WorkflowEngine | import("effect/workflow/WorkflowEngine").WorkflowInstance>();
    const step = toStep(context);
    const started = yield* Effect.promise(() => step("started", async () => now().toISOString()));
    // A rerun opens with the results it carried from the run it reran, in that run's own words, so each carried step
    // keeps the session, window and evidence it was proven by and nothing is run or claimed again.
    const results: StepResult[] = [...(reranFrom?.carried ?? [])];
    const carried = new Set(results.map((r) => r.step));
    let failed: string | null = null;
    let prior: Handoff | null = null;
    /** One step, whatever its engine: a person's step waited for, else the step sent to its engine. */
    const one = Effect.fnUntraced(function* (s: Step, takes: Handoff | null) {
      // The step's start is kept beside the open run and not stored as an activity, because the memory engine keeps
      // no activity across a process and a run that waits for a person is picked up in a new one: the first start
      // written is the one every later pass reads (stepBegan), so a step run again after a crash, or after the run
      // waited, keeps its first start and its first attempt's writes count as its evidence
      // (docs/design/models/workflow-run/WorkflowRun.tla).
      const began = yield* stepBegan(dir, "workflows", held, s.id, now().toISOString());
      if (s.calls) {
        return yield* Effect.promise(() => step(`step/${s.id}`, () => callChild(dir, s, run, { role: actor, harness, engine, log })));
      }
      if (!waitsForPerson(s, takes, wait)) {
        return yield* Effect.promise(() => step(`step/${s.id}`, async () => runPromise(runEngineStep(dir, flow, s, run, actor, harness ?? null, takes, about, given, began, rules, call))));
      }
      // A person's step, with waiting on: file the question once, then read the decision record before the wait
      // and on every replay (answer first), so a person who answered while the process was down is seen even on
      // the memory engine, where nothing of the wait outlives the process. Asking is no activity either: the
      // question is derived from this run and this step, and filing it reuses the decision already filed, so a
      // replay asks the same question again rather than reading a stored one.
      const asked = yield* askPerson(dir, flow, s, run, actor, given, about);
      let answered: Answered | null = yield* answerOf(dir, asked.decision);
      if (!answered) {
        waiting = asked;
        log(`${s.id}: waiting on a person, who answers ${asked.decision}`);
        // Suspends the run here. naive workflow resume completes this wait point from their answer.
        answered = yield* DurableDeferred.await(point(s.id));
      }
      waiting = null;
      const said: Answered = answered;
      return yield* Effect.promise(() => step(`step/${s.id}`, async () => runSync(settlePerson(dir, s, run, asked, said, began))));
    });
    // The steps in the order they run: a parallel group's steps at once, every other step on its own
    // (packages/naive/src/engine/workflow-group.ts). A group's steps all take the call the block started with, and
    // their results are read back in the order the group was written, so the run log and the proof keep step order.
    for (const block of blocksOf(flow.steps ?? [])) {
      // A rerun runs only the steps it did not carry, and a block whose every step was carried is passed over.
      const todo = block.steps.filter((s) => !carried.has(s.id));
      if (!todo.length) continue;
      const entry = prior;
      const outcomes: StepOutcome[] = todo.length > 1
        ? [...yield* Effect.forEach(todo, (s) => one(s, entry), { concurrency: "unbounded" })]
        : [yield* one(todo[0] as Step, entry)];
      for (const [i, r] of outcomes.entries()) {
        const s = todo[i] as Step;
        const { failed: why, handoff, ...result } = r;
        // A call holds until the step that takes it has run; a screen's none holds to the end of the run.
        prior = handoff ?? (prior && (prior.rest || prior.to !== s.id) ? prior : null);
        const by = result.engine && result.engine.by !== "agent" ? ` [${result.engine.by}]` : result.engine?.why ? ` [agent: ${result.engine.why}]` : "";
        log(`${s.id}: ${result.status}${by}${result.evidence ? `, ${result.evidence.length} line${result.evidence.length === 1 ? "" : "s"} of evidence` : ""}${result.why ? ` (${result.why})` : ""}`);
        results.push(result);
        if (why && failed === null) failed = why;
      }
      if (failed !== null) break;
    }
    const recorded = yield* Effect.promise(() => step("record", async () => runSync(recordRun(dir, { workflow: key, ...(given ? { for: given } : {}), ...(childOf ? { parent: childOf } : {}), ...(reranFrom ? { rerun: { from: reranFrom.from, step: reranFrom.step } } : {}), at: now().toISOString(), outcome: failed ? "failed" : "done", by: actor, run, started, results, observed: true }))));
    return JSON.stringify(recorded);
  }, Effect.orDie));
  // The body and the driver read the venture's decision records themselves (answer first), so the venture's file
  // system is a service of this run's layer and no effect is run inside the workflow.
  const layer = FlowLive.pipe(Layer.provideMerge(await engineLayer(dir, "workflows", engine)), Layer.provideMerge(NodeFs));
  // Completing one step's wait point from a person's answer: the token is derived from this run's payload, so it
  // names this execution's wait point and no other. Completing it again changes nothing, as the engine keeps the
  // first result (effect/workflow/WorkflowEngine, deferredDone).
  const complete = Effect.fnUntraced(function* (id: string, a: Answered) {
    const p = point(id);
    yield* DurableDeferred.succeed(p, { token: yield* DurableDeferred.tokenFromPayload(p, { workflow: Flow, payload }), value: a });
  });
  // The driver answers with the recorded run as JSON, or with the person's step the run suspended on.
  const drive = Effect.gen(function* () {
    // The resume path: a person's answer completes its step's wait point before the run is picked up again, so a
    // run suspended in this engine carries on and a replay finds the answer recorded.
    if (wait) for (const s of personSteps(flow)) {
      const a = yield* answerOf(dir, waitDecisionId(flow, s.id, run));
      if (a) yield* complete(s.id, a);
    }
    const id = yield* Flow.execute(payload, { discard: true });
    const woken = new Set<string>();
    while (true) {
      const polled = yield* Flow.poll(id);
      if (Option.isNone(polled)) { yield* Effect.sleep(5); continue; }
      if (polled.value._tag === "Complete") return yield* polled.value.exit;
      // Suspended: the run waits on a person, or it is being replayed from an answer just given, because the engine
      // reports the suspension as soon as it interrupts the run to wake it. A step whose decision is answered is no
      // wait point (answer first), so that reading is the replay, and the run is given the time to finish it.
      const w = waiting;
      if (w && (yield* answerOf(dir, w.decision))) { yield* Effect.sleep(5); continue; }
      // A caller that can answer without a new process is given the chance, once per step, and their answer
      // completes the wait point, which the engine takes as the signal to carry the run on.
      if (w && onWait && !woken.has(w.step)) {
        woken.add(w.step);
        yield* Effect.sync(() => onWait(w));
        const a = yield* answerOf(dir, w.decision);
        if (a) { yield* complete(w.step, a); continue; }
      }
      if (!w) return yield* new CannotRun({ message: `run ${run} of ${key} suspended and no step says why: nothing was recorded` });
      return w;
    }
  });
  // The run's claim is held from before the run is opened until the runner is done with it, recorded, waiting on a
  // person or failed, so a second process on this workflow and subject is refused at once (rule one-run).
  return runDurable(layer, Effect.scoped(Effect.gen(function* () {
    yield* claimRun(dir, "workflows", held);
    run = yield* openRunEffect(dir, "workflows", held, childOf ? childRunId(childOf.run, childOf.step) : undefined);
    payload = { dir, workflow: held, run };
    const done: string | Waiting = yield* drive;
    if (typeof done !== "string") return { waiting: done };
    yield* closeRunEffect(dir, "workflows", held);
    return { run: JSON.parse(done) as WorkflowRun, check: yield* verifyRunById(dir, run) };
  })));
}

/**
 * Picks up a run that waits on a person: `which` is the run id, or the workflow key with --for. It is a person's
 * command, so an acting agent is refused, and it refuses a run no step of which waits on an answered decision,
 * naming the question to answer first. The run then carries on from that step, running no finished step again.
 */
export const resumeWorkflow = Effect.fnUntraced(function* (dir: string, which?: string, { by, ...opts }: WorkflowRunOptions & { by?: string } = {}): Effect.fn.Return<WorkflowRunResult, NaiveError, "naive/VentureFs"> {
  dir = resolve(dir);
  const acting = actingAgent(by?.trim());
  if (acting) {
    return yield* new Refused({
      rule: "person-only",
      message: `only a person's answer moves a waiting run, and ${acting} is acting`,
      hint: "a person answers the step's decision (naive decide <id> --answer done --by <person>), and any run after that carries it on",
    });
  }
  // A child run is picked up with its parent, never on its own: its step starts it again under the id it already
  // has, so it is left out of the runs a person may name here.
  const open = (yield* openRuns(dir, "workflows")).filter((r) => !r.name.startsWith("child:"));
  let held: string | undefined;
  if (which?.includes("/")) held = subjectKey(which, opts.for);
  else if (which) held = open.find((r) => r.id === which)?.name;
  else if (open.length === 1) held = open[0].name;
  if (!held) {
    const names = open.map((r) => `${r.id} (${r.name})`);
    return yield* new Refused({
      rule: "name-the-run",
      message: which ? `no open run ${which} in ${dir}${names.length ? `: the open runs are ${names.join(", ")}` : ", and nothing is open"}`
        : names.length ? `name the run to pick up: ${names.join(", ")}` : `no run of this venture is open, so there is nothing to pick up`,
    });
  }
  const [key, subject] = held.split("#");
  const flow = (yield* workflowsOf(dir)).find((w) => `${w.function}/${w.id}` === key);
  if (!flow) return yield* new Refused({ rule: "not-a-workflow", message: `${key} is not a workflow of a function this venture lists` });
  const run = open.find((r) => r.name === held)?.id;
  if (!run) return yield* new Refused({ rule: "name-the-run", message: `no open run of ${held} in ${dir}: a run is picked up only while it is open` });
  const asked: { step: string; decision: string; status: string }[] = [];
  for (const s of personSteps(flow)) {
    const decision = waitDecisionId(flow, s.id, run);
    asked.push({ step: s.id, decision, status: yield* askedState(dir, decision) });
  }
  if (!asked.some((a) => a.status === "decided")) {
    const openOnes = asked.filter((a) => a.status !== "none");
    return yield* new Refused({
      rule: "answer-first",
      message: openOnes.length
        ? `run ${run} of ${key} waits on ${openOnes.map((a) => `${a.step} (its decision ${a.decision} is ${a.status})`).join(", ")}`
        : `no step of run ${run} of ${key} waits on a person: nothing has been asked, so there is nothing to answer`,
      ...(openOnes.length ? { hint: `a person answers it first with naive decide ${openOnes[0].decision} --answer done --by <person>` } : {}),
    });
  }
  return yield* Effect.promise(() => runWorkflow(dir, key, { ...opts, ...(subject ? { for: subject } : {}), wait: true }));
});

/**
 * Runs a workflow again from one of its steps: a new run that carries the steps before it the old run proved and
 * runs the rest. It is a person's command, so an acting agent is refused, and it carries only what still proves,
 * which the run kind's `carries-only-proven` guard holds it to (the model's RerunCarriesOnlyProven).
 *
 * A carried result is the old run's own, `session`, window and evidence included, so the step is proven by the work
 * it was proven by before and nothing is claimed twice; a result the old run recorded with no session is given the
 * old run's, because the session is derived from the run and the step and the new run's would name the wrong one.
 */
export const rerunWorkflow = Effect.fnUntraced(function* (dir: string, which: string, { from, by, ...opts }: WorkflowRunOptions & { from?: string; by?: string } = {}): Effect.fn.Return<WorkflowRunResult, NaiveError, "naive/VentureFs"> {
  dir = resolve(dir);
  const acting = actingAgent(by?.trim());
  if (acting) {
    return yield* new Refused({
      rule: "person-only",
      message: `only a person reruns a run from a step, and ${acting} is acting`,
      hint: "a person runs naive workflow rerun <run> --from <step> --by <person>",
    });
  }
  if (!by?.trim()) return yield* new Refused({ rule: "person-only", message: "name the person who reruns it: --by <person>" });
  if (!from?.trim()) return yield* new Refused({ rule: "name-the-step", message: `name the step to run from: naive workflow rerun ${which} --from <step> --by ${by}` });
  const check = yield* verifyRunById(dir, which);
  const line = (yield* readRuns(dir)).filter((r) => r.run === which).at(-1);
  if (!line) return yield* new Refused({ rule: "known-run", message: `the venture's run log has no run ${which}`, hint: "naive runs lists them" });
  const flow = (yield* workflowsOf(dir)).find((w) => `${w.function}/${w.id}` === line.workflow);
  if (!flow) return yield* new Refused({ rule: "not-a-workflow", message: `${line.workflow} is not a workflow of a function this venture lists` });
  const steps = (flow.steps ?? []) as readonly Step[];
  const { at, carried } = carriedSteps(steps, check, from);
  if (at === null) {
    return yield* new Refused({
      rule: "name-the-step",
      message: `${from} is no step of ${line.workflow}`,
      hint: `its steps are ${steps.map((s) => s.id).join(", ")}`,
    });
  }
  // A run still open is picked up, never rerun: two runs of one workflow under one key are one run to the durable
  // engine, so a person answers that one or gives it up first and the rerun then starts a run of its own.
  const held = subjectKey(line.workflow, line.for);
  const stillOpen = (yield* openRuns(dir, "workflows")).find((r) => r.name === held);
  if (stillOpen) {
    return yield* new Refused({
      rule: "run-still-open",
      message: `run ${stillOpen.id} of ${line.workflow} is still open, so a rerun would join it rather than start a run of its own`,
      hint: `pick it up with naive workflow resume ${stillOpen.id}, and rerun after that`,
    });
  }
  const want = new Set(carried);
  const keep: StepResult[] = (line.results ?? [])
    .filter((r) => want.has(r.step))
    .map((r) => ({ ...r, session: r.session ?? sessionOf(which, r.step), carried: { run: which } }));
  return yield* Effect.promise(() => runWorkflow(dir, line.workflow, {
    ...opts,
    ...(line.for ? { for: line.for } : {}),
    rerun: { from: which, step: from, carried: keep },
  }));
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const flag = (k: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined);
  const [dir, key, third] = args.filter((a, i) => !a.startsWith("--") && !["--as", "--for", "--by", "--from"].includes(args[i - 1] ?? ""));
  const usage = "usage: node packages/naive/src/engine/workflow-run.ts <venture dir> (<function>/<workflow> [--wait] | resume [<run>] | rerun <run> --from <step> --by <person>) [--for <subject>] [--as <role>] [--by <person>] [--print] [--json]";
  if (!dir || !key || !(key.includes("/") || key === "resume" || key === "rerun")) { console.error(usage); process.exit(2); }
  try {
    if (args.includes("--print")) {
      const { flow, about } = await runPromise(planRun(resolve(dir), key, flag("--for")));
      for (const s of flow.steps ?? []) console.log(`--- ${s.id}\n${stepTask(flow, s, sessionOf("<run>", s.id), undefined, about)}\n`);
      process.exit(0);
    }
    if (key === "rerun" && !third) { console.error(usage); process.exit(2); }
    const r = key === "resume"
      ? await runPromise(resumeWorkflow(dir, third, { role: flag("--as"), for: flag("--for"), by: flag("--by") }))
      : key === "rerun"
        ? await runPromise(rerunWorkflow(dir, third as string, { role: flag("--as"), from: flag("--from"), by: flag("--by") }))
        : await runWorkflow(dir, key, { role: flag("--as"), for: flag("--for"), wait: args.includes("--wait") });
    if (r.waiting) {
      console.log(args.includes("--json") ? JSON.stringify(r.waiting, null, 2)
        : `Run ${r.waiting.run} of ${r.waiting.workflow} waits on you for ${r.waiting.step}.\n${r.waiting.question}\nAnswer it: naive decide ${r.waiting.decision} --answer ${r.waiting.options[0]} --by <person>\nThen: naive workflow resume ${r.waiting.run}`);
      process.exit(4);
    }
    console.log(args.includes("--json") ? JSON.stringify(r.check, null, 2) : runText(r.check));
    process.exit(r.check.verdict === "verified" ? 0 : 1);
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(e instanceof Refused && e.rule === "one-run" ? 5 : 3);
  }
}
