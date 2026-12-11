// finance/9-10-3-monitor-currency-exposure-hedge-currency as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-10-3-monitor-currency-exposure-hedge-currency.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. What has moved from prose into code since:
// whether the business holds, bills or pays in more than one currency is a question its own records answer
// (packages/naive/src/functions/finance/workflow-rules.ts), so that step to consider carries a test and no
// longer waits for an agent to read the sentence. Its code step carries no body: totalling the exposure needs the
// invoices owed to the business, which no record type holds, and a money account's balance is in minor units while
// the spend register is in major ones, so adding the two would be wrong. The agent still totals it.

import { code, consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";
import { moreThanOneCurrency } from "../workflow-rules.ts";

export default workflow({
  id: "9-10-3-monitor-currency-exposure-hedge-currency",
  function: "finance",
  process: "9.10.3",
  title: "Monitor currency exposure/hedge currency",
  goal: "Each currency's exposure is measured including invoices and bills already issued, set against the limit the treasury rules allow, and any cover the venture holds was decided and transacted by the founder.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["money", "money/[id]", "finance/budget", "purpose/money/summary", "customers", "deals", "supply-chain/suppliers", "legal/risks", "legal/obligations", "markets"],
  steps: [
    consider(code("measure-the-exposure", { do: "Total the exposure in each currency, cash held plus invoices owed to the venture plus bills it owes, and show what a ten percent move either way would do to the cash position.", skill: "manage-international-funds-consolidation" }), { why: "An invoice already issued in another currency is an exposure before anyone converts anything.", when: "The venture holds, bills or pays in more than one currency." }, moreThanOneCurrency),
    consider(generate("compare-with-the-rules", { do: "Set each currency's exposure against the limit the treasury rules allow and name every one over it, with how far over it is and how long it has been.", skill: "manage-international-funds-consolidation" }), { why: "An exposure only means something against the limit someone set for it.", when: "The venture has treasury rules that set a limit on currency exposure." }),
    consider(person("offer-the-options", { do: "Set out the ways to reduce the exposure, invoicing in the venture's own currency, holding a balance in the other one, matching receipts against payments or buying cover, with the cost of each, and hand it to the founder, who decides and transacts.", skill: "manage-international-funds-consolidation", ask: true, raises: ["legal-or-terms"] }), { why: "Most currency exposure can be removed by changing how the venture invoices rather than by buying anything.", when: "An exposure is over the limit the rules allow." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Raise each exposure over its limit as a decision for the founder with the options and their cost, tell the finance lead which would hurt the runway first, and record on the handoff when the venture deals in one currency only.", writes: ["decisions/*"], raises: ["legal-or-terms", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "exposure-includes-invoices", kind: "review", check: "Does each currency's exposure include invoices and bills already issued as well as cash held, and was any cover decided and transacted by the founder?", reviewer: "finance-lead" },
  ],
});
