// capabilities/13-1-4-manage-process-performance as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-1-4-manage-process-performance.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-1-4-manage-process-performance",
  function: "capabilities",
  process: "13.1.4",
  title: "Manage process performance",
  goal: "Every active process record carries runs, cycle time, rework rate and first-pass yield as of today, cited to the handoffs they came from, and whoever runs the work has what they need to run it the written way.",
  measures: ["flow_and_lead_time"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["capabilities/processes", "operations/handoff", "evidence", "people/team-plan"],
  steps: [
    consider(generate("provide-process-training", { do: "For each active process, give the role that runs it the record's steps and control points in the order it will meet them, and note on the record the date and the person or agent that was walked through it.", skill: "manage-business-processes", activity: "13.1.4.1", writes: ["capabilities/processes/[id]"] }), { why: "A procedure nobody has been walked through is run from memory, and the record then stops matching the work.", when: "Someone other than the person who wrote the process now runs it." }),
    generate("support-process-execution", { do: "Answer the questions a run raises by reading the record rather than by changing it, and list each place where the record was silent or wrong so the next definition run can fix it.", skill: "manage-business-processes", activity: "13.1.4.2", writes: ["operations/handoff/[id]"] }),
    code("measure-and-report-process-performance", { do: "Count this window's runs from the handoffs, compute median cycle time from trigger to done, the share of runs reopened and the share whose done criteria passed on the first try, write them with the as-of date, and name any further measure the process needs that the record has no field for.", skill: "manage-business-processes", activity: "13.1.4.3", writes: ["capabilities/processes/[id]"], raises: ["domain-fact"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Report each process as faster, slower or unchanged since the last window with the handoffs behind the number, and raise to the strategy lead the one process whose measures say it should be worked on next.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "measures-cited", kind: "review", check: "Does every measure written in this run name the handoffs it was counted from and the date it is as of, with no number carried over unchanged from an earlier window?", reviewer: "strategy-lead" },
  ],
});
