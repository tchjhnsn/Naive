// capabilities/intake as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// intake.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "intake",
  function: "capabilities",
  title: "Learn how the venture works",
  goal: "Every kind of work the venture has done three or more times has a process record with exactly one owner, and the bottleneck to work first is named.",
  measures: ["flow_and_lead_time"],
  trigger: { kind: "intake" },
  reads: ["venture", "operations/handoff", "evidence", "capabilities/processes", "people/team-plan"],
  steps: [
    generate("read-what-exists", { do: "Read the handoffs, evidence and process records, and list each kind of work done three or more times with no process record, most runs first." }),
    person("ask-owners", { do: "Ask the founder which of that recurring work matters most and who owns each, one owner per process.", ask: true }),
    consider(generate("write-processes", { do: "Draft a process record for each, with its trigger, inputs, outputs, steps, control points and measures from the handoffs.", skill: "working-procedure", writes: ["capabilities/processes/[id]"] }), { why: "A process written down can be measured and improved once work repeats.", when: "The business is in Scale or later, or the same work has repeated often enough that the founder wants it written down." }),
    consider(person("ask-postmortem-triggers", { do: "Ask whether anything has failed in a way the founder wants never to repeat, and draft a postmortem for each.", skill: "postmortem", ask: true, writes: ["capabilities/postmortems/[id]"] }), { why: "A blameless review keeps a failure from repeating.", when: "The business is in Scale or later, or something failed in a way the founder wants never to repeat." }),
    generate("summarize", { do: "Summarize the process catalog for the strategy lead: each process, its owner and health, and the bottleneck to work first.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "one-owner-each", kind: "review", check: "Does every process record name exactly one owner and cite the handoffs its measures came from?", reviewer: "strategy-lead" },
  ],
});
