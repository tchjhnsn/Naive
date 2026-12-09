// strategy/1-3-5-execute-strategic-initiatives as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 1-3-5-execute-strategic-initiatives.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "1-3-5-execute-strategic-initiatives",
  function: "strategy",
  process: "1.3.5",
  title: "Execute strategic initiatives",
  goal: "Every selected initiative is running as claimed handoffs with done criteria and evidence, and anything that has stopped moving is named with what is blocking it.",
  measures: ["impact"],
  trigger: { kind: "request" },
  requires: { meetings: ["strategy/intake"] },
  reads: ["foundation/goals", "operations/handoff", "operations/lead", "operations/time-box", "evidence", "decisions/*"],
  steps: [
    generate("open-the-work", { do: "For each selected initiative open one handoff per function that must act, naming the goal it serves, the measure, the owner role, the date and the done criteria that would prove it finished, and leave each one for its own role to claim.", skill: "develop-and-measure-strategic-initiatives", writes: ["operations/handoff/[id]"] }),
    generate("track-the-work", { do: "Read each initiative's handoffs and write on the ones addressed to you what has been finished and the evidence for it, quoting the result record, and report for the rest only what their own evidence says rather than what you expect.", skill: "develop-and-measure-strategic-initiatives", writes: ["operations/handoff/[id]"] }),
    judge("track-the-work-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    person("name-what-is-blocked", { do: "For every handoff that has not moved, name what blocks it, a decision nobody has made, a workflow still locked by its prerequisites, a role nobody holds or money not budgeted, and say which of those only the founder can clear.", skill: "develop-and-measure-strategic-initiatives" }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Open one decision for each block the founder must clear, attach the handoff and its evidence, and recommend to the strategy lead whether to wait, reroute the work or stop the initiative.", writes: ["decisions/*"], raises: ["set-priorities", "continue-or-stop"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-initiative-is-a-handoff-or-a-block", kind: "review", check: "Does every selected initiative have either a claimed handoff with done criteria or a named block with what would clear it?", reviewer: "strategy-lead" },
  ],
});
