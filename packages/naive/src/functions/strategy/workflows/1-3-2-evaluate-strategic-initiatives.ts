// strategy/1-3-2-evaluate-strategic-initiatives as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 1-3-2-evaluate-strategic-initiatives.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "1-3-2-evaluate-strategic-initiatives",
  function: "strategy",
  process: "1.3.2",
  title: "Evaluate strategic initiatives",
  goal: "Each proposed initiative carries what it is worth to the venture and what it is worth to the customer, both from cited records, with the assumptions each estimate rests on written beside it.",
  measures: ["learning", "impact"],
  trigger: { kind: "request" },
  requires: { records: ["foundation/pre-registration"], meetings: ["strategy/intake"] },
  reads: ["foundation/goals", "foundation/problem", "foundation/icp", "purpose/money/summary", "purpose/validation/problems/rank", "purpose/validation/score", "validation/interviews", "validation/pricing", "validation/product-market-fit", "finance/budget", "decisions/*"],
  steps: [
    generate("determine-business-value-for-each-priority", { do: "For each priority write what the venture gains if it is reached, in the measure's own unit and in money where the records allow it, name every assumption the figure rests on and what would show it wrong, and write it into the goal's value and why rather than keeping it in prose.", skill: "develop-and-measure-strategic-initiatives", activity: "1.3.2.1", writes: ["foundation/goals/[id]"] }),
    generate("determine-customer-value-for-each-priority", { do: "For each priority write what the customer gains, taken from the interview records and the ranked problem forms, quoting the words customers used, and mark as a guess any priority no customer has spoken about.", skill: "develop-and-measure-strategic-initiatives", activity: "1.3.2.2", writes: ["foundation/goals/[id]"] }),
    judge("determine-customer-value-for-each-priority-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach both valuations to the decision that will select the initiatives, say plainly which figures are estimates and which are observed, and recommend to the strategy lead which valuation to firm up before the choice is made.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "values-cited-or-marked-estimates", kind: "review", check: "Does every business and customer value carry the record it came from or stand marked as an estimate with the assumption it rests on?", reviewer: "strategy-lead" },
  ],
});
