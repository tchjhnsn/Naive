// risk-and-compliance/11-3-1-create-remediation-plans as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 11-3-1-create-remediation-plans.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "11-3-1-create-remediation-plans",
  function: "risk-and-compliance",
  process: "11.3.1",
  title: "Create remediation plans",
  goal: "The event that caused harm has a written plan separating what stops the harm from what puts it right, each step with one owner, a date and the evidence that closes it, and every deadline the event created is on the obligations register.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["risk-and-compliance/intake"] },
  reads: ["legal/risks", "legal/obligations", "operations/handoff", "support/cases", "customers", "it/connections", "evidence"],
  steps: [
    generate("scope-the-harm", { do: "Write what went wrong, when it started, what it touched in records, customers, money and duties, and whether it is still happening, citing the record or the founder's account behind each line, and tie it to the risk record it proves or write that risk now.", skill: "manage-remediation-efforts", writes: ["legal/risks/[id]"] }),
    judge("scope-the-harm-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("draft-the-plan", { do: "Write the plan on the handoff in two parts, the steps that stop the harm now and the steps that put it right afterwards, each with one owner, a date and the evidence that closes it, keeping the two apart so the urgent part is not held up by the thorough part.", skill: "manage-remediation-efforts", writes: ["operations/handoff/[id]"] }),
    person("record-the-deadlines", { do: "Add every duty the event creates to the obligations register with its deadline, such as a notification window, a filing or a customer's contractual notice, the ones that cannot be cured first, and bring each to the founder as a decision.", skill: "manage-remediation-efforts", writes: ["legal/obligations/[id]"], raises: ["legal-or-terms"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add the plan and its deadlines to the decision the event opened, and raise to the finance lead which steps come before the venture's other work this week.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "plan-owned-and-dated", kind: "review", check: "Does the plan keep stopping the harm apart from putting it right, with one owner and a date on every step, and is every deadline the event created an obligation?", reviewer: "finance-lead" },
  ],
});
