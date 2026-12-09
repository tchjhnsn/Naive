// risk-and-compliance/weekly-compliance-check as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// weekly-compliance-check.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "weekly-compliance-check",
  function: "risk-and-compliance",
  title: "Check the compliance calendar each week",
  goal: "Every obligation past its alert date is either met with its evidence or open as a decision for the founder, and every new grant or lease has the duties it creates recorded.",
  measures: ["compliance_met"],
  trigger: { kind: "schedule", cadence: "weekly" },
  reads: ["legal/obligations", "governance/ownership", "assets/leases", "evidence"],
  steps: [
    code("find-due", { do: "List every upcoming obligation whose alert date (twice its preparation days before the due date) has passed, most urgent first, not curable before late fee before curable.", skill: "compliance-calendar" }),
    person("prepare", { do: "For each one due, prepare what the owner needs to file, sign or pay (the form, the figures and the fee) and bring it to the founder as a decision.", skill: "compliance-calendar", raises: ["legal-or-terms", "spend-money"] }),
    code("record-met", { do: "Mark each obligation met only with its evidence (a filing receipt or proof of mailing), and roll a recurring one forward to its next due date.", writes: ["legal/obligations/[id]"] }),
    judge("catch-new", { do: "Judge each new ownership grant and new lease for the duties it creates, leaving every due date to code.", judge: { questions: "packages/naive/src/engine/compliance-duties.questions.json", detector: "compliance-duties" } }),
    person("catch-new-write", { do: "Check new ownership grants and new leases for duties they create (an 83(b) within 30 days of a grant, a lease's notice date) and add each as an obligation.", writes: ["legal/obligations/[id]"], raises: ["ownership-or-control"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "nothing-due-silent", kind: "review", check: "Is every obligation past its alert date either met with evidence or open as a decision for the founder?", reviewer: "finance-lead" },
  ],
});
