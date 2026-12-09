// external-relationships/12-5-4-create-press-releases as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 12-5-4-create-press-releases.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "12-5-4-create-press-releases",
  function: "external-relationships",
  process: "12.5.4",
  title: "Create press releases",
  goal: "The release says one thing that happened, with the record behind every figure, one quote the founder actually approved, and no line that fails the publication policy or the rule that nothing public may say the venture is raising while its exemption forbids it.",
  measures: ["compliance_met", "learning"],
  trigger: { kind: "request" },
  requires: { meetings: ["external-relationships/intake"] },
  reads: ["governance/publication-policy", "marketing/voice", "marketing/brand", "marketing/message", "product", "purpose/money/summary", "investor-relations/raises", "customers", "decisions/*"],
  steps: [
    generate("name-what-happened", { do: "Name the thing that happened with the record that shows it happened and its date, and when nothing has happened say so and write no release.", skill: "manage-public-relations-program" }),
    person("draft-the-release", { do: "Draft it from the records and the voice record, what happened, when, who it is for and the facts a reader can check with each figure naming its record, and ask the founder for the one quote rather than writing words in their mouth.", skill: "manage-public-relations-program", ask: true, writes: ["operations/handoff/[id]"] }),
    judge("check-every-line-against-the-gates", { do: "Check every claim against the publication policy and the record behind it, and against the rule that nothing public may say the venture is raising while it relies on an exemption that forbids it, and list each line that fails with the reason.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Check every claim against the publication policy and the record behind it, and against the rule that nothing public may say the venture is raising while it relies on an exemption that forbids it, and list each line that fails with the reason." }], detector: "step-criteria" }, skill: "manage-public-relations-program", writes: ["operations/handoff/[id]"] }),
    person("hand-it-over-for-approval", { do: "Raise the decision for the founder to approve the exact text, and change not one word after approval without raising it again.", skill: "manage-public-relations-program", writes: ["decisions/*"], raises: ["public-commitment"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "manage-public-relations-program", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add the approved release to the decision it serves as evidence, and propose to the strategy lead whether the next thing that happens is worth a release at all.", skill: "manage-public-relations-program", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "release-checkable", kind: "review", check: "Does every figure in the release name the record it came from, is the quote one the founder approved, and does no line fail the publication policy or the raise exemption?", reviewer: "strategy-lead" },
  ],
});
