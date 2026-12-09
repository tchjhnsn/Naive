// strategy/1-1-2-survey-market-and-determine-customer-needs-and as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 1-1-2-survey-market-and-determine-customer-needs-and.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "1-1-2-survey-market-and-determine-customer-needs-and",
  function: "strategy",
  process: "1.1.2",
  title: "Survey market and determine customer needs and wants",
  goal: "Every need the venture is betting on is written in the problem record with the interviews behind it, each form carries its three evidence counts, and the core problem and the target form are prepared for the founder to choose.",
  measures: ["learning"],
  trigger: { kind: "request" },
  requires: { records: ["foundation/pre-registration"], meetings: ["strategy/intake"] },
  reads: ["foundation/pre-registration", "foundation/problem", "foundation/icp", "validation/interviews", "validation/plan", "purpose/validation/problems", "purpose/validation/problems/rank", "decisions/*"],
  steps: [
    person("conduct-research-and-assessments", { do: "Write the question guide and the sampling plan from the registered pre-registration, ask the founder who they can actually reach and when, and after each conversation the founder holds write one interview record with the consent given, what the person said hurts, what they use now and the problem they chose, never speaking to anyone outside the venture yourself.", skill: "define-the-business-concept-and-long-term-vision", activity: "1.1.2.1", ask: true }),
    generate("capture-customer-needs-and-wants", { do: "Code each interview for the problems raised unprompted, the one ranked first and any workaround the person pays for, and write each distinct need into the problem record's forms with its parent form or the problem it is caused by, so the tree holds what people said and not what the venture hopes.", skill: "define-the-business-concept-and-long-term-vision", activity: "1.1.2.2", writes: ["foundation/problem"] }),
    generate("assess-customer-needs-and-wants", { do: "Read `purpose/validation/problems/rank` for the primary, secondary and tertiary forms the coded counts give, write the frequency, cost and workarounds the evidence supports on the problem record, say which forms still rest on no interview, and bring the founder the core problem and the target form to set.", skill: "define-the-business-concept-and-long-term-vision", activity: "1.1.2.3", writes: ["foundation/problem"], raises: ["strategy-or-constitution"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Attach each coded need to the open decision or assumption it settles or weakens, say which registered measure it moves and whether the threshold was met, and recommend to the strategy lead which need to interview for next.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "needs-traced-to-interviews", kind: "review", check: "Does every form in the problem record trace to an interview record or say plainly that it rests on none, and was the core problem left for the founder rather than set by the agent?", reviewer: "strategy-lead" },
  ],
});
