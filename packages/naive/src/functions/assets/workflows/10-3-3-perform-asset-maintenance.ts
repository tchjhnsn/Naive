// assets/10-3-3-perform-asset-maintenance as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 10-3-3-perform-asset-maintenance.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "10-3-3-perform-asset-maintenance",
  function: "assets",
  process: "10.3.3",
  title: "Perform asset maintenance",
  goal: "Every due service has been done or carries a date, every reported fault is fixed or open as a decision with its cost, and each item's record shows its current status and what the work cost.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["assets/intake"] },
  reads: ["venture", "assets/register", "assets/leases", "finance/spend", "people", "supply-chain/suppliers", "decisions"],
  steps: [
    generate("perform-preventative-asset-maintenance", { do: "Do or arrange the scheduled preventative work on each due item (for a computer the updates, the backup check and the battery health; for equipment the filters, belts, lubrication and calibration), and record the date, the result and the next due date on the item.", skill: "maintain-assets", activity: "10.3.3.1", writes: ["assets/register/[id]"] }),
    generate("perform-routine-asset-maintenance", { do: "Do the small recurring work that keeps items usable (cleaning, consumables, cable and fitting checks, stock of what runs out) and record it once per item for the period rather than as a separate job each time.", skill: "maintain-assets", activity: "10.3.3.2" }),
    generate("perform-corrective-maintenance-and-repairs", { do: "For each fault a check turned up, arrange the repair under warranty or the service plan where it is covered, set the item's status to in-repair while it is away, record the cause, the cost and the days lost, and bring repair against replace to the founder when the repair approaches half of what a replacement costs.", skill: "maintain-assets", activity: "10.3.3.3", writes: ["assets/register/[id]"], raises: ["spend-money"] }),
    generate("identify-unplanned-maintenance-requirements", { do: "Collect the faults people have reported and what the routine checks found, write each one with the item, the symptom, when it started and what work it stops, and rank them by what the venture cannot deliver without.", skill: "maintain-assets", activity: "10.3.3.4" }),
    generate("perform-unplanned-maintenance-and-repairs", { do: "Fix or arrange the fix for a fault that is stopping work now, record what it cost and what it kept running, and tell the founder the same day when the item cannot be fixed or replaced quickly so they can choose a way around it.", skill: "maintain-assets", activity: "10.3.3.5", writes: ["assets/register/[id]"], raises: ["spend-money"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach each repair's cost and downtime to the decision it bears on, and recommend to the finance lead which open faults to fix now and which to leave until the item is replaced.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "no-silent-faults", kind: "review", check: "Is every fault found or reported in this run either fixed with its cost recorded on the item or open as a decision for the founder, and does every item away for repair show status in-repair?", reviewer: "finance-lead" },
  ],
});
