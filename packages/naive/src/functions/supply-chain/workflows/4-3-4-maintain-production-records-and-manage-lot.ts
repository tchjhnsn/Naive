// supply-chain/4-3-4-maintain-production-records-and-manage-lot as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 4-3-4-maintain-production-records-and-manage-lot.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "4-3-4-maintain-production-records-and-manage-lot",
  function: "supply-chain",
  process: "4.3.4",
  title: "Maintain production records and manage lot traceability",
  goal: "Every unit the venture ships can be traced to its lot, each lot to the materials and test results behind it, and the rule for reading a lot number is written down where anyone can apply it.",
  measures: ["cost_or_time_saved", "flow_and_lead_time"],
  trigger: { kind: "request" },
  requires: { meetings: ["supply-chain/intake"] },
  reads: ["product", "supply-chain/purchase-orders", "supply-chain/suppliers", "support/cases", "legal/obligations", "decisions/*"],
  steps: [
    generate("determine-lot-numbering-system", { do: "Write the lot numbering rule, what each part of the number means and where it is marked on the unit and the carton, choose a form that stays unique as volume grows, and record the rule and the first number issued under it.", skill: "produce-assemble-test-product", activity: "4.3.4.1" }),
    generate("determine-lot-use", { do: "Record for each lot what went into it, which purchase orders and supplier lots supplied its materials, its test results, how many units it yielded and where those units went, so a field failure can be traced back and a recall could name the units affected.", skill: "produce-assemble-test-product", activity: "4.3.4.2", writes: ["supply-chain/purchase-orders/[id]"], raises: ["domain-fact"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name every break in the chain, a lot whose materials cannot be traced or units shipped without a lot recorded, add it as a decision with what it would cost to close the gap and what it would cost in a recall, and hand the order of that work to the product lead.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "chain-unbroken", kind: "review", check: "Can a shipped unit be traced to its lot, and that lot to its supplier lots and test results, and is every break in that chain an open decision?", reviewer: "product-lead" },
  ],
});
