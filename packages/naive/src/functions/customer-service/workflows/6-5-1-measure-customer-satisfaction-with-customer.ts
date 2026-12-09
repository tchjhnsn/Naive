// customer-service/6-5-1-measure-customer-satisfaction-with-customer as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-5-1-measure-customer-satisfaction-with-customer.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "6-5-1-measure-customer-satisfaction-with-customer",
  function: "customer-service",
  process: "6.5.1",
  title: "Measure customer satisfaction with customer problems, requests, and inquiries handling",
  goal: "What customers say about being helped is collected against their cases, the period's handling is counted, and the changes that would remove the most contacts are with products.",
  measures: ["usage_or_adoption", "revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["support/policy", "support/cases", "customers", "validation/feedback", "product", "product/bugs"],
  steps: [
    generate("solicit-feedback", { do: "Draft one short question to ask a customer just after their case closes, name the customers to ask this period, hand both to the founder to send, and record each answer against its case.", skill: "evaluate-customer-service-operations-and-customer", activity: "6.5.1.1", writes: ["support/cases/[id]"], raises: ["public-commitment"] }),
    code("analyze-service-data", { do: "Count first response and resolution times, repeat contacts inside seven days and contacts per active customer by reason, and name the two changes that would remove the most contacts, each with its count.", skill: "evaluate-customer-service-operations-and-customer", activity: "6.5.1.2", raises: ["set-priorities"] }),
    generate("feed-product", { do: "Hand products the top contact reasons with their counts, the cases behind them and what customers said in their own words, as a handoff products can answer.", skill: "evaluate-customer-service-operations-and-customer", activity: "6.5.1.3", writes: ["operations/handoff/[id]"], raises: ["defer-or-route"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the open decision the period's counts bear on and add them there as evidence, and recommend to the growth lead which reason to remove first.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "handling-measured", kind: "review", check: "Does the period have counts of response time, repeat contacts and contacts per customer that cite their cases, and have the top reasons gone to products?", reviewer: "growth-lead" },
  ],
});
