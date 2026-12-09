// human-capital/7-7-2-manage-employee-inquiry-process as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 7-7-2-manage-employee-inquiry-process.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "7-7-2-manage-employee-inquiry-process",
  function: "human-capital",
  process: "7.7.2",
  title: "Manage employee inquiry process",
  goal: "Anyone who works on the venture knows where a question about their pay, terms, time or records goes and how fast an answer comes, and every question asked has a dated answer naming the record it came from.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["human-capital/intake"] },
  reads: ["people", "people/founders", "governance/internal-terms", "governance/decision-rights", "legal/obligations", "operations/handoff", "decisions/*"],
  steps: [
    generate("say-where-questions-go", { do: "Write the one line that says where a question about pay, terms, time or records goes, who answers it and within how long, and put it where the people who work on the venture already look.", skill: "manage-employee-information-and-analytics" }),
    person("answer-from-records", { do: "Answer each question from the record that holds the answer, quoting the record and the date it was written, and never from memory; where no record holds it, say so and ask the founder.", skill: "manage-employee-information-and-analytics", ask: true }),
    person("escalate-what-is-not-yours", { do: "Send to the founder every question that asks for a commitment, a payment, a reading of the law or another person's data, record that you did and when, and answer none of them yourself.", skill: "manage-employee-information-and-analytics", raises: ["legal-or-terms"] }),
    consider(judge("report-what-keeps-being-asked", { do: "Group the questions asked since the last run and name the record or the written policy whose absence causes each group, so the questions stop rather than being answered again.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Group the questions asked since the last run and name the record or the written policy whose absence causes each group, so the questions stop rather than being answered again." }], detector: "step-criteria" }, skill: "manage-employee-information-and-analytics" }), { why: "A question asked repeatedly is a missing record, not a missing answer.", when: "At least three questions have been asked since the last run." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "manage-employee-information-and-analytics", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Open a decision for each missing record or policy the questions exposed, attach the question groups as evidence, and tell the strategy lead which gap would stop the most questions.", skill: "manage-employee-information-and-analytics", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "answers-quote-a-record", kind: "review", check: "Does every answer given in this run quote the record and date it came from, or say that no record holds it?", reviewer: "strategy-lead" },
  ],
});
