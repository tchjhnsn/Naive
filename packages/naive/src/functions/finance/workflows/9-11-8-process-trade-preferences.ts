// finance/9-11-8-process-trade-preferences as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-11-8-process-trade-preferences.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-11-8-process-trade-preferences",
  function: "finance",
  process: "9.11.8",
  title: "Process trade preferences",
  goal: "Every preferential duty rate the venture could claim is identified with the agreement and origin rule it rests on, the evidence is tested, and nothing is claimed that the evidence cannot prove.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["product", "product/[id]", "supply-chain/suppliers", "supply-chain/purchase-orders", "finance/spend", "finance/budget", "legal/obligations", "markets", "industries"],
  steps: [
    consider(judge("find-the-agreements", { do: "Find which trade agreements cover the venture's routes and products and write down for each the preferential rate, the origin rule it requires and the evidence that rule needs.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Find which trade agreements cover the venture's routes and products and write down for each the preferential rate, the origin rule it requires and the evidence that rule needs." }], detector: "step-criteria" }, skill: "perform-global-trade-services" }), { why: "A preference already available is duty the venture is paying for no reason.", when: "The venture moves goods between countries that have a trade agreement." }),
    consider(judge("test-the-origin", { do: "Test each product against the origin rule using the bill of materials and the suppliers' own statements, and say plainly whether the evidence proves it, only suggests it, or cannot support it.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Test each product against the origin rule using the bill of materials and the suppliers' own statements, and say plainly whether the evidence proves it, only suggests it, or cannot support it." }], detector: "step-criteria" }, skill: "perform-global-trade-services" }), { why: "Origin is a rule about where value was added, not where the goods were shipped from.", when: "A preferential rate has been identified for a product." }),
    consider(person("claim-or-decline", { do: "Hand the founder each claim worth making with the duty it saves and the evidence behind it, and recommend declining where the evidence is weak; only they or their broker claim a preference.", skill: "perform-global-trade-services", ask: true, raises: ["legal-or-terms"] }), { why: "A claim that fails an audit is repaid with interest and a penalty, years later.", when: "A product's origin evidence has been tested." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Raise each weak claim and each missing supplier origin statement as a decision for the founder, and tell the finance lead which preference is worth the most duty.", writes: ["decisions/*"], raises: ["legal-or-terms", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "claims-backed-by-origin-evidence", kind: "review", check: "Does every preference claim name the agreement, the origin rule and the evidence that proves it, and is every weakly supported claim declined?", reviewer: "finance-lead" },
  ],
});
