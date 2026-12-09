// human-capital/7-6-3-relocate-employees-and-manage-assignments as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 7-6-3-relocate-employees-and-manage-assignments.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "7-6-3-relocate-employees-and-manage-assignments",
  function: "human-capital",
  process: "7.6.3",
  title: "Relocate employees and manage assignments",
  goal: "Every person working from somewhere other than where they were engaged has a recorded assignment with its dates, its terms, where they are paid and the tax, immigration and employment questions that place raises, all put to the founder before it starts.",
  measures: ["compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["human-capital/intake"] },
  reads: ["people", "people/founders", "governance/internal-terms", "legal/obligations", "legal/risks", "finance/budget", "purpose/money/summary", "operations/handoff", "decisions/*"],
  steps: [
    consider(person("manage-expatriates", { do: "For each person working in a country other than the one they were engaged in, record the assignment's dates, where they are paid from, which law their engagement names, and the tax, immigration, social security and employment questions that place raises, and hand every one of them to the founder and counsel before the assignment starts.", skill: "redeploy-and-retire-employees", activity: "7.6.3.1", raises: ["legal-or-terms", "spend-money"] }), { why: "A person working in another country can create an employer obligation and a tax presence for the venture there.", when: "Someone works, or asks to work, from a country other than the one their engagement names." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "redeploy-and-retire-employees", writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Open a decision for each assignment and each obligation the place creates, attach the citations as evidence, and tell the strategy lead whether any assignment is running before its questions were answered.", skill: "redeploy-and-retire-employees", writes: ["decisions/*"], raises: ["set-priorities", "legal-or-terms"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "assignment-questions-answered-first", kind: "review", check: "Does every running assignment have its tax, immigration and employment questions recorded and put to the founder before it started?", reviewer: "strategy-lead" },
  ],
});
