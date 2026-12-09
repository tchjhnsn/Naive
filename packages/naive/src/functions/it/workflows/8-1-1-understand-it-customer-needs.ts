// it/8-1-1-understand-it-customer-needs as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 8-1-1-understand-it-customer-needs.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "8-1-1-understand-it-customer-needs",
  function: "it",
  process: "8.1.1",
  title: "Understand IT customer needs",
  goal: "Every person and agent role that depends on an outside system is named on that system's connection record with what it needs from it and what it cannot do without the founder, and each dependency worth removing is in a decision.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["it/intake"] },
  reads: ["venture", "it/connections", "people/team-plan", "operations/activity-assignments", "governance/delegation", "foundation/goals", "decisions/*"],
  steps: [
    generate("understand-it-customer-communities", { do: "From the team plan, the activity assignments and the delegation, list every person and agent role that reaches an outside system, group them by the function they work for, and write on each connection record which group depends on it and for which activity.", skill: "develop-and-manage-it-customer-relationships", activity: "8.1.1.1", writes: ["it/connections/[id]"] }),
    generate("assess-it-customer-operational-capabilities", { do: "For each group, say which of its systems it can already work on its own (its own credential, MFA on, scope wide enough for the activity and narrow enough for nothing else) and where it has to wait for the founder, and record that wait on the connection as the capability gap with the date you checked it.", skill: "develop-and-manage-it-customer-relationships", activity: "8.1.1.2", writes: ["it/connections/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-it-customer-relationships", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "For each capability gap, name the open decision or goal it bears on and add it there as evidence, and propose to the product lead which dependency on the founder to remove first, worst time cost first.", skill: "develop-and-manage-it-customer-relationships", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "dependencies-named", kind: "review", check: "Does every connection record name which person and agent role depends on it, for which activity, and what that group cannot do without the founder?", reviewer: "product-lead" },
  ],
});
