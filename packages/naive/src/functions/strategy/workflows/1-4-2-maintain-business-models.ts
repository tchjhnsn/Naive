// strategy/1-4-2-maintain-business-models as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 1-4-2-maintain-business-models.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "1-4-2-maintain-business-models",
  function: "strategy",
  process: "1.4.2",
  title: "Maintain business models",
  goal: "The model says when it is reviewed and what would change it, the feedback that bears on it is gathered and ranked for the founder, and the boxes the founder decided to change are written with their evidence.",
  measures: ["learning"],
  trigger: { kind: "request" },
  requires: { records: ["foundation/problem"], meetings: ["strategy/intake"] },
  reads: ["identity/lean-canvas", "validation/plan", "validation/solution", "validation/pricing", "validation/go-to-market", "validation/product-market-fit", "validation/feedback", "validation/interviews", "product/bugs", "purpose/competitor-signals", "purpose/money/summary", "system/freshness", "decisions/*"],
  steps: [
    generate("establish-maintenance-parameters", { do: "Write into the validation plan, for each box of the model, the assumption it rests on, the test that would settle it, the result that counts as passing and the date it is judged by, so the model is reviewed on evidence rather than on mood.", skill: "develop-and-maintain-business-models", activity: "1.4.2.1" }),
    generate("accept-feedback-parameters", { do: "Name where feedback about the model comes from, the beta feedback records, the interviews, the open bugs, the competitor signals and the money summary, and write what in each one counts as evidence about a box and what is noise.", skill: "develop-and-maintain-business-models", activity: "1.4.2.2" }),
    person("prioritize-and-manage-incoming-feedback", { do: "Rank the feedback that bears on the model by which box it touches, how many sources say it and what it would cost to act on, bring the founder the ranking with your recommendation, and ask which items the venture acts on now.", skill: "develop-and-maintain-business-models", activity: "1.4.2.3", ask: true, raises: ["set-priorities"] }),
    generate("update-existing-models", { do: "Write the boxes the founder decided to change, the solution, what makes it different, the pricing model or the channels, each citing the feedback behind it, and leave a price point and any public claim for the founder to set.", skill: "develop-and-maintain-business-models", activity: "1.4.2.4" }),
    judge("update-existing-models-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach each acted-on item to the decision it settles, raise to the founder any feedback that would change whom the venture serves or how it is paid, and recommend to the strategy lead when the model is reviewed again.", writes: ["decisions/*"], raises: ["strategy-or-constitution", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "changes-trace-to-feedback", kind: "review", check: "Does every box changed in this run cite the feedback record behind it, and does every box of the model have an assumption in the validation plan with a test and a date?", reviewer: "strategy-lead" },
  ],
});
