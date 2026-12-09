// marketing-and-sales/weekly-pipeline-review as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// weekly-pipeline-review.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "weekly-pipeline-review",
  function: "marketing-and-sales",
  title: "Review the sales pipeline each week",
  goal: "Every open opportunity has a next step dated this week or later, every lead a reply sent or drafted, and every opportunity closed this week its outcome and reason.",
  measures: ["revenue"],
  trigger: { kind: "schedule", cadence: "weekly" },
  requires: { records: ["foundation/icp"] },
  reads: ["sales/opportunities", "customers", "foundation/icp", "purpose/competitor", "governance/publication-policy"],
  steps: [
    generate("find-unanswered", { do: "List leads with no first response, and for each draft the reply for the founder to send.", skill: "pipeline-review", raises: ["public-commitment"] }),
    judge("check-stages", { do: "Judge each open opportunity's record against each criterion of its stage and of the stage after it.", judge: { questions: "packages/naive/src/engine/pipeline-stages.questions.json", detector: "pipeline-stages" } }),
    generate("check-stages-write", { do: "For each open opportunity, check its qualification against its stage and its stage age, move it where the evidence says, and propose closing the ones with no next step.", skill: "pipeline-review", activity: "3.5.1.6", writes: ["sales/opportunities/[id]"] }),
    generate("record-outcomes", { do: "For each opportunity closed this week, write the win-loss reason and who gave it, and write a customer record for each win.", skill: "pipeline-review", writes: ["sales/opportunities/[id]", "customers/[id]"] }),
    judge("route-asks", { do: "Send features buyers asked for to products and service complaints to customer service as handoffs.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Send features buyers asked for to products and service complaints to customer service as handoffs." }], detector: "step-criteria" }, writes: ["operations/handoff/[id]"], raises: ["defer-or-route"] }),
    consider(code("competitive-pricing", { do: "Compare the venture's price and terms with each competitor's published price, citing each pricing page and the date it was read, and report the differences to the growth lead.", activity: "3.3.3.11", raises: ["set-priorities"] }), { why: "A buyer compares prices, so a price set without the alternatives in view can lose a sale or leave money unasked for.", when: "The venture has a price and at least one competitor publishes one." }),
    code("propose-focus", { do: "Count this week's loss reasons and sources, and propose to the growth lead which opportunities and channels to work next week.", raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-opportunity-current", kind: "review", check: "Does every open opportunity have a next step dated this week or later, every lead a reply sent or drafted, and every closed one an outcome?", reviewer: "growth-lead" },
  ],
});
