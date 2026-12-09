// finance/9-6-2-process-expense-reimbursements as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-6-2-process-expense-reimbursements.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-6-2-process-expense-reimbursements",
  function: "finance",
  process: "9.6.2",
  title: "Process expense reimbursements",
  goal: "The rule for reimbursing an expense is written and approved, every claim carries its receipt and the rule it falls under, and what was reimbursed is recorded in the right spend category with the new balance.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["people/team", "people/founders", "finance/spend", "finance/budget", "money", "money/[id]", "purpose/money/summary", "legal/obligations"],
  steps: [
    person("reimbursement-policy", { do: "Draft the expense rule, what the venture pays for, the limits, the receipt required, the days to claim and the amount above which the founder must approve, and bring it to them to set.", skill: "process-accounts-payable-and-expense", activity: "9.6.2.1", ask: true, raises: ["spend-money"] }),
    consider(generate("expense-tax-data", { do: "Capture the tax on each claim, which tax it is, whether it can be reclaimed and whether the expense is reportable as a benefit, and keep the receipt that proves it.", skill: "process-accounts-payable-and-expense", activity: "9.6.2.2" }), { why: "Some reimbursed costs carry reclaimable tax and some count as pay, and the receipt is what decides which.", when: "A reimbursed expense carries recoverable tax or must be reported as a benefit." }),
    person("approve-claims", { do: "Hand the founder each claim with its receipt, the rule it falls under and the amount, and record which ones they approve; a claim with no receipt is flagged and never approved by the agent.", skill: "process-accounts-payable-and-expense", activity: "9.6.2.3", ask: true, raises: ["spend-money"] }),
    generate("process-reimbursements", { do: "Prepare the approved reimbursements and advances for the founder to pay, and once paid record each one against the right spend category and set the account balance from the statement.", skill: "process-accounts-payable-and-expense", activity: "9.6.2.4", writes: ["money/[id]", "finance/spend/[id]"] }),
    consider(judge("personnel-accounts", { do: "Keep each person's running position, what they have claimed, what has been paid and what advance is still outstanding, and flag every advance not yet cleared by a claim.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Keep each person's running position, what they have claimed, what has been paid and what advance is still outstanding, and flag every advance not yet cleared by a claim." }], detector: "step-criteria" }, skill: "process-accounts-payable-and-expense", activity: "9.6.2.5" }), { why: "An advance that is never cleared by a claim is a loan nobody agreed to.", when: "Someone other than the founder claims expenses or holds an advance." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise each claim outside the rule and each uncleared advance as a decision for the founder, and attach the period's claims to the budget line they belong to as evidence.", writes: ["decisions/*"], raises: ["spend-money"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "claims-have-receipts", kind: "review", check: "Does every reimbursed claim carry a receipt, the rule it falls under and the founder's approval, and is each one recorded in the right spend category?", reviewer: "finance-lead" },
  ],
});
