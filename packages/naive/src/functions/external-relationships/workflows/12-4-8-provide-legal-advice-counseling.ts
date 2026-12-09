// external-relationships/12-4-8-provide-legal-advice-counseling as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 12-4-8-provide-legal-advice-counseling.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "12-4-8-provide-legal-advice-counseling",
  function: "external-relationships",
  process: "12.4.8",
  title: "Provide legal advice/counseling",
  goal: "The question that blocks a decision is answered from the venture's records and public primary sources with every clause quoted and dated, and the part that needs legal judgment is marked and handed to the founder for counsel.",
  measures: ["learning", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["external-relationships/intake"] },
  reads: ["legal/obligations", "legal/risks", "deals", "governance/decision-rights", "governance/internal-terms", "governance/publication-policy", "service-delivery/offers", "decisions/*"],
  steps: [
    generate("name-the-question", { do: "Write the question in one sentence with the decision it blocks and the date it is needed by, and when no decision waits on it say so and stop the run there.", skill: "manage-legal-and-ethical-issues" }),
    generate("answer-from-what-is-written", { do: "Answer only from the venture's own records and public primary sources, quoting the clause, statute or rule and the date you read it, and mark every part the sources do not answer.", skill: "manage-legal-and-ethical-issues", writes: ["operations/handoff/[id]"] }),
    judge("answer-from-what-is-written-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
    generate("mark-what-needs-counsel", { do: "Say plainly which part of the answer is legal judgment the venture should not take from an agent, and hand that part to the founder with the page already written, so counsel starts from it rather than from nothing.", skill: "manage-legal-and-ethical-issues", writes: ["decisions/*"], raises: ["spend-money"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "manage-legal-and-ethical-issues", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add the answer to the decision it unblocks as evidence, and propose to the strategy lead which open legal question is worth paying to settle.", skill: "manage-legal-and-ethical-issues", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-answer-quoted", kind: "review", check: "Does every part of the answer quote the clause or rule it rests on with the date read, and is the part that needs legal judgment marked and handed to the founder?", reviewer: "strategy-lead" },
  ],
});
