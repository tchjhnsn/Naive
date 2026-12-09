// capabilities/13-3-3-manage-non-conformance as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-3-3-manage-non-conformance.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-3-3-manage-non-conformance",
  function: "capabilities",
  process: "13.3.3",
  title: "Manage non-conformance",
  goal: "The failure has a postmortem record: its impact, what was done at once to contain it, its contributing causes as conditions of the process, corrective and preventive actions each with an owner, and a closed status once those actions are done or dropped.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["capabilities/postmortems", "capabilities/processes", "operations/handoff", "support/cases", "product/bugs", "evidence"],
  steps: [
    generate("assess-potential-impact", { do: "Write who and what the failure reached, how many customers or records it touched, whether money, data or a promise was lost, and whether it is still happening, and open the postmortem record with that impact and a timeline.", skill: "manage-enterprise-quality", activity: "13.3.3.1", writes: ["capabilities/postmortems/[id]"] }),
    person("determine-immediate-actions", { do: "Name what stops the bleeding now, pausing the process, reverting the change or telling the affected customer, record each as a mitigation action with an owner, and leave anything that reaches a customer or a regulator to the founder to say.", skill: "manage-enterprise-quality", activity: "13.3.3.2", writes: ["capabilities/postmortems/[id]"], raises: ["legal-or-terms"] }),
    generate("identify-root-causes", { do: "Work back from the timeline to the conditions of the process or system that let the failure happen, name each as a condition the venture controls and never as a person, and stop at the condition whose removal would have prevented it.", skill: "postmortem", activity: "13.3.3.3", writes: ["capabilities/postmortems/[id]"] }),
    person("take-corrective-or-preventative-action", { do: "Write one corrective action per contributing cause and one preventive action that keeps the class of failure from returning, each with an owner and a due date, open a handoff for each, and add the matching control point to the process record.", skill: "manage-enterprise-quality", activity: "13.3.3.4", writes: ["capabilities/postmortems/[id]", "capabilities/processes/[id]", "operations/handoff/[id]"], raises: ["contradicts-ledger"] }),
    generate("close-non-conformance", { do: "Close the postmortem only when every action is done or dropped with a reason, after a person has reviewed it, and record the lessons another process can reuse.", skill: "manage-enterprise-quality", activity: "13.3.3.5", writes: ["capabilities/postmortems/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Record the postmortem as evidence on the handoff that failed, and raise to the strategy lead which preventive action to do first when several are open.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "blameless-and-owned", kind: "review", check: "Is every contributing cause a condition of the process or system rather than a person, and does every action name one owner and a due date?", reviewer: "strategy-lead" },
  ],
});
