// it/8-4-3-define-and-execute-business-information-lifecycle as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 8-4-3-define-and-execute-business-information-lifecycle.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "8-4-3-define-and-execute-business-information-lifecycle",
  function: "it",
  process: "8.4.3",
  title: "Define and execute business information lifecycle planning and control",
  goal: "Each kind of record the venture keeps has a written rule for how long it is kept, who may reach it and how it is backed up, and that rule is in force in every system that holds a copy, with a restore tested.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["it/intake"] },
  reads: ["venture", "it/connections", "knowledge/knowledge-sources", "legal/obligations", "governance/delegation", "decisions/*"],
  steps: [
    person("information-policies", { do: "Draft one page per kind of record saying how it is named, where the authoritative copy lives, how long it is kept, who may reach it and how it is destroyed, and bring any rule that touches a person's data, a customer's contract or a retention period to the founder, since that rule is a legal commitment and not an agent's call.", skill: "manage-information", activity: "8.4.3.1", raises: ["legal-or-terms"] }),
    generate("data-administration", { do: "Put the rule in force in each system that holds a copy, by setting the retention and sharing settings the connection allows, recording on the connection the backup schedule and the date a restore was last tested, and running a restore of the venture's records into a scratch copy so the backup is proved rather than assumed.", skill: "manage-information", activity: "8.4.3.2", writes: ["it/connections/[id]"], raises: ["security-tightening"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    person("feed-decisions-write", { do: "Prepare as a decision for the founder every deletion, purge or system retirement the rule now calls for, naming what would be lost and whether a copy is kept, and raise the order of the remaining lifecycle work to the product lead.", writes: ["decisions/*"], raises: ["irreversible-data-change", "set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "restore-proved", kind: "review", check: "Does every kind of record name its retention and its backup, has a restore been tested and dated on the connection, and is every deletion the rule calls for open as a decision for the founder rather than done?", reviewer: "product-lead" },
  ],
});
