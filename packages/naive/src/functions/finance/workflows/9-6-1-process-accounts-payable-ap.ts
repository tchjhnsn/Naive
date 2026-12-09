// finance/9-6-1-process-accounts-payable-ap as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-6-1-process-accounts-payable-ap.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-6-1-process-accounts-payable-ap",
  function: "finance",
  process: "9.6.1",
  title: "Process accounts payable (AP)",
  goal: "Every bill is matched to its supplier, order and delivery before it is paid, the founder approved and made each payment, and the spend register and account balances carry what was paid with its document.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["finance/spend", "finance/spend/[id]", "finance/budget", "money", "money/[id]", "purpose/money/summary", "supply-chain/suppliers", "supply-chain/purchase-orders", "it/connections", "legal/obligations", "assets/register"],
  steps: [
    judge("verify-supplier-and-order", { do: "Match each bill to its supplier and its order in the supplier and purchase order records, check the bank details on it against what the supplier record already holds, and hold back any bill whose supplier or order you cannot find.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Match each bill to its supplier and its order in the supplier and purchase order records, check the bank details on it against what the supplier record already holds, and hold back any bill whose supplier or order you cannot find." }], detector: "step-criteria" }, skill: "process-accounts-payable-and-expense", activity: "9.6.1.1" }),
    consider(judge("payment-connections", { do: "Check the payment, banking and invoicing connections the bills arrive and leave through, list which are live and what each is allowed to do, and flag any that could move money without the founder.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Check the payment, banking and invoicing connections the bills arrive and leave through, list which are live and what each is allowed to do, and flag any that could move money without the founder." }], detector: "step-criteria" }, skill: "process-accounts-payable-and-expense", activity: "9.6.1.2" }), { why: "A connection that can move money without a person is the one control worth checking before any bill is paid.", when: "The venture pays or receives bills through a connected payment, banking or invoicing service." }),
    code("audit-invoices", { do: "Check each bill line by line against the order, the agreed price and what was actually received, record it in the spend register with its document and due date, and list every difference and every duplicate.", skill: "process-accounts-payable-and-expense", activity: "9.6.1.3", writes: ["finance/spend/[id]"], raises: ["spend-register-upkeep"] }),
    person("approve-payments", { do: "Hand the founder the bills now due with the amount, the due date, what each is for and what paying them all would do to the balance, and record which ones they approve; the agent approves nothing.", skill: "process-accounts-payable-and-expense", activity: "9.6.1.4", ask: true, raises: ["spend-money"] }),
    consider(generate("accruals-and-reversals", { do: "Prepare the accrual for each cost received but not yet billed and the reversal of last period's accruals, with the evidence for each amount.", skill: "process-accounts-payable-and-expense", activity: "9.6.1.5" }), { why: "A cost received but not yet billed belongs to the period that received it.", when: "A bill for something already received has not arrived before the period ends." }),
    consider(judge("payables-taxes", { do: "Separate the tax on each bill from the cost itself, record which tax it is and whether the venture can reclaim it, and flag any bill whose tax treatment is unclear.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Separate the tax on each bill from the cost itself, record which tax it is and whether the venture can reclaim it, and flag any bill whose tax treatment is unclear." }], detector: "step-criteria" }, skill: "process-accounts-payable-and-expense", activity: "9.6.1.6" }), { why: "Tax on a bill is often reclaimable, and treating it as cost quietly overstates spend.", when: "A bill carries sales tax, value added tax or withholding the venture must account for." }),
    generate("resolve-exceptions", { do: "Work each held bill to a conclusion, a missing order, a price that does not match, a duplicate or a supplier nobody recognizes, and draft what the supplier must be asked for the founder to send.", skill: "process-accounts-payable-and-expense", activity: "9.6.1.7" }),
    generate("process-payments", { do: "Prepare the approved bills as one payment run with the date and the account each leaves from, and once the founder has paid them record each payment and the new balance from the statement; you never move money.", skill: "process-accounts-payable-and-expense", activity: "9.6.1.8", writes: ["money/[id]", "finance/spend/[id]"] }),
    generate("ap-inquiries", { do: "Draft the answer to each supplier question about a bill or a payment from the order, the bill and the payment records, and hand it to the founder to send.", skill: "process-accounts-payable-and-expense", activity: "9.6.1.9" }),
    generate("retain-records", { do: "Keep every bill, order and payment confirmation filed where the spend entries point to it, list each document that is missing, and say how long each kind must be kept under the venture's policy.", skill: "process-accounts-payable-and-expense", activity: "9.6.1.10" }),
    generate("adjust-records", { do: "Correct the spend register and the account balances for every duplicate, overpayment, credit note and miscategorized charge found, and record on each entry what was changed and why.", skill: "process-accounts-payable-and-expense", activity: "9.6.1.11", writes: ["finance/spend/[id]", "money/[id]"], raises: ["domain-fact"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise each disputed or duplicated bill and each cost nobody wants any more as a decision for the founder, and tell the finance lead which bills to pay first when the balance cannot cover them all.", writes: ["decisions/*"], raises: ["spend-money", "cancel-or-downgrade", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "bills-matched-and-approved", kind: "review", check: "Was every payment approved by the founder, and does every bill in the spend register cite its document and match what was ordered and received?", reviewer: "finance-lead" },
  ],
});
