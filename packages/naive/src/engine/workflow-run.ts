#!/usr/bin/env node
// Running a function workflow step by step, observed (EE-227, docs/design/PROVING_WORK_2026-11-27.md). Each step of the
// workflow is one activity of an Effect workflow (effect/workflow), keyed by the venture, the workflow and the run, and
// goes to its engine (EE-254, EE-256): a judge step through the judge seam (packages/naive/src/engine/step-judge.ts),
// which hands its call to the step named <id>-write; a person's step to no agent, skipped for a person so it stays on
// the skipped ledger; a step the workflow's TypeScript module settles by rule (packages/naive/src/engine/workflow-module.ts:
// a code step's body, or the test that says whether a step to consider's `when` holds) to no agent and no judge; a
// code step whose workflow holds no body for it to the agent; and a generate step, or a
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
// again, and the open run stays in .naive/durable-runs/ until the run is recorded. With memory, the default, nothing
// survives the process.
//
//   node packages/naive/src/engine/workflow-run.ts <venture dir> <function>/<workflow> [--for <subject>] [--as <role>] [--print] [--json]
//   naive workflow run <function>/<workflow> [--for <subject>]
//
// A workflow that runs once per thing (`subject` in its definition, packages/naive/src/engine/workflow-subject.ts)
// is run about one of them: --for names it by id, every step's task names it, the run is keyed by it, so several
// subjects of one workflow run at once and never share a run, and the run log line carries it as `for`. A run with
// no subject named, or one the list does not hold, is refused before it starts.
//
// A blocked workflow is refused (EE-217), and so is a run with no NAIVE_AGENT_CMD, which prints each step's prompt
// with --print instead. A harness that exits non-zero without writing a result fails the run, which keeps the steps
// before it. Exit 0 when the run verifies, 1 when it does not or failed, 2 on a bad call, 3 when the run did not start
// (a blocked workflow, no harness, an error before the run was recorded), which the loop records as a failed start.

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";
import { activityStep, closeRun, engineLayer, openRun, runDurable, type DurableEngine } from "../core/effect/durable.ts";
import { Effect } from "effect";
import { CannotRun } from "../core/effect/errors.ts";
import { runPromise, runSync } from "../core/effect/run.ts";
import { entriesEffect } from "../core/provenance.ts";
import { envCommand } from "../core/runtime.ts";
import { agentBrief } from "./agents/brief.ts";
import { agentPrompt } from "./agents/run.ts";
import { recordRun, workflowsOf, type DueWorkflow, type WorkflowRun } from "./due.ts";
import { prerequisitesOf } from "./prerequisites.ts";
import { judgeStep, type Handoff } from "./step-judge.ts";
import { subjectKey, subjectLine, subjectRefusal, subjectsOf } from "./workflow-subject.ts";
import { moduleOf, ruledStep, type WorkflowModule } from "./workflow-module.ts";
import { evidenceFor, runText, sessionOf, verifyRunById, type RunCheck, type Step, type StepResult } from "./run-proof.ts";
import { now } from "../platform/clock.ts";

export type WorkflowRunOptions = { role?: string; harness?: string | null; engine?: DurableEngine; log?: (_line: string) => void; for?: string };
export type WorkflowRunResult = { run: WorkflowRun; check: RunCheck };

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

/** One step: the harness run under the step's session, timed by the runner, its evidence read from the log. */
export function runStep(dir: string, flow: DueWorkflow, step: Step, run: string, role: string, harness: string, judged?: string, about?: string | null, subject?: string, began?: string): StepResult & { failed?: string } {
  const session = sessionOf(run, step.id);
  const file = join(dir, ".naive", "runs", run, `${step.id}.json`);
  mkdirSync(join(dir, ".naive", "runs", run), { recursive: true });
  // Evidence first on resume (docs/design/models/workflow-run/WorkflowRun.tla): a run id is new for every run, so a
  // result file already under this run is from this step's attempt before a crash. The agent finished and wrote
  // it, so the step is settled from that file and the log, and the agent is not started again.
  const before = readResult(file);
  if (before) {
    const ended = statSync(file).mtime.toISOString();
    return settle(dir, step.id, session, before, began ?? ended, ended);
  }
  rmSync(file, { force: true });
  const b = agentBrief(role, dir);
  if (b instanceof Error) return { step: step.id, status: "skipped", why: `no brief for ${role}: ${b.message}`, session, failed: b.message };
  // An attempt that died midway left lines under this session and no result: the agent is told what it already
  // wrote, so it carries on from there instead of writing the step a second time.
  const written = runSync(entriesEffect(dir)).filter((l) => l.agent?.session === session && l.hash);
  const resumeNote = written.length ? `This step was started before and stopped before it finished. Under this session you already wrote: ${written.map((l) => `${l.activity} ${l.route ?? l.entity ?? ""}`.trim()).join("; ")}. Carry on from there; do not write those records again unless they need to change.` : "";
  const prompt = agentPrompt({ ...b, workflows: (b.workflows ?? []).filter((w) => w.id === flow.id) }, [stepTask(flow, step, session, judged, about), resumeNote].filter(Boolean).join("\n\n"), dir);
  // A step run again after a crash keeps the start it had (began, stored as its own activity), so the lines its first
  // attempt wrote under the same session stay inside its window.
  const started = began ?? now().toISOString();
  const [bin, ...args] = harness.trim().split(/\s+/);
  const p = spawnSync(bin, args, { input: prompt, stdio: ["pipe", "inherit", "inherit"], cwd: dir, env: { ...process.env, MENTURA_ACTOR_ID: role, MENTURA_SESSION: session, NAIVE_RUN: run, NAIVE_STEP: step.id, NAIVE_STEP_RESULT: file, ...(subject ? { NAIVE_SUBJECT: subject } : {}) } });
  const ended = now().toISOString();
  if (p.error) return { step: step.id, status: "skipped", why: `the harness did not start: ${p.error.message}`, session, started, ended, failed: p.error.message };
  let said: Said | null = null;
  if (existsSync(file)) said = readResult(file) ?? { status: "skipped", why: "the step's result file is not JSON" };
  if (!said && p.status !== 0) return { step: step.id, status: "skipped", why: `the harness exited with ${p.status} and reported no result`, session, started, ended, failed: `exit ${p.status}` };
  return settle(dir, step.id, session, said, started, ended);
}

type Said = { status?: unknown; why?: unknown };

/** The step's result file as the agent wrote it, or null when there is none or it is not a JSON object. */
function readResult(file: string): Said | null {
  if (!existsSync(file)) return null;
  try { const v: unknown = JSON.parse(readFileSync(file, "utf8")); return v && typeof v === "object" ? v as Said : null; } catch { return null; }
}

/** A step's result from what the agent said, with its evidence gathered from the log under its session. */
function settle(dir: string, id: string, session: string, said: Said | null, started: string, ended: string): StepResult {
  const status = (said && STATUSES.has(String(said.status)) ? said.status : said ? "skipped" : "done") as StepResult["status"];
  const why = typeof said?.why === "string" ? said.why : said && !STATUSES.has(String(said.status)) ? `the result named no known status (${String(said.status)})` : undefined;
  const evidence = status === "done" ? evidenceFor(runSync(entriesEffect(dir)), session) : [];
  return { step: id, status, ...(why ? { why } : {}), session, started, ended, ...(status === "done" ? { evidence } : {}) };
}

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

/**
 * One step by its engine (EE-254, EE-256). judge: through the judge seam (step-judge.ts), else the agent, saying why.
 * person: no agent runs it; it is skipped for a person, so it stays on the skipped ledger. code: the agent, when the
 * workflow's module holds no body for it. generate: the agent, told the judge's call when it takes a judge step's call. A
 * call of none settles the step that takes it as nothing to record and starts no agent; a screen's none settles every
 * later step (EE-263). `prior` is the latest handoff that may still apply. Before any of that, a step the workflow's
 * module holds a rule for is settled by it (`ruledStep`): a test that does not hold makes it not needed, and a code
 * body makes it nothing to record or fails it, with no agent and no judge.
 */
export async function runEngineStep(dir: string, flow: DueWorkflow, step: Step, run: string, role: string, harness: string, prior: Handoff | null, about?: string | null, subject?: string, began?: string, rules?: WorkflowModule | null): Promise<StepOutcome> {
  const session = sessionOf(run, step.id);
  const engine = step.engine ?? "generate";
  const takes = prior && (prior.rest || step.id === prior.to) ? prior : null;
  const cite = takes?.line ? `, answer line ${takes.line.slice(0, 12)}` : "";
  if (takes?.call === "none") return { step: step.id, status: "nothing-to-record", why: `${takes.why} (judge step ${takes.from}${cite}), so there is nothing to ${takes.rest ? "do" : "attach"} and no agent was started`, session, engine: { declared: engine, by: "rule" }, ...(takes.line ? { judged: { site: takes.site, line: takes.line, call: "none" } } : {}) };
  if (rules && (rules.tests.has(step.id) || rules.bodies.has(step.id))) {
    const ruled = await runPromise(ruledStep(rules, { dir, workflow: `${flow.function}/${flow.id}`, run, step: step.id }, session));
    if (ruled) return ruled;
  }
  if (engine === "person") return { step: step.id, status: "skipped", why: `a person's step (engine person): no agent runs it, so it waits for a person on naive skipped${takes ? `. ${takes.task || takes.why} (judge step ${takes.from}${cite})` : ""}`, session, engine: { declared: "person", by: "person" } };
  if (engine === "judge") {
    const o = await judgeStep(dir, step, run, session, flow);
    if (o.kind === "judged") return { ...o.result, handoff: o.handoff };
    return { ...runStep(dir, flow, step, run, role, harness, undefined, about, subject, began), engine: { declared: "judge", by: "agent", why: `the agent ran this judge step because ${o.why}` } };
  }
  if (engine === "code") return { ...runStep(dir, flow, step, run, role, harness, undefined, about, subject, began), engine: { declared: "code", by: "agent", why: "the workflow's module holds no body for this code step, so the agent ran it" } };
  return { ...runStep(dir, flow, step, run, role, harness, takes?.task || undefined, about, subject, began), engine: { declared: engine, by: "agent" } };
}

/** Runs one workflow of the venture step by step through the harness, records the run with its package, and checks it. */
export async function runWorkflow(dir: string, key: string, { role, harness = envCommand("NAIVE_AGENT_CMD"), engine, log = console.log, for: given }: WorkflowRunOptions = {}): Promise<WorkflowRunResult> {
  dir = resolve(dir);
  const { flow, about, module: rules } = await runPromise(planRun(dir, key, given));
  const prereq = prerequisitesOf(dir, key);
  if (!prereq.met) throw new Error(`${key} is blocked, so it was not run: ${prereq.missing.map((m) => m.why).join("; ")}. Run naive blocked to see what unblocks it first.`);
  if (!harness) throw new Error("no NAIVE_AGENT_CMD is set, so no agent can run the steps: set it (for example \"claude -p\"), or pass --print to see each step's prompt");
  const actor = role ?? `${flow.function}-agent`;
  const { Effect, Layer, Schema } = await import("effect");
  const Workflow = await import("effect/workflow/Workflow");
  const toStep = await activityStep();
  // The run is keyed by the subject too, so two subjects of one workflow are two runs and never share one.
  const held = subjectKey(key, given);
  const run = openRun(dir, "workflows", held);
  const Flow = Workflow.make("naive/workflow-run", {
    payload: { dir: Schema.String, workflow: Schema.String, run: Schema.String },
    success: Schema.String,
    idempotencyKey: (p) => `${p.dir}#${p.workflow}#${p.run}`,
  });
  const FlowLive = Flow.toLayer(Effect.fn(function* () {
    const context = yield* Effect.context<import("effect/workflow/WorkflowEngine").WorkflowEngine | import("effect/workflow/WorkflowEngine").WorkflowInstance>();
    const step = toStep(context);
    const recorded = yield* Effect.promise(async () => {
      const started = await step("started", async () => now().toISOString());
      const results: StepResult[] = [];
      let failed: string | null = null;
      let prior: Handoff | null = null;
      for (const s of flow.steps ?? []) {
        // The step's start is an activity of its own, so a step run again after a crash keeps its first start and its
        // first attempt's writes count as its evidence (docs/design/models/workflow-run/WorkflowRun.tla).
        const began = await step(`began/${s.id}`, async () => now().toISOString());
        const r = await step(`step/${s.id}`, async () => runEngineStep(dir, flow, s, run, actor, harness, prior, about, given, began, rules));
        const { failed: why, handoff, ...result } = r;
        // A call holds until the step that takes it has run; a screen's none holds to the end of the run.
        prior = handoff ?? (prior && (prior.rest || prior.to !== s.id) ? prior : null);
        const by = result.engine && result.engine.by !== "agent" ? ` [${result.engine.by}]` : result.engine?.why ? ` [agent: ${result.engine.why}]` : "";
        log(`${s.id}: ${result.status}${by}${result.evidence ? `, ${result.evidence.length} line${result.evidence.length === 1 ? "" : "s"} of evidence` : ""}${result.why ? ` (${result.why})` : ""}`);
        results.push(result);
        if (why) { failed = why; break; }
      }
      return step("record", async () => runSync(recordRun(dir, { workflow: key, ...(given ? { for: given } : {}), at: now().toISOString(), outcome: failed ? "failed" : "done", by: actor, run, started, results, observed: true })));
    });
    return JSON.stringify(recorded);
  }));
  const out = await runDurable(FlowLive.pipe(Layer.provideMerge(await engineLayer(dir, "workflows", engine))), Flow.execute({ dir, workflow: held, run }));
  closeRun(dir, "workflows", held);
  const recorded = JSON.parse(out) as WorkflowRun;
  return { run: recorded, check: runSync(verifyRunById(dir, run)) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const flag = (k: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined);
  const [dir, key] = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--as" && args[i - 1] !== "--for");
  if (!dir || !key || !key.includes("/")) { console.error("usage: node packages/naive/src/engine/workflow-run.ts <venture dir> <function>/<workflow> [--for <subject>] [--as <role>] [--print] [--json]"); process.exit(2); }
  try {
    if (args.includes("--print")) {
      const { flow, about } = await runPromise(planRun(resolve(dir), key, flag("--for")));
      for (const s of flow.steps ?? []) console.log(`--- ${s.id}\n${stepTask(flow, s, sessionOf("<run>", s.id), undefined, about)}\n`);
      process.exit(0);
    }
    const r = await runWorkflow(dir, key, { role: flag("--as"), for: flag("--for") });
    console.log(args.includes("--json") ? JSON.stringify(r.check, null, 2) : runText(r.check));
    process.exit(r.check.verdict === "verified" ? 0 : 1);
  } catch (e) {
    console.error(e instanceof Error ? e.message : String(e));
    process.exit(3);
  }
}
