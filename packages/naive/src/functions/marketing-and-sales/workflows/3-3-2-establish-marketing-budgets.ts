// marketing-and-sales/3-3-2-establish-marketing-budgets as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 3-3-2-establish-marketing-budgets.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "3-3-2-establish-marketing-budgets",
  function: "marketing-and-sales",
  process: "3.3.2",
  title: "Establish marketing budgets",
  goal: "The marketing budget for the period is one recommendation the founder can approve or cut: what each channel costs, what it is expected to return with the arithmetic shown, and what the venture will not spend on.",
  measures: ["revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["marketing-and-sales/intake"] },
  reads: ["venture", "foundation/goals", "foundation/telos", "finance/budget", "finance/spend", "money", "sales/opportunities", "customers", "markets", "marketing/sitemap", "decisions/*"],
  steps: [
    generate("confirm-marketing-alignment-to-business-strategy", { do: "Name for every proposed line of marketing spend the live goal it serves and the measure it moves, and list any line that serves no goal so it can be dropped before it is costed.", skill: "develop-and-manage-marketing-plans", activity: "3.3.2.1" }),
    generate("determine-costs-of-marketing", { do: "Read the spend records and list what marketing costs the venture per month today, tool by tool and channel by channel, counting the hours a person spends as hours and not as money unless the venture pays for them.", skill: "develop-and-manage-marketing-plans", activity: "3.3.2.2" }),
    generate("create-marketing-budget", { do: "Draft the budget line by line with the channel, the amount, the month and the goal each line serves, keep the total inside what the finance records say is available, and open a handoff to finance to put it in the books.", skill: "develop-and-manage-marketing-plans", activity: "3.3.2.3", writes: ["operations/handoff/[id]"], raises: ["spend-money"] }),
    generate("determine-projected-roi-for-marketing-investment", { do: "For each line write the return it is expected to produce with the arithmetic and the inputs it uses, name the assumption it rests on and mark it unvalidated where no record supports it, and rank the lines by return per dollar.", skill: "develop-and-manage-marketing-plans", activity: "3.3.2.4" }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-marketing-plans", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Put the budget to the founder as one spend decision with the ranked lines, what each is expected to return and what is dropped if it is cut, and add the costs and returns to the goal they bear on.", skill: "develop-and-manage-marketing-plans", writes: ["decisions/*"], raises: ["spend-money"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-line-has-a-goal-and-a-return", kind: "review", check: "Does every budget line name the live goal it serves and the return expected with its arithmetic, and is the total inside what the finance records show is available?", reviewer: "growth-lead" },
  ],
});
