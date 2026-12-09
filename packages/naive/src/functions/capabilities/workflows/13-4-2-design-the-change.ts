// capabilities/13-4-2-design-the-change as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-4-2-design-the-change.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-4-2-design-the-change",
  function: "capabilities",
  process: "13.4.2",
  title: "Design the change",
  goal: "The change has a plan that can be worked: how it connects to the other work in flight, what is said to whom and when, the roles afterwards, the measures of adoption, and the hours and money it needs, all approved by the founder.",
  measures: ["flow_and_lead_time"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["operations/handoff", "capabilities/processes", "people/team-plan", "finance/budget", "foundation/goals"],
  steps: [
    generate("assess-connection-to-other-initiatives", { do: "Name every other piece of work in flight that touches the same process, tool or person, and say for each whether it must land first, can land together or must wait.", skill: "manage-change", activity: "13.4.2.1", writes: ["operations/handoff/[id]"] }),
    generate("develop-change-management-plans", { do: "Write the change as an ordered set of handoffs with done criteria, the smallest first, each one reversible on its own, and say what is left in place until the handoff after it passes.", skill: "manage-change", activity: "13.4.2.2", writes: ["operations/handoff/[id]"] }),
    consider(generate("develop-training-plan", { do: "Write what each affected person must be able to do afterwards and how they will be walked through it, using the new process record's steps as the material.", skill: "manage-change", activity: "13.4.2.3" }), { why: "A new way of working that nobody has been shown is run as the old way with new names.", when: "Someone other than the person designing the change will run the new steps." }),
    person("develop-communication-plan", { do: "Draft what is said to each affected group, when it is said and by whom, mark every message that goes outside the venture, and leave each of those for the founder to send.", skill: "manage-change", activity: "13.4.2.4", writes: ["operations/handoff/[id]"], raises: ["legal-or-terms"] }),
    consider(person("assign-change-champions", { do: "Bring the founder the name proposed to carry the change with what it would ask of them, and record the assignment once the founder has asked them and they have agreed.", skill: "manage-change", activity: "13.4.2.5", ask: true }), { why: "Asking a person to carry a change is a commitment only the founder makes.", when: "The plan depends on someone other than the founder changing how they work." }),
    consider(person("develop-rewards-plan", { do: "Set out the ways the new way of working could be made worth doing, time given back, a task removed, or payment, with what each costs, and leave the choice and any money to the founder.", skill: "manage-change", activity: "13.4.2.6", ask: true }), { why: "A change that makes someone's day worse is undone quietly, so what they get for it is worth naming.", when: "The change adds work for a person who is paid by the venture." }),
    generate("establish-change-adoption-measures", { do: "Name how it will be known that the new way is actually being used, the share of runs that followed the new steps and the share that fell back, and say where each is read and how often.", skill: "manage-change", activity: "13.4.2.7", writes: ["capabilities/processes/[id]"] }),
    generate("clarify-new-roles", { do: "Write who does what after the change, process record by process record, with one owner each, and name any step that would end up with nobody doing it.", skill: "manage-change", activity: "13.4.2.8", writes: ["capabilities/processes/[id]"] }),
    person("identify-budget-and-roles", { do: "Total the hours and the money the plan needs, by handoff, name the role each hour falls on, and bring the total to the founder as the ask before any of it is spent.", skill: "manage-change", activity: "13.4.2.9", ask: true, writes: ["operations/handoff/[id]"], raises: ["set-priorities"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise the plan to the founder for a yes or no as a whole, with the order of the handoffs and the point at which it could still be stopped.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "reversible-and-owned", kind: "review", check: "Is the change broken into handoffs that can be undone one at a time, and does every step after the change have exactly one owner?", reviewer: "strategy-lead" },
  ],
});
