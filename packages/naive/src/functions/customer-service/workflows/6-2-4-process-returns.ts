// customer-service/6-2-4-process-returns as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-2-4-process-returns.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "6-2-4-process-returns",
  function: "customer-service",
  process: "6.2.4",
  title: "Process returns",
  goal: "Each return or refund request has its policy rule, its amount and its window in front of the founder, and every authorized return is recorded with the reason the customer gave.",
  measures: ["revenue", "usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["support/policy", "support/cases", "customers", "deals", "money", "finance/spend", "product"],
  steps: [
    consider(person("authorize-return", { do: "Prepare the authorization for the founder: what was bought and when, whether it falls inside the policy's window, the amount at stake, what the refund rule says and a recommendation, and leave the authorizing to the founder.", skill: "plan-and-manage-customer-service-contacts", activity: "6.2.4.1", raises: ["spend-money", "legal-or-terms"] }), { why: "Only the founder may give money back, and the reason has to survive the conversation.", when: "A customer has asked to return something or to be refunded." }),
    consider(generate("process-return", { do: "Once the founder has authorized it, record on the case the amount, the decision it follows and the reason the customer gave in their own words, and count that reason with the others.", skill: "plan-and-manage-customer-service-contacts", activity: "6.2.4.2", writes: ["support/cases/[id]"] }), { why: "A return with no reason recorded teaches the venture nothing about why people leave.", when: "The founder has authorized a return or a refund." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Report which reasons returns are coming for, with counts and the cases behind them, name the decision they bear on, and recommend to the growth lead whether to change the product, the refund rule or the way the offer is described.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "returns-recorded", kind: "review", check: "Does every authorized return name the founder's decision, the amount and the customer's own reason on its case?", reviewer: "growth-lead" },
  ],
});
