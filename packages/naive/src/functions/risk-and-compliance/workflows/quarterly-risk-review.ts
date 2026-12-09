// risk-and-compliance/quarterly-risk-review as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// quarterly-risk-review.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "quarterly-risk-review",
  function: "risk-and-compliance",
  title: "Review the risk register each quarter",
  goal: "The register is ranked by expected loss and holds about fifteen live risks at most, each with a person owner and a future review date, and the top risks have treatments proposed with their cost.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "schedule", cadence: "quarterly" },
  reads: ["legal/risks", "legal/obligations", "foundation/telos", "purpose/money/summary", "finance/budget"],
  steps: [
    generate("rerank", { do: "Recompute each open risk's expected loss from its ranges, update any range new evidence moves, and rank the register by expected loss.", skill: "risk-register", writes: ["legal/risks/[id]"] }),
    generate("prune", { do: "Close risks that no longer apply, keep about fifteen live risks at most, and flag any with no person owner or a review date in the past.", skill: "risk-register", writes: ["legal/risks/[id]"] }),
    generate("propose-treatments", { do: "For the top risks, propose a treatment (avoid first, then reduce, transfer or accept) with its cost against the budget, and raise which to treat this quarter to the finance lead.", skill: "risk-register", raises: ["set-priorities", "spend-money"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "owned-and-dated", kind: "review", check: "Does every open risk have a person owner, 90% ranges for likelihood and impact, and a review date in the future?", reviewer: "finance-lead" },
  ],
});
