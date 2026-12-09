// finance/monthly-spend-review as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// monthly-spend-review.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "monthly-spend-review",
  function: "finance",
  title: "Review spend and runway each month",
  goal: "Every balance is current, every unused, duplicated or renewing cost is kept with a reason or open as a decision, and the money summary carries this month's burn and runway.",
  measures: ["cost_or_time_saved", "revenue"],
  trigger: { kind: "schedule", cadence: "monthly" },
  reads: ["finance/spend", "finance/budget", "money", "purpose/money/summary", "it/connections/[id]"],
  steps: [
    generate("refresh-balances", { do: "Update each money account's balance from its statement or connection.", writes: ["money/[id]"] }),
    judge("find-unused", { do: "Compare the spend register with the tools in use and flag anything unused, duplicated or renewing soon.", judge: { questions: "packages/naive/src/engine/spend-match.questions.json", detector: "spend-match" } }),
    generate("propose-cuts", { do: "For each flagged item, propose cancel, downgrade or keep, with the saving and the evidence, as a decision for the founder.", raises: ["cancel-or-downgrade"] }),
    code("compare-to-budget", { do: "Compare this month's actual spend and revenue with the budget's lines by category, flag categories more than 10% over, and revise the budget's future lines from the facts, leaving past months as planned.", skill: "budget-and-runway", writes: ["finance/budget/[id]"] }),
    generate("update-summary", { do: "Rewrite the money summary with this month's burn and the runway projected from the revised budget, and raise priorities to the finance lead if runway fell under six months. Set source to records and as_of to the time you write it, and leave synced_at out, since it is only for a summary that came from a sync.", writes: ["purpose/money/summary"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-flag-decided-or-open", kind: "review", check: "Is every flagged spend item either kept with a reason or open as a decision for the founder?", reviewer: "finance-lead" },
  ],
});
