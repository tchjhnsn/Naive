// it/quarterly-access-review as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// quarterly-access-review.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "quarterly-access-review",
  function: "it",
  title: "Review access and tools each quarter",
  goal: "No person or agent role holds a scope its work did not use this quarter, every leaver's access is revoked, and every widening, paid plan or new term is open as a decision.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "schedule", cadence: "quarterly" },
  reads: ["it/connections", "finance/spend", "people/team-plan", "governance/delegation", "knowledge/knowledge-sources"],
  steps: [
    generate("review-scopes", { do: "For each connection, compare the scopes each person and agent role holds with what its work used this quarter, and remove what was not used.", skill: "access-review", writes: ["it/connections/[id]"], raises: ["security-tightening"] }),
    judge("check-leavers", { do: "Check that every person who left and every retired agent role has no remaining access, and revoke what remains.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Check that every person who left and every retired agent role has no remaining access, and revoke what remains." }], detector: "step-criteria" }, skill: "access-review", writes: ["it/connections/[id]"], raises: ["security-tightening"] }),
    person("check-baseline", { do: "Check MFA, credential rotation dates and the last tested restore of the venture's records, and prepare a decision for anything that needs wider access, a paid plan or new terms.", skill: "access-review", raises: ["security-loosening", "spend-money", "legal-or-terms"] }),
    judge("match-spend", { do: "Compare the connections with the spend register and flag any paid tool with no connection or no use, proposing cancel, downgrade or keep for the founder.", judge: { questions: "packages/naive/src/engine/spend-match.questions.json", detector: "spend-match" }, raises: ["cancel-or-downgrade"] }),
    generate("propose-order", { do: "Propose the order of this quarter's IT fixes to the product lead, worst exposure first.", raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "connections-valid", kind: "conformance", check: "node packages/naive/src/checks/check-connections.ts \"$NAIVE_VENTURE\"" },
    { id: "least-privilege", kind: "review", check: "Does every agent role hold its own credential with no scope it did not use this quarter, and is every widening open as a decision for the founder?", reviewer: "product-lead" },
  ],
});
