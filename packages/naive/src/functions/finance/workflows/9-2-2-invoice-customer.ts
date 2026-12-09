// finance/9-2-2-invoice-customer as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-2-2-invoice-customer.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-2-2-invoice-customer",
  function: "finance",
  process: "9.2.2",
  title: "Invoice customer",
  goal: "Every delivery that is owed for has an invoice the founder has sent, its amount and due date are recorded, and the expected receipt is in the budget's revenue line for the month it falls due.",
  measures: ["revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["customers", "customers/[id]", "deals", "deals/[id]", "product", "product/[id]", "validation/pricing", "service-delivery/offers", "service-delivery/engagements", "finance/budget", "money", "purpose/money/summary"],
  steps: [
    judge("billing-master-data", { do: "Check the facts an invoice needs against the customer and product records, the legal name, the address, the tax identifier, the billing contact and the agreed price, and list each one missing or stale for the function that owns that record to fix.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Check the facts an invoice needs against the customer and product records, the legal name, the address, the tax identifier, the billing contact and the agreed price, and list each one missing or stale for the function that owns that record to fix." }], detector: "step-criteria" }, skill: "perform-revenue-accounting", activity: "9.2.2.1" }),
    generate("generate-billing-data", { do: "Draft one invoice per delivery owed for from the deal, the offer and the price records, what was delivered, the amount, the tax, the terms and the due date, and mark every amount the records cannot support.", skill: "perform-revenue-accounting", activity: "9.2.2.2" }),
    person("send-invoices", { do: "Hand the founder each drafted invoice to send to the customer and ask them to confirm the date it went out, since the agent never contacts a customer.", skill: "perform-revenue-accounting", activity: "9.2.2.3", ask: true }),
    generate("post-receivables", { do: "Record each sent invoice as an amount owed with its due date and put the expected receipt into the budget's revenue line for the month it falls due.", skill: "perform-revenue-accounting", activity: "9.2.2.4", writes: ["finance/budget/[id]"] }),
    generate("billing-inquiries", { do: "For each billing question a customer raises, work out the correct amount from the deal, the price and the delivery records and draft the answer for the founder to send, naming where the figure came from.", skill: "perform-revenue-accounting", activity: "9.2.2.5" }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach the invoice list and the amounts owed to the open decision each one bears on, and raise as a decision any amount the records cannot support so the founder settles what the customer owes.", writes: ["decisions/*"], raises: ["domain-fact"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "invoice-traces-to-delivery", kind: "review", check: "Does every invoice trace to a delivery and a price in the records, and was each one sent by the founder with the date it went out recorded?", reviewer: "finance-lead" },
  ],
});
