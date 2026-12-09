// supply-chain/monthly-supply-review as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// monthly-supply-review.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "monthly-supply-review",
  function: "supply-chain",
  title: "Review suppliers, orders and supply risk each month",
  goal: "Every purchase order's status and date are current, every supplier due for re-evaluation has a decision prepared, and every single-sourced item has a proposed response.",
  measures: ["cost_or_time_saved", "flow_and_lead_time"],
  trigger: { kind: "schedule", cadence: "monthly" },
  reads: ["supply-chain/suppliers", "supply-chain/purchase-orders", "product", "finance/spend", "money"],
  steps: [
    generate("update-orders", { do: "Update each purchase order's status and delivery date from the supplier's confirmations and what arrived, and flag any order that is late or short.", writes: ["supply-chain/purchase-orders/[id]"] }),
    person("review-suppliers", { do: "List suppliers whose re-evaluation is due or whose deliveries were late or defective, and prepare a keep, condition or suspend decision for each.", skill: "supplier-and-purchasing", writes: ["supply-chain/suppliers/[id]"], raises: ["legal-or-terms"] }),
    generate("check-supply-risk", { do: "For each bottleneck or strategic item with a single source, propose a second source, buffer stock or accepting the risk, and bring the order of that work to the product lead.", skill: "supplier-and-purchasing", raises: ["set-priorities"] }),
    person("propose-reorders", { do: "Where stock on hand will not cover demand over the supplier's lead time, draft a reorder as a purchase order with its total, for the founder to approve and send.", skill: "supplier-and-purchasing", writes: ["supply-chain/purchase-orders/[id]"], raises: ["spend-money", "public-commitment"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "orders-decided-or-open", kind: "review", check: "Is every drafted order either approved by a person or open as a spend decision, and every late order flagged?", reviewer: "product-lead" },
  ],
});
