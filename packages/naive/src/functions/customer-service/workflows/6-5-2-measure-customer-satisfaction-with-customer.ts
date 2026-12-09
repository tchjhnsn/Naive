// customer-service/6-5-2-measure-customer-satisfaction-with-customer as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-5-2-measure-customer-satisfaction-with-customer.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "6-5-2-measure-customer-satisfaction-with-customer",
  function: "customer-service",
  process: "6.5.2",
  title: "Measure customer satisfaction with customer- complaint handling and resolution",
  goal: "Every closed complaint has been asked whether its handling settled the matter, the complaints are counted by cause and days to redress, and the recurring ones are named.",
  measures: ["usage_or_adoption", "revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["support/policy", "support/cases", "customers", "validation/feedback", "finance/spend", "product/bugs"],
  steps: [
    generate("solicit-complaint-feedback", { do: "Draft one short question to each customer whose complaint closed this period, asking whether the outcome settled it, hand it to the founder to send, and record the answer on the case.", skill: "evaluate-customer-service-operations-and-customer", activity: "6.5.2.1", writes: ["support/cases/[id]"], raises: ["public-commitment"] }),
    code("analyze-complaint-data", { do: "Count the complaints by cause, the days from complaint to redress, the redress given and how many customers said they were satisfied, and name where the handling, not the original fault, lost the customer.", skill: "evaluate-customer-service-operations-and-customer", activity: "6.5.2.2", raises: ["set-priorities"] }),
    code("identify-common-complaints", { do: "Group the period's complaints into the few that recur, say which of them share one cause, and record the grouping on the cases so the count still holds next period.", skill: "evaluate-customer-service-operations-and-customer", activity: "6.5.2.3", writes: ["support/cases/[id]"], raises: ["domain-fact"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the decision each recurring complaint bears on, add its count and the customers' words there, and recommend to the growth lead whether to fix the cause or the handling first.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "complaints-measured", kind: "review", check: "Is every closed complaint either answered by its customer or recorded as unanswered, and are the recurring complaints named with their counts?", reviewer: "growth-lead" },
  ],
});
