// supply-chain/4-1-2-manage-demand-for-products as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 4-1-2-manage-demand-for-products.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "4-1-2-manage-demand-for-products",
  function: "supply-chain",
  process: "4.1.2",
  title: "Manage demand for products",
  goal: "Each product has one demand forecast the venture plans against, with its basis, the quantity it can promise a customer today, and every revision recorded with what caused it.",
  measures: ["cost_or_time_saved", "flow_and_lead_time"],
  trigger: { kind: "request" },
  requires: { meetings: ["supply-chain/intake"] },
  reads: ["product", "deals", "sales/opportunities", "customers", "foundation/icp", "supply-chain/purchase-orders", "supply-chain/suppliers", "decisions/*"],
  steps: [
    generate("develop-baseline-demand-forecasts", { do: "Build a baseline forecast of units per product per month from the orders and pre-orders in `deals` and the pipeline in `sales/opportunities`, and where there is no sales history say so and carry the founder's stated plan instead, marked unproven.", skill: "plan-for-and-align-supply-chain-resources", activity: "4.1.2.1" }),
    consider(generate("collaborate-demand-with-customers", { do: "Draft the few questions that would turn a guess into a commitment, how many units by when and under what condition, for the founder to ask the named buyers, and record each answer on the handoff with the date and who said it.", skill: "plan-for-and-align-supply-chain-resources", activity: "4.1.2.2" }), { why: "A buyer who will commit to a quantity and a date removes most of the forecast error for a venture with few accounts.", when: "The venture sells to named accounts rather than to anonymous buyers." }),
    person("develop-demand-consensus-forecast", { do: "Put your baseline next to the founder's plan and any customer commitment, ask the founder to settle the one number per product per month the venture will buy and build against, and record which of the three it came from.", skill: "plan-for-and-align-supply-chain-resources", activity: "4.1.2.3", ask: true }),
    generate("determine-available-to-promise", { do: "Work out how many units the venture can promise for each of the next few weeks from stock on hand plus the quantities on open purchase orders with their confirmed dates, minus what is already sold, and give the founder the date beyond which nothing can be promised.", skill: "plan-for-and-align-supply-chain-resources", activity: "4.1.2.4" }),
    code("monitor-activity-against-demand-forecast", { do: "Compare what actually sold with the consensus forecast for the period that closed, revise the forecast where the gap is not noise, and record each revision with the reason and the date.", skill: "plan-for-and-align-supply-chain-resources", activity: "4.1.2.5" }),
    consider(judge("evaluate-and-revise-demand-forecasting-approach", { do: "Judge whether the way the forecast is made is worth keeping, comparing it with a plain rule such as repeating last month, and propose the simpler method where it is no worse.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Judge whether the way the forecast is made is worth keeping, comparing it with a plain rule such as repeating last month, and propose the simpler method where it is no worse." }], detector: "step-criteria" }, skill: "plan-for-and-align-supply-chain-resources", activity: "4.1.2.6" }), { why: "A forecasting method that does no better than last month's sales costs time and gives false confidence.", when: "At least three months of sales have closed against a recorded forecast." }),
    consider(code("measure-demand-forecast-accuracy", { do: "Compute the forecast error per product for each closed month as the absolute difference over actual sales, show the run of errors rather than one number, and say in which direction the forecast is biased.", skill: "plan-for-and-align-supply-chain-resources", activity: "4.1.2.7" }), { why: "Safety stock and reorder points are only as good as the known error of the forecast behind them.", when: "At least three months of sales have closed against a recorded forecast." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Record the consensus forecast and its measured error as a fact, name the decisions that move with it, how much to order and what to promise a customer, and hand the order of that work to the product lead.", writes: ["decisions/*"], raises: ["domain-fact", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "one-forecast-with-a-basis", kind: "review", check: "Is there exactly one forecast per product per month that the venture plans against, does it say whether it came from orders, a customer commitment or the founder's plan, and is the quantity that can be promised today stated with a date?", reviewer: "product-lead" },
  ],
});
