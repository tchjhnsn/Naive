// capabilities/13-7-3-evaluate-performance as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-7-3-evaluate-performance.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-7-3-evaluate-performance",
  function: "capabilities",
  process: "13.7.3",
  title: "Evaluate performance",
  goal: "This window's performance is read and reported: the indicators are set, the data is collected from the records, the measures are computed, the trend is named with what would change it, and one improvement plan is proposed.",
  measures: ["flow_and_lead_time", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["foundation/telos", "foundation/goals", "capabilities/processes", "operations/handoff", "evidence", "system/vitals", "finance/spend"],
  steps: [
    generate("establish-performance-indicators", { do: "Take the indicators for this reading from the measurement model, no more than can be acted on, each with the goal it serves, and say for each what reading would make the venture do something different.", skill: "measure-and-benchmark", activity: "13.7.3.1", writes: ["capabilities/processes/[id]"] }),
    generate("establish-monitoring-frequency", { do: "Set how often each indicator is read from how fast it can actually move and how long the venture would take to act on it, and write that on the process record.", skill: "measure-and-benchmark", activity: "13.7.3.2", writes: ["capabilities/processes/[id]"] }),
    generate("collect-performance-data", { do: "Pull this window's data from the records the definitions name, handoffs, evidence and spend, and list every indicator whose data is missing or partial rather than filling the gap with an estimate.", skill: "measure-and-benchmark", activity: "13.7.3.3", writes: ["operations/handoff/[id]"] }),
    code("calculate-performance-measures", { do: "Compute each indicator exactly as its definition says, show the count behind it, and mark any figure resting on too few runs to mean anything.", skill: "measure-and-benchmark", activity: "13.7.3.4", writes: ["capabilities/processes/[id]"], raises: ["domain-fact"] }),
    generate("identify-performance-trends", { do: "Put each measure beside its previous readings and say whether it moved, stayed or cannot be told apart from noise, naming the number of windows the judgement rests on.", skill: "measure-and-benchmark", activity: "13.7.3.5", writes: ["operations/handoff/[id]"] }),
    generate("analyze-performance", { do: "For each measure that moved, name what in the venture's own records changed before it, a process change, a new customer, a different volume, and say what would show that explanation wrong.", skill: "measure-and-benchmark", activity: "13.7.3.6", writes: ["operations/handoff/[id]"] }),
    generate("prepare-performance-reports", { do: "Write the reading as one page for the founder: each indicator, its figure, the count behind it, whether it moved, and what is not measured, and keep it the same shape each window.", skill: "measure-and-benchmark", activity: "13.7.3.7", writes: ["operations/handoff/[id]"] }),
    generate("develop-performance-improvement-plan", { do: "Propose one change at the measure that is furthest from its goal, with the step it touches, what it would take and the reading that will judge it, and leave the choice to the founder or the strategy lead.", skill: "measure-and-benchmark", activity: "13.7.3.8", writes: ["operations/handoff/[id]"], raises: ["set-priorities"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise to the strategy lead which improvement to take this cycle, and record the reading and its data as evidence on the handoff.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "counts-and-gaps-shown", kind: "review", check: "Does every figure in the report show the count behind it, and does the report name the indicators whose data was missing instead of estimating them?", reviewer: "strategy-lead" },
  ],
});
