// risk-and-compliance/11-3-5-investigate-damage-cause as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 11-3-5-investigate-damage-cause.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "11-3-5-investigate-damage-cause",
  function: "risk-and-compliance",
  process: "11.3.5",
  title: "Investigate damage cause",
  goal: "The event has a timeline built from records with every gap marked, the conditions that let it happen are named without blaming a person, and the register holds a risk for each condition that still holds.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["risk-and-compliance/intake"] },
  reads: ["system/provenance", "capabilities/postmortems", "legal/risks", "legal/obligations", "it/connections", "support/cases", "evidence"],
  steps: [
    generate("build-the-timeline", { do: "Build the timeline from the provenance log, the records and the founder's account, saying for each entry what it rests on, and mark every gap as a gap instead of filling it with a guess.", skill: "manage-remediation-efforts", writes: ["operations/handoff/[id]"] }),
    generate("find-the-conditions", { do: "Work back from the harm to the conditions that let it happen, a missing control, one person holding the only key, an alert nobody read, naming conditions rather than people, and say which of them still hold today.", skill: "manage-remediation-efforts" }),
    generate("update-the-register", { do: "Rewrite the risk record the event proves with what the investigation found, including the range the event itself now gives, and write a risk for each condition that still holds and the register did not have.", skill: "manage-remediation-efforts", writes: ["legal/risks/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add the cause and the conditions to the decision the event opened, and raise to the finance lead which condition to remove first.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "cause-traced-to-conditions", kind: "review", check: "Does each timeline entry cite a record or an account, are the conditions named without naming a person at fault, and does the register now hold a risk for each condition that still holds?", reviewer: "finance-lead" },
  ],
});
