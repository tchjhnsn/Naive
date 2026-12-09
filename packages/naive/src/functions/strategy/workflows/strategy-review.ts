// strategy/strategy-review as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// strategy-review.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "strategy-review",
  function: "strategy",
  title: "Review the strategy against the evidence",
  goal: "Every strategic choice the evidence put in question is either confirmed by the founder or open as a decision with options and evidence, and the next assumption to test is named.",
  measures: ["learning", "impact"],
  trigger: { kind: "schedule", cadence: "monthly" },
  requires: { records: ["foundation/pre-registration", "foundation/problem", "foundation/icp", "foundation/goals"], meetings: ["strategy/intake"] },
  reads: ["foundation/telos", "foundation/goals", "foundation/exit-criteria", "validation/*", "purpose/competitor-signals", "purpose/money/summary", "decisions/*"],
  steps: [
    generate("read-evidence", { do: "Read every validation record, competitor signal, decision and money figure since the last review, citing each by route." }),
    judge("read-evidence-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("test-kernel", { do: "Write the diagnosis, guiding policy and coherent actions the records support, and say plainly where they hold only goals.", skill: "strategy-review" }),
    person("check-kill-criteria", { do: "Check each live bet's kill criteria and raise a decision for the founder when one is met or has no date.", skill: "strategy-review", raises: ["continue-or-stop"] }),
    person("check-direction", { do: "Compare intended with realized strategy and the default-alive test, and raise a change of customer, product or model when the evidence contradicts the current one.", skill: "strategy-review", raises: ["change-direction", "strategy-or-constitution"] }),
    generate("next-assumption", { do: "Propose the next assumption to test and update the goal drafts, raising the order to the strategy lead.", writes: ["foundation/goals/[id]", "decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-choice-decided-or-open", kind: "review", check: "Is every strategic choice the evidence put in question either confirmed by the founder or open as a decision with options and evidence?", reviewer: "strategy-lead" },
  ],
});
