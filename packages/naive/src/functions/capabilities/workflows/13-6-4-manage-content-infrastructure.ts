// capabilities/13-6-4-manage-content-infrastructure as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-6-4-manage-content-infrastructure.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-6-4-manage-content-infrastructure",
  function: "capabilities",
  process: "13.6.4",
  title: "Manage content infrastructure",
  goal: "The places the venture keeps content are set up as the storage rules say, the day-to-day keeping of them is someone's named work, and each audit's findings are tracked until they are resolved.",
  measures: ["cost_or_time_saved", "flow_and_lead_time"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["capabilities/processes", "marketing/content", "knowledge/knowledge-sources", "it/connections", "operations/handoff", "legal/obligations"],
  steps: [
    judge("set-up-systems-of-record", { do: "Check that each kind of content actually sits where the storage rule says, list every piece that does not, and open a handoff to move it, leaving any tool or account change to the IT function.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Check that each kind of content actually sits where the storage rule says, list every piece that does not, and open a handoff to move it, leaving any tool or account change to the IT function." }], detector: "step-criteria" }, skill: "manage-content", activity: "13.6.4.1", writes: ["operations/handoff/[id]"] }),
    generate("execute-content-administration", { do: "Write the recurring keeping work as a process record with one owner, filing new pieces, fixing broken links and retiring pieces past their date, with how often it runs.", skill: "manage-content", activity: "13.6.4.2", writes: ["capabilities/processes/[id]"] }),
    person("audit-content-compliance", { do: "Check the live content against the rules that bind it, the approval it needed, the claims it makes with their sources, and the retention period it sits under, and list each breach with the rule it breaks.", skill: "manage-content", activity: "13.6.4.3", writes: ["operations/handoff/[id]"], raises: ["legal-or-terms"] }),
    consider(generate("plan-content-audits", { do: "Write when content is audited and what each audit covers, the public pages every quarter and the private records once a year, and put the schedule on the process record rather than leaving it to memory.", skill: "manage-content", activity: "13.6.4.4", writes: ["capabilities/processes/[id]"] }), { why: "An audit nobody has scheduled happens only after something has already gone out wrong.", when: "The venture has public content or content a contract or regulation binds." }),
    generate("perform-content-audits", { do: "Run the audit the schedule names on the sample it names, record a pass or a fail per piece against each rule, and keep the sample and the date so the next audit can be compared with this one.", skill: "manage-content", activity: "13.6.4.5", writes: ["operations/handoff/[id]"], raises: ["domain-fact"] }),
    generate("track-non-compliance-resolution", { do: "Open one handoff per breach with its owner and due date, report the ones still open past their date, and close a breach only when the piece itself has changed.", skill: "manage-content", activity: "13.6.4.6", writes: ["operations/handoff/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Raise to the founder any breach that touches a public claim or a contract term, and to the strategy lead which breaches to fix first.", writes: ["decisions/*"], raises: ["legal-or-terms", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "breaches-tracked-to-the-piece", kind: "review", check: "Does every breach name the rule it breaks and stay open until the piece of content itself has changed?", reviewer: "strategy-lead" },
  ],
});
