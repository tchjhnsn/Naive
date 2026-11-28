// Tests the judge protocol (EE-252): the four question types a request may carry, Choice up to 255 options and Box
// beside Noul and Score, each answer read against its question, the Noul lines and the tokens a response reports.
//
//   node packages/naive/src/core/judge-protocol-test.ts
import assert from "node:assert/strict";
import { inputTokens, type JudgeQuestion, LINES, noulCall, questionErrors, readAnswer, requestErrors } from "./judge-protocol.ts";

const results: [string, boolean][] = [];
const test = (name: string, fn: () => void) => { try { fn(); results.push([name, true]); } catch (e) { results.push([name, false]); console.error(name, e); } };

const options = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`o${i}`, `option ${i}`]));
const choice: JudgeQuestion = { type: "choice", instructions: "Which destination?", criteria: { bugs: "a defect", feedback: "an opinion" } };
const score: JudgeQuestion = { type: "score", instructions: "How severe?", criteria: ["cosmetic", "annoying", "blocking"] };
const noul: JudgeQuestion = { type: "noul", instructions: "Is it a bug?", criteria: { true: "yes", false: "no" } };
const box: JudgeQuestion = { type: "box", instructions: "Where is the total on the receipt in `receipt`?" };

test("the four question types pass, Noul criteria optional", () => {
  for (const q of [choice, score, noul, box, { type: "noul", instructions: "Plain?" }]) assert.deepEqual(questionErrors("q", q), []);
});

test("a Choice names 1 to 255 options", () => {
  assert.deepEqual(questionErrors("q", { type: "choice", instructions: "x", criteria: options(255) }), []);
  assert.deepEqual(questionErrors("q", { type: "choice", instructions: "x", criteria: options(1) }), []);
  assert.match(questionErrors("q", { type: "choice", instructions: "x", criteria: options(256) })[0], /1 to 255 options, .*\(256 given\)/);
  assert.match(questionErrors("q", { type: "choice", instructions: "x", criteria: {} })[0], /0 given/);
});

test("a Score describes 2 to 10 levels; a Box has instructions only; an unknown type is refused", () => {
  assert.match(questionErrors("q", { type: "score", instructions: "x", criteria: ["one"] })[0], /2 to 10 levels/);
  assert.match(questionErrors("q", { type: "score", instructions: "x", criteria: Array(11).fill("l") })[0], /11 given/);
  assert.match(questionErrors("q", { type: "box", instructions: "x", criteria: ["a"] })[0], /instructions only/);
  assert.match(questionErrors("q", { type: "classify", instructions: "x" })[0], /not one of noul, choice, score, box/);
  assert.match(questionErrors("q", "Is it a product?")[0], /an object with a type/);
});

test("a request needs questions, and every question is checked", () => {
  assert.deepEqual(requestErrors({ state: { a: 1 }, questions: { a: noul, b: choice } }), []);
  assert.equal(requestErrors({ state: {} }).length, 1);
  assert.equal(requestErrors({ questions: { a: noul, b: { type: "box", instructions: "x", criteria: {} } } }).length, 1);
});

test("each answer is read against its question", () => {
  assert.deepEqual(readAnswer(noul, { noul: 0.8 }), { type: "noul", noul: 0.8 });
  assert.equal(readAnswer(noul, { noul: 1.2 }), null);
  assert.equal(readAnswer(choice, { type: "choice", choice: "bugs", confidence: 0.9, probabilities: { bugs: 0.95, feedback: 0.05 } })?.type, "choice");
  assert.equal(readAnswer(choice, { choice: "decisions", confidence: 0.9 }), null, "an option the question did not name");
  assert.equal(readAnswer(score, { score: 1.6, confidence: 0.7 })?.type, "score");
  assert.equal(readAnswer(score, { score: 3, confidence: 0.7 }), null, "past the last level");
  assert.ok(readAnswer(box, { box: { top: 0.1, bottom: 0.2, left: 0.5, right: 0.9 }, confidence: 0.8 }));
  assert.equal(readAnswer(box, { box: { top: 0.1 }, confidence: 0.8 }), null);
  assert.equal(readAnswer(noul, { type: "choice", noul: 0.5 }), null, "a type tag that disagrees");
  assert.equal(readAnswer(noul, "from the command"), null);
});

test("Typesafe's lines: yes at 0.7, no at 0.3, unsure between", () => {
  assert.deepEqual(LINES, { yes: 0.7, no: 0.3 });
  assert.deepEqual([0.7, 0.69, 0.31, 0.3].map((p) => noulCall(p)), ["yes", "unsure", "unsure", "no"]);
});

test("input tokens come from usage when the judge gives them", () => {
  assert.equal(inputTokens({ model: "jev-1.14.0", answers: {}, usage: { input_tokens: 3500 } }), 3500);
  assert.equal(inputTokens({ answers: {} }), null);
});

for (const [name, ok] of results) console.log(`${ok ? "pass" : "FAIL"}  ${name}`);
if (results.some(([, ok]) => !ok)) process.exit(1);
