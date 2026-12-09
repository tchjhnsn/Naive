// human-capital/7-7-3-manage-and-maintain-employee-data as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 7-7-3-manage-and-maintain-employee-data.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "7-7-3-manage-and-maintain-employee-data",
  function: "human-capital",
  process: "7.7.3",
  title: "Manage and maintain employee data",
  goal: "Every person who works on the venture has one record whose fields each have a source and a date, nothing is held that the work does not need, who may read each field and how long it is kept are written down, and every removal stands as the founder's decision.",
  measures: ["compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["human-capital/intake"] },
  reads: ["people", "people/founders", "people/founders/[id]", "governance/internal-terms", "legal/obligations", "legal/risks", "it/connections", "operations/handoff", "decisions/*"],
  steps: [
    generate("inventory-the-fields", { do: "List, field by field, what the venture holds about each person in `people` and `people/founders/[id]`, where each field came from, when it was written and why the work needs it.", skill: "manage-employee-information-and-analytics" }),
    generate("correct-and-fill", { do: "Fill the fields the work needs from the agreement or the person's own words, correct what disagrees with its source, and record the source and date of every change you make.", skill: "manage-employee-information-and-analytics", writes: ["people", "people/founders/[id]"] }),
    person("minimize-what-is-held", { do: "Name every field the work does not need and put its removal to the founder as a decision, because removing a person's data cannot be undone and the venture may be obliged to keep some of it.", skill: "manage-employee-information-and-analytics", writes: ["decisions/*"], raises: ["irreversible-data-change", "legal-or-terms"] }),
    person("set-access-and-retention", { do: "Record who may read each field and how long the venture keeps it, taken from the obligation that sets it, and flag everything held past its date.", skill: "manage-employee-information-and-analytics", raises: ["legal-or-terms"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "manage-employee-information-and-analytics", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Open a decision for each removal now due and each field held with no source, attach the field inventory as evidence, and tell the strategy lead which retention date falls next.", skill: "manage-employee-information-and-analytics", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-field-sourced-and-needed", kind: "review", check: "Does every field held about a person name its source, its date and the work that needs it, or stand as an open removal decision?", reviewer: "strategy-lead" },
  ],
});
