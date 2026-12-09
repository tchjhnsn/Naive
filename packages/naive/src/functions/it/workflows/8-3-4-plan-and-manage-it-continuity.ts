// it/8-3-4-plan-and-manage-it-continuity as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 8-3-4-plan-and-manage-it-continuity.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "8-3-4-plan-and-manage-it-continuity",
  function: "it",
  process: "8.3.4",
  title: "Plan and manage IT continuity",
  goal: "For every system the venture depends on, it is written how long the venture could run without it and how it would get its records back, each gap between that and today is named, and the plan has been tested on a date.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["it/intake"] },
  reads: ["venture", "it/connections", "knowledge/knowledge-sources", "legal/risks", "finance/spend", "decisions/*"],
  steps: [
    generate("evaluate-it-continuity", { do: "For each system, write how its records are backed up today, how old the newest usable copy is, where that copy sits and who can restore it, taking each answer from the system's own settings rather than from assumption.", skill: "develop-and-manage-it-resilience-and-risk", activity: "8.3.4.1", writes: ["it/connections/[id]"] }),
    generate("identify-it-continuity-gaps", { do: "Compare that with the longest outage and the oldest acceptable copy the founder set, and list each gap with what it would cost the venture if the system went away tonight, singling out every system with no export at all.", skill: "develop-and-manage-it-resilience-and-risk", activity: "8.3.4.2" }),
    generate("manage-it-business-continuity", { do: "Write the continuity plan per system in the order of ISO 22301's recover-and-resume thinking: what the venture does in the first hour, how the records come back, who does it, and what is accepted as lost, then test one restore and record the date and the result.", skill: "develop-and-manage-it-resilience-and-risk", activity: "8.3.4.3", writes: ["it/connections/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-it-resilience-and-risk", writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Record the tested restore and each gap as evidence on the decision it bears on, propose to the product lead which gap to close first, and raise for the founder anything needing a paid plan, new terms or a second provider.", skill: "develop-and-manage-it-resilience-and-risk", writes: ["decisions/*"], raises: ["set-priorities", "spend-money", "legal-or-terms", "new-dependency-free"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "connections-valid", kind: "conformance", check: "node packages/naive/src/checks/check-connections.ts \"$NAIVE_VENTURE\"" },
    { id: "restore-tested", kind: "review", check: "Does every system say how old its newest usable copy is and who can restore it, and has at least one restore been tested with its date and result recorded?", reviewer: "product-lead" },
  ],
});
