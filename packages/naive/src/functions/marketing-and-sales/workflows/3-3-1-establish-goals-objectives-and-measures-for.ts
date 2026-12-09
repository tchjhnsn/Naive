// marketing-and-sales/3-3-1-establish-goals-objectives-and-measures-for as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 3-3-1-establish-goals-objectives-and-measures-for.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "3-3-1-establish-goals-objectives-and-measures-for",
  function: "marketing-and-sales",
  process: "3.3.1",
  title: "Establish goals, objectives, and measures for products/services by channel/segment",
  goal: "Each product the venture sells has, for every channel and segment it is sold through, one measure with the number it stands at now, a target and a date, and each one is on its way to a live goal record.",
  measures: ["revenue", "usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["marketing-and-sales/intake"] },
  reads: ["venture", "foundation/telos", "foundation/goals", "product", "markets", "foundation/icp", "customers", "sales/opportunities", "governance/analytics", "marketing/sitemap", "decisions/*"],
  steps: [
    generate("read-the-goals", { do: "Read the telos and the goal records, list which live goals bind revenue or adoption, and say for each which product, channel and segment it already covers and which pairs no goal covers at all.", skill: "develop-and-manage-marketing-plans" }),
    generate("propose-the-measures", { do: "For each product by channel by segment pair the venture actually sells through, propose one measure with how it is counted, the number it stands at now from the records, and say plainly where no record can count it yet.", skill: "develop-and-manage-marketing-plans" }),
    person("ask-for-the-targets", { do: "Ask the founder for the target and the date on each measure no record can set, one at a time and most needed first, and record the answer beside the measure with the date they gave it.", skill: "develop-and-manage-marketing-plans", ask: true }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-marketing-plans", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Open a handoff to the strategy function with each agreed measure, target and date so it lands on the goal record, and add to the decision it bears on any pair the founder chose to leave unmeasured and why.", skill: "develop-and-manage-marketing-plans", writes: ["operations/handoff/[id]", "decisions/*"], raises: ["defer-or-route"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-pair-measured-or-declined", kind: "review", check: "Does every product by channel by segment pair the venture sells through have either a measure with a target and a date, or a recorded reason the founder left it unmeasured?", reviewer: "growth-lead" },
  ],
});
