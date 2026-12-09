// finance/9-11-7-document-trade as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-11-7-document-trade.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-11-7-document-trade",
  function: "finance",
  process: "9.11.7",
  title: "Document trade",
  goal: "Each shipment has its document set collected, agreeing with itself on description, quantity, value, origin and parties, and retained with the date it must be kept until in each country involved.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["product", "product/[id]", "supply-chain/purchase-orders", "supply-chain/suppliers", "customers", "deals", "finance/spend", "legal/obligations"],
  steps: [
    consider(generate("list-the-documents", { do: "List the documents each shipment needs, the commercial invoice, the packing list, the transport document, the origin statement, any licence and the insurance certificate, and say who produces each one.", skill: "perform-global-trade-services" }), { why: "A missing document holds goods at a border, where storage is charged by the day.", when: "The venture moves goods across a border." }),
    consider(generate("collect-and-check", { do: "Collect each document and check that the description, quantity, value, origin and parties agree across all of them, and list every disagreement before the goods move.", skill: "perform-global-trade-services" }), { why: "Documents that disagree with each other are the commonest reason a shipment is held or a payment refused.", when: "A shipment's documents are being prepared." }),
    consider(code("retain-the-set", { do: "Keep the full document set where the records point to it, with the date it must be kept until under the rules of each country involved, and list anything missing from a past shipment.", skill: "perform-global-trade-services" }), { why: "A customs audit arrives years later and asks for the set.", when: "A shipment has completed." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Raise each disagreement between documents and each missing set as a decision for the founder, with what it exposes if a shipment is held or audited.", writes: ["decisions/*"], raises: ["legal-or-terms"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "documents-agree", kind: "review", check: "Do the description, quantity, value, origin and parties agree across every document in a shipment's set, and is each set retained with the date it must be kept until?", reviewer: "finance-lead" },
  ],
});
