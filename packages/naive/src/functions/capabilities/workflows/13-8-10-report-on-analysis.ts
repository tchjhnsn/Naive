// capabilities/13-8-10-report-on-analysis as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-8-10-report-on-analysis.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-8-10-report-on-analysis",
  function: "capabilities",
  process: "13.8.10",
  title: "Report on analysis",
  goal: "The answer is written where the decision is: one page naming the question, the answer, the counts and the limits, attached to the decision it serves, and nothing claimed that the data did not show.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["operations/handoff", "evidence", "decisions/*", "foundation/goals"],
  steps: [
    generate("write-the-answer-first", { do: "Write the answer in the first sentence, in the words of the question that was asked, and put the method and the working after it.", skill: "develop-manage-and-deliver-analytics", writes: ["operations/handoff/[id]"] }),
    generate("show-the-limits-beside-it", { do: "Put the counts, the window, the dropped rows and what the analysis cannot say next to the answer rather than at the end, so nobody reads the answer without them.", skill: "develop-manage-and-deliver-analytics", writes: ["operations/handoff/[id]"] }),
    generate("attach-it-to-the-decision", { do: "Record the report as evidence on the open decision it was run for, and when it settles the question say so in the decision rather than only in the report.", skill: "develop-manage-and-deliver-analytics", writes: ["decisions/*"], raises: ["domain-fact"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise to the strategy lead what the answer implies for what to do next, leaving the decision itself to the person who holds it.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "answer-and-limits-together", kind: "review", check: "Does the report answer the question asked in its first sentence, with the counts and limits beside the answer, and is it attached to the decision it serves?", reviewer: "strategy-lead" },
  ],
});
