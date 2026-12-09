// strategy/1-1-4-establish-strategic-vision as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 1-1-4-establish-strategic-vision.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "1-1-4-establish-strategic-vision",
  function: "strategy",
  process: "1.1.4",
  title: "Establish strategic vision",
  goal: "The end state the venture exists to reach and the horizon it is reached by stand in the telos in the founder's own words, everyone who must stand behind them has heard them, and every objection raised is open as a decision.",
  measures: ["learning", "impact"],
  trigger: { kind: "request" },
  requires: { records: ["foundation/pre-registration"], meetings: ["strategy/intake"] },
  reads: ["venture", "foundation/pre-registration", "foundation/telos", "foundation/problem", "foundation/icp", "foundation/goals", "foundation/constraints", "purpose/foundation", "people/founders", "decisions/*"],
  steps: [
    person("define-the-strategic-vision", { do: "Bring the founder two or three candidate end states, each written as what is true in the world when the venture has done its job, with the problem record, the customer profile and the registered pre-registration each one rests on, ask which they mean and by when, and write their answer into the telos end_state and horizon as a draft for them to accept.", skill: "define-the-business-concept-and-long-term-vision", activity: "1.1.4.1", ask: true, raises: ["strategy-or-constitution"] }),
    generate("align-stakeholders-around-strategic-vision", { do: "List everyone who must stand behind the end state, a cofounder, an early customer, an investor or a lender, write for each what they would ask and what the records answer, and after the founder has spoken to them record each answer and open every objection as a decision rather than arguing it away.", skill: "define-the-business-concept-and-long-term-vision", activity: "1.1.4.2", writes: ["decisions/*"], raises: ["strategy-or-constitution"] }),
    generate("communicate-strategic-vision-to-stakeholders", { do: "Draft the one or two sentences of the end state that may be said outside the venture, cite the record each clause comes from, and hand them to the marketing and sales function to publish, because saying it in public is a commitment and neither you nor this function publishes.", skill: "define-the-business-concept-and-long-term-vision", activity: "1.1.4.3", writes: ["operations/handoff/[id]"] }),
    judge("communicate-strategic-vision-to-stakeholders-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Attach the chosen end state and every objection to the decision that settles it, name which existing goals or bets it contradicts, and recommend to the strategy lead what must be rewritten next because the end state changed.", writes: ["decisions/*"], raises: ["contradicts-ledger", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "vision-is-the-founders-words", kind: "review", check: "Is the end state in the telos the founder's own answer, accepted by them, with every objection raised open as a decision rather than written out?", reviewer: "strategy-lead" },
  ],
});
