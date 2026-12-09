// marketing-and-sales/3-4-5-establish-customer-management-measures as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 3-4-5-establish-customer-management-measures.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "3-4-5-establish-customer-management-measures",
  function: "marketing-and-sales",
  process: "3.4.5",
  title: "Establish customer management measures",
  goal: "How the venture judges its customer relationships is written down: which measures it keeps per customer, how each is counted, how often, and the number at which a person is told to act.",
  measures: ["revenue", "usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["marketing-and-sales/intake"] },
  reads: ["venture", "customers", "sales/opportunities", "support/cases", "product", "money", "validation/product-market-fit", "foundation/icp", "decisions/*"],
  steps: [
    code("list-what-the-records-can-count", { do: "List what the venture can honestly count about a customer today from its records, such as revenue, time as a customer, open cases and last contact, and list what it cannot count and what would be needed.", skill: "develop-sales-strategy" }),
    generate("define-the-measures", { do: "Write the few measures the venture will keep per customer, how each is counted from which records and how often it is refreshed, and leave out any measure nothing would be done about.", skill: "develop-sales-strategy" }),
    person("set-the-thresholds", { do: "Ask the founder the number at which each measure should bring a customer to their attention and what they would do then, and record the threshold with the action beside it.", skill: "develop-sales-strategy", ask: true }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-sales-strategy", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Put the measures and thresholds to the founder as one decision, and tell the growth lead which customers already sit past a threshold.", skill: "develop-sales-strategy", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "measures-have-thresholds-and-actions", kind: "review", check: "Does every customer measure say how it is counted, how often, and the number at which a person is told, with what they would do about it?", reviewer: "growth-lead" },
  ],
});
