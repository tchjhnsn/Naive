// marketing-and-sales/3-2-5-analyze-and-manage-channel-performance as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 3-2-5-analyze-and-manage-channel-performance.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "3-2-5-analyze-and-manage-channel-performance",
  function: "marketing-and-sales",
  process: "3.2.5",
  title: "Analyze and manage channel performance",
  goal: "Each channel in use has a measure, a target and this period's number counted from the venture's own records, what else moved the number is named, and the one change to make next is in front of the growth lead.",
  measures: ["revenue", "usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["marketing-and-sales/intake"] },
  reads: ["venture", "foundation/goals", "sales/opportunities", "customers", "markets", "marketing/sitemap", "governance/analytics", "operations/site-presence", "operations/time-box", "finance/spend", "decisions/*"],
  steps: [
    generate("establish-channel-specific-measures-and-targets", { do: "Write for each channel in use the one measure it is judged on, how that measure is counted from which records, the target and the date, and say plainly where no record can count it yet.", skill: "develop-marketing-strategy", activity: "3.2.5.1", writes: ["operations/handoff/[id]"] }),
    code("monitor-and-report-performance", { do: "Count this period's number for each channel from the opportunity source and channel fields, the customer records and the analytics the venture keeps, and report each count beside its target with the records it was counted from.", skill: "develop-marketing-strategy", activity: "3.2.5.2", writes: ["operations/handoff/[id]"] }),
    generate("monitor-and-report-events-influencing-factors", { do: "Name what else moved the numbers this period, such as a launch, an outage, a holiday, a campaign that ran or a competitor's price change, each with its date and the source that shows it happened.", skill: "develop-marketing-strategy", activity: "3.2.5.3", writes: ["operations/handoff/[id]"] }),
    generate("analyze-channel-performance", { do: "For each channel work out the cost per qualified opportunity and per closed sale from the spend records, say which channels beat their target and which did not, and say how much of the difference the named events explain.", skill: "develop-marketing-strategy", activity: "3.2.5.4", writes: ["operations/handoff/[id]"] }),
    generate("develop-plan-for-channel-improvements", { do: "Propose one change per channel that falls short, the smallest change that would move its measure, with what it costs, what it would take to try and the number that would show it worked.", skill: "develop-marketing-strategy", activity: "3.2.5.5", raises: ["set-priorities"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-marketing-strategy", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add each channel's number and its explanation to the decision or goal it bears on, and recommend to the growth lead which channel to keep, which to change and which to stop.", skill: "develop-marketing-strategy", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-channel-number-counted", kind: "review", check: "Does every channel number in the report name the records it was counted from, and is each shortfall either explained by a named event or carried into a proposed change?", reviewer: "growth-lead" },
  ],
});
