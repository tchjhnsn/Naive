// capabilities/weekly-process-review as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// weekly-process-review.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "weekly-process-review",
  function: "capabilities",
  title: "Review process health each week",
  goal: "Every active process's measures are current from this week's handoffs and evidence, and exactly one change is proposed at the bottleneck with the measure that will show whether it worked.",
  measures: ["flow_and_lead_time"],
  trigger: { kind: "schedule", cadence: "weekly" },
  reads: ["capabilities/processes", "operations/handoff", "evidence", "capabilities/postmortems"],
  steps: [
    generate("measure", { do: "Update each active process's runs, cycle time, rework rate and first-pass yield from this week's handoffs and evidence.", writes: ["capabilities/processes/[id]"] }),
    judge("find-new-repeats", { do: "Find work done three or more times with no process record and draft one.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Find work done three or more times with no process record and draft one." }], detector: "step-criteria" }, skill: "working-procedure", writes: ["capabilities/processes/[id]"] }),
    generate("find-bottleneck", { do: "Name the step with the longest queue of waiting handoffs and propose one change to it, raising the order to the strategy lead.", writes: ["decisions/*"], raises: ["set-priorities"] }),
    generate("chase-actions", { do: "List postmortem actions past due and open a handoff for each that has none.", writes: ["operations/handoff/[id]"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "one-change-proposed", kind: "review", check: "Is exactly one change proposed, at the bottleneck, with the measure that will show whether it worked?", reviewer: "strategy-lead" },
  ],
});
