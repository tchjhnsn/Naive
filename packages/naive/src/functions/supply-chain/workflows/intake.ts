// supply-chain/intake as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// intake.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "intake",
  function: "supply-chain",
  title: "Learn the venture's suppliers and orders",
  goal: "The venture's suppliers and open orders are recorded with their lead times and commitments, or the function is declared to have nothing to do, and every single-sourced critical item is named.",
  measures: ["cost_or_time_saved", "flow_and_lead_time"],
  trigger: { kind: "intake" },
  reads: ["venture", "foundation/telos", "foundation/constraints", "product", "finance/spend", "supply-chain/suppliers", "supply-chain/purchase-orders"],
  steps: [
    generate("read-what-exists", { do: "Read the product cards, spend register, suppliers and purchase orders, and list what is missing, most needed first." }),
    person("ask-physical", { do: "Ask the founder whether the venture makes, buys or ships physical goods; if it does not, say the function has nothing to do and stop.", ask: true }),
    consider(person("ask-suppliers", { do: "Ask who supplies parts, manufacturing, packaging, freight and storage, and draft one supplier entry each as a candidate with what it supplies, its lead time and minimum order; approving one goes to the founder.", skill: "supplier-and-purchasing", ask: true, writes: ["supply-chain/suppliers/[id]"], raises: ["legal-or-terms"] }), { why: "Suppliers matter only for a venture that makes, buys or ships physical goods.", when: "The founder said the venture makes, buys or ships physical goods." }),
    consider(person("ask-orders", { do: "Ask which orders are open or planned, and write each as a purchase order with its lines, currency, Incoterms rule and delivery date; a new order goes to the founder as a spend decision.", skill: "supplier-and-purchasing", ask: true, writes: ["supply-chain/purchase-orders/[id]"], raises: ["spend-money"] }), { why: "Open orders commit money before goods arrive.", when: "The founder said the venture makes, buys or ships physical goods and an order is open or planned." }),
    generate("summarize", { do: "Tell the founder in one message who supplies what, which critical items have a single source, what the open orders commit and what is missing to compute landed cost per unit, raising the order of work to the product lead.", skill: "supplier-and-purchasing", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "single-sources-named", kind: "review", check: "Is every bottleneck or strategic item with a single source named in the summary with a proposed response?", reviewer: "product-lead" },
  ],
});
