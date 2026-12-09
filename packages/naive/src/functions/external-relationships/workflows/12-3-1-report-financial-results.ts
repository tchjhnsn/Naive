// external-relationships/12-3-1-report-financial-results as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 12-3-1-report-financial-results.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "12-3-1-report-financial-results",
  function: "external-relationships",
  process: "12.3.1",
  title: "Report financial results",
  goal: "The period's financial results are drafted as a board update whose every figure names the record it came from and keeps last period's definition, the decisions the board itself must take are the asks, and it is marked sent only after the founder sent it.",
  measures: ["compliance_met", "learning"],
  trigger: { kind: "request" },
  requires: { meetings: ["external-relationships/intake"] },
  reads: ["governance/board", "governance/ownership", "investor-relations/updates", "purpose/money/summary", "finance/budget", "finance/spend", "foundation/goals", "foundation/telos", "decisions/*"],
  steps: [
    generate("read-what-the-board-is-owed", { do: "Read the board record for its seats, its reserved matters and its reporting cadence and read the last board update, and list what this period's report must contain, by when, and which reserved matter each item touches.", skill: "manage-relations-with-board-of-directors" }),
    generate("assemble-the-figures", { do: "Take cash, monthly flows and runway from the money summary, the plan from the budget and the actuals from the spend register, and build the period's figures with the same definition as last period and the record each one came from.", skill: "manage-relations-with-board-of-directors", writes: ["operations/handoff/[id]"] }),
    person("draft-the-board-report", { do: "Draft the update for the board audience: the one headline change, the figures, what went wrong or is at risk in the lowlights before the highlights, and as asks only the decisions the board itself must take, each with its options and your recommendation.", skill: "manage-relations-with-board-of-directors", writes: ["investor-relations/updates/[id]"], raises: ["ownership-or-control"] }),
    person("ask-to-send", { do: "Raise the decision for the founder to approve and send the report, and set its status to sent only after the founder has sent it, with the date.", skill: "manage-relations-with-board-of-directors", writes: ["decisions/*", "investor-relations/updates/[id]"], raises: ["public-commitment"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "manage-relations-with-board-of-directors", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the open decision each figure that moved against plan bears on and add it there as evidence, and propose to the strategy lead what the next report should add or drop.", skill: "manage-relations-with-board-of-directors", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "figures-sourced-and-stable", kind: "review", check: "Does every figure in the board report name the record it came from and keep last period's definition, and is the report still a draft or approved by the founder?", reviewer: "strategy-lead" },
  ],
});
