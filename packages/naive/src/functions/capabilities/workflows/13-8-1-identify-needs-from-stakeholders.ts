// capabilities/13-8-1-identify-needs-from-stakeholders as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-8-1-identify-needs-from-stakeholders.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-8-1-identify-needs-from-stakeholders",
  function: "capabilities",
  process: "13.8.1",
  title: "Identify needs from stakeholders",
  goal: "The analysis has a question behind it: who needs the answer, the decision it would change, the date it is needed by, and what they would do differently under each possible answer.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["decisions/*", "foundation/goals", "operations/lead", "capabilities/processes", "system/decision-index"],
  steps: [
    person("name-the-asker-and-the-decision", { do: "Name who wants the answer and the open decision or goal it would serve, and when no decision is behind the question say so and stop rather than analyzing for interest.", skill: "develop-manage-and-deliver-analytics", ask: true }),
    generate("write-the-question-and-the-date", { do: "Write the question in one sentence that an answer could be wrong about, with the date the answer is needed by, and record it on the handoff.", skill: "develop-manage-and-deliver-analytics", writes: ["operations/handoff/[id]"] }),
    generate("state-what-each-answer-would-change", { do: "For each answer the question could have, write what the venture would do differently, and when the answers all lead to the same action say that the analysis is not worth running.", skill: "develop-manage-and-deliver-analytics", writes: ["operations/handoff/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach the question, its date and what each answer would change to the decision it serves, and raise to the strategy lead whether it is worth the hours.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "answer-would-change-something", kind: "review", check: "Does the question name an open decision, a date, and at least two answers that would lead the venture to act differently?", reviewer: "strategy-lead" },
  ],
});
