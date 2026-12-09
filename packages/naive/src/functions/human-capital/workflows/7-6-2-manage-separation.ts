// human-capital/7-6-2-manage-separation as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 7-6-2-manage-separation.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "7-6-2-manage-separation",
  function: "human-capital",
  process: "7.6.2",
  title: "Manage separation",
  goal: "Every ending or pause of someone's work on the venture has a recorded reason and date, access closed and handover done with dates, final pay and notice settled, and the obligations that survive written down.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["human-capital/intake"] },
  reads: ["people", "people/founders", "people/team-plan", "governance/internal-terms", "governance/ownership", "governance/delegation", "legal/obligations", "legal/risks", "finance/budget", "purpose/money/summary", "it/connections", "operations/handoff", "decisions/*"],
  steps: [
    consider(person("manage-retirement", { do: "Record a planned end of working life: the date, what the person's work and records transfer to, what the venture still owes them afterwards, and the question for the founder and counsel about any pension or continuing benefit.", skill: "redeploy-and-retire-employees", activity: "7.6.2.1", raises: ["legal-or-terms"] }), { why: "Retirement arises only where the venture has someone near the end of their working life.", when: "Someone has told the founder they intend to retire." }),
    consider(person("manage-leave-of-absence", { do: "Record each leave taken or asked for: its kind, its dates, whether it is paid, what the law where the person works requires, who covers the work while they are away, and put the agreement itself to the founder.", skill: "redeploy-and-retire-employees", activity: "7.6.2.2", raises: ["legal-or-terms"] }), { why: "Leave is recorded as it is asked for, and an empty register is of no use.", when: "Someone has asked for leave or is on it." }),
    person("manage-offboarding", { do: "Run the leaving list: the accounts and access to close with who closes each from `it/connections` and `governance/delegation`, the work and records to hand over, the final pay and notice owed, the venture's property to return and the agreements that survive, recording each item done with its date; the founder speaks to the person.", skill: "redeploy-and-retire-employees", activity: "7.6.2.3", writes: ["people"], raises: ["legal-or-terms"] }),
    consider(generate("implement-outplacement", { do: "List what the venture can honestly do to help someone leaving find other work, with its cost and its limit, and leave every reference, introduction and public word to the founder.", skill: "redeploy-and-retire-employees", activity: "7.6.2.4", raises: ["spend-money"] }), { why: "Outplacement costs money the venture may not have, and a reference is the founder's word to give.", when: "The venture is ending someone's engagement and the founder asks what it can offer." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "redeploy-and-retire-employees", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Open a decision for the final pay, the notice and any obligation that survives, record each closed access against the separation, and tell the strategy lead what work the departure leaves unowned.", skill: "redeploy-and-retire-employees", writes: ["decisions/*"], raises: ["set-priorities", "spend-money"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "access-closed-and-obligations-named", kind: "review", check: "Does every separation in this run show each access closed with its date, the final pay settled, and the obligations that survive written down?", reviewer: "strategy-lead" },
  ],
});
