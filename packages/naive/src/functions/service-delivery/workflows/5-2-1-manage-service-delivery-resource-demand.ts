// service-delivery/5-2-1-manage-service-delivery-resource-demand as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 5-2-1-manage-service-delivery-resource-demand.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "5-2-1-manage-service-delivery-resource-demand",
  function: "service-delivery",
  process: "5.2.1",
  title: "Manage service delivery resource demand",
  goal: "The venture has one agreed forecast of delivery work for the next quarter, week by week, with the skills each forecast order needs and the gaps named, and the error of the last forecast measured and kept.",
  measures: ["revenue", "flow_and_lead_time"],
  trigger: { kind: "request" },
  requires: { meetings: ["service-delivery/intake"] },
  reads: ["sales/opportunities", "service-delivery/engagements", "service-delivery/offers", "customers", "operations/handoff", "operations/activity", "people/team", "people/team-plan", "decisions/*"],
  steps: [
    generate("monitor-pipeline", { do: "Read the open opportunities and list each one that would become delivery work, with the offer it would run, the start the sales record expects, the hours it would take at that offer's usual duration and the probability the record carries, on the handoff.", skill: "manage-service-delivery-resources", activity: "5.2.1.1", writes: ["operations/handoff/[id]"] }),
    generate("baseline-forecast", { do: "Build the baseline week by week for the next quarter from the signed engagements' remaining hours plus each pipeline opportunity's hours weighted by its own probability, and show the arithmetic so the founder can change one number and see what it does.", skill: "manage-service-delivery-resources", activity: "5.2.1.2", writes: ["operations/handoff/[id]"] }),
    consider(person("collaborate-with-customers", { do: "Draft the short question that asks each client with agreed but unscheduled work, or a retainer coming up for renewal, when they expect it to start and how big it is, for the founder to send, and record each answer against that client's line in the forecast.", skill: "manage-service-delivery-resources", activity: "5.2.1.3", ask: true, writes: ["operations/handoff/[id]"], raises: ["public-commitment"] }), { why: "A client's own expected start is better than a guess from the pipeline, and only the founder may ask for it.", when: "A client has work that is agreed but not scheduled, or a retainer due for renewal inside the forecast window." }),
    person("consensus-forecast", { do: "Put the baseline next to what the founder expects, ask about every week where the two differ by more than a quarter, and write the one agreed number per week with the reason for each departure from the baseline.", skill: "manage-service-delivery-resources", activity: "5.2.1.4", ask: true, writes: ["operations/handoff/[id]"] }),
    generate("skills-for-orders", { do: "For every signed and forecast order, list the skills its deliverables need from the offer's procedure, mark each one held by the founder, done by a named agent or missing, and name the orders the venture could not deliver today.", skill: "manage-service-delivery-resources", activity: "5.2.1.5", writes: ["operations/handoff/[id]"] }),
    generate("monitor-against-forecast", { do: "Compare the hours actually delivered since the last run, taken from the closed handoffs and the activity log, with what the forecast said for those weeks, and revise the remaining weeks wherever the difference carries into them.", skill: "manage-service-delivery-resources", activity: "5.2.1.6", writes: ["operations/handoff/[id]"] }),
    consider(generate("evaluate-approach", { do: "Look across the forecasts made so far, say which part carried the error (the pipeline probabilities, the hours assumed per offer or the start dates), change that part of the method and write what changed and why.", skill: "manage-service-delivery-resources", activity: "5.2.1.7", writes: ["operations/handoff/[id]"] }), { why: "The method is worth changing only once there are enough past forecasts to say where it goes wrong.", when: "Three or more forecasts have been compared with what was delivered." }),
    code("forecast-accuracy", { do: "Compute the last forecast's error as the absolute percentage difference between forecast and delivered hours for each week it covered, and keep the series on the handoff so the error can be read over time.", skill: "manage-service-delivery-resources", activity: "5.2.1.8", writes: ["operations/handoff/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the open decision each gap bears on, add the forecast and the skills gap there as evidence, and recommend to the product lead which order to take and which to decline or delay.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "one-forecast-the-founder-stands-behind", kind: "review", check: "Is there one agreed hours-per-week forecast for the next quarter, with every departure from the baseline explained and the last forecast's error measured?", reviewer: "product-lead" },
  ],
});
