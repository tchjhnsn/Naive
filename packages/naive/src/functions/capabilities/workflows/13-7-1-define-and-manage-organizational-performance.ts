// capabilities/13-7-1-define-and-manage-organizational-performance as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-7-1-define-and-manage-organizational-performance.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-7-1-define-and-manage-organizational-performance",
  function: "capabilities",
  process: "13.7.1",
  title: "Define and manage organizational performance strategy",
  goal: "The venture has one model of how it is measured: each measure defined once, computed from named records, tied to the goal it serves, and kept the same between readings so two readings can be compared.",
  measures: ["flow_and_lead_time", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["foundation/telos", "foundation/goals", "capabilities/processes", "system/vitals", "evidence", "operations/lead"],
  steps: [
    generate("define-enterprise-measurement-models", { do: "Write, as a process record, each measure the venture reads: its one definition, the records it is computed from, the window it covers, who reads it and the goal it serves, and drop any measure nobody acts on.", skill: "measure-and-benchmark", activity: "13.7.1.1", writes: ["capabilities/processes/[id]"] }),
    code("maintain-enterprise-measurement-models", { do: "Check each definition against how the measure was last computed, and when a definition has to change, record the change with its date and keep the old series separate so a break is never read as a trend.", skill: "measure-and-benchmark", activity: "13.7.1.2", writes: ["capabilities/processes/[id]"], raises: ["implementation-detail"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise to the strategy lead any measure the venture reads that serves no live goal, and record the measurement model as evidence on the handoff.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "one-definition-each", kind: "review", check: "Does every measure have one definition naming the records it is computed from and the goal it serves, with any changed definition dated and its old series kept separate?", reviewer: "strategy-lead" },
  ],
});
