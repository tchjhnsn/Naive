// finance/9-2-3-process-accounts-receivable-ar as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-2-3-process-accounts-receivable-ar.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-2-3-process-accounts-receivable-ar",
  function: "finance",
  process: "9.2.3",
  title: "Process accounts receivable (AR)",
  goal: "Every customer payment received is matched to the invoice it pays, the account balances match their statements, and the money summary carries what is still owed and how overdue it is.",
  measures: ["revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["money", "money/[id]", "finance/budget", "customers", "deals", "purpose/money/summary", "it/connections", "service-delivery/engagements"],
  steps: [
    person("ar-policy", { do: "Draft the receivable rules, how long a customer has to pay, when a reminder goes out, when work stops and what happens to a deposit, and bring them to the founder to approve before any of them is applied.", skill: "perform-revenue-accounting", activity: "9.2.3.1", ask: true, raises: ["legal-or-terms"] }),
    generate("receive-deposits", { do: "Read each account's statement or connection, list the customer receipts since the last run, and set the account balance to what the statement says; you never move money yourself.", skill: "perform-revenue-accounting", activity: "9.2.3.2", writes: ["money/[id]"] }),
    judge("apply-remittances", { do: "Match each receipt to the invoice it pays, part payments and fees deducted included, and list every receipt that matches no invoice and every invoice no receipt covers.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Match each receipt to the invoice it pays, part payments and fees deducted included, and list every receipt that matches no invoice and every invoice no receipt covers." }], detector: "step-criteria" }, skill: "perform-revenue-accounting", activity: "9.2.3.3" }),
    generate("ar-reports", { do: "Write what is owed, by whom and how many days past due into the money summary, citing the invoices and receipts behind each figure. Set source to records and as_of to the time you write it, and leave synced_at out, since it is only for a summary that came from a sync.", skill: "perform-revenue-accounting", activity: "9.2.3.4", writes: ["purpose/money/summary"] }),
    judge("ar-reports-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("post-ar-entries", { do: "Prepare the entries the venture's bookkeeping needs for each receipt and each amount still owed and put them on the handoff for the founder or the bookkeeper to post, because Naive keeps no ledger of its own.", skill: "perform-revenue-accounting", activity: "9.2.3.5" }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise every unmatched receipt and every invoice no receipt covers as a decision for the founder to settle, and attach the receivable report to the open decision it bears on.", writes: ["decisions/*"], raises: ["domain-fact"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "receipts-matched", kind: "review", check: "Is every customer receipt matched to an invoice or listed as unmatched, and does the money summary's figure for what is owed tie back to those invoices?", reviewer: "finance-lead" },
  ],
});
