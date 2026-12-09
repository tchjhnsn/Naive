// finance/9-10-2-manage-transactions as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-10-2-manage-transactions.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-10-2-manage-transactions",
  function: "finance",
  process: "9.10.2",
  title: "Manage transactions",
  goal: "Every cross-border receipt and payment is recorded in both currencies with the rate applied, its conversion and transfer fees are separated from the amount, and the gain or loss on settlement is written down.",
  measures: ["cost_or_time_saved", "revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["money", "money/[id]", "finance/spend", "finance/budget", "purpose/money/summary", "customers", "deals", "supply-chain/suppliers", "it/connections"],
  steps: [
    generate("list-the-transactions", { do: "List every cross-border receipt and payment in the period with its amount in both currencies, the rate applied and the account it moved through, from the statements.", skill: "manage-international-funds-consolidation" }),
    consider(judge("separate-the-costs", { do: "Separate the conversion and transfer fees from the amount of each transaction, record them in the spend register as their own cost, and say what the effective rate was once they are counted.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Separate the conversion and transfer fees from the amount of each transaction, record them in the spend register as their own cost, and say what the effective rate was once they are counted." }], detector: "step-criteria" }, skill: "manage-international-funds-consolidation", writes: ["finance/spend/[id]"] }), { why: "The spread hidden in a quoted rate usually costs more than the fee printed beside it.", when: "A cross-border payment or receipt carried a conversion fee, a transfer fee or an intermediary deduction." }),
    consider(generate("settle-and-record", { do: "Record the difference between the rate when each invoice or bill was raised and the rate when it settled as a gain or loss, set the account balance from the statement, and prepare the entry the books need.", skill: "manage-international-funds-consolidation", writes: ["money/[id]"] }), { why: "An invoice raised at one rate and paid at another leaves a real gain or loss that belongs in the books.", when: "A cross-border invoice or bill was raised in one period and settled in another." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Bring the founder the cheaper way to send or receive money where the fees and effective rates show one, since changing provider or route is theirs to decide, and attach the period's conversion cost to the open decision it bears on.", writes: ["decisions/*"], raises: ["cancel-or-downgrade", "legal-or-terms"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "both-currencies-recorded", kind: "review", check: "Is every cross-border transaction recorded in both currencies with the rate applied, and are its fees separated from the amount?", reviewer: "finance-lead" },
  ],
});
