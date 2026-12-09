// customer-service/case-triage as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// case-triage.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "case-triage",
  function: "customer-service",
  title: "Triage each new support case",
  goal: "The case has a kind and a contact reason, and its reply is drafted or its escalation open as a decision, inside the policy's first response target.",
  measures: ["usage_or_adoption"],
  trigger: { kind: "event", route: "support/cases/[id]" },
  reads: ["support/policy", "support/cases", "customers", "product/bugs"],
  steps: [
    judge("classify", { do: "Run case triage (node packages/naive/src/engine/case-triage.ts <venture dir> <case id>) and write its proposed case: the contact reason from the policy's reason list, the severity, the capability or open bug it concerns, and an earlier case on the same issue. Set the kind, and any field it left, yourself.", judge: { questions: "packages/naive/src/engine/case-triage.questions.json", detector: "case-triage" }, skill: "support-triage", writes: ["support/cases/[id]"] }),
    person("check-escalation", { do: "If the case matches anything in the policy's escalate_when list, bring it to the founder at once with the case and what is known.", skill: "support-triage", raises: ["legal-or-terms", "irreversible-data-change"] }),
    generate("draft-reply", { do: "Draft the reply from what the records and published help say, and raise it for the founder to send.", skill: "support-triage", raises: ["public-commitment"] }),
    generate("propose-refund", { do: "When the policy's refund rule applies, propose the refund or credit with its amount and the rule it follows.", raises: ["spend-money"] }),
    judge("route", { do: "Send a reproducible defect to products and buying interest to marketing and sales as handoffs, as case triage's route answer says, and link them from the case.", judge: { questions: "packages/naive/src/engine/case-triage.questions.json", detector: "case-triage" }, writes: ["operations/handoff/[id]", "support/cases/[id]"], raises: ["defer-or-route"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "triaged", kind: "review", check: "Does the case have a kind and a reason, and is its reply drafted or its escalation open as a decision within the policy's first response target?", reviewer: "growth-lead" },
  ],
});
