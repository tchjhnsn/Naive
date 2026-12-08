// human-capital/7-2-1-manage-employee-requisitions as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 7-2-1-manage-employee-requisitions.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "7-2-1-manage-employee-requisitions",
  function: "human-capital",
  process: "7.2.1",
  title: "Manage employee requisitions",
  goal: "Every role the venture is filling has a requisition the founder approved, saying what it is for, what an agent cannot do, what it pays, what it costs and when it closes, and no search is running without one.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { records: ["people/team-plan"], meetings: ["human-capital/intake"] },
  reads: ["people", "people/team-plan", "people/founders", "foundation/goals", "foundation/constraints", "finance/budget", "purpose/money/summary", "governance/delegation", "operations/handoff", "decisions/*"],
  steps: [
    judge("align-staffing-plan", { do: "Check each role the venture wants to fill against `people/team-plan` and `foundation/goals`, and for any role the plan does not hold, stop and say which goal it would serve and that the plan must change first.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Check each role the venture wants to fill against `people/team-plan` and `foundation/goals`, and for any role the plan does not hold, stop and say which goal it would serve and that the plan must change first." }], detector: "step-criteria" }, skill: "recruit-source-and-select-employees", activity: "7.2.1.1" }),
    generate("open-job-requisitions", { do: "Draft one requisition per aligned role: what the role is for, what it decides, the work an agent cannot do with the capability register entry behind that, the terms, the fully loaded cost and the date the role must be filled by, and keep it on the handoff as evidence.", skill: "recruit-source-and-select-employees", activity: "7.2.1.2" }),
    person("approve-job-requisition", { do: "Put the drafted requisition to the founder with its cost, the agent alternative and what the venture stops doing while the role is empty, record the founder's answer as the decision, and start no search until it is approved.", skill: "recruit-source-and-select-employees", activity: "7.2.1.3", writes: ["decisions/*"], raises: ["strategy-or-constitution", "spend-money"] }),
    generate("post-job-requisitions", { do: "Draft the public wording of the approved requisition, with pay stated where the venture must or chooses to state it, list the places to post it with each one's cost, and hand both to the founder, who posts it, because a job posting is a public statement.", skill: "recruit-source-and-select-employees", activity: "7.2.1.4", raises: ["public-commitment"] }),
    consider(person("modify-job-requisitions", { do: "When the role changes mid-search, write the change, its date and its reason onto the requisition, tell every candidate already in the search through the founder, and put any change to pay, scope or equity back to the founder.", skill: "recruit-source-and-select-employees", activity: "7.2.1.5", raises: ["spend-money", "ownership-or-control"] }), { why: "A role that quietly changed mid-search misleads the people still in it.", when: "The founder has changed the role's scope, pay or terms while a search is open." }),
    generate("notify-hiring-manager", { do: "Tell whoever will actually work with the hire, which in a solo venture is the founder, that the requisition is approved, what they must do and by when, and record the date you told them.", skill: "recruit-source-and-select-employees", activity: "7.2.1.6" }),
    code("manage-requisition-dates", { do: "Keep each requisition's opened, posted, target and close dates current, and flag every requisition past its close date for the founder to extend, refill or close.", skill: "recruit-source-and-select-employees", activity: "7.2.1.7" }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "recruit-source-and-select-employees", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Record each approved, changed or closed requisition against the decision that settled it, open a decision for any role still waiting on the founder, and recommend to the strategy lead which open requisition to work first.", skill: "recruit-source-and-select-employees", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "requisitions-approved-and-aligned", kind: "review", check: "Does every open requisition trace to a role in the team plan and carry the founder's recorded approval with its cost and agent alternative?", reviewer: "strategy-lead" },
  ],
});
