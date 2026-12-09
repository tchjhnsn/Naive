// customer-service/6-5-5-evaluate-recall-performance as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-5-5-evaluate-recall-performance.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "6-5-5-evaluate-recall-performance",
  function: "customer-service",
  process: "6.5.5",
  title: "Evaluate recall performance",
  goal: "The recall's reach, cost and timing are written up against what it was meant to achieve, with the one change that would make the next one faster.",
  measures: ["usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["support/cases", "customers", "product", "legal/obligations", "finance/spend", "operations/handoff"],
  steps: [
    code("gather-the-numbers", { do: "Gather the recall's final numbers from the cases, the customer records and the spend records: customers affected, reached and acting, units returned, days from decision to first message and to close, and what it cost.", skill: "evaluate-customer-service-operations-and-customer" }),
    generate("compare-with-the-aim", { do: "Compare each number with the recall's exit test and with anything the obligations required, and say plainly where it fell short and what the records cannot say at all.", skill: "evaluate-customer-service-operations-and-customer" }),
    generate("name-the-change", { do: "Name the one change in how the venture records, reaches or supports its customers that would most shorten the next recall, with the number from this one that justifies it.", skill: "evaluate-customer-service-operations-and-customer", raises: ["set-priorities"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Record the recall's result against its aim, name the decision the proposed change bears on, and leave the numbers and their sources as evidence on the handoff.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "recall-evaluated", kind: "review", check: "Is every recall number compared with the recall's aim and its source cited, and is one change proposed with a number behind it?", reviewer: "growth-lead" },
  ],
});
