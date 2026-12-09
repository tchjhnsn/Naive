// it/8-2-5-control-it-management-system as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 8-2-5-control-it-management-system.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "8-2-5-control-it-management-system",
  function: "it",
  process: "8.2.5",
  title: "Control IT management system",
  goal: "IT has a small set of measures with a known source, the control points where a mistake would be caught are written down, and the quarter's performance, spend and value are reported with every number traced to a record.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["it/intake"] },
  reads: ["venture", "it/connections", "finance/spend", "finance/budget", "foundation/goals", "foundation/telos", "operations/handoff", "system/provenance", "governance/detector", "decisions/*"],
  steps: [
    code("determine-it-performance-measures", { do: "Pick the few IT measures worth keeping (time lost waiting for access, monthly spend per system, systems without MFA, days since the last tested restore), and for each one name where its number is read and how often, dropping any measure with no source.", skill: "develop-and-manage-it-business-strategy", activity: "8.2.5.1" }),
    generate("define-it-control-points-and-assurance-procedures-governance-model", { do: "Write where an IT mistake would be caught before it does harm (the gate holding an agent's write, the decision class that escalates a widening, the quarterly access review, the restore test) and name every move that today has no control point at all.", skill: "develop-and-manage-it-business-strategy", activity: "8.2.5.2" }),
    generate("monitor-and-analyze-overall-it-performance", { do: "Read each measure for the period, write it next to the period before, and explain any change of more than a quarter in size from the records rather than from guesswork.", skill: "develop-and-manage-it-business-strategy", activity: "8.2.5.3" }),
    generate("monitor-and-analyze-it-financial-performance", { do: "Compare what IT spent in the spend register with the budget, line up each charge with the connection it belongs to, and name every charge no connection explains.", skill: "develop-and-manage-it-business-strategy", activity: "8.2.5.4", writes: ["it/connections/[id]"] }),
    generate("monitor-and-analyze-it-value-and-benefits", { do: "For each system and finished IT project, write what it was supposed to save, what the records show it saved, and the difference, marking a saving nobody can measure as unmeasured rather than as zero or as achieved.", skill: "develop-and-manage-it-business-strategy", activity: "8.2.5.5" }),
    generate("optimize-it-resource-allocation", { do: "Name where IT time and money are going that the measures do not justify, and propose the move (narrow a scope, drop a seat, stop a project) with what it frees.", skill: "develop-and-manage-it-business-strategy", activity: "8.2.5.6", raises: ["security-tightening"] }),
    generate("manage-it-projects-and-services-interdependencies", { do: "Write which IT projects and systems depend on each other and which single system, credential or person is in the path of more than one, so the founder can see where one failure stops several things.", skill: "develop-and-manage-it-business-strategy", activity: "8.2.5.7" }),
    generate("report-it-service-and-project-performance", { do: "Write the one report for the founder and the product lead: measures, spend against budget, value against what was promised, and what you recommend next, each claim with the record behind it.", skill: "develop-and-manage-it-business-strategy", activity: "8.2.5.8" }),
    consider(person("select-deploy-and-operate-it-performance-analytics-tools", { do: "Prepare for the founder the candidates for reading these measures (including reading them from the venture's own records with no new tool), scored with `naive tools recommend` for visibility and ownership, and let the founder choose; an analytics tool that holds the venture's data is the founder's call.", skill: "tool-selection", activity: "8.2.5.9", ask: true, writes: ["decisions/*"], raises: ["new-dependency-free", "spend-money", "legal-or-terms"] }), { why: "Reading four measures by hand is cheaper than a tool until the venture has several systems and more than one person.", when: "A measure cannot be read from the venture's own records and is needed every month." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-it-business-strategy", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Record the report and each unexplained charge as evidence on the decision it bears on, propose the order of fixes to the product lead, and raise a cancellation or downgrade for anything the value numbers do not support.", skill: "develop-and-manage-it-business-strategy", writes: ["decisions/*"], raises: ["set-priorities", "cancel-or-downgrade", "domain-fact"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "numbers-sourced", kind: "review", check: "Does every measure in the report name where its number was read, is every IT charge matched to a connection or named as unexplained, and is every saving nobody can measure marked unmeasured?", reviewer: "product-lead" },
  ],
});
