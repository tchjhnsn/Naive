// human-capital/7-7-4-manage-human-resource-information-systems as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 7-7-4-manage-human-resource-information-systems.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "7-7-4-manage-human-resource-information-systems",
  function: "human-capital",
  process: "7.7.4",
  title: "Manage human resource information systems",
  goal: "The venture knows which system holds each piece of people data, which one is the source of truth for each field, what each costs, and at most one change stands as a decision for the founder.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["human-capital/intake"] },
  reads: ["people", "people/founders", "it/connections", "knowledge/where-used", "finance/spend", "purpose/money/summary", "legal/obligations", "operations/handoff", "decisions/*"],
  steps: [
    generate("list-the-systems", { do: "List every place people data sits, the router's own records, a payroll service, a bank, a document store, a messaging tool, from `it/connections`, with what each holds, what it costs and who at the venture can reach it.", skill: "manage-employee-information-and-analytics" }),
    generate("name-the-source-of-truth", { do: "For each field, say which system is the source of truth and which only holds a copy, and raise every field that two systems both claim, naming which copy is stale.", skill: "manage-employee-information-and-analytics" }),
    person("close-the-gaps", { do: "Recommend at most one change, a system to add, drop or connect, with its yearly cost, the data obligations it creates and the hours it would save, for the founder to decide.", skill: "manage-employee-information-and-analytics", raises: ["spend-money", "legal-or-terms"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "manage-employee-information-and-analytics", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Open a decision for the recommended change and for every field two systems claim, attach the system list as evidence, and tell the strategy lead which copy of people data is most at risk of being wrong.", skill: "manage-employee-information-and-analytics", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "one-source-of-truth-per-field", kind: "review", check: "Does every people data field name exactly one system as its source of truth, or stand as an open decision?", reviewer: "strategy-lead" },
  ],
});
