// supply-chain/4-4-4-operate-outbound-transportation as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 4-4-4-operate-outbound-transportation.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "4-4-4-operate-outbound-transportation",
  function: "supply-chain",
  process: "4.4.4",
  title: "Operate outbound transportation",
  goal: "Every outbound shipment has a carrier, a cost and a delivery outcome recorded, and every carrier invoice has been checked against what was actually shipped before it is paid.",
  measures: ["cost_or_time_saved", "flow_and_lead_time"],
  trigger: { kind: "request" },
  requires: { meetings: ["supply-chain/intake"] },
  reads: ["supply-chain/suppliers", "supply-chain/purchase-orders", "customers", "deals", "finance/spend", "support/cases", "decisions/*"],
  steps: [
    generate("plan-transport-and-deliver-outbound-product", { do: "For each order due out, choose the service that meets the delivery promise at the lowest cost, book it, produce the labels and the customs paperwork the destination needs, and record the carrier, the service, the cost and the promised delivery date.", skill: "manage-logistics-and-warehousing", activity: "4.4.4.1" }),
    generate("track-carrier-delivery-performance", { do: "Follow each shipment to delivery, record the date it actually arrived and any loss or damage, compute each carrier's on-time share and damage rate, and write those figures on the carrier's supplier record.", skill: "manage-logistics-and-warehousing", activity: "4.4.4.2", writes: ["supply-chain/suppliers/[id]"], raises: ["domain-fact"] }),
    consider(code("manage-transportation-fleet", { do: "Keep the record of each vehicle the venture runs, its insurance, its service and inspection dates, its fuel and running cost per mile and who is licensed to drive it, and compare that cost with the price of a carrier doing the same work.", skill: "manage-logistics-and-warehousing", activity: "4.4.4.3" }), { why: "A vehicle the venture owns carries insurance, service and licence duties that a carrier's invoice does not.", when: "The venture owns or leases a vehicle used to move its goods." }),
    judge("process-and-audit-carrier-invoices-and-documents", { do: "Check each carrier and forwarder invoice line against the shipments recorded, the weight and volume billed, the surcharges, the duty and the brokerage fee, draft the dispute for the founder where it does not match, and pass only the agreed amount for payment.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Check each carrier and forwarder invoice line against the shipments recorded, the weight and volume billed, the surcharges, the duty and the brokerage fee, draft the dispute for the founder where it does not match, and pass only the agreed amount for payment." }], detector: "step-criteria" }, skill: "manage-logistics-and-warehousing", activity: "4.4.4.4", raises: ["spend-money"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add a decision for each outbound choice worth money, change carrier, change the packed size, pass a surcharge on in the shipping charge or dispute an invoice, each with the cost per order it changes, and hand the order of that work to the product lead.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "invoices-match-shipments", kind: "review", check: "Does every outbound shipment record its carrier, cost and delivery outcome, and was every carrier invoice line matched to a recorded shipment before payment was proposed?", reviewer: "product-lead" },
  ],
});
