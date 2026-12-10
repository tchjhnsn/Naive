// supply-chain/4-4-3-operate-warehousing as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 4-4-3-operate-warehousing.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. One step to consider now carries a test in code:
// whether a third party stores or ships the venture's goods is the supplier list's own answer, since the supplier
// record calls a third-party logistics provider a warehouse or a logistics supplier. Every other step keeps the
// engine the JSON declared and goes to it as before, and the code step here carries no body: a cycle count compares
// a count with a stock record, and no record type holds stock, so the rule would have nothing to read.

import { code, consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";
import { usesThirdPartyLogistics } from "../workflow-rules.ts";

export default workflow({
  id: "4-4-3-operate-warehousing",
  function: "supply-chain",
  process: "4.4.3",
  title: "Operate warehousing",
  goal: "The venture knows how many of each item it holds and where, how many it can sell today, and the size of the difference between the record and the last physical count.",
  measures: ["flow_and_lead_time", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["supply-chain/intake"] },
  reads: ["product", "supply-chain/purchase-orders", "supply-chain/suppliers", "deals", "finance/spend", "decisions/*"],
  steps: [
    generate("manage-and-track-inventory-deployment", { do: "Keep one list of what is held where, parts, work in progress and finished units, at the founder's place, the assembler and any fulfilment partner, and say for each line how it was counted and when.", skill: "manage-logistics-and-warehousing", activity: "4.4.3.1" }),
    generate("receive-inspect-and-store-inbound-deliveries", { do: "On arrival count the goods against the purchase order, check them against the acceptance standard, put them away in a named place and record the quantity received, the quantity rejected and where each went.", skill: "manage-logistics-and-warehousing", activity: "4.4.3.2", writes: ["supply-chain/purchase-orders/[id]"], raises: ["domain-fact"] }),
    generate("track-product-availability", { do: "Report how many units of each product can be sold today and from which place, separating stock that is already committed to an order and stock held back as samples or returns.", skill: "manage-logistics-and-warehousing", activity: "4.4.3.3" }),
    judge("pick-pack-and-ship-product-for-delivery", { do: "Pick each order against its lines, pack it to the written packing standard with its lot recorded, hand it to the carrier and record the shipment, the tracking reference and the shipping cost actually paid.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Pick each order against its lines, pack it to the written packing standard with its lot recorded, hand it to the carrier and record the shipment, the tracking reference and the shipping cost actually paid." }], detector: "step-criteria" }, skill: "manage-logistics-and-warehousing", activity: "4.4.3.4" }),
    code("track-inventory-accuracy", { do: "Count a part of the stock on a regular cycle rather than everything once a year, compare the count with the record, report the difference by item and by value and correct the record with the count noted as its source.", skill: "manage-logistics-and-warehousing", activity: "4.4.3.5", raises: ["domain-fact"] }),
    consider(judge("track-third-party-logistics-storage-and-shipping-performance", { do: "Check the fulfilment partner's own numbers against the venture's records, units received and held, orders shipped on time, damage and the fees charged per order, and record the difference on that supplier's record.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Check the fulfilment partner's own numbers against the venture's records, units received and held, orders shipped on time, damage and the fees charged per order, and record the difference on that supplier's record." }], detector: "step-criteria" }, skill: "manage-logistics-and-warehousing", activity: "4.4.3.6", writes: ["supply-chain/suppliers/[id]"] }), { why: "A partner's invoice and its stock figure are both worth checking, because an error in either is paid for every month.", when: "A third party stores or ships the venture's goods." }, usesThirdPartyLogistics),
    generate("manage-physical-finished-goods-inventory", { do: "Look after the finished stock itself, how it is stacked and labelled, how old each lot is, what is at risk of damage or expiry and what has not moved, and name the units that should be sold, discounted or written off first.", skill: "manage-logistics-and-warehousing", activity: "4.4.3.7" }),
    consider(generate("manage-warehouse-transfers", { do: "Record each movement of stock between places as a transfer with its quantity, its date, its cost and the stock counts on both sides after it, so no unit is counted twice or lost in transit.", skill: "manage-logistics-and-warehousing", activity: "4.4.3.8" }), { why: "Stock in transit between two places of the venture's own is where inventory records usually go wrong.", when: "The venture holds stock in more than one place." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add a decision for each thing the stock position forces, write off what cannot be sold, discount what has not moved, hold less of what is overstocked or rent more room, each with the cash it frees or costs, and hand the order of that work to the product lead.", writes: ["decisions/*"], raises: ["set-priorities", "spend-money"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "stock-counted-and-committed-separated", kind: "review", check: "Does the stock position say how many units can be sold today from each place, is committed stock shown apart from free stock, and is the last count's difference from the record stated by item and value?", reviewer: "product-lead" },
  ],
});
