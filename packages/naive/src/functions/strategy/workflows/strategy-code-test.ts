// Tests the rules the strategy workflow modules hold besides the competitor review, which has its own test
// (competitor-review-test.ts): the tests the runner settles a step to consider with (`ruledStep` in
// packages/naive/src/engine/workflow-module.ts). Each rule is run over a business in memory (MemoryFs), once where
// it holds and once where it does not, and once more over the coaching example venture on disk.
//
//   node packages/naive/src/functions/strategy/workflows/strategy-code-test.ts

import { Effect } from "effect";
import { fileURLToPath } from "node:url";
import { MemoryFs, NodeFs } from "../../../core/effect/fs.ts";
import { ruledStep, type StepContext, type WorkflowModule } from "../../../engine/workflow-module.ts";
import { linesOf, nestedVentures } from "../facts.ts";
import betReview, { scorableBets } from "./bet-review.ts";
import units, { moreThanOneLine } from "./1-2-7-formulate-business-unit-strategies.ts";
import longTerm, { hasIdeas, runsSeveralLines } from "./1-2-3-set-develop-long-term-enterprise-strategy.ts";
import options, { hasIdeas as optionIdeas } from "./1-2-2-define-and-evaluate-strategic-options-to-achieve.ts";
import design, { handoffsOpen, moreThanTwoFunctions, someoneBesidesTheFounders } from "./1-2-5-create-organizational-design.ts";
import external, { heardSinceLastRun } from "./1-1-1-assess-the-external-environment.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
const on = <A>(files: Record<string, unknown>, e: Effect.Effect<A, unknown, "naive/VentureFs">): A =>
  Effect.runSync(e.pipe(Effect.provide(MemoryFs(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]))))));
const onDisk = <A>(e: Effect.Effect<A, unknown, "naive/VentureFs">): A => Effect.runSync(e.pipe(Effect.provide(NodeFs)));
const ctx = (step: string, dir = "/v", workflow = "strategy/x"): StepContext => ({ dir, workflow, run: "r2", step });
const coaching = fileURLToPath(new URL("../../../records/examples/coaching/ventures/steadfast", import.meta.url));

const venture = (over: Record<string, unknown> = {}) => ({ "/v/venture.json": { id: "v", name: "V", phase: "beachhead", departments: ["strategy", "products"], ...over } });
const bet = (id: string, over: Record<string, unknown> = {}) => ({ id, kind: "forecast", statement: id, status: "registered", ...over });

// ---- bet-review: score-the-odds.
const nothingToScore = on({ ...venture(), "/v/foundation/bets/one.json": bet("one", { confidence: [{ p: 0.6, at: "2027-01-01", by: "p-1" }] }) }, scorableBets(ctx("score-the-odds")));
expect("there is nothing to score while no bet has resolved", nothingToScore.holds === false && /none of the 1 bets/.test(nothingToScore.why), nothingToScore);
const scorable = on({
  ...venture(),
  "/v/foundation/bets/one.json": bet("one", { confidence: [{ p: 0.6, at: "2027-01-01", by: "p-1" }], resolution: { outcome: "happened", at: "2027-02-01", by: "p-1" } }),
  "/v/foundation/bets/two.json": bet("two", { resolution: { outcome: "did-not-happen", at: "2027-02-01", by: "p-1" } }),
}, scorableBets(ctx("score-the-odds")));
expect("a bet with a prior and a resolution is scorable, and one with no prior is not", scorable.holds && /1 of 2 bets/.test(scorable.why) && /one \(happened\)/.test(scorable.why), scorable);

// ---- lines: 1-2-7 analyze-business-unit-strategies, 1-2-3 develop-shared-services-strategy.
const oneProduct = { ...venture(), "/v/products/main.json": { id: "main", name: "Main" } };
const oneLine = on(oneProduct, moreThanOneLine(ctx("analyze-business-unit-strategies")));
expect("one product is not more than one line", oneLine.holds === false && /runs one line, product main/.test(oneLine.why), oneLine);
const twoProducts = on({ ...oneProduct, "/v/products/second.json": { id: "second", name: "Second" } }, moreThanOneLine(ctx("analyze-business-unit-strategies")));
expect("two product cards are two lines", twoProducts.holds && /2 lines/.test(twoProducts.why), twoProducts);
const nested = on({ ...oneProduct, "/v/studio/print/venture.json": { id: "print", name: "Print" } }, runsSeveralLines(ctx("develop-shared-services-strategy")));
expect("a product and a nested venture are two lines", nested.holds && /nested venture studio\/print/.test(nested.why), nested);
const insideNested = on({ ...oneProduct, "/v/studio/venture.json": { id: "studio" }, "/v/studio/print/venture.json": { id: "print" } }, nestedVentures("/v"));
expect("a venture nested inside a nested venture belongs to that one, not to this", insideNested.join(",") === "studio", insideNested);
const coachingLines = onDisk(linesOf(coaching));
expect("the coaching example runs one line, its coaching product", coachingLines.length === 1 && coachingLines[0] === "product coaching", coachingLines);

// ---- ideas: 1-2-3 develop-innovation-strategy, 1-2-2 evaluate-innovation-options.
const noGraph = on(venture(), hasIdeas(ctx("develop-innovation-strategy")));
expect("the innovation strategy is not needed with no idea graph", noGraph.holds === false && /no idea graph/.test(noGraph.why), noGraph);
const emptyGraph = on({ ...venture(), "/v/ideas/graph.json": { version: 1, venture: "v", nodes: [], edges: [] } }, hasIdeas(ctx("develop-innovation-strategy")));
expect("an idea graph with no idea in it settles the step too", emptyGraph.holds === false && /holds no ideas/.test(emptyGraph.why), emptyGraph);
const withIdeas = on({ ...venture(), "/v/purpose/ideas/graph.json": { version: 1, venture: "v", nodes: [{ id: "i-1", hash: "h", text: "t", depth: 0, builds_on: [], signal: 1, lane: "own" }], edges: [] } }, optionIdeas(ctx("evaluate-innovation-options")));
expect("the step is left to the agent once the graph holds an idea, which reads the routes", withIdeas.holds && /holds 1 ideas/.test(withIdeas.why), withIdeas);

// ---- 1-2-5: organizational design.
const noHandoff = on(venture(), handoffsOpen(ctx("develop-role-activity-diagrams-to-assess-hand-off-activity")));
expect("no open handoff settles the handoff diagram step", noHandoff.holds === false && /no handoff is ready or in progress/.test(noHandoff.why), noHandoff);
const openHandoff = on({ ...venture(), "/v/operations/handoffs/h-1.json": { id: "h-1", status: "in-progress" }, "/v/operations/handoffs/h-2.json": { id: "h-2", status: "done" } }, handoffsOpen(ctx("develop-role-activity-diagrams-to-assess-hand-off-activity")));
expect("an in-progress handoff is open and a done one is not", openHandoff.holds && /h-1 \(in-progress\)/.test(openHandoff.why) && !/h-2/.test(openHandoff.why), openHandoff);
const twoFunctions = on(venture(), moreThanTwoFunctions(ctx("design-the-relationships-between-organizational-units")));
expect("two functions are not more than two", twoFunctions.holds === false && /runs 2 functions/.test(twoFunctions.why), twoFunctions);
const threeFunctions = on(venture({ departments: ["strategy", "products", "finance"] }), moreThanTwoFunctions(ctx("design-the-relationships-between-organizational-units")));
expect("three functions are more than two", threeFunctions.holds && /3 functions/.test(threeFunctions.why), threeFunctions);
const foundersOnly = on({ ...venture(), "/v/people/people.json": { venture: "v", mode: "solo", people: [{ id: "p-1", name: "Founder", role: "founder", founder_file: "people/founders/p-1.json" }] } }, someoneBesidesTheFounders(ctx("perform-organization-redesign-workshops")));
expect("a redesign workshop is not needed while every person is a founder", foundersOnly.holds === false && /every one of them is a founder/.test(foundersOnly.why), foundersOnly);
const alsoStaff = on({
  ...venture(),
  "/v/people/people.json": { venture: "v", mode: "team", people: [{ id: "p-1", name: "Founder", role: "founder" }, { id: "p-2", name: "Coach", role: "coach" }] },
  "/v/people/founders/p-1.json": { id: "p-1", name: "Founder" },
}, someoneBesidesTheFounders(ctx("perform-organization-redesign-workshops")));
expect("a person with no founder record is somebody the change would move", alsoStaff.holds && /p-2 \(coach\)/.test(alsoStaff.why) && !/p-1/.test(alsoStaff.why), alsoStaff);
const coachingPeople = onDisk(someoneBesidesTheFounders(ctx("perform-organization-redesign-workshops", coaching)));
expect("the coaching example has an operator besides its founder, so a redesign would move someone's work", coachingPeople.holds && /p-daniel/.test(coachingPeople.why), coachingPeople);

// ---- 1-1-1: identify-social-and-cultural-changes.
const silent = on(venture(), heardSinceLastRun(ctx("identify-social-and-cultural-changes")));
expect("nothing has been heard with no interview and no competitor signal", silent.holds === false && /holds no interview and no competitor signal/.test(silent.why), silent);
const interviewed = on({ ...venture(), "/v/validation/interviews/i-1.json": { id: "i-1", at: "2027-02-01", person: "p", icp: "icp", consent: {}, transcript: "t", bottlenecks: [] } }, heardSinceLastRun(ctx("identify-social-and-cultural-changes")));
expect("an interview is something heard", interviewed.holds && /1 interview so far: i-1/.test(interviewed.why), interviewed);
const signalled = on({ ...venture(), "/v/competitors/rival/signals.json": { competitor: "rival", last_seen: "2027-02-02", signals: [] } }, heardSinceLastRun(ctx("identify-social-and-cultural-changes")));
expect("a competitor signal is something heard", signalled.holds && /rival \(last seen 2027-02-02\)/.test(signalled.why), signalled);
const stale = on({
  ...venture(),
  "/v/validation/interviews/i-1.json": { id: "i-1", at: "2027-01-01", person: "p", icp: "icp", consent: {}, transcript: "t", bottlenecks: [] },
  "/v/competitors/rival/signals.json": { competitor: "rival", last_seen: "2027-01-02", signals: [] },
  "/v/.naive/workflow-runs.jsonl": `${JSON.stringify({ workflow: "strategy/1-1-1-assess-the-external-environment", run: "r1", at: "2027-02-01T00:00:00Z", outcome: "done" })}\n`,
}, heardSinceLastRun(ctx("identify-social-and-cultural-changes", "/v", "strategy/1-1-1-assess-the-external-environment")));
expect("nothing counts that arrived before the last finished run", stale.holds === false && /since the last finished run on 2027-02-01/.test(stale.why), stale);

// ---- the runner settles each step by rule.
const run = (m: WorkflowModule, files: Record<string, unknown>, step: string) => on(files, ruledStep(m, ctx(step), "run:r2/x"));
const settled = run(betReview, venture(), "score-the-odds");
expect("the runner settles score-the-odds as not needed, by rule", settled?.status === "not-needed" && settled.engine?.by === "rule", settled);
const left = run(units, { ...oneProduct, "/v/products/second.json": { id: "second" } }, "analyze-business-unit-strategies");
expect("a step whose test holds and that has no body is left to its engine", left === null, left);
expect("every module of this function loads", [betReview, units, longTerm, options, design, external].every((m) => m.definition.steps.length > 0));

console.log(failed ? `${failed} failing` : "all passing");
if (failed) process.exit(1);
