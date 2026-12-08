// risk-and-compliance/11-3-2-contact-and-confer-with-experts as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 11-3-2-contact-and-confer-with-experts.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "11-3-2-contact-and-confer-with-experts",
  function: "risk-and-compliance",
  process: "11.3.2",
  title: "Contact and confer with experts",
  goal: "The question the venture needs an expert to answer is written with its facts, their sources and its deadline, the founder has a shortlist with costs, and whatever the expert said is recorded as the expert's words with its date.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["risk-and-compliance/intake"] },
  reads: ["legal/risks", "legal/obligations", "decisions", "operations/handoff", "finance/budget", "knowledge/knowledge-sources"],
  steps: [
    generate("frame-the-question", { do: "Write the question for the expert: the facts in order with the record behind each, what the venture has already decided, what exactly it needs answered and the date it needs it by, short enough that a paid hour is spent answering rather than reading.", skill: "manage-remediation-efforts", writes: ["operations/handoff/[id]"] }),
    generate("shortlist-experts", { do: "From public sources list the few experts who could answer the question, with what each charges, what each would need from the venture and how fast each could answer, and bring the shortlist to the founder with your recommendation and nothing booked.", skill: "manage-remediation-efforts", raises: ["spend-money"] }),
    person("record-the-answer", { do: "After the founder has spoken to the expert, record what the expert said, on what date and who said it, keep it marked as the expert's words rather than yours, and move the range or the treatment on the risks the answer bears on.", skill: "manage-remediation-efforts", ask: true, writes: ["legal/risks/[id]", "operations/handoff/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add the expert's answer to the decision that waited on it, and raise to the finance lead what still needs an answer and what it would cost.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "question-and-answer-sourced", kind: "review", check: "Does the question name its facts, the record behind each and the date it is needed by, and is the expert's answer recorded as the expert's words with the date it was given?", reviewer: "finance-lead" },
  ],
});
