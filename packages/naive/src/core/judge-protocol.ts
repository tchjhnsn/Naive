// The judge protocol (EE-252): the request Naive gives System 1 and the response it reads back, whichever judge
// answers (NAIVE_JUDGE_CMD on a laptop, the host's judge hook when hosted, core/effect/host.ts). It follows the
// vendored Effect provider's codecs (repos/effect/packages/ai/typesafe/src/TypeSafeSchema.ts) so the app's Jev
// client can pass a request through unchanged. Four question types, each answered differently:
//
//   noul     one yes or no condition; the answer is the probability of yes
//   choice   one of 1 to 255 named options; the answer is the option, its probabilities and a confidence
//   score    a position on 2 to 10 described levels, zero-based; the answer is the score and a confidence
//   box      a region of an image named in the state; the answer is the box's edges as fractions and a confidence
//
// A request names no model unless a caller has a reason to: the app's client pins the versioned model (EE-041), and
// the response says which model answered and, when the judge gives them, the input tokens it read.
// Everything here is pure: the judgment cache (packages/naive/src/engine/caching.ts) checks a request before it is
// sent and each answer as it comes back, at the boundary.

import type { JudgeQuestion, JudgeQuestionBox, JudgeQuestionChoice, JudgeQuestionEntry, JudgeQuestionNoul, JudgeQuestionScore } from "../records/types/records.d.ts";

// The question types come from packages/naive/src/records/judge-question.schema.json (EE-253), so a question file
// and a request share one definition.

/** What instructions and criteria may hold: words, a JSON object, a JSON array, or nothing. */
export type Entry = JudgeQuestionEntry;
export type NoulQuestion = JudgeQuestionNoul;
export type ChoiceQuestion = JudgeQuestionChoice;
export type ScoreQuestion = JudgeQuestionScore;
export type BoxQuestion = JudgeQuestionBox;
export type { JudgeQuestion };

/** An image the state names by a placeholder: base64, standard alphabet, no data: prefix. */
export type ImageAsset = { type?: "image"; format: "png" | "jpg" | "jpeg"; data_base64: string };

/** One request: one state, every question about it, answered in parallel. */
export type JudgeRequest = { state?: unknown; model?: string; questions: Record<string, JudgeQuestion>; assets?: Record<string, ImageAsset> };

export type NoulAnswer = { type?: "noul"; noul: number };
export type ChoiceAnswer = { type?: "choice"; choice: string; probabilities?: Record<string, number>; confidence: number };
export type ScoreAnswer = { type?: "score"; score: number; probabilities?: Record<string, number>; confidence: number; legend?: Record<string, unknown> };
export type BoxAnswer = { type?: "box"; box: { top: number; bottom: number; left: number; right: number }; confidence: number };
export type JudgeAnswer = NoulAnswer | ChoiceAnswer | ScoreAnswer | BoxAnswer;

/** What a judge prints: the versioned model that answered, an answer per question, and the tokens it read. */
export type JudgeResponse = { model?: string; answers?: Record<string, unknown>; usage?: { input_tokens?: number; output_tokens?: number } };

export const QUESTION_TYPES = ["noul", "choice", "score", "box"] as const;
export const CHOICE_OPTIONS = { min: 1, max: 255 } as const;
export const SCORE_LEVELS = { min: 2, max: 10 } as const;

/**
 * Typesafe's starting lines for a Noul (EE-252): yes at 0.7 or above, no at 0.3 or below, and the band between is its
 * own outcome. They hold at a site until its detector has outcomes a person confirmed.
 */
export const LINES = { yes: 0.7, no: 0.3 } as const;

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);
const isEntry = (x: unknown): boolean => x === null || typeof x === "string" || typeof x === "object";
const unit = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x) && x >= 0 && x <= 1;

/** Why a question is not one the protocol carries; empty when it is. */
export function questionErrors(key: string, q: unknown): string[] {
  if (!isObj(q)) return [`question ${key} is an object with a type, one of ${QUESTION_TYPES.join(", ")}`];
  const at = `question ${key} (${String(q.type)})`;
  const e: string[] = [];
  if (!isEntry(q.instructions) || q.instructions === undefined) e.push(`${at} has instructions`);
  switch (q.type) {
    case "noul":
      if (q.criteria !== undefined && !(isObj(q.criteria) && isEntry(q.criteria.true) && isEntry(q.criteria.false))) e.push(`${at}: criteria, when given, are { true, false }`);
      break;
    case "choice": {
      const n = isObj(q.criteria) ? Object.keys(q.criteria).length : 0;
      if (n < CHOICE_OPTIONS.min || n > CHOICE_OPTIONS.max) e.push(`${at}: criteria name ${CHOICE_OPTIONS.min} to ${CHOICE_OPTIONS.max} options, each with its description (${n} given)`);
      break;
    }
    case "score": {
      const n = Array.isArray(q.criteria) ? q.criteria.length : 0;
      if (n < SCORE_LEVELS.min || n > SCORE_LEVELS.max) e.push(`${at}: criteria describe ${SCORE_LEVELS.min} to ${SCORE_LEVELS.max} levels, lowest first (${n} given)`);
      break;
    }
    case "box":
      if ("criteria" in q) e.push(`${at}: a box question has instructions only`);
      break;
    default:
      return [`question ${key}: type ${JSON.stringify(q.type)} is not one of ${QUESTION_TYPES.join(", ")}`];
  }
  return e;
}

/** Why a request is not one the protocol carries; empty when it is. */
export function requestErrors(req: unknown): string[] {
  if (!isObj(req) || !isObj(req.questions)) return ["a judgment request has questions: { state, questions }"];
  if (req.model !== undefined && typeof req.model !== "string") return ["model, when given, is a model id"];
  return Object.entries(req.questions).flatMap(([k, q]) => questionErrors(k, q));
}

/** An answer read against its question: the answer when it fits, else null. The type tag is optional, as judges differ. */
export function readAnswer(q: JudgeQuestion, a: unknown): JudgeAnswer | null {
  if (!isObj(a) || (a.type !== undefined && a.type !== q.type)) return null;
  switch (q.type) {
    case "noul": return unit(a.noul) ? { type: "noul", noul: a.noul } : null;
    case "choice": return typeof a.choice === "string" && a.choice in q.criteria && unit(a.confidence) ? { ...(a as ChoiceAnswer), type: "choice" } : null;
    case "score": return typeof a.score === "number" && a.score >= 0 && a.score <= q.criteria.length - 1 && unit(a.confidence) ? { ...(a as ScoreAnswer), type: "score" } : null;
    case "box": return isObj(a.box) && ["top", "bottom", "left", "right"].every((k) => unit((a.box as Record<string, unknown>)[k])) && unit(a.confidence) ? { ...(a as BoxAnswer), type: "box" } : null;
  }
}

/** A Noul's probability read against its lines: yes, no, or unsure in the band between. */
export function noulCall(p: number, lines: { yes: number; no: number } = LINES): "yes" | "no" | "unsure" {
  return p >= lines.yes ? "yes" : p <= lines.no ? "no" : "unsure";
}

/** The input tokens a response reports, when it reports them. */
export function inputTokens(r: JudgeResponse): number | null {
  const n = r.usage?.input_tokens;
  return typeof n === "number" && Number.isFinite(n) && n >= 0 ? n : null;
}
