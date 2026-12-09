// capabilities/13-2-3-manage-projects as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-2-3-manage-projects.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-2-3-manage-projects",
  function: "capabilities",
  process: "13.2.3",
  title: "Manage projects",
  goal: "The project has one handoff chain from scope to close: what it is for and how it will be judged, a plan with the roles and resources it needs, evidence as it runs, a report against its measures, and a closing record of what was learned.",
  measures: ["flow_and_lead_time", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["operations/handoff", "foundation/goals", "foundation/requirements", "evidence", "capabilities/processes", "people/team-plan", "finance/budget"],
  steps: [
    person("establish-project-scope", { do: "Write what the project must make true, what it will not do, the people, money and tools it needs, and the measures and indicators it will be judged by, and bring the founder the case for doing it now against the other work in flight, since choosing and funding a project is the founder's.", skill: "manage-portfolio-program-and-project", activity: "13.2.3.1", ask: true, writes: ["operations/handoff/[id]"], raises: ["set-priorities"] }),
    judge("identify-project-methodologies", { do: "Pick how this project will be run from how uncertain its outcome is, a short fixed sequence when the work is known and a set of timeboxed attempts when it is not, and write the choice and its reason on the project's handoff.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Pick how this project will be run from how uncertain its outcome is, a short fixed sequence when the work is known and a set of timeboxed attempts when it is not, and write the choice and its reason on the project's handoff." }], detector: "step-criteria" }, skill: "manage-portfolio-program-and-project", activity: "13.2.3.2", writes: ["operations/handoff/[id]"] }),
    generate("develop-project-plans", { do: "Break the project into handoffs with done criteria in the order they must finish, name the role on each and the tools or access it needs, say who is told what as the work lands, and leave the hiring, the spending and the launch date to the founder.", skill: "manage-portfolio-program-and-project", activity: "13.2.3.3", writes: ["operations/handoff/[id]"], raises: ["set-priorities"] }),
    generate("execute-projects", { do: "Work the handoffs in order, write evidence against each done criterion as it passes, report the project's status with what moved and what is blocked, and bring any change to its scope back to the founder rather than absorbing it.", skill: "manage-portfolio-program-and-project", activity: "13.2.3.4", writes: ["operations/handoff/[id]"] }),
    generate("review-and-report-project-performance", { do: "Report the project against the measures its scope named: what was delivered, what the measure now reads, how long each stage took and where the time went, each cited to a handoff or an evidence record.", skill: "manage-portfolio-program-and-project", activity: "13.2.3.5", writes: ["operations/handoff/[id]"], raises: ["domain-fact"] }),
    judge("review-and-report-project-performance-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("close-projects", { do: "Close the project's handoffs, write the recurring work it leaves behind as a process record with an owner, and record what would be done differently next time as lessons another project can reuse.", skill: "manage-portfolio-program-and-project", activity: "13.2.3.6", writes: ["capabilities/processes/[id]", "operations/handoff/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise to the strategy lead whether the project met what it was started for, and what the venture should do with the capability it now has.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "judged-by-its-own-measures", kind: "review", check: "Is the project reported against the measures its own scope named, and does its close leave an owned process record for the recurring work it created?", reviewer: "strategy-lead" },
  ],
});
