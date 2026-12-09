// finance/9-2-5-manage-and-process-adjustments-deductions as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-2-5-manage-and-process-adjustments-deductions.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-2-5-manage-and-process-adjustments-deductions",
  function: "finance",
  process: "9.2.5",
  title: "Manage and process adjustments/deductions",
  goal: "The rule for refunds, credits and discounts is written and approved, every adjustment is recorded against the invoice it changes with the promise it rests on, and nothing is given away without the founder.",
  measures: ["revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["customers", "customers/[id]", "deals", "validation/pricing", "service-delivery/offers", "support/cases", "money", "finance/budget", "purpose/money/summary", "legal/obligations"],
  steps: [
    person("adjustment-policy", { do: "Draft the rule for refunds, credits, discounts and goodwill, what qualifies, how much, how long after delivery and who may approve it, and bring it to the founder.", skill: "perform-revenue-accounting", activity: "9.2.5.1", ask: true, raises: ["legal-or-terms"] }),
    generate("analyze-adjustments", { do: "For each adjustment asked for, set what was promised against what was delivered from the offer, the deal and the support records, and say what the rule allows and what the amount would be.", skill: "perform-revenue-accounting", activity: "9.2.5.2" }),
    generate("correspond-with-customer", { do: "Draft the answer to the customer, the amount and the reason it is that amount, for the founder to send; you never agree a refund or a discount with a customer.", skill: "perform-revenue-accounting", activity: "9.2.5.3" }),
    consider(generate("internal-resolution", { do: "Brief the person who did the work on what the customer claims and what the records show, so the venture gives one answer.", skill: "perform-revenue-accounting", activity: "9.2.5.4" }), { why: "The person who did the work knows what was promised, and the answer has to match it.", when: "Someone other than the founder delivered the work the adjustment is about." }),
    consider(generate("chargeback-invoices", { do: "Draft the invoice that passes the cost back to the supplier or partner responsible, with the evidence for the fault, for the founder to send.", skill: "perform-revenue-accounting", activity: "9.2.5.5" }), { why: "A fault that came from a supplier should cost the supplier, not the venture.", when: "A supplier or partner is responsible for the fault behind the adjustment." }),
    generate("related-entries", { do: "Record each approved adjustment against the invoice it changes, reduce the expected receipt in the budget's revenue line by that amount, and note the reason and the approval on the entry.", skill: "perform-revenue-accounting", activity: "9.2.5.6", writes: ["finance/budget/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise every adjustment the rule does not cover as a decision for the founder, and attach the pattern of adjustments to the open decision about price, promise or delivery that it bears on.", writes: ["decisions/*"], raises: ["domain-fact"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "adjustments-within-policy", kind: "review", check: "Does every adjustment cite the promise it rests on and the founder's approval, and is the budget's revenue line corrected for each one?", reviewer: "finance-lead" },
  ],
});
