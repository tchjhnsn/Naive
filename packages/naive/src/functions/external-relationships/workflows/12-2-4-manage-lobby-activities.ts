// external-relationships/12-2-4-manage-lobby-activities as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 12-2-4-manage-lobby-activities.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "12-2-4-manage-lobby-activities",
  function: "external-relationships",
  process: "12.2.4",
  title: "Manage lobby activities",
  goal: "Either the venture's position on a rule is written with the registration and reporting line it would cross and the founder's decision on whether to pursue it, or the record says plainly that the venture does not lobby.",
  measures: ["compliance_met", "learning"],
  trigger: { kind: "request" },
  requires: { meetings: ["external-relationships/intake"] },
  reads: ["venture", "legal/obligations", "legal/risks", "industries", "governance/publication-policy", "foundation/goals", "decisions/*"],
  steps: [
    person("name-the-position", { do: "Ask the founder which rule, bill or agency decision the venture wants changed and why, in one sentence, and when the answer is none record that the venture does not lobby and stop the run there.", skill: "manage-government-and-industry-relationships", ask: true, writes: ["operations/handoff/[id]"] }),
    consider(generate("read-the-registration-line", { do: "Read the published registration and reporting thresholds for lobbying where the venture operates, say whether what the founder wants would cross them and on what count of hours or spend, cite each threshold with the date read, and mark the answer as one counsel confirms before anyone is contacted.", skill: "manage-government-and-industry-relationships", writes: ["operations/handoff/[id]"] }), { why: "Crossing a registration threshold without knowing it is the whole risk in this process.", when: "The founder has named a rule, bill or agency decision the venture wants changed." }),
    consider(judge("read-the-registration-line-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }), { why: "Crossing a registration threshold without knowing it is the whole risk in this process.", when: "The founder has named a rule, bill or agency decision the venture wants changed." }),
    consider(generate("prepare-the-case", { do: "Draft the one-page case for the venture's position from its own records and public sources, with every claim citing its source and the date read, and leave the sending, the meeting and any public statement to the founder.", skill: "manage-government-and-industry-relationships", writes: ["operations/handoff/[id]"], raises: ["public-commitment"] }), { why: "A written case is what a legislator's staff can act on, and it keeps the venture's claims checkable.", when: "The founder has decided to pursue the position." }),
    consider(judge("prepare-the-case-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }), { why: "A written case is what a legislator's staff can act on, and it keeps the venture's claims checkable.", when: "The founder has decided to pursue the position." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "manage-government-and-industry-relationships", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the open decision the position bears on and add the case and the registration answer there as evidence, and propose to the strategy lead whether this is worth the founder's hours against the venture's goals.", skill: "manage-government-and-industry-relationships", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "position-and-line-written", kind: "review", check: "Does the record either say the venture does not lobby, or name the position, the registration and reporting line it would cross with its source, and the founder's decision?", reviewer: "strategy-lead" },
  ],
});
