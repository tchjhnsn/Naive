// supply-chain/4-1-4-create-and-manage-master-production-schedule as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 4-1-4-create-and-manage-master-production-schedule.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "4-1-4-create-and-manage-master-production-schedule",
  function: "supply-chain",
  process: "4.1.4",
  title: "Create and manage master production schedule",
  goal: "One schedule says which product is built in which week, in what quantity and against which confirmed materials, and every change to it is recorded with its cause and what it cost in time.",
  measures: ["flow_and_lead_time", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["supply-chain/intake"] },
  reads: ["product", "supply-chain/suppliers", "supply-chain/purchase-orders", "deals", "decisions/*"],
  steps: [
    consider(generate("model-production-network", { do: "Build a simple model of the sites and lines that make the product, each with its capacity, its changeover time and its lead time, and run two or three alternatives, such as one big batch against several small ones, to show what each costs in cash and weeks.", skill: "plan-for-and-align-supply-chain-resources", activity: "4.1.4.1" }), { why: "Comparing batch sizes or two assemblers on paper is cheaper than learning the difference from one bad order.", when: "The product can be made at more than one place or in more than one batch size." }),
    generate("create-master-production-schedule", { do: "Write the schedule week by week for the planning horizon, each line a product, a quantity, a start and a finish, and show under each line which materials are already on order and which are not yet committed.", skill: "plan-for-and-align-supply-chain-resources", activity: "4.1.4.2" }),
    generate("maintain-master-production-schedule", { do: "Rework the schedule whenever an order slips, a forecast moves or a build fails, record each change with its cause and the days gained or lost, and tell the founder which customer promise is now at risk.", skill: "plan-for-and-align-supply-chain-resources", activity: "4.1.4.3" }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Where the schedule can no longer meet a promise, add a decision with the choices, expedite, split the shipment, tell the customer a new date or cut the quantity, and hand the order of that work to the product lead.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "schedule-matched-to-materials", kind: "review", check: "Does every scheduled build name the quantity and week, say which of its materials are on order with a confirmed date, and is every change since the last run recorded with its cause?", reviewer: "product-lead" },
  ],
});
