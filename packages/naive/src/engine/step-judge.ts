// Judge steps in an observed workflow run (EE-256, EE-263, docs/design/JEV_IN_NAIVE_2026-11-28.md build items 4 and 10).
// A step whose engine is judge (EE-254) is asked through the one judge seam (judgeEffect in
// packages/naive/src/engine/caching.ts), not handed to the agent harness: the runner looks up the step's judge site in
// SITES, the site's code looks first and either settles the step by a rule (nothing to judge, no judge asked) or builds
// the state and the questions, every question asked over one state in one request (a staged site asks again with what
// the last request answered), and the site reads the answers against the line of the step's detector into a call and
// the task of the step that acts on it. Arithmetic, dates, counts and string equality stay in the site's code.
//
//   site              what it judges                                    module
//   feed-decisions    which open decision a run's findings bear on      here (feed-decisions.questions.json)
//   bug-triage, pipeline-stages, lead-screen, compliance-duties, postmortem-trigger, bet-screen
//                     the weekly reviews (EE-263)                        packages/naive/src/engine/weekly-judges.ts
//   citation-check    whether each record a run's words cite supports    packages/naive/src/engine/judge-sites.ts
//                     them, after the string check in citations.ts
//   case-triage       the new support cases' labels and route            packages/naive/src/engine/judge-sites.ts
//   spend-match       which spend lines pay for which connected tool     packages/naive/src/engine/judge-sites.ts
//   step-criteria     a step whose questions are written inline: whether packages/naive/src/engine/judge-sites.ts
//                     what the run wrote already meets the criterion
//
// The step that takes the call is `<id>-write` when the workflow has one; else the judge step itself when the step
// declares writes or raises, or its site always acts itself (citation-check, step-criteria); else the step right after
// (EE-263). A call of none settles the step that takes it as nothing to record and starts no agent; for a screen site
// (postmortem-trigger) a none settles every later step of the run, because the work it screens is not needed. Any other
// call hands the taker the site's task: a generate step runs with it, a person's step waits for a person with it on naive
// skipped, and a judge step that takes its own call runs its agent with the task, citing the answer line, because the
// writes it declares are an agent's (filing the open decisions a citation check sends back, writing a triaged case).
//
// feed-decisions (364 steps):
//
//   state     the records this run wrote in its earlier steps (the findings), each with private fields kept out, and
//             the venture's open decision records, ranked, each id with its question and current answer
//   questions decision, a Choice over the open decision ids with a none option; effect, a Choice of confirms, changes
//             or unrelated; none, a companion Noul
//   call      match   the decision Choice names an open decision at or above the yes line and the companion Noul is
//                     at or below the no line: the write step runs as generate and attaches the finding there
//             none    the companion Noul is at or above the yes line and no decision is picked above it, or none is
//                     picked above it: nothing to record, and the write step records nothing to record too
//             unsure  anything between: the write step runs as generate, told the judge was unsure, or waits for a
//                     person when its engine is person
//
// No open decision, or no finding, is a rule: code records nothing to record and no judge is asked. A judge step writes
// nothing, so its result is nothing-to-record with a reason naming the judge answer log line by hash, which run proof
// checks against .naive/judge-answers.jsonl (packages/naive/src/engine/run-proof.ts). With no judge, no consent, a
// judge that fails, a site that cannot read the venture, or a question file whose site has no entry here, the outcome is
// a fallback and the runner hands the step to the agent as before, saying why. Only a person decides: a call proposes,
// attaches or screens, it never decides.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Effect, Result } from "effect";
import { describe } from "../core/effect/run.ts";
import type { NaiveError } from "../core/effect/errors.ts";
import { CHOICE_OPTIONS, noulCall, type ChoiceAnswer, type JudgeAnswer, type JudgeQuestion, type NoulAnswer } from "../core/judge-protocol.ts";
import { loadQuestions, question, type QuestionFile } from "../core/judge-questions.ts";
import { judgeEffect, JudgeWithheld } from "./caching.ts";
import { decisions } from "./decisions.ts";
import { criterionFor } from "./detectors.ts";
import type { DueWorkflow } from "./due.ts";
import type { Step, StepResult } from "./run-proof.ts";
import { findingsEffect, inlineFile, STEP_SITES, trimmed } from "./judge-sites.ts";
import { WEEKLY_SITES } from "./weekly-judges.ts";
import { now } from "../platform/clock.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
/** The feed-decisions site, by its question file's site. */
export const FEED = "feed-decisions";
/** The label of the decision Choice's none option. */
export const NONE = "none";
/** At most this many requests for one staged step: a guard, since every stage descends one level of a finite tree. */
const MAX_STAGES = 6;

/** The line in force at a step: its detector's, else its question file's. */
export type Line = { yes: number; no: number };
/** One request: one state and every question over it. */
export type Ask = { state: unknown; questions: Record<string, JudgeQuestion> };
/** What a site's code read from the answers: the call (none settles the taker), its probability, what the judge said, and the taker's task. */
export type Verdict = { call: string; p: number; said: string; task: string };
/**
 * A site's work for one step once code has looked: a rule that settles it with no judge, or the first request, the
 * next request from the answers so far (a staged site), and how to read the answers.
 */
export type Prepared =
  | { rule: string; call?: string; task?: string }
  | { ask: Ask; next?: (_answers: Readonly<Record<string, JudgeAnswer>>, _line: Line) => Ask | null; read: (_answers: Readonly<Record<string, JudgeAnswer>>, _line: Line) => Verdict };
/** What a site is told of the step it judges: the venture, the run, the step, the workflow, and when the workflow last finished. */
export type SiteContext = { dir: string; run: string; step: Step; flow: DueWorkflow | null; since: string | null; file: QuestionFile };
/**
 * A judge site the runner builds a state for. Its code looks with plain reads, or as an Effect over VentureFs. A
 * screen's none settles every later step of the run; a site that acts itself hands every call to the judge step's own
 * agent (self).
 */
export type JudgeSite = { prepare: (_ctx: SiteContext) => Prepared | Effect.Effect<Prepared, NaiveError, "naive/VentureFs">; screen?: boolean; self?: boolean };

/** What a judge step hands the step that takes its call. */
export type Handoff = { from: string; site: string; call: string; p: number; line: string | null; why: string; task: string; to: string | null; rest: boolean };
/**
 * A judge step's outcome: its result and the call it hands on; or a call the step takes itself, so its agent runs it
 * with the task, citing the answer line when the judge was asked; or a fallback to the agent with why.
 */
export type JudgeStepOutcome =
  | { kind: "judged"; result: StepResult; handoff: Handoff }
  | { kind: "act"; task: string; why: string; judged: StepResult["judged"] | null }
  | { kind: "fallback"; why: string };
/** The write step named for a judge step. */
export const writeStepOf = (judgeStep: string): string => `${judgeStep}-write`;
/**
 * The step that takes a judge step's call: `<id>-write` when the workflow has one; else the judge step itself when its
 * site acts itself or the step declares writes or raises, which are an agent's; else the step right after it. Pure.
 */
export function takerOf(step: Step, flow: DueWorkflow | null, self = false): string | null {
  const steps = flow?.steps ?? [];
  if (!steps.length || steps.some((s) => s.id === writeStepOf(step.id))) return writeStepOf(step.id);
  if (self || step.writes?.length || step.raises?.length) return step.id;
  const i = steps.findIndex((s) => s.id === step.id);
  return i >= 0 && i + 1 < steps.length ? steps[i + 1].id : null;
}

/** Why the judge was not asked or failed, in words a result carries. Pure. */
export function withheldWhy(e: unknown): string {
  if (e instanceof JudgeWithheld) return e.reason === "no-judge" ? "there is no judge (NAIVE_JUDGE_CMD on a laptop, the host's judge hook when hosted)" : "no person has let a judgment's state leave the machine (judge.send with judge.set_by in naive.config.json)";
  return `the judge failed: ${e instanceof Error ? e.message : String(e)}`;
}

/** The feed-decisions call from the answers and the line in force. Pure. */
export function feedCall(a: Readonly<Record<string, JudgeAnswer>>, line: Line): { call: "match" | "none" | "unsure"; decision: string | null; effect: string | null; p: number } {
  const d = a.decision as ChoiceAnswer | undefined, n = a.none as NoulAnswer | undefined, e = a.effect as ChoiceAnswer | undefined;
  if (!d || !n) return { call: "unsure", decision: null, effect: null, p: 0 };
  const picked = d.choice !== NONE && d.confidence >= line.yes;
  const companion = noulCall(n.noul, line);
  const unrelated = e?.choice === "unrelated" && e.confidence >= line.yes;
  const effect = e && e.confidence >= line.yes ? e.choice : null;
  if (picked && companion === "no" && !unrelated) return { call: "match", decision: d.choice, effect, p: Math.min(d.confidence, 1 - n.noul) };
  if (companion === "yes" && !picked) return { call: "none", decision: null, effect: null, p: n.noul };
  if (d.choice === NONE && d.confidence >= line.yes && companion !== "no") return { call: "none", decision: null, effect: null, p: d.confidence };
  return { call: "unsure", decision: d.choice === NONE ? null : d.choice, effect, p: d.confidence };
}

/**
 * The open decisions a finding may bear on: decision records (decisions/*), which the write step attaches evidence to,
 * not the foundation statements or the root, highest ranked first, at most what one Choice holds beside none.
 */
export function openDecisions(dir: string): { id: string; question: string; answer: string | null }[] {
  return decisions(dir).decisions
    .filter((d) => d.status === "open" && d.source === "file" && d.id !== NONE)
    .slice(0, CHOICE_OPTIONS.max - 1)
    .map((d) => ({ id: d.id, question: d.question, answer: d.answer ?? null }));
}

/** What the write step is told of a feed-decisions call. Pure. */
export function feedTask(from: string, v: ReturnType<typeof feedCall>, said: string): string {
  if (v.call === "match") return `The judge step ${from} matched this run's findings to the open decision ${v.decision} (at ${v.p.toFixed(2)}${v.effect ? `; effect: ${v.effect}` : ""}). Attach the findings there as evidence${v.effect === "changes" ? ", and raise the change to your lead, because only a person decides" : ""}. Do not decide the decision.`;
  return `The judge step ${from} was unsure which open decision this run's findings bear on (${said}). Read the open decisions yourself, attach a finding only where it clearly bears on one, and record nothing to record when none does.`;
}

const feedSite: JudgeSite = {
  prepare: Effect.fnUntraced(function* ({ dir, run, step, file }) {
    const open = openDecisions(dir);
    if (!open.length) return { rule: "the venture has no open decision, so no finding of this run can bear on one; code decided it and no judge was asked" };
    const findings = (yield* findingsEffect(dir, run)).map((f) => ({ ...f, body: trimmed(f.body) }));
    if (!findings.length) return { rule: "this run wrote no record before this step, so there is no finding to match; code decided it and no judge was asked" };
    const options = Object.fromEntries([...open.map((d) => [d.id, d.answer ? `${d.question} (current answer: ${d.answer})` : d.question]), [NONE, "The findings bear on none of these decisions"]]);
    return {
      ask: { state: { findings, decisions: open }, questions: { decision: question(file, "decision", { decisions: options }), effect: question(file, "effect"), none: question(file, "none") } },
      read: (answers, line) => {
        const v = feedCall(answers, line);
        const said = v.call === "match" ? `the judge matched the findings to ${v.decision} at ${v.p.toFixed(2)}${v.effect ? `, which they ${v.effect === "changes" ? "change" : v.effect === "confirms" ? "confirm" : "bear on not at all"}` : ""}`
          : v.call === "none" ? `the judge found no open decision the findings bear on, at ${v.p.toFixed(2)}`
          : `the judge was unsure which open decision the findings bear on (top ${v.decision ?? NONE} at ${v.p.toFixed(2)}, between the lines ${line.no} and ${line.yes})`;
        return { call: v.call, p: v.p, said, task: feedTask(step.id, v, said) };
      },
    };
  }),
};

/** Every judge site the runner builds a state for, by its question file's site. */
export const SITES: Readonly<Record<string, JudgeSite>> = { [FEED]: feedSite, ...WEEKLY_SITES, ...STEP_SITES };

/** When the workflow last finished a run, from the run log, or null before its first. */
function lastFinished(dir: string, flow: DueWorkflow | null): string | null {
  if (!flow) return null;
  const f = join(dir, ".naive", "workflow-runs.jsonl");
  if (!existsSync(f)) return null;
  const key = `${flow.function}/${flow.id}`;
  let at: string | null = null;
  for (const l of readFileSync(f, "utf8").split("\n")) {
    if (!l.trim()) continue;
    try { const r = JSON.parse(l) as { workflow?: string; outcome?: string; at?: string }; if (r.workflow === key && r.outcome === "done" && r.at && (!at || r.at > at)) at = r.at; } catch { /* a torn line is not a run */ }
  }
  return at;
}

const short = (h: string | null) => (h ? h.slice(0, 12) : "none");

/** One request after another through the judge seam, while the site stages them: every answer and every answer line. */
const askAll = Effect.fnUntraced(function* (dir: string, site: string, first: Ask, next: ((_a: Readonly<Record<string, JudgeAnswer>>, _l: Line) => Ask | null) | undefined, line: Line) {
  const answers: Record<string, JudgeAnswer> = {};
  const lines: string[] = [];
  let ask: Ask | null = first;
  for (let i = 0; ask && i < MAX_STAGES; i++) {
    const answered = yield* judgeEffect(dir, ask, { site });
    Object.assign(answers, answered.answers);
    if (answered.line) lines.push(answered.line);
    ask = next ? next(answers, line) : null;
  }
  return { answers, lines };
});

/**
 * Runs one judge step through the judge seam. Gives the step's result and its handoff, a call the step takes itself, or
 * a fallback with why the agent must run it instead. `run` is the run id and `flow` the workflow, which names the step
 * that takes the call; the step's window is timed here.
 */
export const judgeStepEffect = Effect.fn("judgeStep")(function* (dir: string, step: Step, run: string, session: string, flow: DueWorkflow | null = null): Effect.fn.Return<JudgeStepOutcome, never, "naive/VentureFs" | "naive/Judge"> {
  const q = step.judge?.questions;
  const file = typeof q === "string" ? loadQuestions(join(repo, q)) : inlineFile(step);
  if (!file) return { kind: "fallback", why: "its inline questions include a Score, a Box or a Choice whose options come from records, which the runner builds no state for (not built)" };
  const site = SITES[file.site];
  if (!site) return { kind: "fallback", why: `the runner builds no state for the judge site ${file.site} yet (not built)` };
  const started = now().toISOString();
  const c = criterionFor(dir, step.judge?.detector ?? file.detector)?.criterion;
  const line: Line = { yes: c?.yes ?? file.line.yes, no: c?.no ?? file.line.no ?? 1 - file.line.yes };
  const to = takerOf(step, flow, site.self);
  const self = to === step.id;
  const base = { step: step.id, session, started, engine: { declared: "judge" as const, by: "rule" as const } };
  const ctx: SiteContext = { dir, run, step, flow, since: lastFinished(dir, flow), file };
  const made = site.prepare(ctx);
  const read = yield* Effect.result(Effect.isEffect(made) ? made : Effect.succeed(made));
  if (Result.isFailure(read)) return { kind: "fallback", why: `the judge site ${file.site} could not read the venture: ${describe(read.failure)}` };
  const prepared = read.success;
  if ("rule" in prepared) {
    const why = prepared.rule, call = prepared.call ?? "none", task = prepared.task ?? "";
    if (self && call !== "none") return { kind: "act", task, why: `no judge was asked: ${why}`, judged: null };
    return { kind: "judged", result: { ...base, status: "nothing-to-record", why, ended: now().toISOString() }, handoff: { from: step.id, site: file.site, call, p: 1, line: null, why, task, to: self ? null : to, rest: !!site.screen && call === "none" } };
  }
  const asked = yield* Effect.result(askAll(dir, file.site, prepared.ask, prepared.next, line));
  if (Result.isFailure(asked)) return { kind: "fallback", why: withheldWhy(asked.failure) };
  const { answers, lines } = asked.success;
  const v = prepared.read(answers, line);
  const first = lines[0] ?? null;
  const cited = lines.length > 1 ? `answer lines ${lines.map(short).join(", ")}` : `answer line ${short(first)}`;
  const judged = first ? { site: file.site, line: first, call: v.call } : null;
  if (self && v.call !== "none") return { kind: "act", task: v.task, why: `${v.said}; ${cited} of .naive/judge-answers.jsonl, and the step's own writes act on it`, judged };
  const why = `${v.said}; ${cited} of .naive/judge-answers.jsonl. The judge step writes nothing itself: ${v.call === "none" ? (site.screen ? "the work it screens is not needed, so every later step records nothing to record" : "there is nothing to record") : `the step ${to ?? "after it"} acts on it`}.`;
  return {
    kind: "judged",
    result: { ...base, engine: { declared: "judge", by: "judge" }, status: "nothing-to-record", why, ended: now().toISOString(), ...(judged ? { judged } : {}) },
    handoff: { from: step.id, site: file.site, call: v.call, p: v.p, line: first, why: v.said, task: v.task, to: self ? null : to, rest: !!site.screen && v.call === "none" },
  };
});
