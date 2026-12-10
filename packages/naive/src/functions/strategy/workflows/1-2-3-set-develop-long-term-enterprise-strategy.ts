// strategy/1-2-3-set-develop-long-term-enterprise-strategy as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 1-2-3-set-develop-long-term-enterprise-strategy.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. What has moved from prose into code since: how many
// lines the venture runs, and whether it has an idea graph at all, are rules over its records.

import { Effect } from "effect";
import { consider, generate, judge, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import { ideaGraphOf, linesOf } from "../facts.ts";

/** The venture runs more than one product or nested venture, so shared services have something to share. */
export const runsSeveralLines = Effect.fn("runsSeveralLines")(function* (ctx: StepContext) {
  const lines = yield* linesOf(ctx.dir);
  if (lines.length > 1) return { holds: true, why: `the venture runs ${lines.length} lines: ${lines.join(", ")}` };
  return { holds: false, why: `the venture runs ${lines.length} line${lines.length === 1 ? "" : "s"}, so nothing is shared between lines yet` };
});

/**
 * The venture has an idea graph with ideas in it. Whether an idea has been routed is worked out by
 * `purpose/ideas/routes` and is held in no record, so the test only settles the step for a venture whose graph is
 * missing or empty; a venture with ideas is left to the agent, which reads the routes.
 */
export const hasIdeas = Effect.fn("hasIdeas")(function* (ctx: StepContext) {
  const graph = yield* ideaGraphOf(ctx.dir);
  const nodes = graph?.nodes ?? [];
  if (nodes.length) return { holds: true, why: `the idea graph holds ${nodes.length} ideas, and which of them are routed is read with naive purpose/ideas/routes` };
  return { holds: false, why: graph ? "the idea graph holds no ideas" : "the venture has no idea graph" };
});

export default workflow({
  id: "1-2-3-set-develop-long-term-enterprise-strategy",
  function: "strategy",
  process: "1.2.3",
  title: "Set/Develop long-term enterprise strategy",
  goal: "The standing answers the venture needs beyond this quarter, how it ends for its owners and whichever of partners, sustainability, innovation, places, shared work and improvement the venture actually faces, are written with the evidence behind each, and the rest are named as not needed yet.",
  measures: ["learning", "impact"],
  trigger: { kind: "request" },
  requires: { records: ["foundation/pre-registration"], meetings: ["strategy/intake"] },
  reads: ["foundation/telos", "foundation/goals", "foundation/constraints", "foundation/bets", "governance/ownership", "governance/exit", "identity/venture-anatomy", "industries", "ideas/graph", "product", "purpose/competitor", "purpose/money/summary", "validation/go-to-market", "decisions/*"],
  steps: [
    consider(generate("develop-partner-alliance-strategy", { do: "Write the standing rule for partners: what the venture will let a partner do, what it will never hand over, who owns the customer relationship in each case, and what ends a partnership, then put it on the handoff and open the rule itself as a decision for the founder.", skill: "develop-business-strategy", activity: "1.2.3.1", raises: ["strategy-or-constitution"] }), { why: "A rule written before the first partner asks saves the venture from agreeing to the first thing offered.", when: "A channel in the go-to-market record depends on another company, or a partnership has been proposed." }),
    consider(generate("develop-sustainability-strategy", { do: "Write what the venture will and will not claim about its effect on energy, materials and waste, which claim it can evidence today, and which it would have to measure first, and keep it on the handoff because a public claim is marketing's to publish.", skill: "develop-business-strategy", activity: "1.2.3.2" }), { why: "An unevidenced claim here is the kind a regulator and a customer both punish.", when: "The industry record's regulation cell is licensed or heavy, or a buyer or lender has asked." }),
    person("develop-merger-demerger-acquisition-exit-strategy", { do: "Write into the telos owner_outcome what the owners mean to happen when the end state is reached, hold, sell, hand on or wind down, with what each would require of the venture and what it rules out, and leave the choice itself to the founder.", skill: "develop-business-strategy", activity: "1.2.3.3", ask: true, raises: ["strategy-or-constitution"] }),
    consider(generate("develop-innovation-strategy", { do: "Write how new ideas enter and leave the venture: where an idea is captured, who judges it, what must be true before it is built and what happens to the rest, reading the idea graph for how that has actually worked so far.", skill: "develop-business-strategy", activity: "1.2.3.4" }), { why: "Without a rule, every new idea either stops the current work or is lost.", when: "The idea graph holds ideas that are neither routed nor dropped." }, hasIdeas),
    consider(generate("develop-global-support-strategy", { do: "Write which places the venture will serve and in what order, what each adds in language, currency, support hours and local obligation, and what it will refuse for now, citing the industry and customer records.", skill: "develop-business-strategy", activity: "1.2.3.5" }), { why: "Serving a place the venture cannot support costs more than the revenue it brings.", when: "A customer profile, a channel or a live customer sits outside the venture's own country." }),
    consider(judge("develop-global-support-strategy-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }), { why: "Serving a place the venture cannot support costs more than the revenue it brings.", when: "A customer profile, a channel or a live customer sits outside the venture's own country." }),
    consider(generate("develop-shared-services-strategy", { do: "Write which work is done once for every line the venture runs, the records and tools it shares and who owns each, so a second line reuses the first instead of rebuilding it.", skill: "develop-business-strategy", activity: "1.2.3.6" }), { why: "Shared work is the only way a small team runs more than one line.", when: "The venture runs more than one product or nested venture." }, runsSeveralLines),
    consider(generate("develop-lean-continuous-improvement-strategy", { do: "Write the standing habit for improving the venture's own work: which measure is watched, how often a stall is reviewed, who may change a workflow and what evidence a change must show, citing the baselines from the internal assessment.", skill: "develop-business-strategy", activity: "1.2.3.7" }), { why: "Improvement that is nobody's habit happens only after something breaks.", when: "The internal assessment has written baselines the venture can be measured against." }),
    consider(judge("develop-lean-continuous-improvement-strategy-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }), { why: "Improvement that is nobody's habit happens only after something breaks.", when: "The internal assessment has written baselines the venture can be measured against." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Open one decision per standing answer the founder must set, say for each which records would have to change if the answer changed, name the answers you judged not needed yet and why, and recommend to the strategy lead which to settle first.", writes: ["decisions/*"], raises: ["strategy-or-constitution", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "standing-answers-or-named-gaps", kind: "review", check: "Is every standing answer either written with its evidence or named as not needed yet with the reason, and was the owner outcome set by the founder?", reviewer: "strategy-lead" },
  ],
});
