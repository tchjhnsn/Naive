// human-capital/7-1-3-monitor-and-update-hr-strategies-plans-and as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 7-1-3-monitor-and-update-hr-strategies-plans-and.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "7-1-3-monitor-and-update-hr-strategies-plans-and",
  function: "human-capital",
  process: "7.1.3",
  title: "Monitor and update HR strategies, plans, and policies",
  goal: "Every people measure the venture set has a current reading with its source, each goal says what the people work changed about it, and the changes the readings call for stand as proposed changes to the plan.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["human-capital/intake"] },
  reads: ["people", "people/team-plan", "people/founders", "foundation/goals", "foundation/telos", "operations/activity-summary", "finance/spend", "purpose/money/summary", "decisions/*"],
  steps: [
    generate("measure-realization-of-objectives", { do: "Read each people measure the strategy set against the records it is defined on, report the number, the period and the record it came from, and say plainly which measures the records cannot yet produce.", skill: "develop-and-manage-human-resources-hr-planning", activity: "7.1.3.1" }),
    generate("measure-contribution-to-business-strategy", { do: "For each goal in `foundation/goals`, say what the people work changed about it in time saved, money saved or an obligation met, with the arithmetic, and say where it changed nothing.", skill: "develop-and-manage-human-resources-hr-planning", activity: "7.1.3.2" }),
    consider(generate("communicate-plans-and-updates", { do: "Draft the update for the people who work on the venture and, where one is owed, for the board or investors from `governance/board` and `investor-relations/updates`, and hand it to the founder, who sends anything that leaves the venture.", skill: "develop-and-manage-human-resources-hr-planning", activity: "7.1.3.3" }), { why: "An update is owed only to someone who is waiting for one.", when: "Someone other than the founders works on the venture, or a board or investor update is due." }),
    person("review-and-revise-hr-plans", { do: "Propose the changes to the workforce plan, the policies and the measures that these readings call for, each with what it costs and what it stops, as a decision for the founder, since only a person writes `people/team-plan`.", skill: "develop-and-manage-human-resources-hr-planning", activity: "7.1.3.4", writes: ["decisions/*"], raises: ["strategy-or-constitution", "set-priorities"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-human-resources-hr-planning", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add each reading as evidence to the decision it bears on, close out any decision the readings have answered, and tell the strategy lead which measure moved least and what you would change first.", skill: "develop-and-manage-human-resources-hr-planning", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "readings-sourced", kind: "review", check: "Does every reading in this run name the record and period it came from, and does every proposed change to the plan say what it costs and what it stops?", reviewer: "strategy-lead" },
  ],
});
