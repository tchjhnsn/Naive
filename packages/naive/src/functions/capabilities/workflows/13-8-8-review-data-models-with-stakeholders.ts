// capabilities/13-8-8-review-data-models-with-stakeholders as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-8-8-review-data-models-with-stakeholders.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-8-8-review-data-models-with-stakeholders",
  function: "capabilities",
  process: "13.8.8",
  title: "Review data models with stakeholders",
  goal: "The person who asked the question has seen the model as it is: its answer, its assumptions and its error, has said which assumptions are wrong, and their objections are recorded against the model.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["operations/handoff", "evidence", "decisions/*", "operations/meeting"],
  steps: [
    generate("prepare-the-review", { do: "Put the model in front of the asker as one page: the question, the answer, the assumptions in plain words, the error on unseen data, and what it cannot tell them.", skill: "develop-manage-and-deliver-analytics", writes: ["operations/handoff/[id]"] }),
    person("ask-which-assumptions-are-wrong", { do: "Ask the asker which assumptions do not match what they know, since only they know the business behind the numbers, and record each answer against the assumption it corrects.", skill: "develop-manage-and-deliver-analytics", ask: true, writes: ["operations/handoff/[id]"] }),
    generate("record-the-objections", { do: "Write each objection with the part of the model it touches and whether it would change the answer, and mark the ones that must be settled before anyone acts on it.", skill: "develop-manage-and-deliver-analytics", writes: ["operations/handoff/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach the review and its objections to the decision the analysis serves, and raise whether to refine the model or act on it as it stands.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "assumptions-tested-by-a-person", kind: "review", check: "Did the person who asked the question see every assumption in plain words, and is each of their objections recorded against the part of the model it touches?", reviewer: "strategy-lead" },
  ],
});
