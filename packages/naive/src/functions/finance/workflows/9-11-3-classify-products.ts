// finance/9-11-3-classify-products as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-11-3-classify-products.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-11-3-classify-products",
  function: "finance",
  process: "9.11.3",
  title: "Classify products",
  goal: "Each product the venture moves across a border carries a tariff classification and a country of origin with the reasoning and published source behind it, and whoever confirmed it is recorded with the date.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["product", "product/[id]", "supply-chain/suppliers", "supply-chain/purchase-orders", "finance/spend", "legal/obligations", "markets"],
  steps: [
    consider(generate("gather-the-facts", { do: "Gather for each product what it is made of, what it does and how it is packed, from the product records and the supplier's documents, and list every fact no document supports.", skill: "perform-global-trade-services" }), { why: "Classification turns on what a thing is made of and what it does, not on what it is called.", when: "The venture moves a physical product across a border." }),
    consider(generate("propose-the-classification", { do: "Propose the tariff classification and the country of origin for each product with the reasoning and the published source behind it, and mark it a proposal until a customs broker or the founder confirms it.", skill: "perform-global-trade-services" }), { why: "The duty rate, the licences and the preferences all follow from the classification.", when: "The facts for a product are gathered and it has no classification." }),
    consider(code("record-and-review", { do: "Keep each confirmed classification with its date, its source and the name of whoever confirmed it, and review it when the product, its materials or the tariff schedule changes.", skill: "perform-global-trade-services" }), { why: "A classification that was right two years ago can be wrong after a change of materials or of the tariff schedule.", when: "A product's classification was set more than a year ago, or the product has changed." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Raise each unconfirmed classification as a decision for the founder with what a wrong one would cost in duty and penalty, since only they or their broker can confirm it.", writes: ["decisions/*"], raises: ["legal-or-terms"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "classification-confirmed", kind: "review", check: "Does every classification carry its reasoning, its published source, and the date and name of whoever confirmed it?", reviewer: "finance-lead" },
  ],
});
