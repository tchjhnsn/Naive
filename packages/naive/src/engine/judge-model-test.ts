#!/usr/bin/env node
// Tests Naive's judge on effect/ai's DecisionModel (EE-252): the pure mapping between a question file's questions and
// Decision definitions both ways (packages/naive/src/core/judge-decision.ts), what the mapping refuses rather than
// invents, and the DecisionModel whose provider is Naive's own judge seam (packages/naive/src/engine/judge-model.ts):
// the request the judge is sent is the judge protocol, its answers come back validated, the judgment cache and the
// answer log stay Naive's, an image reaches it as an asset and a locate decision as a box question, and each of the
// two refusals is read back out of the failure with withheldOf. The pilot site's Effect is run against a stand-in
// DecisionModel layer as well, to show a site needs nothing of Naive's transport to be tested.
// Nothing is written into the repository.

import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Layer, Result, Schema } from "effect";
import { type AiError, Decision, DecisionModel } from "effect/ai";
import { classifyOf, decisionErrors, decisionOf, judgeAnswerOf, judgeAnswersOf, levelLabel, locateOf, type NotADecision, probabilityOf, providerAnswerOf, questionOf, rateOf } from "../core/judge-decision.ts";
import type { JudgeQuestion } from "../core/judge-protocol.ts";
import { runPromise } from "../core/effect/run.ts";
import { JudgeWithheld } from "./caching.ts";
import { classifyText } from "./classify-task.ts";
import { JudgeCall, withheldOf, withJudge } from "./judge-model.ts";
import { LOG } from "./judge-answers.ts";

let failed = 0;
const expect = (name: string, ok: unknown, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
/** The decision a question maps to, for a question this test knows maps; a refusal here is the test itself failing. */
const must = <A>(r: Result.Result<A, NotADecision>): A => { if (Result.isFailure(r)) throw new Error(r.failure.message); return r.success; };
/** Why the mapping refused a question, or null when it did not. The refusal is a value, so nothing is caught. */
const refused = (r: Result.Result<unknown, NotADecision>): string => (Result.isFailure(r) ? r.failure.message : "");

// 1. A question of each of the four types as its decision, and back as the question the judge is sent.

const noul: JudgeQuestion = { type: "noul", instructions: "The task is urgent", criteria: { true: "it needs doing now", false: "it can wait" } };
const choice: JudgeQuestion = { type: "choice", instructions: "Which team", criteria: { billing: "payments", technical: "bugs" } };
const score: JudgeQuestion = { type: "score", instructions: "How severe", criteria: ["cosmetic", { what: "a workaround exists" }, "blocking"] };
const box: JudgeQuestion = { type: "box", instructions: "the coffee mug" };

expect("a noul is a probability decision that keeps both outcomes", must(probabilityOf(noul))._tag === "Probability" && must(probabilityOf(noul)).criteria?.true === "it needs doing now", must(probabilityOf(noul)));
expect("a choice is a classification decision over its options", must(classifyOf(choice))._tag === "Classify" && Object.keys(must(classifyOf(choice)).criteria).join() === "billing,technical");
expect("a score is a rating decision whose levels are labelled by index, lowest first", must(rateOf(score)).criteria.map((l) => l.label).join() === "0,1,2" && must(rateOf(score)).criteria[2].description === "blocking", must(rateOf(score)).criteria);
expect("a score level described by an object keeps the object", JSON.stringify(must(rateOf(score)).criteria[1].description) === JSON.stringify({ what: "a workaround exists" }));
expect("a box is a locate decision over the image field it is given", must(locateOf(box, "photo"))._tag === "Locate" && must(locateOf(box, "photo")).image === "photo");
expect("decisionOf dispatches on the question's type", must(decisionOf(noul))._tag === "Probability" && must(decisionOf(choice))._tag === "Classify" && must(decisionOf(score))._tag === "Rate" && must(decisionOf(box, "photo"))._tag === "Locate");

expect("a probability decision is the noul the judge is sent", JSON.stringify(questionOf(must(probabilityOf(noul)))) === JSON.stringify(noul), questionOf(must(probabilityOf(noul))));
expect("a classification is the choice the judge is sent", JSON.stringify(questionOf(must(classifyOf(choice)))) === JSON.stringify(choice), questionOf(must(classifyOf(choice))));
expect("a rating is the score the judge is sent, its levels as descriptions", JSON.stringify(questionOf(must(rateOf(score)))) === JSON.stringify(score), questionOf(must(rateOf(score))));
expect("a locate decision is a box question whose words name the image field", questionOf(must(locateOf(box, "photo"))).instructions === "the coffee mug in `photo`");

// 2. What Naive's protocol allows and a decision does not is refused, not invented.

const oneOption = classifyOf({ type: "choice", instructions: "which", criteria: { only: "the one" } });
expect("a choice over one option is refused, naming why", /classifies between two or more/.test(refused(oneOption)), refused(oneOption));
expect("a refusal is a value, and the refused decision is a failed Result", Result.isFailure(oneOption) && oneOption.failure._tag === "NotADecision" && oneOption.failure.type === "choice", oneOption);
expect("null instructions are refused", /null instructions/.test(refused(probabilityOf({ type: "noul", instructions: null }))));
expect("a score level with no description is refused", /describes every level/.test(refused(rateOf({ type: "score", instructions: "how", criteria: ["low", null] }))));
expect("a noul that describes one outcome only is refused", /both true and false, or neither/.test(refused(probabilityOf({ type: "noul", instructions: "is it", criteria: { true: "yes", false: null } }))));
expect("a box with no image field named is refused", /no field was named/.test(refused(decisionOf(box))));
expect("a question of the wrong type is refused", /is no choice/.test(refused(classifyOf(noul))));
expect("decisionErrors names the question and why, and is empty for one that maps", decisionErrors("area", { type: "choice", instructions: "which", criteria: { only: "one" } })[0]?.startsWith("question area:") && decisionErrors("team", choice).length === 0, decisionErrors("area", { type: "choice", instructions: "which", criteria: { only: "one" } }));

// 3. A validated decision answer in Naive's answer shape, so a site's readers do not change.

const classified = judgeAnswerOf(must(classifyOf(choice)), { label: "billing", probabilities: { billing: 0.8, technical: 0.2 }, confidence: 0.75 });
expect("a classify answer is a choice answer", classified?.type === "choice" && classified.choice === "billing" && classified.confidence === 0.75, classified);
const noConfidence = judgeAnswerOf(must(classifyOf(choice)), { label: "billing", probabilities: { billing: 0.8, technical: 0.2 } });
expect("a classify answer with no confidence takes the answered option's own probability", noConfidence?.type === "choice" && noConfidence.confidence === 0.8, noConfidence);
const rated = judgeAnswerOf(must(rateOf(score)), { rating: 1.4, label: "1", probabilities: { "0": 0.1, "1": 0.5, "2": 0.4 }, confidence: 0.5 });
expect("a rate answer is a score answer keyed by index with a legend", rated?.type === "score" && rated.score === 1.4 && rated.probabilities?.[levelLabel(1)] === 0.5 && rated.legend?.[levelLabel(2)] === "blocking", rated);
expect("a probability answer is a noul answer", JSON.stringify(judgeAnswerOf(must(probabilityOf(noul)), { probability: 0.9 })) === JSON.stringify({ type: "noul", noul: 0.9 }));
const bounds = { left: 0.1, top: 0.2, right: 0.3, bottom: 0.4 };
expect("a locate answer with a confidence is a box answer", judgeAnswerOf(must(locateOf(box, "photo")), { box: bounds, confidence: 0.6 })?.type === "box");
expect("a locate answer with no confidence is no Naive box answer, which asks for one", judgeAnswerOf(must(locateOf(box, "photo")), { box: bounds }) === null);

const outcomes = { team: Result.succeed({ label: "billing", probabilities: { billing: 1, technical: 0 } }), urgent: Result.fail({ _tag: "Unanswered" as const, reason: "Missing" as const, description: "none given" }) };
const read = judgeAnswersOf({ team: must(classifyOf(choice)), urgent: must(probabilityOf(noul)) }, outcomes);
expect("judgeAnswersOf keeps what was answered and leaves out what was not", Object.keys(read).join() === "team" && read.team.type === "choice", read);

// 4. Naive's answers as the provider answers a DecisionModel validates, with Naive's sparse distributions spread.

const sparse = providerAnswerOf(must(classifyOf(choice)), { type: "choice", choice: "billing", probabilities: { billing: 1 }, confidence: 1 });
expect("an option the judge did not score is read as one it gave no weight", sparse?._tag === "Classify" && sparse.probabilities?.technical === 0, sparse);
const silent = providerAnswerOf(must(classifyOf(choice)), { type: "choice", choice: "billing", confidence: 0.9 });
expect("a judge that scored nothing is left with no distribution, not an impossible one", silent?._tag === "Classify" && silent.probabilities === undefined, silent);
const scored = providerAnswerOf(must(rateOf(score)), { type: "score", score: 1, probabilities: { "0": 0.2, "1": 0.8 }, confidence: 0.8 });
expect("a score answer's index keys become the rating's level labels, the rest at no weight", scored?._tag === "Rate" && scored.probabilities?.["1"] === 0.8 && scored.probabilities?.["2"] === 0, scored);
expect("no answer at all is no provider answer", providerAnswerOf(must(probabilityOf(noul)), undefined) === undefined);

// 5. The pilot site's Effect against a stand-in DecisionModel layer: nothing of Naive's transport is needed.

const standIn = (decide: (_asked: DecisionModel.ProviderOptions) => Effect.Effect<DecisionModel.ProviderResponse, AiError.AiError>) =>
  Layer.effect(DecisionModel.DecisionModel, DecisionModel.make({ decide, supportsImages: true, supportsLocate: true }));
const ctx = { leads: [{ id: "finance-lead", portfolio: ["finance"] }], functions: ["finance", "strategy"], classes: ["spend-money"], one_way_doors: ["legal-or-terms"] };
const flat = (labels: string[], top: string): Record<string, number> => Object.fromEntries(labels.map((l) => [l, l === top ? 1 : 0]));
const answersFor = (o: DecisionModel.ProviderOptions, door: number): Record<string, DecisionModel.ProviderAnswer> => Object.fromEntries(Object.entries(o.decisions).map(([k, d]) =>
  d._tag === "Classify"
    ? [k, { _tag: "Classify", label: k === "function" ? "finance" : "none", probabilities: flat(Object.keys(d.criteria), k === "function" ? "finance" : "none"), confidence: 1 }]
    : [k, { _tag: "Probability", probability: door }]));
let sawState: unknown = null;
const model = standIn((o) => { sawState = o.state; return Effect.succeed({ answers: answersFor(o, 0.02), usage: { inputTokens: 11, outputTokens: undefined }, modelId: "stand-in", metadata: {} }); });
const classified1 = await runPromise(Effect.provide(classifyText("reconcile the card spend", ctx), model));
expect("the site's Effect runs against any DecisionModel", classified1.task.functions.join() === "finance" && classified1.model === "stand-in" && classified1.one_way_door === 0.02, classified1);
expect("the state the model is given is the input schema's encoding of the task", JSON.stringify(sawState) === JSON.stringify({ task: { text: "reconcile the card spend" } }), sawState);
const silentDoor = standIn((o) => Effect.succeed({ answers: Object.fromEntries(Object.entries(answersFor(o, 0)).filter(([k]) => k !== "one-way-door")), usage: { inputTokens: 1, outputTokens: undefined }, metadata: {} }));
const classified2 = await runPromise(Effect.provide(classifyText("delete the ledger", ctx), silentDoor));
expect("decideSettled leaves the answered questions read when one is unanswered", classified2.task.functions.join() === "finance" && classified2.one_way_door === null, classified2);

// 6. Naive's judge as the provider: the judge protocol on the wire, the cache, the answer log, and both refusals.

const ws = mkdtempSync(join(tmpdir(), "judge-model-test-"));
const dir = join(ws, "venture");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "jm", name: "Judge model", phase: "discovery" }));
const seen = join(ws, "seen.jsonl"), script = join(ws, "judge.ts");
writeFileSync(script, `import { appendFileSync } from "node:fs";
let s = ""; for await (const c of process.stdin) s += c;
appendFileSync(${JSON.stringify(seen)}, s.replace(/\\n/g, " ") + "\\n");
const req = JSON.parse(s);
const answer = (q) => q.type === "noul" ? { type: "noul", noul: 0.05 }
  : q.type === "choice" ? { type: "choice", choice: Object.keys(q.criteria)[0], probabilities: Object.fromEntries(Object.keys(q.criteria).map((k, i) => [k, i === 0 ? 1 : 0])), confidence: 1 }
  : q.type === "score" ? { type: "score", score: 1, probabilities: { "0": 0, "1": 1, "2": 0 }, confidence: 1 }
  : { type: "box", box: { top: 0.1, bottom: 0.4, left: 0.1, right: 0.4 }, confidence: 0.8 };
console.log(JSON.stringify({ model: "jev-test", answers: Object.fromEntries(Object.entries(req.questions).map(([k, q]) => [k, answer(q)])), usage: { input_tokens: 42 } }));
`);
const requests = (): Record<string, unknown>[] => readFileSync(seen, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l) as Record<string, unknown>);

const Pixel = Schema.Struct({ note: Schema.String, photo: Decision.Image });
const png = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==";
const Everything = Decision.make({
  input: Pixel,
  decisions: {
    urgent: must(probabilityOf(noul)),
    team: must(classifyOf(choice)),
    severity: must(rateOf(score)),
    mug: must(locateOf(box, "photo")),
  },
});
const ask = (o: { send?: boolean; cmd?: string | string[]; dir?: string | null; note?: string }) =>
  runPromise(withJudge({ dir, site: "judge-model-test", ...o })(DecisionModel.decide(Everything, { input: { note: o.note ?? "a mug on a desk", photo: { mediaType: "image/png", data: png } } })));

const answered = await ask({ send: true, cmd: `node ${script}` });
const sent = requests()[0];
expect("every decision reached the judge as its question in the judge protocol", JSON.stringify(Object.fromEntries(Object.entries(sent.questions as Record<string, { type: string }>).map(([k, q]) => [k, q.type]))) === JSON.stringify({ urgent: "noul", team: "choice", severity: "score", mug: "box" }), sent.questions);
expect("the image is sent as a base64 PNG asset, named where it stood in the state", Object.values(sent.assets as Record<string, { format: string; data_base64: string }>)[0]?.format === "png" && Object.keys(sent.assets as object)[0] === (sent.state as { photo: string }).photo, sent.assets);
expect("the probability answer comes back as the decision's answer", answered.answers.urgent.probability === 0.05, answered.answers.urgent);
expect("the classify answer comes back with a distribution over every option", answered.answers.team.label === "billing" && answered.answers.team.probabilities.technical === 0, answered.answers.team);
expect("the score answer comes back as a rating labelled by its level", answered.answers.severity.rating === 1 && answered.answers.severity.label === levelLabel(1), answered.answers.severity);
expect("the box answer comes back as a located box", answered.answers.mug.box.right === 0.4 && answered.answers.mug.confidence === 0.8, answered.answers.mug);
expect("the judge that answered and the tokens it read are the model's", answered.modelId === "jev-test" && answered.usage.inputTokens === 42, answered.usage);

const line = JSON.parse(readFileSync(join(dir, LOG), "utf8").trim().split("\n")[0]) as { site: string; questions: string[]; model: string; input_tokens: number };
expect("the answer log line is Naive's, with the site, the questions, the model and its tokens", line.site === "judge-model-test" && line.questions.join() === "urgent,team,severity,mug" && line.model === "jev-test" && line.input_tokens === 42, line);

await ask({ send: true, cmd: `node ${script}` });
expect("the judgment cache answers the same request again without asking the judge, images and all", requests().length === 1, requests().length);
await ask({ cmd: null as unknown as string });
expect("a judgment the cache holds needs no judge and no consent, because nothing leaves the machine", requests().length === 1, requests().length);

// Each refusal is read on a judgment nothing has cached, so there is something to ask for.
const withheld = async (o: { send?: boolean; cmd?: string | string[]; note: string }): Promise<unknown> => ask(o).then(() => null, (e: unknown) => e);
const noConsent = await withheld({ cmd: `node ${script}`, note: "a mug nobody has judged" });
expect("with no person's consent the decision fails, and withheldOf says not-consented", noConsent instanceof Object && withheldOf(noConsent as AiError.AiError)?.reason === "not-consented", String(noConsent));
const noJudge = await withheld({ send: true, cmd: null as unknown as string, note: "another mug nobody has judged" });
const w = noJudge instanceof Object ? withheldOf(noJudge as AiError.AiError) : null;
expect("with no judge the decision fails, and withheldOf says no-judge with Naive's own words", w instanceof JudgeWithheld && w.reason === "no-judge" && /NAIVE_JUDGE_CMD/.test(w.message), String(noJudge));

const broken = mkdtempSync(join(tmpdir(), "judge-model-broken-"));
writeFileSync(join(broken, "judge.ts"), "process.exit(1);\n");
const stopped = await runPromise(withJudge({ dir: null, site: "judge-model-test", send: true, cmd: `node ${join(broken, "judge.ts")}` })(
  DecisionModel.decide(Decision.make({ input: Schema.String, decisions: { urgent: must(probabilityOf(noul)) } }), { input: "anything" })).pipe(Effect.result));
expect("a judge that stopped is a failure of the model, and no refusal of Naive's", Result.isFailure(stopped) && withheldOf(stopped.failure) === null && /stopped with status 1/.test(stopped.failure.message), String(stopped));

expect("the call's venture and site default to none and system/judge", JSON.stringify(await runPromise(Effect.gen(function* () { return yield* JudgeCall; }))) === JSON.stringify({ dir: null, site: "system/judge" }));

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
