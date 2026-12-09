// marketing-and-sales/3-3-5-track-customer-management-measures as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 3-3-5-track-customer-management-measures.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "3-3-5-track-customer-management-measures",
  function: "marketing-and-sales",
  process: "3.3.5",
  title: "Track customer management measures",
  goal: "The venture knows what a customer is worth over their life, how its customer revenue is trending and how many customers it keeps, every number counted from its own records and written where the next run can compare it.",
  measures: ["revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["marketing-and-sales/intake"] },
  reads: ["venture", "customers", "sales/opportunities", "money", "finance/spend", "product", "support/cases", "validation/product-market-fit", "foundation/icp", "markets", "decisions/*"],
  steps: [
    generate("determine-customer-lifetime-value", { do: "For each customer segment work out the revenue a customer brings over the time they stay and subtract the cost to serve them, show the arithmetic and the inputs, and write the figure on each customer record with the date counted.", skill: "develop-and-manage-marketing-plans", activity: "3.3.5.1", writes: ["customers/[id]"] }),
    code("analyze-customer-revenue-trend", { do: "Count customer revenue by period from the records, say which customers grew, which shrank and which stopped, and report the trend with the periods compared and the records counted.", skill: "develop-and-manage-marketing-plans", activity: "3.3.5.2" }),
    code("analyze-customer-attrition-and-retention-rates", { do: "Count how many customers the venture had at the start of each period, how many it kept and how many left, work out the retention and attrition rates, and name the reason each departure is recorded with.", skill: "develop-and-manage-marketing-plans", activity: "3.3.5.3" }),
    generate("analyze-customer-metrics", { do: "Put the lifetime value, the trend and the retention rate beside the cost of winning a customer from the spend records, say which segment the venture actually makes money on, and name the number most likely to be wrong.", skill: "develop-and-manage-marketing-plans", activity: "3.3.5.4" }),
    generate("revise-customer-strategies-objectives-and-plans-based-on-metrics", { do: "Propose what the numbers say to change, which segment to serve more, which to stop pursuing and which customer to speak to before they leave, each with the count behind it and the smallest next step.", skill: "develop-and-manage-marketing-plans", activity: "3.3.5.5", raises: ["set-priorities"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-marketing-plans", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add each count to the goal or open decision it bears on, and bring the founder as a decision any change to which segment the venture serves.", skill: "develop-and-manage-marketing-plans", writes: ["decisions/*"], raises: ["strategy-or-constitution"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "customer-numbers-counted-and-dated", kind: "review", check: "Does every customer number written this run show its arithmetic, name the records counted and carry the date it was counted, so the next run can compare it?", reviewer: "growth-lead" },
  ],
});
