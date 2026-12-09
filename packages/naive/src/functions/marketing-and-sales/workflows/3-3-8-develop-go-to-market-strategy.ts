// marketing-and-sales/3-3-8-develop-go-to-market-strategy as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 3-3-8-develop-go-to-market-strategy.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "3-3-8-develop-go-to-market-strategy",
  function: "marketing-and-sales",
  process: "3.3.8",
  title: "Develop go-to-market strategy",
  goal: "The venture has one written go-to-market plan the founder stands behind: who it sells to first, what it offers them, at what price, through which channel and with what motion, every part citing a record or marked an assumption with what would show it wrong.",
  measures: ["revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["marketing-and-sales/intake"] },
  reads: ["venture", "foundation/core", "foundation/icp", "foundation/problem", "foundation/telos", "product", "markets", "validation/go-to-market", "validation/pricing", "validation/product-market-fit", "purpose/competitor", "sales/opportunities", "customers", "identity/lean-canvas", "decisions/*"],
  steps: [
    generate("read-what-the-records-already-decide", { do: "Read the foundation, ICP, problem, product, pricing and go-to-market records and say for each of the five parts, the segment, the offer, the price, the channel and the motion, whether a live record settles it or it is still a guess.", skill: "develop-and-manage-marketing-plans" }),
    generate("draft-the-plan", { do: "Draft the plan as one page, each part citing the record it rests on, every gap written as an assumption with what would show it wrong, and the first test named with the date it would be judged on.", skill: "develop-and-manage-marketing-plans" }),
    judge("draft-the-plan-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    person("ask-the-founder-what-only-they-decide", { do: "Ask the founder what the records cannot settle, what to sell first, what the venture will not sell, which buyer to go to before any other and the promise it will keep, one question at a time.", skill: "develop-and-manage-marketing-plans", ask: true }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-marketing-plans", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Put the plan to the founder as one decision with its assumptions listed and the first test attached, and tell the growth lead which assumption carries the most of the plan.", skill: "develop-and-manage-marketing-plans", writes: ["decisions/*"], raises: ["strategy-or-constitution", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "plan-cited-or-assumed", kind: "review", check: "Does each of the five parts of the plan either cite a live record or stand written as an assumption with what would show it wrong, and did the founder decide the plan?", reviewer: "growth-lead" },
  ],
});
