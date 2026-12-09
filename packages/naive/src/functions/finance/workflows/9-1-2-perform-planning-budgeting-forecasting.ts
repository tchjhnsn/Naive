// finance/9-1-2-perform-planning-budgeting-forecasting as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-1-2-perform-planning-budgeting-forecasting.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-1-2-perform-planning-budgeting-forecasting",
  function: "finance",
  process: "9.1.2",
  title: "Perform planning/budgeting/forecasting",
  goal: "The next 12 months are budgeted by category and month with every line citing a record or marked as an assumption, the money summary carries the current forecast and runway, and every category off its line is explained or open as a decision.",
  measures: ["cost_or_time_saved", "revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["foundation/goals", "finance/budget", "finance/spend", "money", "purpose/money/summary", "product", "validation/pricing", "deals", "people/team"],
  steps: [
    generate("budget-rules", { do: "Write the venture's budget rules on one page: the spend categories, the record each line must cite, how often the budget is revised, and the amount above which a cost needs the founder's approval before it is committed, and put the page on the handoff as evidence.", skill: "perform-planning-and-management-accounting", activity: "9.1.2.1" }),
    judge("budget-rules-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("prepare-budget", { do: "Draft or revise the next 12 months one line per category and month, costs from the spend register and the accounts and revenue from the deals and pricing records, each line citing its record or marked as an assumption with what would show it wrong.", skill: "perform-planning-and-management-accounting", activity: "9.1.2.2", writes: ["finance/budget/[id]"] }),
    judge("prepare-budget-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("operationalize", { do: "Turn each budget line into something someone can act on by naming the function that owns it, the month it starts and the renewal or invoice date it depends on, and hand the founder the lines that need an action this month.", skill: "perform-planning-and-management-accounting", activity: "9.1.2.3" }),
    generate("forecast", { do: "Project cash forward month by month from the budget and the current balances and rewrite the money summary with that forecast and the months of runway it gives, saying which months rest on assumptions. Set source to records and as_of to the time you write it, and leave synced_at out, since it is only for a summary that came from a sync.", skill: "perform-planning-and-management-accounting", activity: "9.1.2.4", writes: ["purpose/money/summary"] }),
    code("variance", { do: "Compare the period's actual spend and revenue with the budget and the last forecast line by line, list every category more than 10% off with the amount and the cause, and revise the future lines from the facts while leaving past months as they were planned.", skill: "perform-planning-and-management-accounting", activity: "9.1.2.5", writes: ["finance/budget/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the open decision each variance or funding gap bears on and add it there as evidence, and raise to the finance lead which lines to cut first when the forecast puts runway under six months.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-line-cited", kind: "review", check: "Does every budget line cite a record or carry an assumption with what would show it wrong, and is every category more than 10% off its line explained or open as a decision?", reviewer: "finance-lead" },
  ],
});
