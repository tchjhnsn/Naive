// capabilities/13-8-4-collect-data as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-8-4-collect-data.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-8-4-collect-data",
  function: "capabilities",
  process: "13.8.4",
  title: "Collect data",
  goal: "The data the scope named is gathered with its origin recorded: each set with where it came from, when it was read and what it covers, nothing private taken that was not needed, and every gap written as a gap.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["operations/handoff", "knowledge/knowledge-sources", "raw/sources", "evidence", "it/connections", "capabilities/processes"],
  steps: [
    generate("pull-the-named-sources", { do: "Read each source the scope named through the venture's own records and connections, and record for each what was pulled, the window it covers and the date it was read.", skill: "develop-manage-and-deliver-analytics", writes: ["operations/handoff/[id]"] }),
    person("keep-it-to-what-is-needed", { do: "Leave out any field the analysis does not need, personal information above all, and never copy a record marked private into a working set.", skill: "develop-manage-and-deliver-analytics", writes: ["operations/handoff/[id]"], raises: ["legal-or-terms"] }),
    generate("record-the-gaps", { do: "Write what could not be collected and why, a source that was unreadable, a window with no records, a measure nobody was keeping, and say what the analysis therefore cannot claim.", skill: "develop-manage-and-deliver-analytics", writes: ["operations/handoff/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Record the collected sets and their gaps as evidence on the handoff, and raise to the strategy lead whether to start recording something the venture does not keep today.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "origin-and-gaps-recorded", kind: "review", check: "Does every collected set name its source, window and read date, and are the gaps written down with what the analysis cannot claim because of them?", reviewer: "strategy-lead" },
  ],
});
