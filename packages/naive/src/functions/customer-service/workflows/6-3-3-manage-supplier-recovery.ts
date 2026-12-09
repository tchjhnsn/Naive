// customer-service/6-3-3-manage-supplier-recovery as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-3-3-manage-supplier-recovery.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "6-3-3-manage-supplier-recovery",
  function: "customer-service",
  process: "6.3.3",
  title: "Manage supplier recovery",
  goal: "Each fault that traces to a supplier is gathered into one claim with its evidence and its amount, and the founder has the position to negotiate from.",
  measures: ["revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["support/cases", "supply-chain/suppliers", "supply-chain/purchase-orders", "product/bugs", "finance/spend", "legal/obligations"],
  steps: [
    consider(judge("create-claims", { do: "Group the cases and claims whose cause traces to one supplier, draft the recovery claim with the units affected, what each cost the venture and the term of the purchase order it relies on, and record it on the handoff.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Group the cases and claims whose cause traces to one supplier, draft the recovery claim with the units affected, what each cost the venture and the term of the purchase order it relies on, and record it on the handoff." }], detector: "step-criteria" }, skill: "service-products-after-sales", activity: "6.3.3.1", writes: ["operations/handoff/[id]"] }), { why: "Costs the venture carried for a supplier's fault are recoverable only while the evidence is still together.", when: "A warranty claim or a defect traces to a part or a service the venture bought." }),
    consider(person("negotiate-recoveries", { do: "Prepare the founder's position, the amount claimed, the evidence, the term relied on and what would be acceptable, and leave the conversation with the supplier and any settlement to the founder.", skill: "service-products-after-sales", activity: "6.3.3.2", raises: ["legal-or-terms"] }), { why: "Talking terms with a supplier commits the venture, and only a person does that.", when: "A recovery claim is ready and the founder is willing to raise it." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Record what each recovery claim is worth and what it rests on, name the decision it bears on, and recommend to the growth lead whether the supplier, the part or the term is the thing to change.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "recovery-evidenced", kind: "review", check: "Does each recovery claim name the supplier, the units, the cost to the venture and the purchase order term it relies on, and is the negotiation left to the founder?", reviewer: "growth-lead" },
  ],
});
