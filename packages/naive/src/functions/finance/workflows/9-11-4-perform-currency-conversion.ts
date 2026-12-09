// finance/9-11-4-perform-currency-conversion as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-11-4-perform-currency-conversion.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-11-4-perform-currency-conversion",
  function: "finance",
  process: "9.11.4",
  title: "Perform currency conversion",
  goal: "Every conversion the venture made is recorded with the rate quoted, the fees and the effective rate it actually got, that cost is in the spend register, and the cheaper route is in front of the founder where one exists.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["money", "money/[id]", "finance/spend", "finance/spend/[id]", "finance/budget", "purpose/money/summary", "it/connections", "supply-chain/suppliers", "customers"],
  steps: [
    generate("record-the-conversions", { do: "List every conversion in the period from the statements with the amount sent, the amount received, the rate quoted, the fees charged and the effective rate once they are counted.", skill: "perform-global-trade-services" }),
    judge("record-the-conversions-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    consider(code("compare-the-routes", { do: "Compare the effective rate the venture got with the published mid-market rate for the same date and with the other routes open to it, and say what each route would have cost on the same transactions.", skill: "perform-global-trade-services" }), { why: "The spread inside a quoted rate is usually larger than the fee, and only a comparison shows it.", when: "The venture converted money more than once in the period, or converts regularly." }),
    consider(generate("record-the-cost", { do: "Record the conversion cost, the fee plus the distance from the mid-market rate, in the spend register as its own line, so the venture can see what moving money between currencies costs it.", skill: "perform-global-trade-services", writes: ["finance/spend/[id]"] }), { why: "A conversion cost nobody records is a cost the venture never sees in its spend.", when: "A conversion carried a fee or a spread the records do not yet show." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Bring the founder the cheaper route where one exists, with what it would have saved on the period's conversions, since moving to another provider or account is theirs to decide.", writes: ["decisions/*"], raises: ["cancel-or-downgrade", "move-payment-method", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "effective-rate-recorded", kind: "review", check: "Does every conversion carry the rate quoted, the fees and the effective rate once they are counted, taken from the statement?", reviewer: "finance-lead" },
  ],
});
