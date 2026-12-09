// external-relationships/12-2-3-manage-relations-with-trade-or-industry-groups as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 12-2-3-manage-relations-with-trade-or-industry-groups.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "12-2-3-manage-relations-with-trade-or-industry-groups",
  function: "external-relationships",
  process: "12.2.3",
  title: "Manage relations with trade or industry groups",
  goal: "Every trade or industry group the venture belongs to or is weighing is on record with what it costs in money and hours, what it has actually produced, and the founder's decision to renew, change or leave.",
  measures: ["learning", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["external-relationships/intake"] },
  reads: ["venture", "industries", "markets", "finance/spend", "deals", "sales/opportunities", "customers", "foundation/goals", "decisions/*"],
  steps: [
    generate("evaluate-the-requirements-for-strategic-relationships", { do: "For each trade or industry group in the venture's market, write what joining requires, the fee, the hours, any standard the venture would have to meet, against what it gives, a buyer list, a conference, a certification mark, a voice on a rule, and say which of the venture's goals it would move.", skill: "manage-government-and-industry-relationships", activity: "12.2.3.1", writes: ["operations/handoff/[id]"] }),
    consider(generate("monitor-the-success-of-the-partnerships", { do: "For each group the venture already belongs to, count what it produced since joining, introductions, deals in the pipeline, a standard met, against what the spend register says it cost, and say plainly when it produced nothing.", skill: "manage-government-and-industry-relationships", activity: "12.2.3.2", writes: ["operations/handoff/[id]"] }), { why: "A membership nobody uses keeps renewing because nobody counts what it returned.", when: "The venture belongs to at least one trade or industry group." }),
    consider(generate("extend-or-change-the-relationships", { do: "For each membership whose renewal falls in the next ninety days, propose renew, change the tier or leave, with the fee and what it produced beside each option, and leave the choice to the founder.", skill: "manage-government-and-industry-relationships", activity: "12.2.3.3", writes: ["decisions/*"], raises: ["spend-money"] }), { why: "A renewal date is the only cheap moment to leave a group.", when: "A membership renews within ninety days." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "manage-government-and-industry-relationships", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the open decision each membership bears on and add what it produced there as evidence, and propose to the strategy lead which group is worth the founder's hours this quarter.", skill: "manage-government-and-industry-relationships", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "memberships-earn-their-keep", kind: "review", check: "Does every group the venture belongs to name what it cost and what it produced since joining, and does every renewal inside ninety days carry an option set the founder can decide?", reviewer: "strategy-lead" },
  ],
});
