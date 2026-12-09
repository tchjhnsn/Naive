// capabilities/13-5-2-assess-km-capabilities as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 13-5-2-assess-km-capabilities.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "13-5-2-assess-km-capabilities",
  function: "capabilities",
  process: "13.5.2",
  title: "Assess KM capabilities",
  goal: "What the venture keeps is read as it is: each kind of record judged on whether it is complete, current and findable, and the gaps named as questions the venture cannot answer today.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["capabilities/intake"] },
  reads: ["knowledge/catalog", "knowledge/knowledge-sources", "knowledge/where-used", "system/freshness", "glossary/terms", "capabilities/processes", "decisions/*"],
  steps: [
    generate("assess-maturity-of-km-initiatives", { do: "For each kind of record the venture keeps, say whether it does not exist, exists but is out of date, is current, or is current and checked, and give the evidence for the judgement from the freshness reading.", skill: "develop-and-manage-enterprise-wide-knowledge", activity: "13.5.2.1", writes: ["operations/handoff/[id]"] }),
    judge("evaluate-existing-km-approaches", { do: "Judge each way the venture captures knowledge by whether it actually ran, counting the records written in the last quarter against the runs that should have produced one, and name the capture steps that are skipped every time.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Judge each way the venture captures knowledge by whether it actually ran, counting the records written in the last quarter against the runs that should have produced one, and name the capture steps that are skipped every time." }], detector: "step-criteria" }, skill: "develop-and-manage-enterprise-wide-knowledge", activity: "13.5.2.2", writes: ["operations/handoff/[id]"] }),
    generate("identify-km-gaps-and-needs", { do: "Write the gaps as questions the venture has had to answer twice and cannot answer from its records, with the hours each repeat cost, and use the findability check to say which answers exist but cannot be found.", skill: "findability", activity: "13.5.2.3", writes: ["operations/handoff/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise to the strategy lead which gap to close first, with the repeated work it would save, and record the assessment as evidence on the handoff.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "gaps-are-questions", kind: "review", check: "Is every gap written as a question the venture could not answer from its records, with the cost of answering it again, rather than as a missing document?", reviewer: "strategy-lead" },
  ],
});
