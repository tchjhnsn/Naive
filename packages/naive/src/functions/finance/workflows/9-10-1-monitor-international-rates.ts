// finance/9-10-1-monitor-international-rates as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-10-1-monitor-international-rates.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. What has moved from prose into code since:
// whether the business holds, bills or pays in more than one currency is a question its own records answer
// (packages/naive/src/functions/finance/workflow-rules.ts), so that step to consider carries a test and no
// longer waits for an agent to read the sentence.

import { consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";
import { moreThanOneCurrency } from "../workflow-rules.ts";

export default workflow({
  id: "9-10-1-monitor-international-rates",
  function: "finance",
  process: "9.10.1",
  title: "Monitor international rates",
  goal: "Every currency the venture deals in has a recorded rate with its source and the time it was read, the rate used for each purpose is the one the policy names, and the movement since the last run is reported.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["venture", "money", "money/[id]", "finance/budget", "finance/spend", "purpose/money/summary", "customers", "supply-chain/suppliers", "legal/obligations", "markets"],
  steps: [
    generate("name-the-currencies", { do: "List every currency the venture holds, bills in, pays in or is owed in, and name the one its books are kept in.", skill: "manage-international-funds-consolidation" }),
    consider(generate("record-the-rates", { do: "Record for each currency the rate used, where it came from and the date and time it was read, and say which rate the policy requires for each purpose, a daily rate, a period-end rate or an average.", skill: "manage-international-funds-consolidation" }), { why: "A figure converted at a rate nobody recorded cannot be checked or repeated.", when: "The venture holds, bills or pays in more than one currency." }, moreThanOneCurrency),
    consider(generate("report-the-movement", { do: "Report how far each rate has moved since the last run and what that move did to the cash position, to what is owed to the venture and to what it owes, naming the records behind each figure.", skill: "manage-international-funds-consolidation" }), { why: "A rate move can take more out of the position than a month of spend.", when: "A rate recorded in an earlier run has moved enough to matter to the cash position." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise any rate the records cannot source as a decision for the founder to settle, and record on the handoff that this process does not apply when the venture deals in one currency only.", writes: ["decisions/*"], raises: ["domain-fact", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "rates-sourced", kind: "review", check: "Does every rate carry its source and the date and time it was read, and is the rate used for each purpose the one the policy names?", reviewer: "finance-lead" },
  ],
});
