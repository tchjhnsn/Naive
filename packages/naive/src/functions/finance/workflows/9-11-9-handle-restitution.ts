// finance/9-11-9-handle-restitution as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-11-9-handle-restitution.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-11-9-handle-restitution",
  function: "finance",
  process: "9.11.9",
  title: "Handle restitution",
  goal: "Every duty, import tax or fee the venture overpaid or could reclaim is identified with its ground, its evidence and its deadline, and each claim was filed by the founder or their broker with what was recovered recorded.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["finance/spend", "finance/spend/[id]", "money", "money/[id]", "purpose/money/summary", "product", "supply-chain/purchase-orders", "customers", "legal/obligations"],
  steps: [
    consider(generate("find-the-claims", { do: "Review the period's customs payments against the shipments and returns and list every amount that could be reclaimed, with the ground for each and the deadline it must be claimed by.", skill: "perform-global-trade-services" }), { why: "Overpaid duty is reclaimable only inside a window that nobody is reminded of.", when: "The venture has paid duty, import tax or a fee on goods later returned, re-exported, misclassified or overvalued." }),
    consider(generate("assemble-the-evidence", { do: "Assemble what each claim needs, the original declaration, the payment, the proof of return or re-export and the corrected classification or value, and list what cannot be produced.", skill: "perform-global-trade-services" }), { why: "A reclaim is only as good as the original declaration and the proof of what happened next.", when: "A reclaimable amount has been identified." }),
    consider(person("file-the-claim", { do: "Hand the founder or the broker the assembled claim with its amount and deadline, and once the money arrives record the receipt and the new balance from the statement; the agent never files with an authority.", skill: "perform-global-trade-services", ask: true, writes: ["money/[id]"], raises: ["legal-or-terms"] }), { why: "Filing with an authority and receiving money back are both acts only a person can do.", when: "A claim is assembled and still inside its deadline." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise each claim whose evidence is incomplete as a decision for the founder, and tell the finance lead which deadline is nearest and worth the most.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "claims-have-deadlines", kind: "review", check: "Does every reclaim carry its ground, its evidence and the deadline it must be filed by, and was each one filed by the founder or their broker?", reviewer: "finance-lead" },
  ],
});
