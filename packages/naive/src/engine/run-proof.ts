#!/usr/bin/env node
// Proof of work for function workflow runs (EE-227, docs/design/PROVING_WORK_2026-11-27.md). An agent's word that it
// finished a step is not evidence. A run carries a package, one result per step of its workflow, and this module
// checks each result against what the venture itself recorded: the provenance log (packages/naive/src/core/provenance.ts,
// hash-chained) and the blob store (packages/naive/src/core/blobs.ts). Nothing here trusts the run's own words except
// the reason it gives for leaving a step out, and that reason is reported as reasoned, never as proven.
//
// A step result (StepResult) says one of:
//   done               the step was done. Its evidence is the hash of every provenance line it wrote. Each must be a
//                      line of this venture's log, written under the step's session by the role that ran the run (or a
//                      digital worker of its function), inside the step's time window, through the router, to a route the
//                      step may write (its `writes`, else its function's write reach), with its bytes in the blob
//                      store. A done step with no evidence, or with one line that fails, is unproven. On a step whose
//                      engine is person a person's own line counts too (ownStep), because that step is theirs to do,
//                      so a person who writes their records under its session proves it (EE-227). Once a person key
//                      is active, that line counts only when the signature it carries verifies (personLineCounts).
//   not-needed         only for a step with `consider` (EE-181): the run judged it not right for this business now,
//                      and says why. Reported as considered.
//   nothing-to-record  only for a step whose declared writes are all decisions/*: no decision was needed, and the run
//                      says why. Reported as reasoned. A judge step the judge answered (EE-256) records nothing to record
//                      too, and its evidence is its line in .naive/judge-answers.jsonl, named by hash in `judged`: the
//                      line must be in the log, or the step is unproven. A step a judge step's none settled cites the
//                      same line, and a step a rule in code settled (engine.by rule) is reasoned on its reason (EE-263).
//   skipped            the step was left out. It goes on the skipped ledger (packages/naive/src/engine/skipped.ts) and
//                      the run does not verify.
// A step with no result is missing, and the run does not verify. A run verifies when every step of its workflow is
// proven, considered or reasoned. A run that reports only step ids (`steps`, the older form) proves nothing.
//
// A run's step sessions are `run:<run id>/<step id>` (sessionOf). `naive workflow run` (packages/naive/src/engine/workflow-run.ts)
// sets each one, times each window itself and gathers the evidence from the log, so its runs are observed. A run
// recorded by hand with `naive due record --results` is reported: the evidence is still gathered from the log by
// session, but the window is the one the run states.
//
//   node packages/naive/src/engine/run-proof.ts <venture dir> [list] [--workflow <function>/<workflow>] [--json]
//   node packages/naive/src/engine/run-proof.ts <venture dir> verify <run id> [--json]
//   node packages/naive/src/engine/run-proof.ts <venture dir> chain [--json]
//   naive runs [list | verify <run id> | chain]
//
// chain checks the run log's hash chain (packages/naive/src/platform/run-chain.ts) and prints where it breaks. It exits
// 0 either way: packages/naive/src/checks/check-runs.ts is the check that fails on a break.
//
// The judge's review (EE-261): verify also asks, for each step with evidence, whether the records it wrote do what the
// step's sentence says (a Noul whose criteria are built from the step's do, and a completeness Score 0 to 4, in one
// request, engine/proof-review.questions.json, detector proof-review). Each step gets review { answer, p, completeness,
// line }, and the run a flags list of the steps it doubts. It never changes a verdict, which stays the authority. With
// no consent (judge.send with judge.set_by) or no judge, each review is not asked, with why.
//
// verifyRun is pure. Reading the venture is an Effect through VentureFs (EE-125). verify exits 1 on a run that does
// not verify, 2 on a bad call; a flag never changes the exit.

import { Effect } from "effect";
import { hasBlobEffect, readBlob } from "../core/blobs.ts";
import { CannotRun, Refused } from "../core/effect/errors.ts";
import type { NaiveError } from "../core/effect/errors.ts";
import { runMain, runSync } from "../core/effect/run.ts";
import { VentureFs } from "../core/effect/fs.ts";
import { personLineCounts, readIdentity, type IdentityStamp } from "../core/identity.ts";
import { entriesEffect, lineHash, type Entry } from "../core/provenance.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { noulCall, type NoulAnswer, type ScoreAnswer } from "../core/judge-protocol.ts";
import { question, questionsBeside } from "../core/judge-questions.ts";
import { answerLineHash, judge, judgeConsented, JudgeWithheld } from "./caching.ts";
import { criterionFor } from "./detectors.ts";
import { LOG as ANSWER_LOG } from "./judge-answers.ts";
import { functionOfAgent, functionWrites, within, workerOfAgent } from "./agents/reach.ts";
import { readRuns, routeMatches, workflowsOf, type DueWorkflow, type WorkflowRun } from "./due.ts";
import { chainText, checkRunChain } from "../platform/run-chain.ts";
import type { FunctionWorkflow } from "../records/types/records.d.ts";
import type { Instant } from "../platform/graph/machine.ts";
import { runStateOf, type RunSeen, type RunState } from "./kinds/workflow-run.ts";
import { joinsOf } from "./workflow-group.ts";
import { runsInFlight } from "./workflow-wait.ts";

export type Step = FunctionWorkflow["steps"][number];
export type StepStatus = "done" | "not-needed" | "nothing-to-record" | "skipped";
/** One step's result, as a run's package carries it. */
export type StepResult = {
  step: string;
  status: StepStatus;
  /** Why a step was left out, not needed or had nothing to record. Required for those. */
  why?: string;
  /** The session the step's writes were made under, `run:<run id>/<step id>`. */
  session?: string;
  /** The step's window. An observed run's runner sets both. */
  started?: string;
  ended?: string;
  /** The hash of each provenance line the step wrote. */
  evidence?: string[];
  /**
   * What the step's engine was (EE-254) and what ran it (EE-256): the judge, the agent harness, a person (nothing ran;
   * the step waits for one), a rule in code, or a child run (a `calls` step, whose work is the child's). Left out by a
   * run recorded before EE-256 or by hand.
   */
  engine?: { declared: string; by: "judge" | "agent" | "person" | "rule" | "child"; why?: string };
  /** For a step that calls another workflow: the child run it started, by its derived id, and how the child ended. */
  child?: { run: string; workflow: string; end: "finished" | "failed" | "abandoned" };
  /** For a judge step the judge answered, or a step its none settled: its site, the sha256 of its line in .naive/judge-answers.jsonl, and the call. */
  judged?: { site: string; line: string; call: string };
  /**
   * For a step a rerun carried from the run it reran (`naive workflow rerun`): that run. The result is the one that
   * run recorded, its `session` included, so the step is proven by the evidence it already had and nothing runs again.
   */
  carried?: { run: string };
};
export type StepVerdict = "proven" | "considered" | "reasoned" | "unproven" | "skipped" | "missing" | "not-allowed";
/**
 * The judge's review of one step's records (EE-261): whether they do what the step says (the Noul's probability read
 * against the proof-review detector's line) and how completely (a Score, 0 to 4), with the answer log line. It never
 * changes the verdict. Not asked, with why, when no person consented, there is no judge, or the step left no record.
 */
export type Review = { answer: "yes" | "no" | "unsure"; p: number; completeness: number | null; line: string | null } | { answer: "not asked"; why: string };
export type StepCheck = { step: string; verdict: StepVerdict; required: boolean; evidence: { hash: string; route: string | null; entity: string | null; activity: string | null; held: boolean }[]; problems: string[]; why: string | null; review?: Review };
/** `elsewhere`: a finished run another working copy recorded and a sync pull brought down (core/log-sync.ts); its
 *  evidence is that copy's provenance, so it settles when the workflow is due here and is proven where it ran. */
export type RunVerdict = "verified" | "unverified" | "not-finished" | "elsewhere";
export type RunCheck = {
  run: string; workflow: string; at: string; by: string; observed: boolean; verdict: RunVerdict;
  /** What the run was about, for a workflow that runs once per thing (`subject`), as the run line's `for` names it. */
  for?: string;
  /** The working copy that ran it, for a run whose verdict is `elsewhere`. */
  from?: string;
  /** For a child run: the parent run and the step that called it, as the run line names them. */
  parent?: { run: string; step: string };
  /** For a run a person reran from a step: the run it reran and the step it ran from, as the run line names them. */
  rerun?: { from: string; step: string };
  steps: StepCheck[]; problems: string[];
  counts: Record<StepVerdict, number>;
  /** Steps the judge's review doubts (EE-261), beside the verdict, which they never change. Present once reviewed. */
  flags?: string[];
  /**
   * The run's own state on the graph machine (EE-300, engine/kinds/workflow-run.ts): the events the run line and these
   * verdicts imply, admitted one by one. finished is the same claim as verified with nothing waiting on a person.
   */
  state: { s: RunState; waiting: readonly string[]; failed: string | null };
};
/** What verification reads of the venture, gathered once. */
export type ProofFacts = {
  byHash: ReadonlyMap<string, Entry>; blob: (_sha256: string) => boolean; brokenAt: string | null;
  /** The hash of every line of the judge answer log (answerLineHash), which a judge step's result cites. */
  answers?: ReadonlySet<string>;
  /**
   * The business's signing keys. Once a person key is active, a person's line counts only when its signature
   * verifies. Absent when the caller has not read them, and then a person's line counts as it did before.
   */
  identity?: IdentityStamp;
};

/** The session a run's step writes under. */
export const sessionOf = (run: string, step: string): string => `run:${run}/${step}`;

/**
 * The run id of the child a step calls: derived from the parent run and the step, never minted per attempt, so a
 * step picked up again finds the child it already started rather than starting a second one (the model's
 * OneChildPerStep, docs/design/models/workflows-as-effect/RunPlus.tla).
 */
export const childRunId = (run: string, step: string): string => `${run}/${step}`;
/** The provenance activities that put work down: a held draft counts as work done, marked held. */
export const WORK = new Set(["write", "draft", "accept", "merge", "rollback", "confirm"]);
const OK: ReadonlySet<StepVerdict> = new Set(["proven", "considered", "reasoned"]);
/** The time an open run opened before `opened` was kept, so a state is still folded for it. */
const EPOCH = "1970-01-01T00:00:00.000Z";
const zero = (): Record<StepVerdict, number> => ({ proven: 0, considered: 0, reasoned: 0, unproven: 0, skipped: 0, missing: 0, "not-allowed": 0 });

/**
 * The steps a rerun from `from` carries: the steps before it in the workflow's own order whose verdict in the run
 * being rerun settles (proven, considered or reasoned). Pure. A step at or after `from` is never carried, because
 * that is the step the person asked to run again, and nor is one the old run did not prove. `at` is null when the
 * workflow has no such step, which is the one thing the caller refuses.
 */
export function carriedSteps(steps: readonly Step[], check: RunCheck, from: string): { readonly at: number | null; readonly carried: readonly string[] } {
  const at = steps.findIndex((s) => s.id === from);
  if (at < 0) return { at: null, carried: [] };
  const settled = new Set(check.steps.filter((s) => OK.has(s.verdict)).map((s) => s.step));
  return { at, carried: steps.slice(0, at).map((s) => s.id).filter((id) => settled.has(id)) };
}

/** Whether a role may stand for the run's runner: the runner itself, or a digital worker deployed as the runner's function agent (EE-235). */
export function actsFor(runner: string, line: Entry): boolean {
  const id = line.agent?.id;
  if (runner === "person") return line.agent?.kind === "person";
  if (id === runner) return true;
  const fn = functionOfAgent(runner);
  return fn !== null && workerOfAgent(id)?.function === fn;
}

/** The routes a step's evidence may be written to: its declared writes, else its runner's write reach. */
export function allowedRoutes(step: Step, runner: string): string[] {
  if (step.writes?.length) return [...step.writes];
  const fn = functionOfAgent(runner) ?? workerOfAgent(runner)?.function ?? null;
  return fn ? functionWrites(fn) : ["decisions/*", "operations/handoff/*"];
}
/** Whether this line is the person's own work on their own step: a person's step is nobody's to do but theirs. */
export const ownStep = (step: Step, line: Entry): boolean => step.engine === "person" && line.agent?.kind === "person";
const fits = (route: string, patterns: readonly string[]) => patterns.some((p) => routeMatches(p, route) || within(route, p));
const decisionStep = (s: Step) => !!s.writes?.length && s.writes.every((w) => w === "decisions/*" || w === "decisions");

/** The verdict on one step's result. Pure. */
export function verifyStep(step: Step, result: StepResult | undefined, run: { run: string; by: string; started: string | null; at: string }, facts: ProofFacts): StepCheck {
  const required = !step.consider;
  const out = (verdict: StepVerdict, problems: string[] = [], evidence: StepCheck["evidence"] = []): StepCheck => ({ step: step.id, verdict, required, evidence, problems, why: result?.why ?? null });
  if (!result) return out("missing", [`the run gave no result for ${step.id}`]);
  const why = (result.why ?? "").trim();
  if (result.status === "skipped") return out("skipped", [why ? `left out: ${why}` : "left out, with no reason given"]);
  if (result.status === "not-needed") {
    if (!step.consider) return out("not-allowed", [`${step.id} is a required step, so it cannot be judged not needed: do it or skip it`]);
    return why.length >= 12 ? out("considered") : out("not-allowed", ["a step judged not needed must say why, against the step's own when"]);
  }
  if (result.status === "nothing-to-record") {
    // A judge step's evidence is its answer log line (EE-256), and so is the evidence of a step a judge step's none
    // settled (EE-263): the line must be in the log, or the step is unproven. A step a rule in code settled (the runner
    // says engine.by rule: nothing needed judging) is reasoned on its reason.
    const judged = result.judged;
    if (judged && !facts.answers?.has(judged.line)) return out("unproven", [`${step.id} cites the judge answer line ${judged.line.slice(0, 12)}, which .naive/judge-answers.jsonl does not hold`]);
    // A step that calls another workflow records nothing of its own: the work is the child run's, proven in the
    // child's own run line. It must name the child this run and this step derive, or it names someone else's run.
    const called = step.calls && result.engine?.by === "child" ? result.child ?? null : null;
    // A carried step was run by the run it was carried from, so its child's id is derived from that run, not this one.
    const parentOf = result.carried?.run ?? run.run;
    if (called && called.run !== childRunId(parentOf, step.id)) return out("not-allowed", [`${step.id} names the child run ${called.run}, and a child's id is derived from its parent run and step (${childRunId(parentOf, step.id)})`]);
    if (called && called.end !== "finished") return out("unproven", [`the child run ${called.run} of ${called.workflow} ${called.end}, so ${step.id} did not get its work done`]);
    if (!decisionStep(step) && !judged && !called && result.engine?.by !== "rule") return out("not-allowed", [`${step.id} does not only feed decisions, so it must leave evidence: nothing-to-record is for a step whose writes are all decisions/*, a step whose judge answer line is logged, a step a rule in code settled, or a step whose child run did the work`]);
    return why.length >= 12 ? out("reasoned") : out("not-allowed", ["nothing-to-record must say why no decision was needed"]);
  }
  const session = result.session ?? sessionOf(run.run, step.id);
  const from = result.started ?? run.started, to = result.ended ?? run.at;
  const routes = allowedRoutes(step, run.by);
  const problems: string[] = [];
  const evidence: StepCheck["evidence"] = [];
  const hashes = result.evidence ?? [];
  if (!hashes.length) problems.push(`no evidence: the step wrote nothing through the router under session ${session}`);
  for (const h of hashes) {
    const line = facts.byHash.get(h);
    if (!line) { problems.push(`${h.slice(0, 12)} is no line of this venture's provenance log`); continue; }
    evidence.push({ hash: h, route: line.route ?? null, entity: line.entity ?? null, activity: line.activity, held: line.activity === "draft" });
    const where = `${line.entity} (${h.slice(0, 12)})`;
    if (!WORK.has(line.activity)) problems.push(`${where} is a ${line.activity}, which puts no work down`);
    if (line.agent?.session !== session) problems.push(`${where} was written under session ${line.agent?.session ?? "none"}, not ${session}`);
    if (!actsFor(run.by, line) && !ownStep(step, line)) problems.push(`${where} was written by ${line.agent?.id ?? line.agent?.kind ?? "nobody named"}, not ${run.by}${step.engine === "person" ? ", a person" : ""} or a worker of its function`);
    if (from && Date.parse(line.at) < Date.parse(from)) problems.push(`${where} was written at ${line.at}, before the step started at ${from}`);
    if (to && Date.parse(line.at) > Date.parse(to)) problems.push(`${where} was written at ${line.at}, after the step ended at ${to}`);
    if (!line.route) problems.push(`${where} did not go through the router`);
    else if (!fits(line.route, routes)) problems.push(`${where} went to ${line.route}, which the step may not write (${routes.join(", ")})`);
    if (!line.sha256 || !facts.blob(line.sha256)) problems.push(`${where} names bytes the blob store does not hold`);
    if (facts.brokenAt !== null && Date.parse(line.at) >= Date.parse(facts.brokenAt)) problems.push(`${where} sits after a break in the provenance chain at ${facts.brokenAt}`);
    const signature = personLineCounts(line, facts.identity);
    if (signature) problems.push(`${where}: ${signature}`);
  }
  return problems.length ? out("unproven", problems, evidence) : out("proven", [], evidence);
}

/**
 * What a run line and the verdicts on its steps say the run did, in the shape the workflow-run kind folds into
 * events (engine/kinds/workflow-run.ts). Pure. A run that claims done and shows no checked step claimed nothing the
 * machine can read, so it is read as failed. `naive runs show` and the run event stream read the run through this.
 */
export function runSeen(run: WorkflowRun, steps: readonly StepCheck[]): RunSeen & { at: Instant } {
  const person = new Set((run.results ?? []).filter((r) => r.engine?.by === "person").map((r) => r.step));
  return {
    outcome: run.outcome === "done" && steps.length === 0 ? "failed" : run.outcome,
    steps: steps.map((s) => ({ step: s.step, verdict: s.verdict, person: s.verdict === "skipped" && person.has(s.step) })),
    at: run.at as Instant,
  };
}

/** The verdict on one run against its workflow. Pure. */
export function verifyRun(run: WorkflowRun, workflow: DueWorkflow | undefined, facts: ProofFacts): RunCheck {
  const check = verifyRunChecks(run, workflow, facts);
  // A step after a parallel group names the group's steps, which the kind's `group-joined` guard holds it to.
  const joins = joinsOf(workflow?.steps ?? []);
  const seen = runSeen(run, check.steps);
  // A step that called another workflow names its child, which the kind reads as one child started and ended.
  const children = new Map((run.results ?? []).flatMap((r) => (r.child ? [[r.step, { run: r.child.run, end: r.child.end }] as const] : [])));
  // A rerun carried these steps from the run it reran, so they settle on the rerun itself and fire no step of their own.
  const carried = new Set((run.results ?? []).filter((r) => r.carried).map((r) => r.step));
  const st = runStateOf({
    ...seen,
    ...(run.rerun ? { rerun: run.rerun } : {}),
    steps: seen.steps.map((s) => ({
      ...s,
      after: joins.get(s.step) ?? [],
      ...(children.has(s.step) ? { child: children.get(s.step) } : {}),
      ...(carried.has(s.step) ? { carried: true } : {}),
    })),
  });
  return { ...check, state: { s: st.s, waiting: st.data.waiting, failed: st.data.failed } };
}

function verifyRunChecks(run: WorkflowRun, workflow: DueWorkflow | undefined, facts: ProofFacts): Omit<RunCheck, "state"> {
  const id = run.run ?? `${run.workflow}${run.for ? `#${run.for}` : ""}@${run.at}`;
  const base = { run: id, workflow: run.workflow, ...(run.for ? { for: run.for } : {}), ...(run.parent ? { parent: run.parent } : {}), ...(run.rerun ? { rerun: run.rerun } : {}), at: run.at, by: run.by, observed: run.observed === true };
  if (run.outcome !== "done") return { ...base, verdict: "not-finished", steps: [], problems: [`the run ${run.outcome === "failed" ? "failed" : "was skipped by a person"}, so it claims no step`], counts: zero() };
  if (run.rechained_from) return { ...base, from: run.rechained_from.working_copy, verdict: "elsewhere", steps: [], problems: [], counts: zero() };
  if (!workflow) return { ...base, verdict: "unverified", steps: [], problems: [`${run.workflow} is not a workflow of this venture's functions`], counts: zero() };
  if (!run.results) {
    return { ...base, verdict: "unverified", steps: [], counts: zero(),
      problems: [run.steps ? `the run names the steps it finished (${run.steps.join(", ") || "none"}) but gives no result or evidence for any of them, so nothing is proven` : "the run gives no step results, so nothing is proven"] };
  }
  const byStep = new Map(run.results.map((r) => [r.step, r]));
  const steps = (workflow.steps ?? []).map((s) => verifyStep(s, byStep.get(s.id), { run: id, by: run.by, started: run.started ?? null, at: run.at }, facts));
  const known = new Set((workflow.steps ?? []).map((s) => s.id));
  const problems = [
    ...run.results.filter((r) => !known.has(r.step)).map((r) => `a result names ${r.step}, which is no step of ${run.workflow}`),
    ...steps.filter((s) => !OK.has(s.verdict)).map((s) => `${s.step}: ${s.verdict}${s.problems.length ? `, ${s.problems[0]}` : ""}`),
  ];
  const counts = zero();
  for (const s of steps) counts[s.verdict]++;
  return { ...base, verdict: problems.length ? "unverified" : "verified", steps, problems, counts };
}

/** The first line whose hash does not chain from the line before, as its time, or null when the chain holds. Pure. */
export function chainBreak(lines: readonly Entry[]): string | null {
  // As check-provenance.ts reads it: the first line chains from "genesis", each next from the hash before it.
  let prev = "genesis";
  for (const l of lines) {
    if (l.prev !== prev || l.hash !== lineHash(l.prev ?? "", l as unknown as Record<string, unknown>)) return l.at ?? "";
    prev = l.hash ?? "";
  }
  return null;
}

/** The hashes of the provenance lines one step wrote, by its session, in log order. Pure. */
export const evidenceFor = (lines: readonly Entry[], session: string): string[] => lines.filter((l) => l.agent?.session === session && WORK.has(l.activity) && l.hash).map((l) => l.hash as string);

/** What verification reads of a venture: its provenance lines by hash, its blob store and where the chain breaks. */
export const proofFacts = Effect.fn("proofFacts")(function* (dir: string): Effect.fn.Return<ProofFacts, NaiveError, "naive/VentureFs"> {
  const lines = yield* entriesEffect(dir);
  const shas = [...new Set(lines.map((l) => l.sha256).filter((s): s is string => typeof s === "string"))];
  const held = new Set<string>();
  for (const s of shas) if (yield* hasBlobEffect(dir, s)) held.add(s);
  const fs = yield* VentureFs, log = ventureFile(dir, ANSWER_LOG);
  const text = (yield* fs.exists(log)) ? yield* fs.readText(log).pipe(Effect.orElseSucceed(() => "")) : "";
  const answers = new Set(text.split("\n").filter(Boolean).map(answerLineHash));
  const ident = yield* readIdentity(dir);
  return { byHash: new Map(lines.filter((l) => l.hash).map((l) => [l.hash as string, l])), blob: (s) => held.has(s), brokenAt: chainBreak(lines), answers, identity: { keys: ident.keys, business: ident.business } };
});

/** Every run in the venture's log, checked, oldest first; with `workflow`, that workflow's only. */
export const verifyRuns = Effect.fnUntraced(function* (dir: string, workflow?: string): Effect.fn.Return<RunCheck[], NaiveError, "naive/VentureFs"> {
  const flows = new Map((yield* workflowsOf(dir)).map((w) => [`${w.function}/${w.id}`, w]));
  const facts = yield* proofFacts(dir);
  return (yield* readRuns(dir)).filter((r) => workflow === undefined || r.workflow === workflow).map((r) => verifyRun(r, flows.get(r.workflow), facts));
});

/** One run, checked, by its id. */
export const verifyRunById = Effect.fnUntraced(function* (dir: string, id: string): Effect.fn.Return<RunCheck, NaiveError, "naive/VentureFs"> {
  const hit = (yield* verifyRuns(dir)).filter((r) => r.run === id);
  if (!hit.length) return yield* new Refused({ rule: "known-run", message: `the venture's run log has no run ${id}`, hint: "naive runs lists them" });
  return hit[hit.length - 1];
});

/**
 * The venture's runs in flight as checks: a run still open in `.naive/durable-runs/` that has written no line yet.
 * It claims no step, because a line is written only once every step has a result (the model's HonestRunRecorded in
 * docs/design/models/workflow-run/WorkflowWait.tla), and its state is the run kind's own: waiting on the person's
 * steps whose decisions nobody has answered, else running. So a run that waits on a person reads as waiting in
 * `naive runs`, and not as a run that never started.
 */
export const inFlightChecks = Effect.fnUntraced(function* (dir: string, workflow?: string): Effect.fn.Return<RunCheck[], NaiveError, "naive/VentureFs"> {
  const flight = yield* runsInFlight(dir);
  if (!flight.length) return [];
  const recorded = new Set((yield* readRuns(dir)).map((r) => r.run).filter((r): r is string => typeof r === "string"));
  const out: RunCheck[] = [];
  for (const r of flight) {
    if (recorded.has(r.run) || (workflow !== undefined && r.workflow !== workflow)) continue;
    const state = runStateOf({ outcome: "done", open: true, at: (r.opened || EPOCH) as Instant, steps: r.waiting.map((w) => ({ step: w.step, verdict: "skipped" as StepVerdict, person: true })) });
    out.push({
      run: r.run,
      workflow: r.workflow,
      ...(r.for ? { for: r.for } : {}),
      at: r.opened,
      by: r.by || "the runner",
      observed: true,
      verdict: "not-finished",
      steps: [],
      counts: zero(),
      problems: [r.waiting.length
        ? `the run ${r.waiting.map((w) => `waits on ${w.step} (answer ${w.decision}, ${w.status})`).join(", ")}, and records no line until every step has a result`
        : "the run is open and has recorded no line yet"],
      state: { s: state.s, waiting: state.data.waiting, failed: state.data.failed },
    });
  }
  return out;
});

/** A record with what may not reach a model kept out: none for a private or sensitive record, else its private fields dropped. Pure. */
export function shareable(record: unknown): unknown {
  if (!record || typeof record !== "object" || Array.isArray(record)) return record;
  const r = record as Record<string, unknown> & { private_fields?: unknown };
  if (r.private === true || r.sensitive === true) return null;
  const hidden = new Set(Array.isArray(r.private_fields) ? r.private_fields.filter((f): f is string => typeof f === "string") : []);
  return Object.fromEntries(Object.entries(r).filter(([k]) => !hidden.has(k) && k !== "private_fields"));
}

const REVIEW = questionsBeside(import.meta.url, "proof-review");
/** The completeness level at or below which a yes is still flagged: barely or not at all. */
const THIN = 1;

/** The state one step's review reads: the step's sentence and the records it wrote, from the blob store, shareable. */
function reviewState(dir: string, step: Step, s: StepCheck, byHash: ReadonlyMap<string, Entry>): { step: string; records: { record: string | null; route: string | null; body: unknown }[] } {
  const records = s.evidence.flatMap((e) => {
    const sha = byHash.get(e.hash)?.sha256;
    const bytes = sha ? readBlob(dir, sha) : null;
    let body: unknown = null;
    try { body = bytes ? shareable(JSON.parse(bytes.toString("utf8"))) : null; } catch { body = bytes ? bytes.toString("utf8").slice(0, 4000) : null; }
    return body === null ? [] : [{ record: e.entity, route: e.route, body }];
  });
  return { step: step.do, records };
}

/** The flags from a reviewed run: each step the judge doubts, in step order. Pure. */
export const reviewFlags = (steps: readonly StepCheck[]): string[] => steps.flatMap((s) => {
  const r = s.review;
  if (!r || r.answer === "not asked") return [];
  if (r.answer === "yes" && (r.completeness === null || r.completeness > THIN)) return [];
  const what = r.answer === "yes" ? "says the records do what the step says but barely" : r.answer === "no" ? "says the records do not do what the step says" : "is unsure the records do what the step says";
  return [`${s.step}: the judge ${what} (p ${r.p.toFixed(2)}${r.completeness !== null ? `, completeness ${r.completeness} of 4` : ""}), beside a code verdict of ${s.verdict}`];
});

/**
 * Adds the judge's review to a checked run (EE-261): for each step with evidence, one request asks whether its records
 * do what the step's sentence says and how completely. The verdicts are not touched. Only when a person consented
 * (send, else judge.send with judge.set_by); otherwise each step's review is not asked, with why.
 */
export async function reviewRun(dir: string, check: RunCheck, workflow: DueWorkflow | undefined, { send }: { send?: boolean } = {}): Promise<RunCheck> {
  const byStep = new Map((workflow?.steps ?? []).map((s) => [s.id, s]));
  const consented = send ?? judgeConsented(dir);
  const byHash = consented ? new Map(runSync(entriesEffect(dir)).filter((l) => l.hash).map((l) => [l.hash as string, l])) : new Map<string, Entry>();
  const c = criterionFor(dir, REVIEW.detector)?.criterion;
  const line = { yes: c?.yes ?? REVIEW.line.yes, no: c?.no ?? REVIEW.line.no ?? 1 - REVIEW.line.yes };
  const steps: StepCheck[] = [];
  for (const s of check.steps) {
    const step = byStep.get(s.step);
    if (!step || !s.evidence.length) { steps.push(s); continue; }
    if (!consented) { steps.push({ ...s, review: { answer: "not asked", why: "no person has let a judgment's state leave the machine (judge.send with judge.set_by in naive.config.json)" } }); continue; }
    const state = reviewState(dir, step, s, byHash);
    if (!state.records.length) { steps.push({ ...s, review: { answer: "not asked", why: "the blob store holds none of the step's records in a form that may be shared" } }); continue; }
    try {
      const j = await judge(dir, { state, questions: { does: question(REVIEW, "does", { do: step.do }), completeness: question(REVIEW, "completeness", { do: step.do }) } }, { site: REVIEW.site, send: consented });
      const does = j.answers.does as NoulAnswer | undefined, full = j.answers.completeness as ScoreAnswer | undefined;
      if (!does) { steps.push({ ...s, review: { answer: "not asked", why: "the judge left the question unanswered" } }); continue; }
      steps.push({ ...s, review: { answer: noulCall(does.noul, line), p: does.noul, completeness: full ? full.score : null, line: j.line } });
    } catch (e) {
      steps.push({ ...s, review: { answer: "not asked", why: e instanceof JudgeWithheld ? (e.reason === "no-judge" ? "there is no judge (NAIVE_JUDGE_CMD on a laptop, the host's judge hook when hosted)" : "no person has let a judgment's state leave the machine") : `the judge failed: ${e instanceof Error ? e.message : String(e)}` } });
    }
  }
  return { ...check, steps, flags: reviewFlags(steps) };
}

const reviewText = (r: Review | undefined): string => !r ? "" : r.answer === "not asked" ? `\n      review: not asked (${r.why})` : `\n      review: ${r.answer} at ${r.p.toFixed(2)}${r.completeness !== null ? `, completeness ${r.completeness} of 4` : ""}${r.line ? `, answer line ${r.line.slice(0, 12)}` : ""}`;

const mark = (v: StepVerdict) => (OK.has(v) ? "✓" : v === "skipped" || v === "missing" ? "○" : "✗");
export const runText = (r: RunCheck): string => [
  `${r.verdict === "verified" ? "verified" : r.verdict === "not-finished" ? "not finished" : r.verdict === "elsewhere" ? `proven in working copy ${r.from ?? "another"}` : "NOT VERIFIED"}  ${r.workflow}${r.for ? ` for ${r.for}` : ""}  run ${r.run}  ${r.at.slice(0, 16)}  by ${r.by}${r.observed ? " (observed)" : " (reported)"}  state ${r.state.s}${r.state.waiting.length ? ` on ${r.state.waiting.join(", ")}` : ""}${r.state.failed ? ` at ${r.state.failed}` : ""}`,
  ...r.steps.map((s) => `  ${mark(s.verdict)} ${s.step}: ${s.verdict}${s.evidence.length ? `, ${s.evidence.length} line${s.evidence.length === 1 ? "" : "s"}${s.evidence.some((e) => e.held) ? " (held for a person)" : ""}` : ""}${s.problems.length ? `\n      ${s.problems.join("\n      ")}` : s.why && s.verdict !== "proven" ? `\n      ${s.why}` : ""}${reviewText(s.review)}`),
  ...(r.steps.length ? [] : r.problems.map((p) => `  ${p}`)),
  ...(r.flags?.length ? ["  flags from the judge's review (the verdict above stands):", ...r.flags.map((f) => `    ${f}`)] : []),
].join("\n");

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const [dir, cmd = "list", id] = args.filter((a, i) => !a.startsWith("--") && args[i - 1] !== "--workflow");
  const json = args.includes("--json");
  const flag = (k: string) => (args.includes(k) ? args[args.indexOf(k) + 1] : undefined);
  if (!dir || !["list", "verify", "chain"].includes(cmd) || (cmd === "verify" && !id)) {
    console.error("usage: node packages/naive/src/engine/run-proof.ts <venture dir> [list] [--workflow <function>/<workflow>] [--json]\n       node packages/naive/src/engine/run-proof.ts <venture dir> verify <run id> [--json]\n       node packages/naive/src/engine/run-proof.ts <venture dir> chain [--json]");
    process.exit(2);
  }
  await runMain(Effect.gen(function* () {
    if (cmd === "chain") {
      const v = checkRunChain(yield* readRuns(dir));
      console.log(json ? JSON.stringify(v, null, 2) : chainText(v));
      return;
    }
    if (cmd === "verify") {
      const checked = yield* verifyRunById(dir, id as string);
      const flow = (yield* workflowsOf(dir)).find((w) => `${w.function}/${w.id}` === checked.workflow);
      const r = yield* Effect.promise(() => reviewRun(dir, checked, flow));
      console.log(json ? JSON.stringify(r, null, 2) : runText(r));
      if (r.verdict !== "verified" && r.verdict !== "elsewhere") process.exitCode = 1;
      return;
    }
    const all = [...yield* verifyRuns(dir, flag("--workflow")), ...yield* inFlightChecks(dir, flag("--workflow"))];
    if (json) { console.log(JSON.stringify(all, null, 2)); return; }
    if (!all.length) { console.log("no runs recorded and none in flight"); return; }
    for (const r of all) console.log(runText(r));
  }).pipe(Effect.catchTag("ParseError", (e) => Effect.fail(new CannotRun({ message: `the venture's run log or provenance log cannot be read: ${e.message}`, cause: e })))));
}
