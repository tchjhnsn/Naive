// finance/9-7-6-manage-financial-fraud-dispute-cases as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-7-6-manage-financial-fraud-dispute-cases.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-7-6-manage-financial-fraud-dispute-cases",
  function: "finance",
  process: "9.7.6",
  title: "Manage financial fraud/dispute cases",
  goal: "Every unrecognized charge, suspected fraud and disputed transaction has a case with its evidence, the amount recovered or lost recorded against the account, and the control that would have caught it named.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["money", "money/[id]", "finance/spend", "finance/spend/[id]", "purpose/money/summary", "it/connections", "legal/risks", "legal/obligations", "supply-chain/suppliers", "customers"],
  steps: [
    generate("open-the-case", { do: "Open a case for each unrecognized charge, suspected fraud or disputed transaction with the amount, the date, the account, how it was noticed and the statement line that proves it, and put it on the handoff.", skill: "manage-treasury-operations" }),
    generate("gather-evidence", { do: "Gather what the dispute turns on, the order, the bill, the agreed price, the delivery record and the payee details already on file, and say plainly which side the records support.", skill: "manage-treasury-operations" }),
    person("hand-to-the-founder", { do: "Hand the founder the case with the amount, the deadline the bank or provider sets, what they need to say and what the venture gives up either way; only they contact a bank, a provider, a supplier or a customer about it.", skill: "manage-treasury-operations", ask: true, raises: ["legal-or-terms"] }),
    generate("close-and-fix", { do: "Record what was recovered or lost, correct the account balance and the spend entry from the statement, and then name the control that would have caught it and what is missing today.", skill: "manage-treasury-operations", writes: ["money/[id]", "finance/spend/[id]"], raises: ["domain-fact"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise the missing control as a decision for the founder with what it would cost to put in place, and tell the finance lead how much the period's cases cost in total.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "cases-closed-with-cause", kind: "review", check: "Does every case carry its evidence, the amount recovered or lost, and the control that would have caught it?", reviewer: "finance-lead" },
  ],
});
