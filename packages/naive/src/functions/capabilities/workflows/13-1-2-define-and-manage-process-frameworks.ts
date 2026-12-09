// capabilities/13-1-2-define-and-manage-process-frameworks as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-1-2-define-and-manage-process-frameworks.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-1-2-define-and-manage-process-frameworks",
  function: "capabilities",
  process: "13.1.2",
  title: "Define and manage process frameworks",
  goal: "Every process record sits under the APQC process group it belongs to, the processes that cross functions are named as such with each function they touch, and the handoff points between those functions are written down.",
  measures: ["flow_and_lead_time"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["capabilities/processes", "operations/department", "operations/handoff", "operations/activity-briefing/capabilities"],
  steps: [
    generate("establish-process-framework", { do: "Place each process record under the APQC process group that matches the work it does, read from the venture's activity briefing, and note on the record which group it sits in so two names for the same work are found and merged.", skill: "manage-business-processes", activity: "13.1.2.1", writes: ["capabilities/processes/[id]"] }),
    judge("identify-cross-functional-processes", { do: "Find the processes whose steps are done by more than one function, from the handoffs each run produced, fill the record's functions field with every function it touches, and write the point where work passes from one to the next as a step with a control point.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Find the processes whose steps are done by more than one function, from the handoffs each run produced, fill the record's functions field with every function it touches, and write the point where work passes from one to the next as a step with a control point." }], detector: "step-criteria" }, skill: "manage-business-processes", activity: "13.1.2.2", writes: ["capabilities/processes/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Record the framework as it now stands on the handoff as evidence, and raise to the strategy lead which uncovered process group the venture should write a process for next.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "crossings-named", kind: "review", check: "Does every process that more than one function works name each of those functions and the step where work passes between them?", reviewer: "strategy-lead" },
  ],
});
