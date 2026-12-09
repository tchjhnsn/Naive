// customer-service/6-5-4-evaluate-and-manage-warranty-performance as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-5-4-evaluate-and-manage-warranty-performance.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "6-5-4-evaluate-and-manage-warranty-performance",
  function: "customer-service",
  process: "6.5.4",
  title: "Evaluate and manage warranty performance",
  goal: "The period's warranty claims are counted by cause, cost and days to close, the waste and the doubtful claims are named, and the change that would cut the top cause is proposed.",
  measures: ["revenue", "usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["support/cases", "customers", "product", "product/bugs", "finance/spend", "legal/obligations", "supply-chain/suppliers"],
  steps: [
    generate("measure-claim-satisfaction", { do: "Draft one short question to each customer whose warranty claim closed, asking whether the outcome and the wait were acceptable, hand it to the founder to send, and record the answers on the cases.", skill: "evaluate-customer-service-operations-and-customer", activity: "6.5.4.1", writes: ["support/cases/[id]"], raises: ["public-commitment"] }),
    code("report-warranty-metrics", { do: "Count the period's claims, the share approved, the days from claim to close and the money given per claim and per unit sold, citing the cases and the spend records behind each number.", skill: "evaluate-customer-service-operations-and-customer", activity: "6.5.4.2" }),
    generate("identify-improvements", { do: "Name the product, terms or instruction change that would cut the top claim cause, with the claims behind it and the cost it would avoid.", skill: "evaluate-customer-service-operations-and-customer", activity: "6.5.4.3", raises: ["set-priorities"] }),
    consider(generate("identify-warranty-waste", { do: "List the claims paid that the terms did not cover, the units repaired more than once and the parts replaced where the investigation found no fault, with what each cost.", skill: "evaluate-customer-service-operations-and-customer", activity: "6.5.4.4" }), { why: "Money given outside the terms, repeat repairs and parts replaced with no fault found are costs the venture never decided to carry.", when: "The venture has closed more than a handful of claims." }),
    consider(person("investigate-doubtful-claims", { do: "List the claims whose purchase record, dates or history disagree with what was claimed, with the records that disagree, and hand them to the founder without writing any accusation to the customer.", skill: "evaluate-customer-service-operations-and-customer", activity: "6.5.4.5", raises: ["legal-or-terms"] }), { why: "A claim whose records contradict each other is judged by a person, never by an agent.", when: "A claim's purchase record, dates or history disagree with what the customer said." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the decision the top claim cause and the warranty cost bear on, add the counts there as evidence, and recommend to the growth lead whether to change the product, the terms or the price.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "warranty-measured", kind: "review", check: "Do the period's claim counts and costs cite their cases and spend records, and does the top cause have a proposed change behind a number?", reviewer: "growth-lead" },
  ],
});
