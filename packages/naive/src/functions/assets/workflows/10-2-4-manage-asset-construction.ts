// assets/10-2-4-manage-asset-construction as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 10-2-4-manage-asset-construction.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "10-2-4-manage-asset-construction",
  function: "assets",
  process: "10.2.4",
  title: "Manage asset construction",
  goal: "Work in progress has been checked against what was agreed, every defect is listed with who must fix it, and each finished asset is in use only after its commissioning checks passed and its record names its warranty and documents.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["assets/intake"] },
  reads: ["venture", "assets/register", "assets/leases", "finance/spend", "legal/risks", "people", "decisions"],
  steps: [
    judge("monitor-work-performance", { do: "Compare what has been done with the schedule and the agreed scope at each milestone, report what is late, what has changed and what the change will cost, and flag at once any work done that nobody approved.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Compare what has been done with the schedule and the agreed scope at each milestone, report what is late, what has changed and what the change will cost, and flag at once any work done that nobody approved." }], detector: "step-criteria" }, skill: "design-and-construct-assets", activity: "10.2.4.1" }),
    generate("undertake-construction-quality-control", { do: "Inspect the work against the specification, list every defect with where it is, what it breaches and who must fix it by when, and hold the question of the final payment for the founder until that list is closed.", skill: "design-and-construct-assets", activity: "10.2.4.2", raises: ["spend-money"] }),
    generate("create-work-and-asset-records", { do: "Register each asset the work produced with its cost, acquisition date, useful life, warranty end and serial, and name in its note where the drawings, manuals, test certificates and contractor details are kept.", skill: "design-and-construct-assets", activity: "10.2.4.3", writes: ["assets/register/[id]"] }),
    person("manage-site-safety-security-and-access", { do: "Record who may be on site, what each of them must hold before they are (insurance, a licence, an induction, protective equipment) and who has the keys or codes while the work runs, and flag anything the lease or the insurer requires that is not in place as a handoff to risk and compliance.", skill: "design-and-construct-assets", activity: "10.2.4.4", raises: ["legal-or-terms"] }),
    generate("schedule-and-perform-commissioning", { do: "Schedule the checks that prove the asset works as specified, record the result of each with its date and who witnessed it, and set the asset's status to in-use only once they pass, naming the date they passed in its note.", skill: "design-and-construct-assets", activity: "10.2.4.5", writes: ["assets/register/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach the defect list, the commissioning results and the final cost against the approved figure to the decision that approved the build, and bring the final payment and the release of any retention to the founder.", writes: ["decisions/*"], raises: ["spend-money"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "in-use-only-after-checks", kind: "review", check: "Is every asset this work produced recorded with its warranty end and where its documents are kept, and did each one reach status in-use only after its commissioning checks passed?", reviewer: "finance-lead" },
  ],
});
