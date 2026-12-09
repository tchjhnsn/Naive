// assets/10-4-7-recycle-parts as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 10-4-7-recycle-parts.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "10-4-7-recycle-parts",
  function: "assets",
  process: "10.4.7",
  title: "Recycle parts",
  goal: "Each item or part recycled went through a named route, had its data destroyed first, and carries the certificate or weight receipt as the disposal evidence on its record.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["assets/intake"] },
  reads: ["venture", "assets/register", "assets/leases", "finance/spend", "legal/risks", "decisions"],
  steps: [
    generate("choose-the-recycling-route", { do: "For each item or part to be recycled, name the route (the maker's programme, a municipal electronics drop-off, a certified recycler, the landlord's waste contractor), what it accepts, what it charges and what it requires, each with its source and the date read.", skill: "manage-asset-end-of-life" }),
    person("destroy-the-data-first", { do: "Confirm that every part holding data has been wiped or physically destroyed before it leaves, name where that proof is kept, and bring the destruction to the founder beforehand, since a recycler's promise is not the venture's evidence.", skill: "manage-asset-end-of-life", raises: ["irreversible-data-change"] }),
    generate("record-the-receipt", { do: "Record on each item's disposal the route used, the date it left, the method recycled and where the certificate, weight receipt or drop-off confirmation is kept, and close the record.", skill: "manage-asset-end-of-life", writes: ["assets/register/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach the routes and their costs to the disposal decision, and raise to the founder anything a recycler refused to take and what it would cost to dispose of another way.", writes: ["decisions/*"], raises: ["spend-money"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "evidence-for-every-item", kind: "review", check: "Does every item recycled in this run name its route and carry its certificate or receipt as disposal evidence, with its data destroyed before it left?", reviewer: "finance-lead" },
  ],
});
