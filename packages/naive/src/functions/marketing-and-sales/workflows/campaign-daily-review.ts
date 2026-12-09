// marketing-and-sales/campaign-daily-review as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// campaign-daily-review.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "campaign-daily-review",
  function: "marketing-and-sales",
  title: "Review an open campaign each day",
  goal: "Every lead the open campaign brought in has an opportunity and a reply sent or drafted, and the campaign is compared with the pace its goal needs.",
  measures: ["revenue", "usage_or_adoption"],
  trigger: { kind: "schedule", cadence: "daily", during: "campaign" },
  reads: ["operations/time-box/[id]", "sales/opportunities", "foundation/icp", "governance/publication-policy"],
  steps: [
    code("count-responses", { do: "Count the leads and replies that came in since the campaign started, by channel, and compare them with the campaign's goal.", skill: "pipeline-review" }),
    judge("screen-leads", { do: "Screen each new lead with no first response: is it a prospective buyer, and does it ask for an answer right away.", judge: { questions: "packages/naive/src/engine/lead-screen.questions.json", detector: "lead-screen" } }),
    generate("answer-leads", { do: "For each new lead with no first response that the screen did not screen out, write the opportunity and draft the reply for the founder to send.", skill: "pipeline-review", writes: ["sales/opportunities/[id]"], raises: ["public-commitment"] }),
    generate("propose-change", { do: "When responses fall short of the goal's pace, propose to the growth lead one change to the message or the channel for tomorrow.", raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-lead-answered", kind: "review", check: "Does every lead that came in during the campaign have an opportunity and a reply sent or drafted?", reviewer: "growth-lead" },
  ],
});
