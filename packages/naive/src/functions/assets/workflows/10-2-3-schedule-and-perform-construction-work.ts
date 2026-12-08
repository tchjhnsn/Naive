// assets/10-2-3-schedule-and-perform-construction-work as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 10-2-3-schedule-and-perform-construction-work.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "10-2-3-schedule-and-perform-construction-work",
  function: "assets",
  process: "10.2.3",
  title: "Schedule and perform construction work",
  goal: "The work is on dates that respect real lead times, every resource it needs is ordered or in hand, and each asset the work creates, extends or replaces is on the register with its cost and date.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["assets/intake"] },
  reads: ["venture", "assets/register", "assets/leases", "finance/budget", "finance/spend", "supply-chain/suppliers", "supply-chain/purchase-orders", "people", "decisions"],
  steps: [
    generate("schedule-construction-work", { do: "Turn the plan into dated work with its order and its dependencies, mark what cannot move (a landlord's access hours, an inspection slot, a delivery date, a day the team cannot lose), and keep the dates current as each piece finishes rather than rewriting them at the end.", skill: "design-and-construct-assets", activity: "10.2.3.1" }),
    generate("obtain-resources", { do: "Hand the orders the schedule needs to the supply chain function as a handoff with the part, the quantity and the date needed, track each promised delivery against that date, and bring every purchase to the founder before it is placed.", skill: "design-and-construct-assets", activity: "10.2.3.2", raises: ["spend-money"] }),
    code("construct-new-assets", { do: "Keep the record of the work as it happens (what was done on which day, by whom, and what it cost against the plan) and register each finished asset with its name, category, cost, acquisition date, useful life and where its manuals and certificates are kept.", skill: "design-and-construct-assets", activity: "10.2.3.3", writes: ["assets/register/[id]"] }),
    generate("augment-existing-assets", { do: "When the work extends or improves an asset the venture already has, add what was spent and what changed to that item's own record instead of creating a second entry, and ask finance whether the spend is capitalized or expensed before setting the field.", skill: "design-and-construct-assets", activity: "10.2.3.4", writes: ["assets/register/[id]"] }),
    person("renew-or-replace-assets", { do: "When the work replaces an asset, register the new item and close the old one with its disposal date, method and proceeds, and bring the wipe of any device that holds data to the founder before it happens.", skill: "design-and-construct-assets", activity: "10.2.3.5", writes: ["assets/register/[id]"], raises: ["irreversible-data-change"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach what the work has cost so far and every slipped date to the decision that approved it, and raise to the founder any change that would cost more than the approved figure before the work goes on.", writes: ["decisions/*"], raises: ["spend-money"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-asset-registered", kind: "review", check: "Is every asset this work created, extended or replaced on the register with its cost and date, and was every purchase placed only after the founder approved it?", reviewer: "finance-lead" },
  ],
});
