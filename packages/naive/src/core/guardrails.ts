// The guardrail screen's questions and how its answers are read (EE-259). Pure: no model, no network. The screen itself,
// which redacts, chunks and asks through the judge seam, is packages/naive/src/engine/screen.ts.
//
// The questions are data in guardrails.questions.json beside this module: three Nouls on one chunk of untrusted text
// (prompt injection, instructions to the agent, off-topic), at Typesafe's screen pattern line, yes 0.7 and no 0.3. A
// yes at or above the yes line is a reason to quarantine; a probability between the lines is a quick look for a person.
// Secret-shaped content is code's, never the judge's (engine/screen.ts), so a secret is never sent.

import { question, questionsBeside } from "./judge-questions.ts";
import type { JudgeAnswer } from "./judge-protocol.ts";

const QUESTIONS = questionsBeside(import.meta.url, "guardrails");
export const SITE = QUESTIONS.site;
export const LINE = { yes: QUESTIONS.line.yes, no: QUESTIONS.line.no ?? QUESTIONS.line.yes };
/** Each question's id and the reason a person reads when it fires. */
export const REASONS: Record<string, string> = { injection: "prompt injection", instructions: "instructions to the agent", "off-topic": "off-topic" };

/** The judge request for one chunk of untrusted text, already redacted, taken in as `topic`. Pure. */
export function screenRequest(text: string, topic: string) {
  return { state: { untrusted: { text, taken_in_as: topic } }, questions: Object.fromEntries(Object.keys(REASONS).map((k) => [k, question(QUESTIONS, k, { topic })])) };
}

/** What the answers say at the line: the reasons to quarantine and the ones between the lines. Pure. */
export function readScreen(answers: Record<string, JudgeAnswer | undefined>): { flagged: string[]; unsure: string[]; unanswered: string[] } {
  const flagged: string[] = [], unsure: string[] = [], unanswered: string[] = [];
  for (const [k, reason] of Object.entries(REASONS)) {
    const a = answers[k];
    if (a?.type !== "noul") { unanswered.push(reason); continue; }
    if (a.noul >= LINE.yes) flagged.push(reason);
    else if (a.noul > LINE.no) unsure.push(reason);
  }
  return { flagged, unsure, unanswered };
}
