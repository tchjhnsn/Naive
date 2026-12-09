// capabilities/13-8-11-identify-remedial-actions as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-8-11-identify-remedial-actions.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-8-11-identify-remedial-actions",
  function: "capabilities",
  process: "13.8.11",
  title: "Identify remedial actions",
  goal: "What the analysis found has become work or has been dropped on purpose: each action named with an owner and a measure, each dropped finding recorded as dropped, and nothing left as an interesting number nobody acts on.",
  measures: ["cost_or_time_saved", "flow_and_lead_time"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["operations/handoff", "evidence", "capabilities/processes", "capabilities/postmortems", "decisions/*"],
  steps: [
    generate("turn-findings-into-actions", { do: "For each finding, write the one action it calls for with the process it changes, an owner and the measure that will show it worked, and open a handoff for each.", skill: "develop-manage-and-deliver-analytics", writes: ["operations/handoff/[id]"] }),
    generate("drop-the-rest-on-purpose", { do: "For each finding nobody will act on, record that it was dropped and why, so it is not rediscovered and analyzed again next quarter.", skill: "develop-manage-and-deliver-analytics", writes: ["operations/handoff/[id]"] }),
    generate("set-the-date-to-look-again", { do: "Write when each action's measure will be read and by whom, and put that date on the process record the action changes.", skill: "develop-manage-and-deliver-analytics", writes: ["capabilities/processes/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Raise to the strategy lead which action to take first, and to the founder anything that would undo a decision in force.", writes: ["decisions/*"], raises: ["set-priorities", "contradicts-ledger"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-finding-settled", kind: "review", check: "Does every finding either have an action with an owner and a measure, or a written record that it was dropped and why?", reviewer: "strategy-lead" },
  ],
});
