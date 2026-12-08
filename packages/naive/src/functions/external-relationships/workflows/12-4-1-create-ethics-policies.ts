// external-relationships/12-4-1-create-ethics-policies as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 12-4-1-create-ethics-policies.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "12-4-1-create-ethics-policies",
  function: "external-relationships",
  process: "12.4.1",
  title: "Create ethics policies",
  goal: "The few rules the venture will not break are written as a decision the founder took, each with a real case it would have decided differently, and the way a concern is raised names who hears it and what happens next.",
  measures: ["compliance_met", "learning"],
  trigger: { kind: "request" },
  requires: { meetings: ["external-relationships/intake"] },
  reads: ["venture", "foundation/alignment", "foundation/constraints", "governance/pillar", "governance/decision-rights", "governance/publication-policy", "decisions/*"],
  steps: [
    generate("read-what-the-venture-already-commits-to", { do: "Read the alignment record, the governance pillars, the decision rights and the constraints and list the commitments the venture has already made, so a new policy restates nothing and contradicts nothing.", skill: "manage-legal-and-ethical-issues" }),
    generate("draft-the-rules-that-would-change-a-decision", { do: "Draft the few rules that would actually change a decision, what the venture will not sell, whose data it will not collect, what it will not claim, each with a real case it would have decided differently, and leave adopting them to the founder.", skill: "manage-legal-and-ethical-issues", writes: ["decisions/*"], raises: ["strategy-or-constitution"] }),
    person("name-how-a-concern-is-raised", { do: "Ask the founder who hears a concern about conduct, how someone raises it and what happens next, and write the answer plainly, including that in a one-person venture the answer is the founder alone.", skill: "manage-legal-and-ethical-issues", ask: true, writes: ["operations/handoff/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "manage-legal-and-ethical-issues", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the open decision each rule bears on and add it there as evidence, and propose to the strategy lead which rule to adopt first, the one a waiting decision needs.", skill: "manage-legal-and-ethical-issues", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "rules-bite", kind: "review", check: "Does every rule name a real case it would have decided differently, and does the record say who hears a concern and what happens next?", reviewer: "strategy-lead" },
  ],
});
