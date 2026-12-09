// finance/9-5-3-manage-and-process-payroll-taxes as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-5-3-manage-and-process-payroll-taxes.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-5-3-manage-and-process-payroll-taxes",
  function: "finance",
  process: "9.5.3",
  title: "Manage and process payroll taxes",
  goal: "Every payroll tax the venture owes is named with its rate, deadline and form, the cash for each deadline is in the budget month it falls in, and each payment and return reaches the founder in time to file.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["venture", "people/team", "finance/budget", "finance/spend", "money", "purpose/money/summary", "legal/obligations"],
  steps: [
    consider(code("payroll-tax-plan", { do: "List every payroll tax the venture owes by jurisdiction with its rate, who it is paid to, its deadline and its form, and say which of them the venture is not yet registered for.", skill: "process-payroll", activity: "9.5.3.1" }), { why: "A payroll tax the venture did not know about arrives with a penalty.", when: "The venture pays anyone through payroll." }),
    consider(code("manage-payroll-tax-plan", { do: "Keep the payroll tax calendar current and put the amount for each deadline into its budget month, so the cash is there before the date arrives.", skill: "process-payroll", activity: "9.5.3.2", writes: ["finance/budget/[id]"] }), { why: "Payroll tax is money held on someone else's behalf, and spending it is the commonest way a small venture gets into trouble.", when: "The venture has a payroll tax list and a deadline inside the next quarter." }),
    consider(person("calculate-and-pay", { do: "Calculate each payroll tax due from the period's pay run, show the working, and hand the founder the amount, the payee and the deadline; the agent never pays a tax authority.", skill: "process-payroll", activity: "9.5.3.3", ask: true, raises: ["spend-money"] }), { why: "The amount owed follows from the pay run and has to be shown, not asserted.", when: "A payroll tax deadline falls in this period." }),
    consider(generate("annual-statements", { do: "Assemble each person's annual tax statement from the year's pay runs, check the totals against the pay records, and hand them to the founder to issue.", skill: "process-payroll", activity: "9.5.3.4" }), { why: "Each person needs their annual statement to file their own return.", when: "A tax year has ended and the venture paid someone in it." }),
    consider(generate("file-payroll-tax-forms", { do: "Assemble each payroll tax return the venture owes with its figures and the records behind them, list anything still missing, and hand it to the founder or their preparer to file and sign.", skill: "process-payroll", activity: "9.5.3.5" }), { why: "A return is due whether or not anyone has assembled the figures.", when: "A payroll tax return is due." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise every payroll tax the venture is not registered for as a decision for the founder, tell the finance lead which deadline is nearest and least covered by cash, and when the venture pays nobody through payroll record that as the reason each step was considered and not run.", writes: ["decisions/*"], raises: ["spend-money", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "payroll-tax-dated", kind: "review", check: "Does every payroll tax the venture owes carry its rate, deadline and form, with the cash for it in the budget month it falls in?", reviewer: "finance-lead" },
  ],
});
