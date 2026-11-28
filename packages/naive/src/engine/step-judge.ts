// Judge steps in an observed workflow run (EE-256, docs/design/JEV_IN_NAIVE_2026-11-28.md build item 4). A step whose
// engine is judge (EE-254) is asked through the one judge seam (judge() in packages/naive/src/engine/caching.ts), not
// handed to the agent harness: the runner builds the state the step's questions need, asks every question of the step
// over that one state in one request, reads the answers against the line of the step's detector, and hands the call to
// the step named `<id>-write`, the generate or person half of the split (EE-254).
//
// The runner builds a state for one site today, feed-decisions (364 steps):
//
//   state     the records this run wrote in its earlier steps (the findings), each with private fields kept out, and
//             the venture's open decision records, ranked, each id with its question and current answer
//   questions decision, a Choice over the open decision ids with a none option; effect, a Choice of confirms, changes
//             or unrelated; none, a companion Noul (packages/naive/src/engine/feed-decisions.questions.json)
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
// judge that fails, or a site the runner builds no state for, the outcome is a fallback and the runner hands the step
// to the agent as before, saying why. Only a person decides: a match attaches evidence, it never decides a decision.

import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { runSync } from "../core/effect/run.ts";
import { CHOICE_OPTIONS, noulCall, type ChoiceAnswer, type JudgeAnswer, type JudgeQuestion, type NoulAnswer } from "../core/judge-protocol.ts";
import { loadQuestions, question } from "../core/judge-questions.ts";
import { entriesEffect } from "../core/provenance.ts";
import { judge, JudgeWithheld } from "./caching.ts";
import { decisions } from "./decisions.ts";
import { criterionFor } from "./detectors.ts";
import { shareable, WORK, type Step, type StepResult } from "./run-proof.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
/** The site the runner builds a state for, by its question file's site. */
export const FEED = "feed-decisions";
/** The label of the decision Choice's none option. */
export const NONE = "none";
/** How much of one record's JSON goes into the state, so the state holds what the question needs and no more. */
const RECORD_CHARS = 4000;

export type FeedCall = "match" | "none" | "unsure";
/** What a judge step hands the step named `<id>-write`. */
export type Handoff = { from: string; site: string; call: FeedCall; decision: string | null; effect: string | null; p: number; line: string | null; why: string };
/** A judge step's outcome: its result and the call it hands on, or a fallback to the agent with why. */
export type JudgeStepOutcome = { kind: "judged"; result: StepResult; handoff: Handoff } | { kind: "fallback"; why: string };
/** The write step that takes a judge step's handoff. */
export const writeStepOf = (judgeStep: string): string => `${judgeStep}-write`;

/** The feed-decisions call from the answers and the line in force. Pure. */
export function feedCall(a: Readonly<Record<string, JudgeAnswer>>, line: { yes: number; no: number }): { call: FeedCall; decision: string | null; effect: string | null; p: number } {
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

/** The records this run wrote before the step: each once, by path, shareable, trimmed. */
export function findingsOf(dir: string, run: string): { route: string | null; record: string; body: unknown }[] {
  const seen = new Map<string, { route: string | null; record: string; body: unknown }>();
  for (const l of runSync(entriesEffect(dir))) {
    if (!l.agent?.session?.startsWith(`run:${run}/`) || !WORK.has(l.activity) || !l.entity || l.entity.split("/").some((s) => s.startsWith("_"))) continue;
    const f = join(dir, l.entity);
    let body: unknown = null;
    try { body = existsSync(f) ? shareable(JSON.parse(readFileSync(f, "utf8"))) : null; } catch { body = null; }
    if (body === null) { seen.delete(l.entity); continue; }
    const text = JSON.stringify(body);
    seen.set(l.entity, { route: l.route ?? null, record: l.entity, body: text.length > RECORD_CHARS ? `${text.slice(0, RECORD_CHARS)}...` : body });
  }
  return [...seen.values()];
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

const short = (h: string | null) => (h ? h.slice(0, 12) : "none");

/**
 * Runs one judge step through the judge seam. Returns the step's result and its handoff, or a fallback with why the
 * agent must run it instead. `run` is the run id; the step's window is timed here.
 */
export async function judgeStep(dir: string, step: Step, run: string, session: string): Promise<JudgeStepOutcome> {
  const q = step.judge?.questions;
  if (typeof q !== "string") return { kind: "fallback", why: "its questions are written inline, and the runner builds a state only for a question file (not built for inline questions)" };
  const file = loadQuestions(join(repo, q));
  if (file.site !== FEED) return { kind: "fallback", why: `the runner builds no state for the judge site ${file.site} yet (not built)` };
  const started = new Date().toISOString();
  const c = criterionFor(dir, step.judge?.detector ?? file.detector)?.criterion;
  const line = { yes: c?.yes ?? file.line.yes, no: c?.no ?? file.line.no ?? 1 - file.line.yes };
  const base = { step: step.id, session, started, engine: { declared: "judge" as const, by: "rule" as const } };
  const findings = findingsOf(dir, run);
  const open = openDecisions(dir);
  const rule = (why: string): JudgeStepOutcome => ({ kind: "judged", result: { ...base, status: "nothing-to-record", why, ended: new Date().toISOString() }, handoff: { from: step.id, site: file.site, call: "none", decision: null, effect: null, p: 1, line: null, why } });
  if (!open.length) return rule("the venture has no open decision, so no finding of this run can bear on one; code decided it and no judge was asked");
  if (!findings.length) return rule("this run wrote no record before this step, so there is no finding to match; code decided it and no judge was asked");
  const options = Object.fromEntries([...open.map((d) => [d.id, d.answer ? `${d.question} (current answer: ${d.answer})` : d.question]), [NONE, "The findings bear on none of these decisions"]]);
  const questions: Record<string, JudgeQuestion> = {
    decision: question(file, "decision", { decisions: options }),
    effect: question(file, "effect"),
    none: question(file, "none"),
  };
  let answered;
  try {
    answered = await judge(dir, { state: { findings, decisions: open }, questions }, { site: file.site });
  } catch (e) {
    const why = e instanceof JudgeWithheld ? (e.reason === "no-judge" ? "there is no judge (NAIVE_JUDGE_CMD on a laptop, the host's judge hook when hosted)" : "no person has let a judgment's state leave the machine (judge.send with judge.set_by in naive.config.json)") : `the judge failed: ${e instanceof Error ? e.message : String(e)}`;
    return { kind: "fallback", why };
  }
  const v = feedCall(answered.answers, line);
  const said = v.call === "match" ? `the judge matched the findings to ${v.decision} at ${v.p.toFixed(2)}${v.effect ? `, which they ${v.effect === "changes" ? "change" : v.effect === "confirms" ? "confirm" : "bear on not at all"}` : ""}`
    : v.call === "none" ? `the judge found no open decision the findings bear on, at ${v.p.toFixed(2)}`
    : `the judge was unsure which open decision the findings bear on (top ${v.decision ?? NONE} at ${v.p.toFixed(2)}, between the lines ${line.no} and ${line.yes})`;
  const why = `${said}; answer line ${short(answered.line)} of .naive/judge-answers.jsonl. The judge step writes nothing itself: ${v.call === "none" ? "there is nothing to record" : `the step ${writeStepOf(step.id)} acts on it`}.`;
  return {
    kind: "judged",
    result: { ...base, engine: { declared: "judge", by: "judge" }, status: "nothing-to-record", why, ended: new Date().toISOString(), ...(answered.line ? { judged: { site: file.site, line: answered.line, call: v.call } } : {}) },
    handoff: { from: step.id, site: file.site, ...v, line: answered.line, why: said },
  };
}

/** What the write step is told of the judge step's call, for its task. Pure. */
export function handoffTask(h: Handoff): string {
  if (h.call === "match") return `The judge step ${h.from} matched this run's findings to the open decision ${h.decision} (at ${h.p.toFixed(2)}${h.effect ? `; effect: ${h.effect}` : ""}). Attach the findings there as evidence${h.effect === "changes" ? ", and raise the change to your lead, because only a person decides" : ""}. Do not decide the decision.`;
  return `The judge step ${h.from} was unsure which open decision this run's findings bear on (${h.why}). Read the open decisions yourself, attach a finding only where it clearly bears on one, and record nothing to record when none does.`;
}
