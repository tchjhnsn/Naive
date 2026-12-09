// capabilities/13-1-5-improve-processes as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-1-5-improve-processes.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-1-5-improve-processes",
  function: "capabilities",
  process: "13.1.5",
  title: "Improve processes",
  goal: "One change is in force at the process the measures say is the bottleneck, the method chosen for it is recorded, and the measure that will show whether the change worked is named with the date it will be read.",
  measures: ["flow_and_lead_time", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["capabilities/processes", "capabilities/postmortems", "operations/handoff", "evidence", "foundation/goals"],
  steps: [
    generate("identify-improvement-opportunities", { do: "Rank the active processes by waiting time, rework rate and the postmortem actions open against each, and bring the founder the three with the clearest cost, each with what the venture would get back and what the change would take.", skill: "manage-business-processes", activity: "13.1.5.1", raises: ["set-priorities"] }),
    person("select-improvement-methodology", { do: "Lay out for the founder the ways this improvement could be worked, measuring and removing the slowest step, cutting the rework at one control point, or dropping the process, with what each costs and what it risks, and record the method the founder picks on the process record.", skill: "manage-business-processes", activity: "13.1.5.2", ask: true, writes: ["capabilities/processes/[id]"], raises: ["set-priorities"] }),
    generate("manage-improvement-projects", { do: "Open one handoff for the change with its done criteria, the step it touches and the measure that will judge it, and keep the handoff current as the work moves, changing one thing at a time.", skill: "manage-business-processes", activity: "13.1.5.3", writes: ["operations/handoff/[id]"] }),
    generate("perform-continuous-improvement", { do: "Once the change is in force, rewrite the affected steps of the process record, read the measure again after the number of runs agreed in advance, and write whether the change helped, did nothing or hurt.", skill: "manage-business-processes", activity: "13.1.5.4", writes: ["capabilities/processes/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Record the before and after measures as evidence on the handoff, and raise to the strategy lead whether to keep the change, undo it or take the next bottleneck.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "one-change-one-measure", kind: "review", check: "Is exactly one change in force, at the process the measures named as the bottleneck, with the measure and the date that will show whether it worked?", reviewer: "strategy-lead" },
  ],
});
