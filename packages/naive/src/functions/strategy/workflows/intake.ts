// strategy/intake as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// intake.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "intake",
  function: "strategy",
  title: "Learn the venture's strategy",
  goal: "The venture's telos, problem, primary customer, this quarter's goal and its exit criterion each exist as a record the founder has seen, and the first assumption to test is named.",
  measures: ["learning"],
  trigger: { kind: "intake" },
  reads: ["venture", "foundation/pre-registration", "foundation/telos", "foundation/problem", "foundation/icp", "foundation/goals", "foundation/constraints", "foundation/exit-criteria", "purpose/competitor"],
  steps: [
    generate("read-what-exists", { do: "Read the pre-registrations, telos, problem, customer profiles, goals, constraints and exit criteria, and list what is missing, most needed first." }),
    person("pre-register-the-first-test", { do: "Before the mission and the vision, ask what would have to be true for the venture to be worth building, and draft a pre-registration: the thesis and what would falsify it, the assumptions under it, the method, the measures with the founder's own thresholds and the dates they are judged by, what does not count as evidence, and the action on a pass and on a fail. Never offer a threshold as the answer: ask for it, or raise it as a decision. A person registers it (naive prereg register <id> --by <person>), and from then on nothing registered changes.", skill: "pre-registration", ask: true, writes: ["foundation/pre-registration/[id]"], raises: ["strategy-or-constitution"] }),
    person("ask-telos", { do: "Once a pre-registration record is live (registering it is the founder's next step, and this lock does not wait for it), ask what the venture is for when it has done its job and how anyone would know, and draft the venture goal telos (the end and its measures) for the founder to confirm. The mission and the vision read differently once there is something they have to survive.", requires: { records: ["foundation/pre-registration"] }, skill: "telos", ask: true, writes: ["foundation/goals/[id]"], raises: ["strategy-or-constitution"] }),
    person("ask-problem-and-customer", { do: "Ask which problem the venture solves and for whom, and draft the problem and one primary customer profile.", requires: { records: ["foundation/pre-registration"] }, ask: true, writes: ["foundation/problem", "foundation/icp/[id]"], raises: ["strategy-or-constitution"] }),
    consider(person("ask-limits", { do: "Ask for the hard limits on money, time and values, and record them as constraints.", requires: { records: ["foundation/pre-registration"] }, ask: true, writes: ["foundation/constraints"] }), { why: "Hard limits on money, time and values keep later plans honest.", when: "The business is in Validation or later, or the founder names a limit on money, time or values." }),
    person("ask-goals-and-kill-criteria", { do: "Ask for this quarter's goal and the state and date that would end the current bet, and draft a goal and an exit criterion.", requires: { records: ["foundation/pre-registration"] }, ask: true, writes: ["foundation/goals/[id]", "foundation/exit-criteria/[id]"], raises: ["strategy-or-constitution"] }),
    generate("summarize", { do: "Summarize the foundation in a decision for the founder: what is confirmed, what is drafted, and the first assumption to test, each citing its record.", writes: ["decisions/*"], raises: ["set-priorities"] }),
    judge("summarize-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "foundation-cites", kind: "review", check: "Does each drafted foundation record name its source, and is the first assumption to test the one the founder is least sure of?", reviewer: "strategy-lead" },
  ],
});
