// it/8-2-2-manage-it-portfolio-strategy as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 8-2-2-manage-it-portfolio-strategy.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "8-2-2-manage-it-portfolio-strategy",
  function: "it",
  process: "8.2.2",
  title: "Manage IT portfolio strategy",
  goal: "Every IT project and paid system the venture is carrying is scored against the same written value criteria, the founder has set the order, and what the venture will not do this quarter is written down too.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["it/intake"] },
  reads: ["venture", "foundation/goals", "foundation/telos", "it/connections", "finance/spend", "finance/budget", "operations/handoff", "decisions/*"],
  steps: [
    generate("establish-and-validate-it-value-criteria", { do: "Write the criteria by which an IT project earns its place (hours saved a month, money saved a month, a risk removed, a record the venture comes to own, a compliance obligation met) and check each one against a live goal's measure, dropping any criterion no goal measures.", skill: "develop-and-manage-it-business-strategy", activity: "8.2.2.1" }),
    judge("determine-it-portfolio-investment-balance", { do: "Split what the venture spends and plans to spend on IT into keeping the lights on, removing risk and building something new, name the share each takes today, and say which share is out of line with the venture's phase.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Split what the venture spends and plans to spend on IT into keeping the lights on, removing risk and building something new, name the share each takes today, and say which share is out of line with the venture's phase." }], detector: "step-criteria" }, skill: "develop-and-manage-it-business-strategy", activity: "8.2.2.2" }),
    judge("evaluate-proposed-it-investment-projects", { do: "Score each proposed project on the criteria, with the number for each criterion and the record it came from, and mark any score that is a guess as a guess.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Score each proposed project on the criteria, with the number for each criterion and the record it came from, and mark any score that is a guess as a guess." }], detector: "step-criteria" }, skill: "develop-and-manage-it-business-strategy", activity: "8.2.2.3" }),
    person("prioritize-it-projects", { do: "Put the scored list to the founder as one decision, with your recommended order, what each project would displace and what the venture would not do, and let the founder set the order.", skill: "develop-and-manage-it-business-strategy", activity: "8.2.2.4", ask: true, writes: ["decisions/*"], raises: ["set-priorities"] }),
    generate("align-it-resources-to-strategic-priorities", { do: "For the order the founder set, say which agent role or person does each project, what access each needs that it does not have, and which of them collide because one person or one credential is in both.", skill: "develop-and-manage-it-business-strategy", activity: "8.2.2.5" }),
    generate("align-it-portfolio-to-business-objectives", { do: "Write each project next to the goal and measure it serves, and name every project that serves no live goal so the founder can drop it.", skill: "develop-and-manage-it-business-strategy", activity: "8.2.2.6" }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-it-business-strategy", writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Record the order and the scores as evidence on the decisions they settle, and raise for the founder each project that needs money, wider access or new terms, and each paid system the portfolio no longer justifies.", skill: "develop-and-manage-it-business-strategy", writes: ["decisions/*"], raises: ["spend-money", "cancel-or-downgrade", "security-loosening", "legal-or-terms"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "order-is-the-founders", kind: "review", check: "Is every project scored on the same written criteria with its numbers traced to a record, and did the founder set the order in a decision that also says what the venture will not do?", reviewer: "product-lead" },
  ],
});
