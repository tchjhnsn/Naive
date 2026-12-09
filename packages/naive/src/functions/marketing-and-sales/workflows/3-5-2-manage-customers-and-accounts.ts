// marketing-and-sales/3-5-2-manage-customers-and-accounts as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 3-5-2-manage-customers-and-accounts.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "3-5-2-manage-customers-and-accounts",
  function: "marketing-and-sales",
  process: "3.5.2",
  title: "Manage customers and accounts",
  goal: "Every customer the venture serves is one record, free of duplicates, carrying the plan for the account and the last thing that happened on it, and the few accounts that matter most are named by the founder.",
  measures: ["revenue", "usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["marketing-and-sales/intake"] },
  reads: ["venture", "customers", "customers/lint", "sales/opportunities", "purpose/account", "support/cases", "money", "product", "service-delivery/engagements", "foundation/icp", "knowledge/where-used", "decisions/*"],
  steps: [
    person("select-key-customers-accounts", { do: "Rank the customers by revenue, by what they could become and by what the venture would lose if they left, bring the founder the few that would get the most attention, and record the ones they name as key.", skill: "develop-and-manage-sales-plans", activity: "3.5.2.1", ask: true, writes: ["customers/[id]"], raises: ["set-priorities"] }),
    generate("develop-sales-key-account-plan", { do: "For each key account write what it buys now, what else it could buy, who inside it decides, what it needs next from the venture and the dated steps to get there, and keep the plan on the customer record.", skill: "develop-and-manage-sales-plans", activity: "3.5.2.2", writes: ["customers/[id]"] }),
    generate("manage-sales-key-account-plan", { do: "Each run check every key account's plan against what actually happened, mark the steps done, overdue or dropped, create an opportunity for each step that became a real chance to sell, and route to the owning function anything the account is waiting on.", skill: "develop-and-manage-sales-plans", activity: "3.5.2.3", writes: ["customers/[id]", "sales/opportunities/[id]", "operations/handoff/[id]"], raises: ["defer-or-route"] }),
    person("manage-customer-relationships", { do: "Prepare each customer conversation for the founder, what they bought, what they asked for, what is still open and what has gone quiet, then ask what was said and write it on the customer record; you never contact a customer.", skill: "develop-and-manage-sales-plans", activity: "3.5.2.4", ask: true, writes: ["customers/[id]"], raises: ["public-commitment"] }),
    person("manage-customer-master-data", { do: "Run the customer lint, bring every customer record up to date from the opportunity, support and money records, list the records that look like the same customer twice with the evidence, and ask the founder before merging or deleting anything.", skill: "develop-and-manage-sales-plans", activity: "3.5.2.5", writes: ["customers/[id]"], raises: ["irreversible-data-change"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-sales-plans", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add each account's position and risk to the decision or goal it bears on, and tell the growth lead which customer to speak to first and which account plan is going nowhere.", skill: "develop-and-manage-sales-plans", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "customers-single-and-current", kind: "review", check: "Is each customer one record with no known duplicate left unflagged, and does every key account carry a plan with its steps marked as of this run?", reviewer: "growth-lead" },
  ],
});
