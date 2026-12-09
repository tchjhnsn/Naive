// customer-service/6-2-1-plan-and-manage-customer-service-work-force as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-2-1-plan-and-manage-customer-service-work-force.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "6-2-1-plan-and-manage-customer-service-work-force",
  function: "customer-service",
  process: "6.2.1",
  title: "Plan and manage customer service work force",
  goal: "The next period's contact volume is forecast from the cases, the hours each channel is answered are proposed against that forecast, and whatever the hours cannot absorb is in front of the growth lead.",
  measures: ["usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["support/policy", "support/cases", "customers", "people/team", "operations/time-box", "product"],
  steps: [
    code("forecast-volume", { do: "Count cases per week and per active customer over the last periods and forecast the next period's volume from that trend plus what is planned, a launch, a campaign or a price change, stating the assumption behind each addition and recording the forecast on the handoff.", skill: "plan-and-manage-customer-service-contacts", activity: "6.2.1.1" }),
    generate("schedule-the-week", { do: "Propose which hours of the week each open channel is answered, and by whom, so the forecast volume can be answered inside the policy's targets, and say plainly where the hours fall short.", skill: "plan-and-manage-customer-service-contacts", activity: "6.2.1.2", raises: ["set-priorities"] }),
    consider(code("track-utilization", { do: "Count from the cases alone how many contacts were answered per hour of support time, the share of that time spent on the top reason, and the days the queue was never emptied.", skill: "plan-and-manage-customer-service-contacts", activity: "6.2.1.3" }), { why: "Hours spent on support that nobody counted are the first thing a founder loses to.", when: "The venture answers more than a handful of contacts a week." }),
    consider(generate("review-interaction-quality", { do: "Read a sample of closed cases against the policy's experience and voice and report which replies missed the target, resolved nothing or went off voice, naming the case and the line.", skill: "plan-and-manage-customer-service-contacts", activity: "6.2.1.4" }), { why: "A reply that does not resolve brings the same customer back and doubles the work.", when: "Someone other than the founder answers customers, or repeat contacts are rising." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name what the forecast and the proposed hours change for the period, open the shortfall as a decision for the growth lead, and leave the forecast with its assumptions as evidence on the handoff.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "forecast-and-hours", kind: "review", check: "Is the next period's forecast on the handoff with its assumptions, and are the proposed hours enough to meet the policy's targets or the shortfall open as a decision?", reviewer: "growth-lead" },
  ],
});
