// human-capital/7-7-8-implement-workforce-analytics as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 7-7-8-implement-workforce-analytics.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "7-7-8-implement-workforce-analytics",
  function: "human-capital",
  process: "7.7.8",
  title: "Implement workforce analytics",
  goal: "The gathered data is in one shape with every rule and dropped row recorded, each question has an answer with its uncertainty and what the data cannot tell, and the one page the decision needs is with the founder.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["human-capital/intake"] },
  reads: ["people", "people/founders", "people/team-plan", "foundation/goals", "operations/activity-summary", "finance/spend", "operations/handoff", "decisions/*"],
  steps: [
    generate("transform-workforce-analysis-data", { do: "Put the gathered data into the one shape the questions can be read from, recording every rule you applied and every row you dropped with why, so the same numbers can be produced again from the same sources.", skill: "manage-employee-information-and-analytics", activity: "7.7.8.1" }),
    generate("develop-insights", { do: "Answer each question with the number, how uncertain it is at this few people, what the data cannot tell, and the alternative explanation you could not rule out, and never report a difference the numbers cannot carry.", skill: "manage-employee-information-and-analytics", activity: "7.7.8.2" }),
    generate("communicate-outcomes", { do: "Write the one page the decision needs, the question, the answer, the confidence and the recommended action, and hand it to the founder, who says anything that goes outside the venture.", skill: "manage-employee-information-and-analytics", activity: "7.7.8.3", raises: ["public-commitment"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "manage-employee-information-and-analytics", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add each answer as evidence to the decision the analysis was run for, open a decision where the answer changes what the venture should do, and tell the strategy lead what the analysis could not settle.", skill: "manage-employee-information-and-analytics", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "answers-carry-their-uncertainty", kind: "review", check: "Does every answer state its uncertainty, what the data cannot tell and the alternative explanation that was not ruled out?", reviewer: "strategy-lead" },
  ],
});
