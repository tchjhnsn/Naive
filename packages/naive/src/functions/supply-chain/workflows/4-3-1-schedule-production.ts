// supply-chain/4-3-1-schedule-production as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 4-3-1-schedule-production.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Three steps to consider now carry a test in code:
// whether the venture holds equipment a build depends on, and whether such equipment has failed, are the asset
// register's own answers, read as production or lab equipment in use and as an item in repair. Every other step
// keeps the engine the JSON declared and goes to it as before.

import { consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";
import { buildEquipmentFailed, holdsBuildEquipment } from "../workflow-rules.ts";

export default workflow({
  id: "4-3-1-schedule-production",
  function: "supply-chain",
  process: "4.3.1",
  title: "Schedule production",
  goal: "Each production run is scheduled with its quantity, its lot, the materials that must be on hand by a date and the maintenance that must happen first, and it is released only after a person has approved what it commits.",
  measures: ["flow_and_lead_time", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["supply-chain/intake"] },
  reads: ["product", "supply-chain/suppliers", "supply-chain/purchase-orders", "deals", "assets/register", "decisions/*"],
  steps: [
    consider(generate("model-and-simulate-plant", { do: "Model the line or bench as stations with their cycle times and buffers, run the planned quantity through it and report the output per day, the station that limits it and what one more pair of hands or one more fixture would change.", skill: "produce-assemble-test-product", activity: "4.3.1.1" }), { why: "Finding the limiting station on paper is cheaper than finding it halfway through a run.", when: "The venture assembles in more than two steps or plans to add people or fixtures." }),
    generate("generate-line-level-plan", { do: "Turn the master schedule into a plan per line or bench for the period, how many units each one builds in each week and in what order the products run, and name the changeovers that cost time.", skill: "produce-assemble-test-product", activity: "4.3.1.2" }),
    generate("generate-detailed-schedule", { do: "Break the line plan down to days, with the hours each build needs, who is doing it and the materials and tools that must be at hand by the morning it starts, and list anything missing with the date it must arrive.", skill: "produce-assemble-test-product", activity: "4.3.1.3" }),
    generate("schedule-production-orders-and-create-lots", { do: "Write each build as a production order with its product, quantity, planned dates and lot number under the venture's numbering rule, and record which purchase orders supply its materials so the lot can be traced back later.", skill: "produce-assemble-test-product", activity: "4.3.1.4" }),
    consider(generate("plan-for-preventive-maintenance", { do: "List the equipment, tooling and test gear the schedule depends on, with the service, calibration or consumable each needs and when it is next due, and place that work in the schedule where it does not block a build.", skill: "produce-assemble-test-product", activity: "4.3.1.5" }), { why: "A mould, a press or a test rig that fails mid-run stops everything downstream and is usually due for service when it does.", when: "The venture owns or hires equipment or tooling that a build depends on." }, holdsBuildEquipment),
    consider(generate("request-unplanned-maintenance", { do: "When something breaks, write the request with what failed, what it blocks, when it is needed back and the quote or rate you have for fixing it, and put it to the founder as a spend decision with the cost of the delay beside it.", skill: "produce-assemble-test-product", activity: "4.3.1.6", raises: ["spend-money"] }), { why: "The cost of a repair is judged against the cost of the builds it is holding up, which only the schedule shows.", when: "Equipment or tooling a scheduled build depends on has failed." }, buildEquipmentFailed),
    consider(judge("request-unplanned-maintenance-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }), { why: "The cost of a repair is judged against the cost of the builds it is holding up, which only the schedule shows.", when: "Equipment or tooling a scheduled build depends on has failed." }, buildEquipmentFailed),
    generate("release-production-orders-and-create-lots", { do: "Release a production order only when its materials are on hand, its procedure and acceptance standard are current and the founder has approved what the run commits in money and parts, then record the release date, the lot and what was authorised.", skill: "produce-assemble-test-product", activity: "4.3.1.7", raises: ["spend-money", "public-commitment"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add a decision for each run waiting on an approval, a part or a repair, with the quantity at stake, the cost and the days the delay adds, and hand the order of that work to the product lead.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "nothing-released-without-materials-or-approval", kind: "review", check: "Does every released production order have its materials on hand, a lot number and a person's approval recorded, and does every unreleased run say what it is waiting for?", reviewer: "product-lead" },
  ],
});
