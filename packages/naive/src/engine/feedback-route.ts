// Feedback routing: where a beta tester's feedback goes.
//
//   import { route } from "./feedback-route.ts"
//   await route(feedback, { send, fallback, dir, accept, cmd })  ->  { destination, confidence, model, fallback }
//
// The judge decides through the one judge seam (EE-252, judge in packages/naive/src/engine/caching.ts): one Choice over
// the five destinations, asked of NAIVE_JUDGE_CMD on a laptop or the host's judge hook when hosted. Its answer is accepted
// at confidence `accept` or more. That line is the feedback-accept detector's (an accept option, else the venture's
// governance/detectors/feedback-accept.json, else Naive's shipped default, else ACCEPT, 0.95), stricter than Typesafe's
// 0.7 default because a wrong route hides a tester's words from the person who should read them. Below it, with no
// judge, or with nothing allowed to send, the injected fallback decides; the default fallback is keyword rules that call
// no model, and the result says it fell back. Feedback text leaves the machine only with consent: send is beta.jev in
// naive.config.json (read by packages/naive/src/engine/beta-gate.ts), else the venture's judge.send. Naive holds no
// Typesafe key and calls no Typesafe endpoint: the app's judge client does (EE-041).

import type { ChoiceQuestion } from "../core/judge-protocol.ts";
import { judge } from "./caching.ts";
import { line } from "./detectors.ts";

/** Feedback as a tester gives it: free text, a checkpoint's answers, or both. */
export type Feedback = { text?: unknown; answers?: Record<string, unknown>; capability?: unknown };
/** Where a fallback sends feedback, and how sure it is. */
export type Routed = { destination: string; confidence?: number; model?: string };

/** Each destination, described for the judge. */
const DESCRIBED = {
  "product/bugs": "Something is broken: a crash, an error, lost data or a step that fails",
  "validation/feedback": "An opinion or a reaction to the product: how it feels, what is confusing or what is missing",
  "decisions": "A choice the venture has to make between options",
  "foundation": "Who the venture is for: the customer, their problem, the mission or the telos",
  "inbox": "None of these fits, so a person reads it",
} as const;
export const DESTINATIONS = Object.keys(DESCRIBED);
export const ACCEPT = 0.95;

const RULES: [RegExp, string, number][] = [
  [/\b(crash\w*|errors?|broke|broken|bugs?|fails?|failed|exception|stack ?trace|lost (my|the) data)\b/i, "product/bugs", 0.8],
  [/\b(should we|decide|decision|choose between|which option)\b/i, "decisions", 0.7],
  [/\b(problem|customer|icp|telos|mission|who (it|this) is for)\b/i, "foundation", 0.6],
];

const textOf = (fb: Feedback) => [fb.text, ...Object.values(fb.answers ?? {})].filter((x) => typeof x === "string").join("\n");

/** The default fallback: keyword rules, no model. Unmatched feedback stays as feedback. */
export function keywordFallback(fb: Feedback): Routed {
  const t = textOf(fb);
  for (const [re, destination, confidence] of RULES) if (re.test(t)) return { destination, confidence };
  return { destination: "validation/feedback", confidence: 0.5 };
}

/** The judge request: the feedback, and one Choice over the destinations. */
export function request(fb: Feedback) {
  const destination: ChoiceQuestion = { type: "choice", instructions: "A beta tester wrote the feedback in `feedback.text` about the capability in `feedback.capability`. Where should it go?", criteria: { ...DESCRIBED } };
  return { state: { feedback: { text: textOf(fb), capability: fb.capability ?? null } }, questions: { destination } };
}

export async function route(feedback: Feedback, { send = false, fallback = keywordFallback, dir, accept = line(dir, "feedback-accept", ACCEPT), cmd }: {
  send?: boolean; fallback?: (fb: Feedback) => Routed | Promise<Routed>; accept?: number; dir?: string; cmd?: string | string[];
} = {}) {
  try {
    // send true is beta.jev's consent; otherwise the venture's judge.send decides inside the seam.
    const j = await judge(dir ?? null, request(feedback), { site: "feedback-route", ...(send ? { send } : {}), ...(cmd ? { cmd } : {}) });
    const a = j.answers.destination;
    if (a?.type === "choice" && a.confidence >= accept) return { destination: a.choice, confidence: a.confidence, model: j.model ?? "judge", fallback: false };
  } catch { /* nothing allowed to send, no judge, or the judge failed: the fallback decides */ }
  const f = await fallback(feedback);
  return { destination: DESTINATIONS.includes(f.destination) ? f.destination : "inbox", confidence: f.confidence ?? 0, model: f.model ?? "fallback", fallback: true };
}
