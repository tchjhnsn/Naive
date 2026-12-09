// finance/9-1-1-develop-and-manage-financial-resources-strategy as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-1-1-develop-and-manage-financial-resources-strategy.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-1-1-develop-and-manage-financial-resources-strategy",
  function: "finance",
  process: "9.1.1",
  title: "Develop and manage financial resources strategy",
  goal: "The venture has a written money plan for the next four quarters: what the money must pay for, where it stands today, which funding routes are open, and the founder's chosen route recorded as a decision.",
  measures: ["revenue", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["venture", "foundation/telos", "foundation/goals", "foundation/constraints", "purpose/money/summary", "money", "finance/budget", "finance/spend", "governance/ownership", "decisions/*"],
  steps: [
    generate("name-what-money-must-do", { do: "Read the telos, the goals and the constraints and write one line per goal saying what the money has to pay for over the next four quarters, the date the goal needs it by and the measure it moves.", skill: "perform-planning-and-management-accounting" }),
    generate("state-the-position", { do: "Rewrite the money summary from the accounts, the spend register and the budget so cash, monthly burn, revenue booked and months of runway are current, each figure citing the record it came from. Set source to records and as_of to the time you write it, and leave synced_at out, since it is only for a summary that came from a sync.", skill: "perform-planning-and-management-accounting", writes: ["purpose/money/summary"] }),
    judge("state-the-position-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("lay-out-the-routes", { do: "Set out each way the venture could fund that plan, revenue from customers, cutting recurring spend, grants, debt and outside equity, with what each would cost, what it would commit the founder to, how long it takes to land and what it does to runway.", skill: "perform-planning-and-management-accounting" }),
    person("recommend-a-route", { do: "Recommend one route with the evidence for it and the point at which it would have to change, ask the founder what they will and will not accept, and leave taking money or giving up ownership to them as a decision.", skill: "perform-planning-and-management-accounting", ask: true, raises: ["ownership-or-control", "legal-or-terms"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach the plan and the position to the open decision each one bears on as evidence, and raise to the finance lead which part of the plan to fund first if the routes cannot cover all of it.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "strategy-cites-records", kind: "review", check: "Does the money plan name the goals it funds, cite the account, spend and budget records behind every figure, and leave the funding route to the founder?", reviewer: "finance-lead" },
  ],
});
