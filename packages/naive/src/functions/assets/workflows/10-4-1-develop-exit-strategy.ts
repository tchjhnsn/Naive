// assets/10-4-1-develop-exit-strategy as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 10-4-1-develop-exit-strategy.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "10-4-1-develop-exit-strategy",
  function: "assets",
  process: "10.4.1",
  title: "Develop exit strategy",
  goal: "Every asset at or near the end of its useful life, warranty or lease has a date, a costed keep, repair, replace or do-without proposal, and a decision in front of the founder.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["assets/intake"] },
  reads: ["venture", "assets/register", "assets/leases", "finance/budget", "finance/spend", "people", "decisions"],
  steps: [
    judge("monitor-useful-life-of-assets", { do: "List every item past, or within six months of, its useful life, warranty end or lease end, each with its age, what it has cost in repairs in the last twelve months, who holds it and whether the work still needs it at all.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "List every item past, or within six months of, its useful life, warranty end or lease end, each with its age, what it has cost in repairs in the last twelve months, who holds it and whether the work still needs it at all." }], detector: "step-criteria" }, skill: "manage-asset-end-of-life", activity: "10.4.1.1" }),
    generate("cost-vs-benefit-for-replacement", { do: "For each of those items put keep, repair, replace and do without side by side over the next two years with the cost of each, the time lost when it fails, and the resale or trade-in value the item still has, recommend one and raise it to the founder, who decides.", skill: "manage-asset-end-of-life", activity: "10.4.1.2", raises: ["spend-money"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach each costed proposal to the decision it settles, note which items hold data and so cannot simply be sold, and recommend to the finance lead the order of replacement across the next two quarters.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-aging-item-has-a-proposal", kind: "review", check: "Does every item past or near the end of its useful life, warranty or lease have a costed keep, repair, replace or do-without proposal in front of the founder, with its resale value named?", reviewer: "finance-lead" },
  ],
});
