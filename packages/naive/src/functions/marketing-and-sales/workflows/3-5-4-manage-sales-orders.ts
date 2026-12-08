// marketing-and-sales/3-5-4-manage-sales-orders as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 3-5-4-manage-sales-orders.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "3-5-4-manage-sales-orders",
  function: "marketing-and-sales",
  process: "3.5.4",
  title: "Manage sales orders",
  goal: "Every order the venture accepts is checked against what it can actually deliver, the buyer's details on the customer record are current, and anyone can say from the records where an order stands.",
  measures: ["revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["marketing-and-sales/intake"] },
  reads: ["venture", "sales/opportunities", "customers", "customers/lint", "product", "service-delivery/offers", "service-delivery/engagements", "supply-chain/purchase-orders", "support/cases", "money", "legal/obligations", "governance/publication-policy", "decisions/*"],
  steps: [
    generate("accept-and-validate-sales-orders", { do: "For each order check that what was ordered, the price and the terms match the approved quote and the price records, write the order on its opportunity and close it won, and send any mismatch back to the founder before accepting it.", skill: "develop-and-manage-sales-plans", activity: "3.5.4.1", writes: ["sales/opportunities/[id]"], raises: ["domain-fact"] }),
    judge("accept-and-validate-sales-orders-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("collect-and-maintain-account-information", { do: "Bring the customer record up to date for the order, the name the venture invoices, who is the contact for it and what communication they agreed to, keep contact details in the system of record the source map names rather than on an opportunity, and mark a party the venture no longer deals with as ended.", skill: "develop-and-manage-sales-plans", activity: "3.5.4.2", writes: ["customers/[id]"] }),
    code("determine-availability", { do: "Check from the product, offer and supply records whether what was ordered can be delivered and by when, and say plainly where the records cannot tell rather than promising a date.", skill: "develop-and-manage-sales-plans", activity: "3.5.4.3" }),
    generate("determine-fulfillment-process", { do: "Write how this order will be delivered, the steps, who does each and the date each is due, and open a handoff to service delivery or supply chain for the parts the function owns.", skill: "develop-and-manage-sales-plans", activity: "3.5.4.4", writes: ["operations/handoff/[id]"], raises: ["defer-or-route"] }),
    consider(generate("process-back-orders-and-updates", { do: "For every order that cannot be filled on time, record what is outstanding and the new date, draft the message telling the buyer for the founder to send, and keep the order open until it is actually filled.", skill: "develop-and-manage-sales-plans", activity: "3.5.4.5", raises: ["public-commitment"] }), { why: "A buyer who hears late that an order slipped loses more trust than one told early.", when: "An accepted order cannot be filled by the date promised." }),
    generate("handle-sales-order-inquiries-including-post-order-fulfillment-transactions", { do: "For each question about an order, assemble the answer from the records, draft the reply for the founder, and route a complaint or a request for a refund or return to customer service as a handoff.", skill: "develop-and-manage-sales-plans", activity: "3.5.4.6", writes: ["operations/handoff/[id]"], raises: ["public-commitment", "defer-or-route"] }),
    consider(generate("provide-product-tracking", { do: "Record for each open order where it stands and the reference a buyer can use to check it, and say plainly which orders the records cannot track.", skill: "develop-and-manage-sales-plans", activity: "3.5.4.7" }), { why: "A buyer asking where their order is should not need a person to find out.", when: "The venture ships something physical or delivers in stages." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-sales-plans", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add each order and each mismatch to the decision or goal it bears on, and tell the growth lead which part of taking an order keeps going wrong.", skill: "develop-and-manage-sales-plans", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "orders-checked-against-delivery", kind: "review", check: "Was every accepted order checked against the approved quote and against what the records say can be delivered, and is the customer record current for each one?", reviewer: "growth-lead" },
  ],
});
