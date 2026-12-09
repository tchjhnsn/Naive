// external-relationships/12-1-3-communicate-with-shareholders as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 12-1-3-communicate-with-shareholders.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "12-1-3-communicate-with-shareholders",
  function: "external-relationships",
  process: "12.1.3",
  title: "Communicate with shareholders",
  goal: "Every holder of shares, a SAFE or a note is on record with what the venture owes them in information, the period's update is drafted with each figure naming its record, and it is marked sent only after the founder sent it.",
  measures: ["compliance_met", "learning"],
  trigger: { kind: "request" },
  requires: { meetings: ["external-relationships/intake"] },
  reads: ["governance/ownership", "governance/founder-agreement", "investors", "investor-relations/updates", "investor-relations/raises", "purpose/money/summary", "foundation/goals", "decisions/*"],
  steps: [
    generate("list-who-must-hear", { do: "Read the cap table and the founder agreement and write on each investor record what the venture owes that holder in information, the reporting cadence, any pro rata or consent right and the address of record, so nobody is left off an update by accident.", skill: "build-investor-relationships", writes: ["investors/[id]"] }),
    generate("draft-the-update", { do: "Draft the period's update for the investors audience with the same metrics as the last one, defined the same way and each naming the record it came from, bad news in the lowlights before anyone hears it elsewhere, at most three asks and the runway from the money summary.", skill: "build-investor-relationships", writes: ["investor-relations/updates/[id]"] }),
    consider(person("answer-what-they-ask", { do: "For each question a shareholder has asked since the last update, draft the answer from the records with the record behind every figure, mark the ones only the founder can answer, and hand them to the founder instead of replying yourself.", skill: "build-investor-relationships", writes: ["operations/handoff/[id]"] }), { why: "A shareholder's unanswered question becomes a phone call at the worst moment.", when: "A shareholder has asked the venture something since the last update." }),
    person("ask-to-send", { do: "Raise the decision for the founder to approve and send the update, and set its status to sent only after the founder has sent it, with the date.", skill: "build-investor-relationships", writes: ["decisions/*", "investor-relations/updates/[id]"], raises: ["public-commitment"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "build-investor-relationships", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the open decision each shareholder question and each metric that moved bears on and add it there as evidence, and propose to the strategy lead which shareholder conversation the founder should have next.", skill: "build-investor-relationships", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-holder-heard", kind: "review", check: "Does every holder of shares, a SAFE or a note have a record naming what the venture owes them in information, and was the update marked sent only after the founder sent it?", reviewer: "strategy-lead" },
  ],
});
