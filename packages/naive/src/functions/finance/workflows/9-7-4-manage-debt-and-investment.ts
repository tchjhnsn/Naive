// finance/9-7-4-manage-debt-and-investment as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-7-4-manage-debt-and-investment.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. What has moved from prose into code since:
// whether the business holds, bills or pays in more than one currency is a question its own records answer
// (packages/naive/src/functions/finance/workflow-rules.ts), so that step to consider carries a test and no
// longer waits for an agent to read the sentence.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";
import { moreThanOneCurrency } from "../workflow-rules.ts";

export default workflow({
  id: "9-7-4-manage-debt-and-investment",
  function: "finance",
  process: "9.7.4",
  title: "Manage debt and investment",
  goal: "The rule for where spare cash may sit is approved, every loan, note and investment is recorded with the terms from its signed document, and what the venture owes and holds is in the money summary with its next payment dates.",
  measures: ["cost_or_time_saved", "revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["money", "money/[id]", "finance/budget", "finance/spend", "purpose/money/summary", "governance/ownership", "fund/thesis", "fund/terms", "investors", "investor-relations/raises", "legal/obligations", "legal/risks"],
  steps: [
    person("investment-policy", { do: "Draft the rule for where spare cash may sit, what may be held, the longest it may be tied up, the most in any one institution and how much must stay reachable within a week, and bring it to the founder.", skill: "manage-treasury-operations", activity: "9.7.4.1", ask: true, raises: ["legal-or-terms"] }),
    consider(person("intermediary-relationships", { do: "Prepare the comparison and the questions for each bank, broker, lender or platform, what it charges, what it requires and what it would hold, and leave the conversation and the agreement to the founder.", skill: "manage-treasury-operations", activity: "9.7.4.2", ask: true, raises: ["legal-or-terms"] }), { why: "A broker, lender or platform sets terms the venture lives with for years.", when: "The venture deals with a bank, broker, lender or platform beyond its everyday accounts." }),
    generate("liquidity", { do: "Say how much of the venture's money could be in the current account within a day, a week and a month, set it against the payments due over the next thirteen weeks, and name every gap.", skill: "manage-treasury-operations", activity: "9.7.4.3" }),
    consider(generate("issuer-exposure", { do: "List how much the venture holds with each institution, mark anything over the policy's limit or over the deposit protection where it sits, and say what moving it would cost.", skill: "manage-treasury-operations", activity: "9.7.4.4" }), { why: "Deposit protection has a limit, and anything over it with one institution is money at risk of that institution.", when: "The venture holds money or investments with more than one institution, or more than the protected limit with one." }),
    person("debt-and-investment-transactions", { do: "Record each loan, note, deposit and investment with its amount, rate, dates, security and covenants taken from the signed document, hand the founder every term that binds the venture, and prepare the entry the books need.", skill: "manage-treasury-operations", activity: "9.7.4.5", ask: true, writes: ["money/[id]"], raises: ["legal-or-terms"] }),
    consider(generate("foreign-currency", { do: "Record each currency the venture holds with its balance and the rate used and its source, and show what a ten percent move either way would do to the cash position.", skill: "manage-treasury-operations", activity: "9.7.4.6" }), { why: "A currency move can take more from the cash position than a month of spend.", when: "The venture holds, bills or pays in more than one currency." }, moreThanOneCurrency),
    generate("debt-and-investment-reports", { do: "Report what the venture owes and what it holds with each instrument's next payment date and the interest earned or paid in the period, and put the totals into the money summary. Set source to records and as_of to the time you write it, and leave synced_at out, since it is only for a summary that came from a sync.", skill: "manage-treasury-operations", activity: "9.7.4.7", writes: ["purpose/money/summary"] }),
    consider(generate("interest-rate-transactions", { do: "Show for each floating-rate loan or deposit what a rate change of one point and of three points would cost or earn over the next year, and name the date its rate next resets.", skill: "manage-treasury-operations", activity: "9.7.4.8" }), { why: "A floating rate turns a known payment into an unknown one.", when: "The venture holds a loan or deposit whose rate can change." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Raise every term that binds the venture, every covenant close to breach and every holding over the policy's limit as a decision for the founder, and tell the finance lead which one is nearest.", writes: ["decisions/*"], raises: ["legal-or-terms", "ownership-or-control", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "terms-from-signed-documents", kind: "review", check: "Does every loan and investment cite the signed document its terms came from, and has the founder approved both each one and the rule for where spare cash may sit?", reviewer: "finance-lead" },
  ],
});
