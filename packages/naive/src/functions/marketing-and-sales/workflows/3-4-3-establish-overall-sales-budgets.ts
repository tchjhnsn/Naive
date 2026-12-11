// marketing-and-sales/3-4-3-establish-overall-sales-budgets as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 3-4-3-establish-overall-sales-budgets.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. calculate-product-market-share now carries the
// test of its `when`, which is the status of one cell. A cell is known, estimated or unknown, and the `when`
// names two of the three; the step's own sentence settles the third, because it says to call the share an
// estimate when the market figure is estimated, so an estimated cell holds.
//
// calculate-product-revenue carries no code body: an opportunity names no product, so revenue per product cannot
// be counted from the records, and the money records are accounts rather than payments received, so there is
// nothing to reconcile them against.

import { Effect } from "effect";
import { recordsIn } from "../workflow-records.ts";
import { code, consider, generate, judge, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import type { MarketAnatomy } from "../../../records/types/records.d.ts";

/** The serviceable market cell of the business's primary market is anything but unknown. */
export const serviceableMarketKnown = Effect.fn("serviceableMarketKnown")(function* (ctx: StepContext) {
  const all = (yield* recordsIn<MarketAnatomy>(ctx.dir, "markets")).map((m) => m.record);
  if (!all.length) return { holds: false, why: "the business holds no market record, so there is no serviceable market to set a share against" };
  const market = all.find((m) => m.primary) ?? all[0];
  const cell = market.cells?.serviceable_market_usd;
  if (!cell || cell.status === "unknown") return { holds: false, why: `the serviceable market of market ${market.id} is ${cell ? "unknown" : "not on the record"}, so a share of it would be a share of nothing` };
  return { holds: true, why: `the serviceable market of market ${market.id} is ${cell.status}${cell.value === undefined ? "" : ` at ${cell.value} USD a year`}, which the step's own words cover: it says to call the share an estimate when the figure is estimated` };
});

export default workflow({
  id: "3-4-3-establish-overall-sales-budgets",
  function: "marketing-and-sales",
  process: "3.4.3",
  title: "Establish overall sales budgets",
  goal: "The venture knows for each product what it sells, what each sale costs it and what is left, and the sales budget for the period is a recommendation finance can put in the books.",
  measures: ["revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["marketing-and-sales/intake"] },
  reads: ["venture", "product", "sales/opportunities", "customers", "money", "finance/spend", "finance/budget", "markets", "service-delivery/offers", "people/team-plan", "foundation/goals", "decisions/*"],
  steps: [
    consider(generate("calculate-product-market-share", { do: "Set each product's revenue against the serviceable market on the market record, state the share with both inputs and their dates, and say plainly that it is an estimate when the market figure is estimated.", skill: "develop-sales-strategy", activity: "3.4.3.1" }), { why: "Share is only meaningful once the market size rests on something better than a guess.", when: "The market record's serviceable market cell is known rather than unknown." }, serviceableMarketKnown),
    code("calculate-product-revenue", { do: "Count revenue per product for the period from the closed opportunities and the money records, reconcile the two and report the difference rather than choosing one silently.", skill: "develop-sales-strategy", activity: "3.4.3.2" }),
    generate("determine-variable-costs", { do: "List what each sale costs the venture, the payment fees, the delivery, the hours someone must spend and any partner margin, and give the cost per sale with the record each input came from.", skill: "develop-sales-strategy", activity: "3.4.3.3" }),
    generate("determine-overhead-and-fixed-costs", { do: "List what selling costs the venture whatever it sells, the tools, the subscriptions and the committed spend, from the spend and budget records, and spread each over the period being budgeted.", skill: "develop-sales-strategy", activity: "3.4.3.4" }),
    generate("calculate-net-profit", { do: "Subtract the variable and fixed costs from product revenue, show the arithmetic per product and in total, and name the one input that would change the answer most if it is wrong.", skill: "develop-sales-strategy", activity: "3.4.3.5" }),
    generate("create-budget", { do: "Draft the sales budget for the period line by line with the amount, the month and the goal each line serves, and open a handoff to finance to put it in the books.", skill: "develop-sales-strategy", activity: "3.4.3.6", writes: ["operations/handoff/[id]"], raises: ["spend-money"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-sales-strategy", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Put the budget to the founder as one spend decision with the profit arithmetic behind it, and add the per product numbers to the goal they bear on.", skill: "develop-sales-strategy", writes: ["decisions/*"], raises: ["spend-money"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "budget-rests-on-counted-costs", kind: "review", check: "Does the budget rest on a counted cost per sale and a counted fixed cost, each citing its records, and is the revenue reconciled between the opportunities and the money records?", reviewer: "growth-lead" },
  ],
});
