// capabilities/13-3-2-evaluate-performance-to-requirements as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-3-2-evaluate-performance-to-requirements.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-3-2-evaluate-performance-to-requirements",
  function: "capabilities",
  process: "13.3.2",
  title: "Evaluate performance to requirements",
  goal: "The checks the quality plan names have been run on this window's output, every result is recorded with its disposition, and the summary says which characteristics are met, which are not, and what is recommended for each.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["capabilities/processes", "operations/handoff", "evidence", "product/bugs", "support/cases"],
  steps: [
    generate("test-against-quality-plan", { do: "Run each check the process record names on the runs or items the plan says to sample, record every result as a pass or a fail against its line, and say for each failed item whether it is reworked, let through or stopped.", skill: "manage-enterprise-quality", activity: "13.3.2.1", writes: ["operations/handoff/[id]"], raises: ["domain-fact"] }),
    generate("assess-results-of-tests", { do: "Say how much the sample can support, given how few runs it covers, summarize which characteristics held and which failed and how often, recommend the action for each, and leave the choice of which to act on to the founder.", skill: "manage-enterprise-quality", activity: "13.3.2.2", writes: ["capabilities/processes/[id]"], raises: ["set-priorities"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach the results and the summary to the handoff as evidence, and raise each failed characteristic that needs a decision the agent may not take.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "results-and-limits-stated", kind: "review", check: "Is every check result recorded with its disposition, and does the summary say plainly how few runs it rests on before it recommends anything?", reviewer: "strategy-lead" },
  ],
});
