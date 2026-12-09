// assets/monthly-asset-review as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// monthly-asset-review.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "monthly-asset-review",
  function: "assets",
  title: "Review equipment custody and lease dates each month",
  goal: "Every asset has a custodian who is still here, every lease notice date inside 90 days is open as a decision, and every item past warranty or useful life has a proposal.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "schedule", cadence: "monthly" },
  reads: ["assets/register", "assets/leases", "people", "finance/spend", "finance/budget"],
  steps: [
    judge("check-custody", { do: "Compare each asset's custodian with the people record and flag any item held by someone who has left, or a data device with no custodian.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Compare each asset's custodian with the people record and flag any item held by someone who has left, or a data device with no custodian." }], detector: "step-criteria" }, skill: "asset-register", writes: ["assets/register/[id]"] }),
    person("check-lease-dates", { do: "List every lease whose last notice date falls in the next 90 days, and bring each to the founder as a decision to renew, renegotiate or give notice, with the rent, the alternatives and the cost of each.", skill: "lease-review", raises: ["legal-or-terms"] }),
    code("check-warranties-and-life", { do: "Flag assets whose warranty ends within 60 days or that have passed their useful life, and propose repair, replace or keep with the cost of each.", raises: ["spend-money"] }),
    person("record-disposals", { do: "For each item leaving the venture, prepare its disposal (method, wipe evidence for a data device, proceeds) and bring a data device's wipe to the founder before it happens.", writes: ["assets/register/[id]"], raises: ["irreversible-data-change"] }),
    generate("check-against-budget", { do: "Compare this month's equipment and rent spend with the budget's lines for those categories, and raise priorities to the finance lead when they run over.", raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "no-silent-dates", kind: "review", check: "Is every lease notice date in the next 90 days open as a decision for the founder, and is every item held by a departed person flagged?", reviewer: "finance-lead" },
  ],
});
