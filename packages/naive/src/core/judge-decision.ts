// Naive's judge questions as Effect decisions (EE-252 on effect/ai, Effect 4.1.5). Pure: no model, no network, no
// files. The judge protocol (packages/naive/src/core/judge-protocol.ts) and Effect's Decision module say the same four
// things in different words, so this module is the one place that translates between them, both ways:
//
//   Naive question   Decision kind            answer Naive reads back
//   noul             Decision.probability     { type: "noul", noul }
//   choice           Decision.classify        { type: "choice", choice, probabilities, confidence }
//   score            Decision.rate            { type: "score", score, probabilities, confidence }
//   box              Decision.locate          { type: "box", box, confidence }
//
// Two directions, because both are needed:
//
//   probabilityOf, classifyOf, rateOf, locateOf, decisionOf   a question file's question as a decision, so a site
//                                                             declares its decisions from the words it already ships
//   questionOf, providerAnswerOf                              a decision as a question and its answer back, which is
//                                                             what Naive's judge transport sends and reads
//                                                             (packages/naive/src/engine/judge-model.ts)
//   judgeAnswerOf, judgeAnswersOf                             a validated decision answer, and every answered decision
//                                                             of a settled response, in Naive's answer shape, so a
//                                                             site's existing pure readers do not change
//
// A score's levels are zero-based in Naive and labelled in a Decision, so a level's label here is its index ("0", "1")
// and its description is the level's own entry; a Rate a site writes with words for labels keeps them, and its answer's
// probabilities are keyed by index on the wire and by label in the answer, as Effect's own Typesafe provider does
// (repos/effect/packages/ai/typesafe/src/TypeSafeDecisionModel.ts).
//
// What Naive's schema allows and a Decision does not is refused rather than invented: a choice with one option (a
// Decision classifies between two or more), and instructions or a described level that is null. Every constructor
// returns a Result, so a refusal is a value and not a throw, as cellOf returns a RuleDefect
// (packages/naive/src/engine/anatomy/cells.ts): the refusal is a NotADecision, the module already reads a
// Decision.Outcome as the Result it is, and an Effect caller fails on one with Effect.fromResult. decisionErrors names
// each refusal for a check, because a question file is framework data a check has already read
// (packages/naive/src/checks/check-judges.ts).

import { Data, Result } from "effect";
import { Decision, type DecisionModel } from "effect/ai";
import { CHOICE_OPTIONS, type BoxQuestion, type ChoiceQuestion, type Entry, type JudgeAnswer, type JudgeQuestion, type NoulQuestion, type ScoreQuestion } from "./judge-protocol.ts";

/**
 * A question Naive's protocol allows that no decision kind can carry. `type` is the question's own type and `message`
 * says which rule it breaks, so a check prints it and an Effect caller catches it by tag.
 */
export class NotADecision extends Data.TaggedError("NotADecision")<{ type: string; message: string }> {}

/** One refusal as the failed Result every constructor returns. */
const no = (type: string, message: string): Result.Result<never, NotADecision> => Result.fail(new NotADecision({ type, message }));

/** The label a score level carries in a decision: its index, lowest first, because a Naive score is zero-based. */
export const levelLabel = (index: number): string => String(index);

// Both sides are JSON. Naive's generated types are mutable and hold `unknown`, Effect's are readonly and hold Json, so
// the two casts below are the whole of the difference, named once.

/** A question entry as a decision's description. Question files are JSON (core/judge-questions.ts). */
const described = (e: Entry): Decision.Description | null => e as Decision.Description | null;

/** A decision's description as a question entry. */
const entry = (d: Decision.Description | null | undefined): Entry => (d === undefined ? null : (d as Entry));

/** The instructions a question carries, or null when it leaves them out, which no decision kind allows. */
const instructionsOf = (q: JudgeQuestion): Decision.Description | null => described(q.instructions);

/** The refusal for a question of the wrong type, so each constructor words it once. */
const wrongType = (q: JudgeQuestion, wanted: string): Result.Result<never, NotADecision> =>
  no(q.type, `question of type ${q.type} is no ${wanted}`);

/** The refusal for instructions a question leaves out. */
const noInstructions = (q: JudgeQuestion): Result.Result<never, NotADecision> =>
  no(q.type, `a ${q.type} question with null instructions is no decision: a decision's instructions are words, a JSON object or a JSON array`);

/** A noul as a probability decision: the probability that its one condition holds. */
export function probabilityOf(q: JudgeQuestion): Result.Result<Decision.Probability, NotADecision> {
  if (q.type !== "noul") return wrongType(q, "noul");
  const instructions = instructionsOf(q);
  if (instructions === null) return noInstructions(q);
  const c = q.criteria;
  if (!c) return Result.succeed(Decision.probability({ instructions }));
  const t = described(c.true), f = described(c.false);
  if (t === null || f === null) return no(q.type, "a noul whose criteria describe only one outcome is no probability decision: a decision describes both true and false, or neither");
  return Result.succeed(Decision.probability({ instructions, criteria: { true: t, false: f } }));
}

/** A choice as a classification decision: one label of two or more. */
export function classifyOf(q: JudgeQuestion): Result.Result<Decision.Classify<string>, NotADecision> {
  if (q.type !== "choice") return wrongType(q, "choice");
  const instructions = instructionsOf(q);
  if (instructions === null) return noInstructions(q);
  const labels = Object.keys(q.criteria);
  if (labels.length < 2) return no(q.type, `a choice over ${labels.length} option(s) is no classification decision: a decision classifies between two or more (Naive's protocol allows ${CHOICE_OPTIONS.min})`);
  const criteria: Record<string, Decision.Description | null> = {};
  for (const l of labels) criteria[l] = described(q.criteria[l]);
  return Result.succeed(Decision.classify({ instructions, criteria }));
}

/** A score as a rating decision: a position on its levels, each labelled by its index. */
export function rateOf(q: JudgeQuestion): Result.Result<Decision.Rate<string>, NotADecision> {
  if (q.type !== "score") return wrongType(q, "score");
  const instructions = instructionsOf(q);
  if (instructions === null) return noInstructions(q);
  const criteria: { label: string; description: Decision.Description }[] = [];
  for (const [i, level] of q.criteria.entries()) {
    const d = described(level);
    if (d === null) return no(q.type, `score level ${i} has no description, and a rating decision describes every level`);
    criteria.push({ label: levelLabel(i), description: d });
  }
  return Result.succeed(Decision.rate({ instructions, criteria }));
}

/**
 * A box as a locate decision over one image field of the decision's input, named by its path in the encoded input
 * ("photo", "frames[2].frame"). The field is kept in the type, so Decision.make still holds it to a real image field
 * of the input schema.
 */
export function locateOf<const Field extends string>(q: JudgeQuestion, image: Field): Result.Result<Decision.Locate<Field>, NotADecision> {
  if (q.type !== "box") return wrongType(q, "box");
  const instructions = instructionsOf(q);
  if (instructions === null) return noInstructions(q);
  if (typeof instructions !== "string") return no(q.type, "a box question whose instructions are not words is no locate decision: a decision locates by a sentence");
  return Result.succeed(Decision.locate({ image, instructions }));
}

/**
 * One question as the decision it is. A box names the image field of the input it looks in, which a Naive question does
 * not carry, so a caller that maps one gives the path. The failure says why; decisionErrors prints it.
 */
export function decisionOf(q: JudgeQuestion, image?: string): Result.Result<Decision.Any, NotADecision> {
  switch (q.type) {
    case "noul": return probabilityOf(q);
    case "choice": return classifyOf(q);
    case "score": return rateOf(q);
    case "box": return image === undefined || image === ""
      ? no(q.type, "a box question is a locate decision over an image field of the input, and no field was named")
      : locateOf(q, image);
  }
}

/**
 * Why a question is no decision; empty when it is one. A box is read with the image field a caller would give it. It
 * runs decisionOf itself, so what a check reports and what a site is refused can never disagree.
 */
export function decisionErrors(key: string, q: JudgeQuestion, image = "image"): string[] {
  const d = decisionOf(q, image);
  return Result.isFailure(d) ? [`question ${key}: ${d.failure.message}`] : [];
}

/** A decision as the question Naive's judge answers. Total: every decision kind is one of the four questions. */
export function questionOf(d: Decision.Any): JudgeQuestion {
  switch (d._tag) {
    case "Probability": {
      const c = d.criteria;
      const noul: NoulQuestion = { type: "noul", instructions: entry(d.instructions) };
      return c ? { ...noul, criteria: { true: entry(c.true), false: entry(c.false) } } : noul;
    }
    case "Classify": {
      const criteria: Record<string, Entry> = {};
      for (const [label, description] of Object.entries(d.criteria)) criteria[label] = entry(description);
      const choice: ChoiceQuestion = { type: "choice", instructions: entry(d.instructions), criteria };
      return choice;
    }
    case "Rate": {
      const score: ScoreQuestion = { type: "score", instructions: entry(d.instructions), criteria: d.criteria.map((level) => entry(level.description)) };
      return score;
    }
    case "Locate": {
      // The image the judge sees stands in `state` where the input's field was, so the words name that field.
      const box: BoxQuestion = { type: "box", instructions: `${d.instructions} in \`${d.image}\`` };
      return box;
    }
  }
}

/**
 * A distribution over every label a decision has, from the ones the judge named. Naive's protocol lets a judge score
 * only the options it gives weight to (readAnswer in core/judge-protocol.ts takes a partial distribution, and a site
 * reads it at its line, so an option left out is one below the line), and a DecisionModel validates a distribution
 * over every label. An option the judge did not score is therefore read as one it gave no weight: zero. A judge that
 * named none is left alone, so the decision is reported as having no distribution rather than an impossible one.
 */
const spread = (labels: ReadonlyArray<string>, named: Record<string, number> | undefined): Record<string, number> | undefined => {
  if (!named || !Object.keys(named).length) return undefined;
  const out: Record<string, number> = {};
  for (const l of labels) out[l] = named[l] ?? 0;
  return out;
};

/** A score answer's probabilities keyed by level label, from the index keys the judge answers with. */
const byLabel = (d: Decision.Rate<string>, ps: Record<string, number> | undefined): Record<string, number> | undefined =>
  spread(d.criteria.map((level) => level.label), ps && Object.fromEntries(d.criteria.map((level, i) => [level.label, ps[levelLabel(i)]]).filter(([, p]) => p !== undefined)));

/** A level's index in a rating decision, or -1 when it names no level of it. */
const labelIndex = (d: Decision.Rate<string>, label: string): number => d.criteria.findIndex((level) => level.label === label);

/**
 * One of Naive's answers as the provider answer a DecisionModel validates. Undefined when the judge answered nothing,
 * which DecisionModel reports as the decision being unanswered.
 */
export function providerAnswerOf(d: Decision.Any, a: JudgeAnswer | undefined): DecisionModel.ProviderAnswer | undefined {
  if (!a) return undefined;
  switch (a.type) {
    case "noul": return { _tag: "Probability", probability: a.noul };
    case "choice": return { _tag: "Classify", label: a.choice, probabilities: d._tag === "Classify" ? spread(Object.keys(d.criteria), a.probabilities) : a.probabilities, confidence: a.confidence };
    case "score": return { _tag: "Rate", rating: a.score, probabilities: d._tag === "Rate" ? byLabel(d, a.probabilities) : a.probabilities, confidence: a.confidence };
    case "box": return { _tag: "Locate", box: a.box, confidence: a.confidence };
  }
}

/**
 * A validated decision answer in Naive's answer shape, so a site's pure readers do not change. Naive's protocol asks a
 * choice, a score and a box for a confidence and a decision does not, so the answered option's own probability stands
 * in; a located box with no confidence has none to stand in, and gives null.
 */
export function judgeAnswerOf(d: Decision.Any, a: Decision.Answer<Decision.Any>): JudgeAnswer | null {
  if (d._tag === "Probability") return "probability" in a ? { type: "noul", noul: a.probability } : null;
  if (d._tag === "Classify") {
    if (!("label" in a)) return null;
    return { type: "choice", choice: a.label, probabilities: { ...a.probabilities }, confidence: a.confidence ?? a.probabilities[a.label] ?? 0 };
  }
  if (d._tag === "Rate") {
    if (!("rating" in a)) return null;
    const probabilities: Record<string, number> = {};
    for (const [label, p] of Object.entries(a.probabilities)) { const i = labelIndex(d, label); if (i >= 0) probabilities[levelLabel(i)] = p; }
    const legend: Record<string, unknown> = {};
    d.criteria.forEach((level, i) => { legend[levelLabel(i)] = level.description; });
    return { type: "score", score: a.rating, probabilities, confidence: a.confidence ?? a.probabilities[a.label] ?? 0, legend };
  }
  return "box" in a && a.confidence !== undefined ? { type: "box", box: a.box, confidence: a.confidence } : null;
}

/**
 * Every answered decision of a settled response in Naive's answer shape, keyed as the decisions are. A decision left
 * unanswered, refused or invalid is left out, exactly as judge() leaves out a question its judge did not answer, so a
 * site's reader sees the same gap either way.
 */
export function judgeAnswersOf(decisions: Record<string, Decision.Any>, outcomes: Record<string, Decision.Outcome<Decision.Any>>): Record<string, JudgeAnswer> {
  const out: Record<string, JudgeAnswer> = {};
  for (const [key, outcome] of Object.entries(outcomes)) {
    const d = decisions[key];
    if (!d || !Result.isSuccess(outcome)) continue;
    const a = judgeAnswerOf(d, outcome.success);
    if (a) out[key] = a;
  }
  return out;
}
