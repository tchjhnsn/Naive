// human-capital/7-3-3-manage-employee-career-development as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 7-3-3-manage-employee-career-development.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "7-3-3-manage-employee-career-development",
  function: "human-capital",
  process: "7.3.3",
  title: "Manage employee career development",
  goal: "Each person has one named next competency to gain with how it will be practised on real work, the venture's limits on paying for learning are written down, and the roles the venture cannot run without have a named successor or say they have none.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["human-capital/intake"] },
  reads: ["people", "people/founders", "people/team-plan", "foundation/goals", "capabilities/processes", "finance/budget", "governance/delegation", "operations/handoff", "decisions/*"],
  steps: [
    generate("define-development-guidelines", { do: "Write what the venture will and will not pay for in learning, how much working time a person may spend on it, who approves each, and put the money and time limits to the founder.", skill: "manage-employee-onboarding-training-and", activity: "7.3.3.1", raises: ["spend-money"] }),
    consider(generate("develop-career-plans-and-paths", { do: "For each person, write where the work could lead in this venture, the competencies and decision rights each step adds, and say plainly where the venture is too small to offer a next step rather than inventing one.", skill: "manage-employee-onboarding-training-and", activity: "7.3.3.2" }), { why: "A path the venture cannot honour is worse than saying there is none yet.", when: "The person asked, or the plan holds a role above the one they hold." }),
    generate("manage-skill-and-competency-development", { do: "Compare each person's competencies with what their role and the workforce plan need, and propose the single thing to learn next, with the real task it will be practised on and how it will be seen to have worked.", skill: "manage-employee-onboarding-training-and", activity: "7.3.3.3" }),
    consider(generate("establish-succession-plans", { do: "Name the roles the venture cannot run without, the person or agent who would take each one over, what handing it over would take in access, records and time, and review the list each time the team plan changes.", skill: "manage-employee-onboarding-training-and", activity: "7.3.3.4" }), { why: "Succession matters most where one person holds work nobody else could pick up.", when: "Someone other than the founders holds work nobody else can do, or the founder asks." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "manage-employee-onboarding-training-and", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Open a decision for each learning cost and each unfilled successor, attach the competency comparison as evidence, and recommend to the strategy lead which gap to close before the next quarter.", skill: "manage-employee-onboarding-training-and", writes: ["decisions/*"], raises: ["set-priorities", "spend-money"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "next-competency-practised-on-real-work", kind: "review", check: "Does every person's next competency name the real task it will be practised on and how the venture will see whether it worked?", reviewer: "strategy-lead" },
  ],
});
