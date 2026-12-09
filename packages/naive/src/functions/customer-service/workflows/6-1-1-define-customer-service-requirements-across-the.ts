// customer-service/6-1-1-define-customer-service-requirements-across-the as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-1-1-define-customer-service-requirements-across-the.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "6-1-1-define-customer-service-requirements-across-the",
  function: "customer-service",
  process: "6.1.1",
  title: "Define customer service requirements across the enterprise",
  goal: "Every promise the venture has already made about helping customers, and every demand its contacts place on support, is written in the support policy as a requirement that cites the record it came from.",
  measures: ["usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["support/policy", "support/cases", "customers", "product/bugs", "foundation/icp", "foundation/telos", "service-delivery/offers", "marketing/message", "legal/obligations"],
  steps: [
    generate("collect-promises", { do: "Read the published messages, the offers and the legal obligations and list every promise the venture has already made about help, response time, uptime, refunds or returns, each quoted with the record it sits in.", skill: "develop-customer-service-strategy" }),
    judge("collect-promises-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    code("count-what-customers-need", { do: "Count the open and closed cases by reason and by channel and name the requirement each cluster implies, such as a reason that needs published help or a channel nobody answers at the weekend, with the case counts behind it.", skill: "develop-customer-service-strategy" }),
    person("ask-the-limits", { do: "Ask the founder how many hours a week support may take, who besides the founder may answer a customer, and what must never be promised, because no record says any of it.", skill: "develop-customer-service-strategy", ask: true }),
    generate("draft-requirements", { do: "Draft the requirements into the support policy, each one citing the promise, the case count or the obligation behind it, and raise the draft for the founder, because the policy is what the venture tells its customers.", skill: "develop-customer-service-strategy", writes: ["support/policy"], raises: ["public-commitment"] }),
    judge("draft-requirements-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the open decision each requirement bears on and add the requirement there as evidence, and recommend to the growth lead which requirement to meet first.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "requirements-traced", kind: "review", check: "Does every requirement in the support policy cite the promise, case count or obligation it came from, and is the draft waiting on the founder rather than already published?", reviewer: "growth-lead" },
  ],
});
