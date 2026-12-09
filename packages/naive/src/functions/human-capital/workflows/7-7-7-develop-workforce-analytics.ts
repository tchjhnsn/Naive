// human-capital/7-7-7-develop-workforce-analytics as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 7-7-7-develop-workforce-analytics.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "7-7-7-develop-workforce-analytics",
  function: "human-capital",
  process: "7.7.7",
  title: "Develop workforce analytics",
  goal: "Each analysis has a decision and a date behind it, answerable questions written down, a method the founder chose, named data sources, and the data gathered as of one date with where each piece came from.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["human-capital/intake"] },
  reads: ["people", "people/founders", "people/team-plan", "foundation/goals", "operations/activity-summary", "finance/spend", "it/connections", "legal/obligations", "operations/handoff", "decisions/*"],
  steps: [
    person("determine-stakeholder-requirements", { do: "Ask the founder and the strategy lead which decision the analysis is for and the date it is needed by, write both down, and when there is no decision behind it say so and stop rather than producing a report nobody uses.", skill: "manage-employee-information-and-analytics", activity: "7.7.7.1", ask: true }),
    generate("identify-research-questions", { do: "Turn that decision into the few questions the analysis must answer, each one answerable from data the venture has or can honestly get, and drop every question that would not change the decision.", skill: "manage-employee-information-and-analytics", activity: "7.7.7.2" }),
    person("select-workforce-analysis-methodology", { do: "Put the two or three ways the questions could be answered to the founder, with what each needs, what each would miss and the chance it says nothing at the venture's size, and record the founder's choice as the method for this analysis.", skill: "manage-employee-information-and-analytics", activity: "7.7.7.3", ask: true, raises: ["set-priorities"] }),
    generate("identify-workforce-data-sources", { do: "For each question, name the record, the system or the person that holds the data, how current it is and whether the venture may use it for this purpose, and mark the questions nothing answers.", skill: "manage-employee-information-and-analytics", activity: "7.7.7.4" }),
    person("gather-workforce-data", { do: "Collect the named data as of one date, keep it to what the questions need, record where each piece came from and when, and aggregate anything about an identifiable person before it leaves its record.", skill: "manage-employee-information-and-analytics", activity: "7.7.7.5", raises: ["legal-or-terms"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "manage-employee-information-and-analytics", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Record the decision this analysis serves and the method chosen against it, open a decision where a question cannot be answered at all, and tell the strategy lead whether the analysis is worth running.", skill: "manage-employee-information-and-analytics", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "analysis-tied-to-a-decision", kind: "review", check: "Does the analysis name the decision and date it serves, the method the founder chose, and a source for every question or a note that nothing answers it?", reviewer: "strategy-lead" },
  ],
});
