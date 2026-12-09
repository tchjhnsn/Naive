// strategy/1-3-4-establish-high-level-measures as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 1-3-4-establish-high-level-measures.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "1-3-4-establish-high-level-measures",
  function: "strategy",
  process: "1.3.4",
  title: "Establish high-level measures",
  goal: "The few measures the venture is actually steered by are named in the telos with the record each is read from, each has a baseline with its date, and the current reading against every baseline is written down.",
  measures: ["impact", "learning"],
  trigger: { kind: "request" },
  requires: { records: ["foundation/pre-registration"], meetings: ["strategy/intake"] },
  reads: ["foundation/telos", "foundation/goals", "foundation/exit-criteria", "purpose/money/summary", "purpose/validation/score", "validation/product-market-fit", "validation/pricing", "product/bugs", "system/vitals", "decisions/*"],
  steps: [
    generate("identify-business-value-drivers", { do: "Name the few quantities that actually move whether this venture reaches its end state, keep them to the ones a record can be read for, draft them into the telos measures with the route each is read from, and leave the set itself for the founder to accept.", skill: "develop-and-measure-strategic-initiatives", activity: "1.3.4.1", raises: ["strategy-or-constitution"] }),
    generate("establish-baselines-for-business-value-drivers", { do: "For each driver read its source route and write the value it stands at now, the date it was true and how it was counted, onto the goal that binds it, and where no record holds it say so and name what would have to be recorded first.", skill: "develop-and-measure-strategic-initiatives", activity: "1.3.4.2", writes: ["foundation/goals/[id]"] }),
    generate("monitor-performance-against-baselines", { do: "Read each driver again, write the new value and the date beside the baseline, say which way it moved and whether the move is larger than the noise in how it is counted, and never explain a move you cannot cite a cause for.", skill: "develop-and-measure-strategic-initiatives", activity: "1.3.4.3", writes: ["foundation/goals/[id]"] }),
    judge("monitor-performance-against-baselines-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach every reading to the goal, bet or decision it bears on, raise to the founder any driver that cannot be read from a record and any measure that no longer tells the venture anything, and recommend to the strategy lead which reading to put a source behind first.", writes: ["decisions/*"], raises: ["strategy-or-constitution", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-measure-has-a-source", kind: "review", check: "Does every measure name the route it is read from and a baseline with its date, or stand named as a measure no record can supply yet?", reviewer: "strategy-lead" },
  ],
});
