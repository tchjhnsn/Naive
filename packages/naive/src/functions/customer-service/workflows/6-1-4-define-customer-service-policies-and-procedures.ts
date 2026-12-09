// customer-service/6-1-4-define-customer-service-policies-and-procedures as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-1-4-define-customer-service-policies-and-procedures.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "6-1-4-define-customer-service-policies-and-procedures",
  function: "customer-service",
  process: "6.1.4",
  title: "Define customer service policies and procedures",
  goal: "The support policy holds the rules support runs on, the refund rule, the escalation triggers and what the agent may answer alone, and each rule names the decision or the person that approved it.",
  measures: ["usage_or_adoption", "revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["support/policy", "support/cases", "decisions", "finance/spend", "legal/obligations", "customers"],
  steps: [
    generate("read-what-was-decided", { do: "Read the decided decisions about customers, refunds and replies and write the rule each one set, so the policy records what the venture already does rather than something new.", skill: "develop-customer-service-strategy" }),
    person("draft-refund-rule", { do: "Draft the refund and credit rule, when it applies, up to how much and what always goes to a person, and raise it for the founder, because it changes what the venture owes a customer.", skill: "develop-customer-service-strategy", writes: ["support/policy"], raises: ["legal-or-terms"] }),
    generate("draft-escalation-list", { do: "Draft the list of contacts that go to a person at once, a legal threat, a safety risk, a chargeback, a request to delete data, a public post and anything over the refund limit, with the decision class each is raised as.", skill: "develop-customer-service-strategy", writes: ["support/policy"] }),
    generate("draft-what-the-agent-answers", { do: "Draft what the agent may answer alone from the records and the published help, what it must hold for the founder, and the words it uses when it cannot answer at all.", skill: "develop-customer-service-strategy", writes: ["support/policy"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the decision each new rule settles or reopens, add the draft rule there, and recommend to the growth lead which missing rule costs the venture most time today.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "rules-approved", kind: "review", check: "Does every rule in the policy name the decision or the person that approved it, and does the escalation list name a decision class for each trigger?", reviewer: "growth-lead" },
  ],
});
