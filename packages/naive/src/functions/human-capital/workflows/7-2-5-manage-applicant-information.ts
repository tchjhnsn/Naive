// human-capital/7-2-5-manage-applicant-information as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 7-2-5-manage-applicant-information.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "7-2-5-manage-applicant-information",
  function: "human-capital",
  process: "7.2.5",
  title: "Manage applicant information",
  goal: "Every applicant has one record holding only what they shared and what the work needs, each one's stage and classification are current, non-hires are archived with a removal date, and nothing personal is deleted without the founder's decision.",
  measures: ["compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["human-capital/intake"] },
  reads: ["people", "people/team-plan", "legal/obligations", "legal/risks", "it/connections", "operations/handoff", "decisions/*"],
  steps: [
    person("obtain-candidate-background", { do: "Collect only what the candidate gave you and what the role's work requires, ask the candidate directly for anything else rather than inferring it, and leave any check that needs a third party or the candidate's consent to the founder.", skill: "recruit-source-and-select-employees", activity: "7.2.5.1", raises: ["legal-or-terms"] }),
    generate("create-applicant-record", { do: "Write one entry per applicant on the handoff, since Naive has no applicant record route: name, the role applied for, where they came from, the date of each step and the scores, and nothing about the person beyond that.", skill: "recruit-source-and-select-employees", activity: "7.2.5.2" }),
    judge("track-applicant-data", { do: "Keep each applicant's stage current, record the role's classification and the level of experience the work calls for, and never carry a note from one search into another unless the applicant said it again.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Keep each applicant's stage current, record the role's classification and the level of experience the work calls for, and never carry a note from one search into another unless the applicant said it again." }], detector: "step-criteria" }, skill: "recruit-source-and-select-employees", activity: "7.2.5.3" }),
    person("archive-non-hires", { do: "Archive each non-hire with the date the search closed and the date their record may be removed, taken from the obligation that sets it, and put every removal of a person's data to the founder.", skill: "recruit-source-and-select-employees", activity: "7.2.5.4", raises: ["irreversible-data-change", "legal-or-terms"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "recruit-source-and-select-employees", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Open a decision for each removal of personal data that is now due and for any field the venture holds but the work does not need, and tell the strategy lead what the retention dates oblige next.", skill: "recruit-source-and-select-employees", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "only-what-was-shared", kind: "review", check: "Does every applicant entry hold only what the applicant shared or the work requires, and does every non-hire carry a close date and a removal date?", reviewer: "strategy-lead" },
  ],
});
