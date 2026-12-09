// human-capital/7-7-9-manage-collect-employee-suggestions-and-perform as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 7-7-9-manage-collect-employee-suggestions-and-perform.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "7-7-9-manage-collect-employee-suggestions-and-perform",
  function: "human-capital",
  process: "7.7.9",
  title: "Manage/Collect employee suggestions and perform employee research",
  goal: "The suggestions and employee research the venture collects are kept as data: one entry each in a fixed shape, grouped and counted, readable over time, with every answer given traceable back to the entry.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["human-capital/intake"] },
  reads: ["people", "people/founders", "foundation/goals", "capabilities/postmortems", "operations/activity-summary", "operations/handoff", "decisions/*"],
  steps: [
    generate("define-the-entry", { do: "Say what is kept for each suggestion and each piece of employee research: the date, the source, the text as it was given, the group it falls in and the answer given, and keep every entry to exactly those fields.", skill: "manage-employee-information-and-analytics" }),
    generate("collect-and-group", { do: "Record each new suggestion and research answer in that shape, put the ones that say the same thing in one group, count each group, and never rewrite what someone said into your own words.", skill: "manage-employee-information-and-analytics" }),
    generate("read-as-a-measure", { do: "Report what the groups say over time, how many entries were answered and how long an answer took, and say plainly where the counts are too few to mean anything.", skill: "manage-employee-information-and-analytics" }),
    judge("keep-it-unidentifying", { do: "Check before reporting that no group is small enough to point at one person, and merge or withhold any that is.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Check before reporting that no group is small enough to point at one person, and merge or withhold any that is." }], detector: "step-criteria" }, skill: "manage-employee-information-and-analytics" }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "manage-employee-information-and-analytics", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Open a decision for each group the venture should act on, add the counts as evidence to the decision they bear on, and tell the strategy lead which group has grown most since the last run.", skill: "manage-employee-information-and-analytics", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "entries-in-one-shape", kind: "review", check: "Is every entry in the defined shape with the text as it was given, and is no reported group small enough to identify one person?", reviewer: "strategy-lead" },
  ],
});
