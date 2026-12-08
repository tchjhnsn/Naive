// risk-and-compliance/11-3-6-amend-or-create-policy as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 11-3-6-amend-or-create-policy.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "11-3-6-amend-or-create-policy",
  function: "risk-and-compliance",
  process: "11.3.6",
  title: "Amend or create policy",
  goal: "The rule that was missing, unclear or unfollowed is named with the cause behind it, the founder has decided the change, and a record now carries the duty or the review the change creates.",
  measures: ["compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["risk-and-compliance/intake"] },
  reads: ["legal/obligations", "legal/risks", "governance/decision-rights", "governance/internal-terms", "capabilities/processes", "operations/handoff"],
  steps: [
    generate("name-what-failed", { do: "Say which rule was missing, which was unclear and which was simply not followed, citing the investigation and the records that show it, so the change answers a cause rather than a feeling.", skill: "manage-remediation-efforts" }),
    judge("name-what-failed-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("draft-the-change", { do: "Draft the new or changed rule in plain sentences naming who it binds, what it requires, how anyone can tell it was followed and what it costs in time each month, and write what would show the change did not work.", skill: "manage-remediation-efforts", writes: ["operations/handoff/[id]"] }),
    person("bring-it-to-the-founder", { do: "Bring the draft to the founder as one decision with leaving the rule alone offered as a real option and the cost of each, and change nothing until the founder has decided.", skill: "manage-remediation-efforts", raises: ["legal-or-terms", "set-priorities"] }),
    person("carry-it-into-the-records", { do: "Once the founder has decided, turn the rule into the records that enforce it, a dated duty on the obligations register and a review date and treatment on the risk it covers, and name the workflow step that will check it.", skill: "manage-remediation-efforts", ask: true, writes: ["legal/obligations/[id]", "legal/risks/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add the decided rule to the decision the failure opened, and raise to the finance lead any rule the founder left alone that a live risk still needs.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "rule-change-recorded", kind: "review", check: "Does the change name the rule that failed and the cause behind it, did the founder decide it, and does a record now carry the duty or the review the rule creates?", reviewer: "finance-lead" },
  ],
});
