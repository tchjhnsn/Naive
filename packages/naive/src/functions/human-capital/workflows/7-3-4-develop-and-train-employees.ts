// human-capital/7-3-4-develop-and-train-employees as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 7-3-4-develop-and-train-employees.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "7-3-4-develop-and-train-employees",
  function: "human-capital",
  process: "7.3.4",
  title: "Develop and train employees",
  goal: "The capabilities the goals demand are named, set against what people and agents hold today, ranked by the goal each gap blocks, and each gap the venture chose to close has a specific way to close it with its cost and the task it is practised on.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["human-capital/intake"] },
  reads: ["people", "people/founders", "people/team-plan", "foundation/goals", "foundation/telos", "capabilities/processes", "capabilities/postmortems", "finance/budget", "legal/obligations", "operations/handoff", "decisions/*"],
  steps: [
    generate("align-development-needs", { do: "Read `foundation/goals` and the workforce plan and say which capability the venture must gain in the next two quarters, then which person or agent would carry it and why that one.", skill: "manage-employee-onboarding-training-and", activity: "7.3.4.1" }),
    generate("define-competencies-and-skills", { do: "For each role, write the competencies it needs and the level of each, reusing the venture's competency list and `glossary` rather than inventing new names for the same thing.", skill: "manage-employee-onboarding-training-and", activity: "7.3.4.2" }),
    judge("align-learning-to-competencies", { do: "Match each missing competency to one specific way to gain it, naming the source, its cost, its hours and who delivers it, and drop anything that has no named competency behind it.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Match each missing competency to one specific way to gain it, naming the source, its cost, its hours and who delivers it, and drop anything that has no named competency behind it." }], detector: "step-criteria" }, skill: "manage-employee-onboarding-training-and", activity: "7.3.4.3" }),
    generate("establish-training-needs", { do: "Set the needed level against the held level, competency by competency, and rank the gaps by the goal each one blocks and by what the venture loses each month it stays open.", skill: "manage-employee-onboarding-training-and", activity: "7.3.4.4" }),
    consider(generate("deliver-training-programs", { do: "Build the small training the top gaps call for, the material, who delivers it, when, and the real task it is practised on, and put any paid course, trainer or licence to the founder before booking it.", skill: "manage-employee-onboarding-training-and", activity: "7.3.4.5", raises: ["spend-money"] }), { why: "Built training is worth the hours only once a gap is blocking a goal.", when: "A ranked gap blocks a live goal and no cheaper way to close it exists." }),
    consider(person("manage-examinations-and-certifications", { do: "Keep the certifications the venture's work requires: who holds which, its number, its expiry, what renewal takes and the date each was last checked, and leave every approach to a certifying body and every appraisal of experience to the founder.", skill: "manage-employee-onboarding-training-and", activity: "7.3.4.6", raises: ["legal-or-terms", "spend-money"] }), { why: "Some work may not lawfully be done without a current licence or certification, and an expiry is a compliance date.", when: "The venture's work, or a client's contract, requires a licence or certification." }),
    consider(generate("evaluate-learning-programs", { do: "Say whether each training changed the work: the measure before and after, the task it was practised on and what else changed at the same time, and recommend stopping anything that showed nothing.", skill: "manage-employee-onboarding-training-and", activity: "7.3.4.7" }), { why: "Training that changes no measure is cost with no return, and only a finished training can be judged.", when: "A training has finished since the last run." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "manage-employee-onboarding-training-and", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Open a decision for each paid training and each certification the venture must hold, attach the ranked gap list as evidence, and tell the strategy lead which capability gap blocks the most goals.", skill: "manage-employee-onboarding-training-and", writes: ["decisions/*"], raises: ["set-priorities", "spend-money"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "gaps-ranked-by-goal", kind: "review", check: "Is every training in this run tied to a named competency gap, ranked by the goal it blocks, with its cost and the real task it is practised on?", reviewer: "strategy-lead" },
  ],
});
