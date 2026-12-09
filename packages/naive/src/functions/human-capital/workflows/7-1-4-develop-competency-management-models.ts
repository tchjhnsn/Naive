// human-capital/7-1-4-develop-competency-management-models as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 7-1-4-develop-competency-management-models.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "7-1-4-develop-competency-management-models",
  function: "human-capital",
  process: "7.1.4",
  title: "Develop competency management models",
  goal: "The venture has a written list of the competencies its work needs, each at a level, with who or what holds it today and its source and date, and the ones nothing holds are named.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["human-capital/intake"] },
  reads: ["people", "people/team-plan", "people/founders", "operations/activity-assignments", "capabilities/processes", "foundation/goals", "glossary", "decisions/*"],
  steps: [
    generate("read-the-work", { do: "Read `operations/activity-assignments`, `capabilities/processes` and the role descriptions, and list the work the venture actually performs, with who or what performs each piece today.", skill: "develop-and-manage-human-resources-hr-planning" }),
    generate("name-the-competencies", { do: "For each piece of that work, name in plain words the competency it takes and the level it takes, enough to do it alone or enough to do it under review, reusing the venture's own words from `glossary` rather than coining new ones.", skill: "develop-and-manage-human-resources-hr-planning" }),
    generate("map-who-holds-each", { do: "Say, competency by competency, who or what holds it today, founder, person or agent, citing the capability register entry and the date it was written, and mark every competency nothing holds.", skill: "develop-and-manage-human-resources-hr-planning" }),
    judge("map-who-holds-each-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("set-the-bar-per-role", { do: "For each role the plan keeps, record the competencies it requires at which level, so a candidate or an agent can be judged against the same list twice.", skill: "develop-and-manage-human-resources-hr-planning" }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-human-resources-hr-planning", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Open a decision for each competency nothing holds, naming whether to learn it, hire it, contract it or drop the work, and recommend to the strategy lead which gap to close first.", skill: "develop-and-manage-human-resources-hr-planning", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "competencies-held-or-named", kind: "review", check: "Does every competency name who or what holds it today, with the capability register entry and its date, or say that nothing holds it?", reviewer: "strategy-lead" },
  ],
});
