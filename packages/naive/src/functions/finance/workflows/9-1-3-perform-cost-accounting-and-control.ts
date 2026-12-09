// finance/9-1-3-perform-cost-accounting-and-control as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-1-3-perform-cost-accounting-and-control.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-1-3-perform-cost-accounting-and-control",
  function: "finance",
  process: "9.1.3",
  title: "Perform cost accounting and control",
  goal: "The venture knows what it costs to serve one customer and to deliver each product, every figure traces to entries in the spend register, and the margin per product and per customer is in the money summary.",
  measures: ["cost_or_time_saved", "revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["finance/spend", "finance/budget", "money", "product", "product/[id]", "validation/pricing", "customers", "deals", "service-delivery/offers", "purpose/money/summary", "assets/register", "supply-chain/purchase-orders"],
  steps: [
    consider(code("inventory", { do: "Count the physical stock and prepaid units the venture holds, value them at what was paid for them, and record what was consumed in the period against the spend entries that bought it.", skill: "perform-planning-and-management-accounting", activity: "9.1.3.1" }), { why: "Stock and prepaid units already paid for are cash the runway figure would otherwise count twice.", when: "The venture holds physical stock or prepaid units it resells." }),
    consider(judge("profit-centres", { do: "Split revenue and cost by line of business so each one's own result stands alone, and state which costs had to be shared and on what basis they were split.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Split revenue and cost by line of business so each one's own result stands alone, and state which costs had to be shared and on what basis they were split." }], detector: "step-criteria" }, skill: "perform-planning-and-management-accounting", activity: "9.1.3.2" }), { why: "One line of business can be carrying another without anyone seeing it.", when: "The venture sells more than one product or runs more than one line of business." }),
    generate("cost-of-sales", { do: "Work out what it costs to serve one paying customer for a month from the spend register, hosting, per-seat fees, payment processing and support time included, and record the figure with the entries behind it.", skill: "perform-planning-and-management-accounting", activity: "9.1.3.3" }),
    generate("product-costing", { do: "Give each product its own cost: the costs that exist only because of it plus its share of the shared ones on a basis you state, and mark every figure that rests on an estimate.", skill: "perform-planning-and-management-accounting", activity: "9.1.3.4" }),
    code("variance", { do: "Compare this period's cost per customer and cost per product with the last period's and explain each move of more than 10% by the spend entries that caused it.", skill: "perform-planning-and-management-accounting", activity: "9.1.3.5" }),
    generate("profitability", { do: "Write margin per product and per customer into the money summary with the cost and revenue figures behind each, and say plainly which of them are negative. Set source to records and as_of to the time you write it, and leave synced_at out, since it is only for a summary that came from a sync.", skill: "perform-planning-and-management-accounting", activity: "9.1.3.6", writes: ["purpose/money/summary"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach each negative margin and each cost that grew faster than the revenue it serves to the open decision it bears on, and raise to the finance lead which of them to act on first.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "unit-cost-sourced", kind: "review", check: "Is the cost to serve one customer and to deliver each product traced to entries in the spend register, with every estimate marked as one?", reviewer: "finance-lead" },
  ],
});
