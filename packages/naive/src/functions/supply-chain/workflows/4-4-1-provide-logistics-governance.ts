// supply-chain/4-4-1-provide-logistics-governance as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 4-4-1-provide-logistics-governance.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "4-4-1-provide-logistics-governance",
  function: "supply-chain",
  process: "4.4.1",
  title: "Provide logistics governance",
  goal: "How the venture gets goods to its customers is written down: what it promises them, who carries the goods, what each order costs to deliver, what is measured and what happens to a return.",
  measures: ["cost_or_time_saved", "flow_and_lead_time"],
  trigger: { kind: "request" },
  requires: { meetings: ["supply-chain/intake"] },
  reads: ["customers", "foundation/icp", "product", "supply-chain/suppliers", "supply-chain/purchase-orders", "finance/spend", "support/cases", "decisions/*"],
  steps: [
    generate("translate-customer-service-requirements-into-logistics-requirements", { do: "Turn what customers expect, read from `customers`, `foundation/icp` and the complaints in `support/cases`, into logistics requirements with numbers: the delivery window, the share of orders that must hit it, the tracking the customer sees and what packaging must survive.", skill: "manage-logistics-and-warehousing", activity: "4.4.1.1" }),
    generate("design-logistics-network", { do: "Set out the ways goods could reach the customer, direct from the maker, through the founder's own stock or through a fulfilment partner, and give each one its cost per order, its delivery time and what it would take to start.", skill: "manage-logistics-and-warehousing", activity: "4.4.1.2" }),
    generate("communicate-outsourcing-needs", { do: "Draft the brief that goes to carriers, forwarders and fulfilment partners, the volumes, the destinations, the packed dimensions and the service the venture needs, for the founder to send, and record each reply and quote against that supplier's record.", skill: "manage-logistics-and-warehousing", activity: "4.4.1.3", writes: ["supply-chain/suppliers/[id]"], raises: ["public-commitment"] }),
    judge("communicate-outsourcing-needs-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("develop-and-maintain-delivery-service-policy", { do: "Draft the delivery promise the venture will publish, the dispatch time, the delivery window per region, the shipping charge, and what happens when an order is late, lost or damaged, and put it to the founder, who alone approves anything said to customers.", skill: "manage-logistics-and-warehousing", activity: "4.4.1.4", raises: ["public-commitment"] }),
    generate("optimize-transportation-schedules-and-costs", { do: "Compare the quoted services for each lane on cost and transit time at the venture's real shipment size, name the cheapest service that still meets the promise, and show what the venture pays today for the difference.", skill: "manage-logistics-and-warehousing", activity: "4.4.1.5" }),
    judge("optimize-transportation-schedules-and-costs-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("define-key-performance-measures", { do: "Name the few logistics measures the venture will watch, on-time delivery, delivered cost per order, damage and loss rate and the days from order to delivery, say for each where its number comes from, and flag any measure nothing records yet.", skill: "manage-logistics-and-warehousing", activity: "4.4.1.6" }),
    generate("define-reverse-logistics-strategy", { do: "Write what happens when a customer sends something back, who pays the return freight, where it goes, how fast it is judged and whether it can be resold, refurbished or only scrapped, and state the cost per return that follows.", skill: "manage-logistics-and-warehousing", activity: "4.4.1.7" }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add a decision for each logistics choice the founder must make, which network to run, which carrier to use, what to promise publicly and who pays for returns, each with its cost per order and its delivery time, and hand the order of that work to the product lead.", writes: ["decisions/*"], raises: ["set-priorities", "public-commitment"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "promise-costed-and-approved", kind: "review", check: "Does the written delivery promise carry the cost per order of keeping it, and was every word meant for customers approved by a person?", reviewer: "product-lead" },
  ],
});
