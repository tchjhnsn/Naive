// capabilities/13-6-3-define-content-systems-of-record-and-storage as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-6-3-define-content-systems-of-record-and-storage.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-6-3-define-content-systems-of-record-and-storage",
  function: "capabilities",
  process: "13.6.3",
  title: "Define content systems of record and storage requirements",
  goal: "For each kind of content, one place is named as the one that counts, who may read and change it is written, and how long it is kept and when it is audited is written with the obligation behind it.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["knowledge/knowledge-sources", "marketing/content", "legal/obligations", "it/connections", "capabilities/processes", "governance/publication-policy"],
  steps: [
    person("define-content-access-controls", { do: "For each kind of content, write who may read it, who may change it and who may publish it, by role, and name any kind that is private or carries someone else's personal information so it is never handed to a model or a public page.", skill: "manage-content", activity: "13.6.3.1", writes: ["capabilities/processes/[id]"], raises: ["legal-or-terms"] }),
    person("develop-content-audit-and-retention-requirements", { do: "Write how long each kind is kept and when it is checked, taking any period a contract or a regulation fixes from the obligations record and citing it, and leave every shortening of a period to the founder and counsel.", skill: "manage-content", activity: "13.6.3.2", writes: ["capabilities/processes/[id]"], raises: ["legal-or-terms"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise to the founder each kind of content whose one true place is still ambiguous, and record the storage and retention rules as evidence on the handoff.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "retention-cited", kind: "review", check: "Does every retention period that a contract or regulation fixes cite the obligation it comes from, and does every kind of content name one place that counts?", reviewer: "strategy-lead" },
  ],
});
