// supply-chain/4-4-2-plan-and-manage-inbound-material-flow as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 4-4-2-plan-and-manage-inbound-material-flow.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "4-4-2-plan-and-manage-inbound-material-flow",
  function: "supply-chain",
  process: "4.4.2",
  title: "Plan and manage inbound material flow",
  goal: "Every inbound shipment has an expected arrival date, a recorded arrival with quantity and condition, and every product that came back from a customer has a disposition and a place it ended up.",
  measures: ["flow_and_lead_time", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["supply-chain/intake"] },
  reads: ["supply-chain/purchase-orders", "supply-chain/suppliers", "product", "support/cases", "decisions/*"],
  steps: [
    generate("plan-inbound-material-receipts", { do: "Build the receiving calendar for the period from the open purchase orders, each shipment with its expected date, its quantity, its packed size and what must be ready to receive it, and tell the founder which week has more arriving than there is room for.", skill: "manage-logistics-and-warehousing", activity: "4.4.2.1" }),
    code("manage-inbound-material-flow", { do: "Track each shipment from the supplier's dispatch to the door, recording the carrier, the tracking reference, the customs or duty step it must clear and the date it actually arrives, and draft the chasing message for the founder when a shipment stops moving.", skill: "manage-logistics-and-warehousing", activity: "4.4.2.2", writes: ["supply-chain/purchase-orders/[id]"] }),
    code("monitor-inbound-delivery-performance", { do: "Measure each supplier's inbound performance from the closed shipments, days early or late against the confirmed date, quantity short or over and condition on arrival, and write the figures where supplier scoring reads them.", skill: "manage-logistics-and-warehousing", activity: "4.4.2.3", writes: ["supply-chain/suppliers/[id]"], raises: ["domain-fact"] }),
    generate("manage-flow-of-returned-products", { do: "Record each product coming back from a customer with its lot, the reason given, the case it belongs to in `support/cases` and where it physically is, and keep returns separated from sellable stock until they are judged.", skill: "manage-logistics-and-warehousing", activity: "4.4.2.4" }),
    code("manage-disposition-of-returned-products", { do: "Judge each returned unit against the acceptance standard and send it one way, back to sellable stock, to rework or refurbishment, to salvage for parts or to scrap, record the choice with the cost of handling it and count the reasons so the pattern reaches the product records.", skill: "manage-logistics-and-warehousing", activity: "4.4.2.5", raises: ["domain-fact"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add a decision for each inbound problem that costs money or weeks, a shipment stuck in customs, a short delivery to claim for or a return rate that makes the margin wrong, each with the amount and your recommendation, and hand the order of that work to the product lead.", writes: ["decisions/*"], raises: ["set-priorities", "spend-money"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "arrivals-and-returns-accounted", kind: "review", check: "Does every inbound shipment have an expected date and a recorded arrival with quantity and condition, and does every returned unit have a disposition and a location?", reviewer: "product-lead" },
  ],
});
