// capabilities/13-8-7-create-data-models as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-8-7-create-data-models.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-8-7-create-data-models",
  function: "capabilities",
  process: "13.8.7",
  title: "Create data models",
  goal: "The model is built and written down so someone else could run it: its inputs, the rule it applies, its assumptions, and how far it was right on data it had not seen.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["operations/handoff", "evidence", "evidence/eval-plan", "capabilities/processes"],
  steps: [
    generate("write-the-simplest-rule-first", { do: "Build the simplest thing that answers the question, a count, a rate or a ratio, and record it as the baseline every later model must beat.", skill: "develop-manage-and-deliver-analytics", writes: ["operations/handoff/[id]"] }),
    generate("write-the-model-down", { do: "Record the model's inputs, the rule it applies and every assumption it rests on, in enough detail that another person could compute the same answer by hand.", skill: "develop-manage-and-deliver-analytics", writes: ["operations/handoff/[id]"] }),
    generate("test-it-on-data-it-has-not-seen", { do: "Hold back part of the data or a later window, run the model against it, and write how far off it was and where it was worst, against the baseline.", skill: "develop-manage-and-deliver-analytics", writes: ["operations/handoff/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach the model, its baseline and its error to the handoff as evidence, and raise to the strategy lead whether it is good enough to act on.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "beats-a-baseline", kind: "review", check: "Is the model written down well enough to be recomputed by hand, and was it measured on data it had not seen against a simple baseline?", reviewer: "strategy-lead" },
  ],
});
