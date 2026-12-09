// finance/9-9-1-develop-tax-strategy-and-plan as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-9-1-develop-tax-strategy-and-plan.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-9-1-develop-tax-strategy-and-plan",
  function: "finance",
  process: "9.9.1",
  title: "Develop tax strategy and plan",
  goal: "Every tax the venture is liable for is named with its jurisdiction, rate, payee, deadline and form, the amount for each deadline is in its budget month, and the registrations and identifiers are recorded with their documents.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["venture", "money", "finance/spend", "finance/budget", "purpose/money/summary", "governance/ownership", "legal/obligations", "customers", "markets", "industries", "product"],
  steps: [
    person("tax-strategy", { do: "List every tax the venture is liable for by jurisdiction, income, sales or value added, payroll, property and any local one, each with its rate, payee, deadline and form, mark the ones it is not registered for, and hand it to the founder for their accountant to confirm, because none of it is tax advice.", skill: "manage-taxes", activity: "9.9.1.1", ask: true, raises: ["legal-or-terms"] }),
    generate("consolidate-tax-plan", { do: "Build the year's tax calendar from that list, put each deadline's estimated amount into its budget month, and show what paying all of them in order does to the cash forecast.", skill: "manage-taxes", activity: "9.9.1.2", writes: ["finance/budget/[id]"] }),
    generate("tax-master-data", { do: "Record the facts every return and invoice needs, the legal entity names, the tax identifiers, the registration dates, the fiscal year and the rates applied, naming the document each came from and never writing down anything that is a credential.", skill: "manage-taxes", activity: "9.9.1.3" }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Raise each tax the venture is not registered for as a decision for the founder with what registering involves and what not registering risks, and tell the finance lead which deadline is nearest.", writes: ["decisions/*"], raises: ["legal-or-terms", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "taxes-named-and-dated", kind: "review", check: "Does every tax the venture is liable for carry its jurisdiction, rate, payee, deadline and form, with its estimated amount in the budget month it falls in?", reviewer: "finance-lead" },
  ],
});
