// finance/9-7-2-manage-cash as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-7-2-manage-cash.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-7-2-manage-cash",
  function: "finance",
  process: "9.7.2",
  title: "Manage cash",
  goal: "Every account is reconciled to its statement, the next thirteen weeks of cash in and out are forecast from the invoices, bills and pay dates on record, and the money summary carries the position and the runway.",
  measures: ["cost_or_time_saved", "revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["money", "money/[id]", "finance/spend", "finance/budget", "purpose/money/summary", "customers", "deals", "it/connections", "supply-chain/purchase-orders", "legal/obligations"],
  steps: [
    code("cash-positions", { do: "Reconcile each account against its statement, set its balance and the date it was read, and report the venture's total cash as one figure with the accounts behind it.", skill: "manage-treasury-operations", activity: "9.7.2.1", writes: ["money/[id]"], raises: ["domain-fact"] }),
    consider(generate("cash-equivalents", { do: "Record what each holding is, what it earns, how quickly it can become spendable cash and what breaking it early would cost.", skill: "manage-treasury-operations", activity: "9.7.2.2" }), { why: "Money that takes a month to reach the current account is not runway this month.", when: "The venture holds money in anything other than a current account, a savings account, a term deposit or a money market fund included." }),
    judge("electronic-transfers", { do: "List every way money can leave electronically, each payment service, standing order and direct debit, say what each is for, how much it may take and who approved it, and flag the ones the venture no longer needs.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "List every way money can leave electronically, each payment service, standing order and direct debit, say what each is for, how much it may take and who approved it, and flag the ones the venture no longer needs." }], detector: "step-criteria" }, skill: "manage-treasury-operations", activity: "9.7.2.3" }),
    generate("cash-flow-forecast", { do: "Build the next thirteen weeks of cash in and out week by week from the invoices owed, the bills due, the recurring spend and the pay dates, and mark every week the balance would fall below the minimum the rules set.", skill: "manage-treasury-operations", activity: "9.7.2.4", writes: ["finance/budget/[id]"] }),
    generate("manage-cash-flows", { do: "For each week the forecast goes short, set out what could be delayed, invoiced earlier, collected or cut and what each would move, and bring the order to the finance lead.", skill: "manage-treasury-operations", activity: "9.7.2.5", raises: ["set-priorities"] }),
    generate("cash-reports", { do: "Write the cash position, the period's receipts and payments and the months of runway into the money summary, each figure citing the account and the records behind it. Set source to records and as_of to the time you write it, and leave synced_at out, since it is only for a summary that came from a sync.", skill: "manage-treasury-operations", activity: "9.7.2.6", writes: ["purpose/money/summary"] }),
    judge("cash-reports-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    person("banking-relationships", { do: "Prepare what the founder needs for the bank, the account and service list, the fees paid, what the venture wants changed and the questions to ask, and leave the relationship and every instruction to the bank to them.", skill: "manage-treasury-operations", activity: "9.7.2.7", ask: true, raises: ["legal-or-terms"] }),
    generate("bank-fees", { do: "Pull every fee charged on each account for the period into the spend register, set each against the service it paid for and the alternatives, and bring the founder the fees worth questioning or moving.", skill: "manage-treasury-operations", activity: "9.7.2.8", writes: ["finance/spend/[id]"], raises: ["cancel-or-downgrade"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach the forecast to the open decision each short week bears on and raise to the finance lead what to do first about the nearest week the balance goes below the minimum.", writes: ["decisions/*"], raises: ["set-priorities", "cancel-or-downgrade"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "thirteen-week-forecast", kind: "review", check: "Is every account's balance set from its statement, and does the cash forecast cover the next thirteen weeks with the records behind each line?", reviewer: "finance-lead" },
  ],
});
