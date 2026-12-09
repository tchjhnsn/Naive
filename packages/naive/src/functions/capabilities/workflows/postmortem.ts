// capabilities/postmortem as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// postmortem.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "postmortem",
  function: "capabilities",
  title: "Write a postmortem when work fails",
  goal: "The failure has a blameless postmortem that names no person as a cause, every action has one owner and a due date, and the process record it touches carries the lesson.",
  measures: ["flow_and_lead_time", "cost_or_time_saved"],
  trigger: { kind: "event", route: "operations/handoff/[id]" },
  reads: ["operations/handoff", "evidence", "product/bugs", "decisions/*", "capabilities/processes"],
  steps: [
    judge("check-trigger", { do: "Check whether the change meets a postmortem trigger: a handoff failed twice, a customer-visible failure, data loss, a reversed one-way door, a security event or a request.", judge: { questions: "packages/naive/src/engine/postmortem-trigger.questions.json", detector: "postmortem-trigger" } }),
    generate("draft", { do: "Draft a blameless postmortem with timeline, contributing causes, actions and lessons, citing every source.", skill: "postmortem", writes: ["capabilities/postmortems/[id]"] }),
    judge("draft-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("act", { do: "Update the affected process record and open a handoff for each action that needs work.", writes: ["capabilities/processes/[id]", "operations/handoff/[id]"], raises: ["implementation-detail"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "blameless-and-owned", kind: "review", check: "Does the postmortem name no person as a cause, and does every action have one owner and a due date?", reviewer: "strategy-lead" },
  ],
});
