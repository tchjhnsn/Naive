// supply-chain/4-1-7-review-distribution-planning-policies as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 4-1-7-review-distribution-planning-policies.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "4-1-7-review-distribution-planning-policies",
  function: "supply-chain",
  process: "4.1.7",
  title: "Review distribution planning policies",
  goal: "The route goods take from maker to customer is written with its cost and time per unit, each sourcing relationship in it is named with who holds it and on what terms, and every proposed change is a decision with the alternative costed.",
  measures: ["cost_or_time_saved", "flow_and_lead_time"],
  trigger: { kind: "request" },
  requires: { meetings: ["supply-chain/intake"] },
  reads: ["supply-chain/suppliers", "supply-chain/purchase-orders", "product", "customers", "finance/spend", "legal/obligations", "decisions/*"],
  steps: [
    generate("review-distribution-network", { do: "Lay out the network as it ran since the last review, every hop from maker to customer with its cost per unit and its days, and name the hop that costs most and the hop that takes longest.", skill: "plan-for-and-align-supply-chain-resources", activity: "4.1.7.1" }),
    person("establish-sourcing-relationships", { do: "Prepare what the founder needs to open or renew a sourcing relationship, who to approach, what the venture wants from them, the terms worth asking for and the walk-away point, then record the relationship and its terms on the supplier record after the founder has spoken to them.", skill: "plan-for-and-align-supply-chain-resources", activity: "4.1.7.2", writes: ["supply-chain/suppliers/[id]"], raises: ["legal-or-terms"] }),
    consider(generate("establish-dynamic-deployment-policies", { do: "Write the rule for moving stock between places when demand turns up somewhere it was not expected, what triggers a move, who approves it and what the move costs per unit, and say what the rule would have done over the last period.", skill: "plan-for-and-align-supply-chain-resources", activity: "4.1.7.3" }), { why: "A rule set in advance is what stops stock sitting in the wrong place while a customer waits.", when: "The venture holds finished goods in more than one place." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Propose each change the review argues for, drop a hop, change a partner or ship direct from the maker, as a decision with the cost per unit and the days each option gives or takes, and hand the order of that work to the product lead.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "network-costed-end-to-end", kind: "review", check: "Does the review state the cost per unit and the days of every hop from maker to customer, and does each proposed change carry a costed alternative?", reviewer: "product-lead" },
  ],
});
