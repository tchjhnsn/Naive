// capabilities/13-7-2-benchmark-performance as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-7-2-benchmark-performance.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-7-2-benchmark-performance",
  function: "capabilities",
  process: "13.7.2",
  title: "Benchmark performance",
  goal: "The venture knows where it stands: its own processes compared against each other and against public figures for the same work, every comparison matched like for like with its source and date, and the gaps that are worth closing named.",
  measures: ["cost_or_time_saved", "flow_and_lead_time"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["capabilities/processes", "evidence", "operations/handoff", "knowledge/knowledge-sources", "raw/sources", "industries/[id]", "markets/[id]"],
  steps: [
    generate("conduct-performance-assessments", { do: "Read each active process's own measures over the last windows and say where this venture stands against itself, naming the processes that are getting slower and the ones with no measurement at all.", skill: "measure-and-benchmark", activity: "13.7.2.1", writes: ["operations/handoff/[id]"] }),
    consider(generate("develop-benchmarking-capabilities", { do: "Write how a comparison is made here so two of them can be trusted together: the measure's definition, the unit, the window, what counts as the same work, and what must be said about a source before it is used.", skill: "measure-and-benchmark", activity: "13.7.2.2", writes: ["capabilities/processes/[id]"] }), { why: "A comparison made differently each time cannot be read twice, so the method is written once.", when: "The venture has compared itself with an outside figure before, or intends to do so more than once." }),
    code("conduct-internal-and-external-benchmarking", { do: "Compare the process against the venture's own best run of the same work and against published figures for the same work from public sources only, cite each source with the date it was read, and mark a figure as not comparable rather than adjusting it.", skill: "industry-awareness", activity: "13.7.2.3", writes: ["operations/handoff/[id]"] }),
    generate("conduct-gap-analysis", { do: "For each comparison, write the size of the gap, what the better performer does differently as far as public sources say, and what of that this venture could actually do at its size.", skill: "measure-and-benchmark", activity: "13.7.2.4", writes: ["operations/handoff/[id]"] }),
    generate("establish-need-for-change", { do: "Say for each gap what it costs the venture per month in hours or money and what closing it would take, and bring the founder the one or two where the cost is worth the work.", skill: "measure-and-benchmark", activity: "13.7.2.5", writes: ["operations/handoff/[id]"], raises: ["set-priorities"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise to the strategy lead which gap to work on this cycle, with the comparison and its source behind it, and record every comparison as evidence on the handoff.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "like-for-like-and-sourced", kind: "review", check: "Does every outside figure cite a public source with the date it was read, and is every comparison on the same measure, unit and window, or marked as not comparable?", reviewer: "strategy-lead" },
  ],
});
