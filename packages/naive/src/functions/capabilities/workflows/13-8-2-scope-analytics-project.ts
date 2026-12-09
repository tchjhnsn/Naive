// capabilities/13-8-2-scope-analytics-project as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-8-2-scope-analytics-project.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-8-2-scope-analytics-project",
  function: "capabilities",
  process: "13.8.2",
  title: "Scope analytics project",
  goal: "The analysis is scoped to what the records can actually answer: the data in reach, the hours it will take, what is deliberately left out, and the smallest version that would still change the decision.",
  measures: ["cost_or_time_saved", "flow_and_lead_time"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["operations/handoff", "knowledge/knowledge-sources", "evidence", "capabilities/processes", "it/connections"],
  steps: [
    generate("list-the-data-in-reach", { do: "List which of the venture's records and connected sources could bear on the question, how far back each goes and how complete it is, and name what is simply not recorded.", skill: "develop-manage-and-deliver-analytics", writes: ["operations/handoff/[id]"] }),
    generate("size-the-work", { do: "Say what the analysis will take in hours and what it needs that the venture does not have, and write the smallest version that would still change the decision.", skill: "develop-manage-and-deliver-analytics", writes: ["operations/handoff/[id]"] }),
    generate("write-the-scope", { do: "Write what is in and out of scope, the window the analysis covers and the question it will not answer, and open the handoff with those done criteria.", skill: "develop-manage-and-deliver-analytics", writes: ["operations/handoff/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise to the strategy lead whether to run the small version, the full one or neither, with what each would cost and what it could settle.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "answerable-from-the-records", kind: "review", check: "Does the scope name the records the answer will come from and say plainly which part of the question they cannot answer?", reviewer: "strategy-lead" },
  ],
});
