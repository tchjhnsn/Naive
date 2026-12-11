// service-delivery/5-1-2-develop-service-delivery-strategies as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 5-1-2-develop-service-delivery-strategies.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. `review-procedures` now carries the test that says
// whether its `when` holds, which is counting the engagements that closed since this workflow last finished.
//
// Its other two steps to consider keep their prose `when`: whether the venture pays someone to deliver and what an
// offer needs where it is delivered are not in any record, so a test would settle them on nothing.

import { Effect } from "effect";
import { consider, generate, judge, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import { engagements, lastFinished } from "../workflow-records.ts";

/** Two or more engagements have closed since this workflow last finished, which is when the procedures were last reviewed. */
export const twoEngagementsClosed = Effect.fn("twoEngagementsClosed")(function* (ctx: StepContext) {
  const since = (yield* lastFinished(ctx))?.slice(0, 10) ?? null;
  const closed = (yield* engagements(ctx.dir)).filter((e) => e.status === "closed" && (since === null || (e.end != null && e.end > since)));
  const when = since ? `since this workflow last finished on ${since}` : "and this workflow has never finished, so every closed engagement counts";
  if (closed.length < 2) return { holds: false, why: `${closed.length} engagement${closed.length === 1 ? " has" : "s have"} closed ${when}, and the procedures are replayed against two` };
  return { holds: true, why: `${closed.length} engagements have closed ${when}: ${closed.map((e) => e.id).join(", ")}` };
});

export default workflow({
  id: "5-1-2-develop-service-delivery-strategies",
  function: "service-delivery",
  process: "5.1.2",
  title: "Develop service delivery strategies",
  goal: "Every service the venture sells is an offer whose outcome, inclusions, exclusions, price model, duration and prerequisites a person approved, each live offer has a written delivery procedure, and the hours and parts delivery depends on are named with the limit the venture will not pass.",
  measures: ["revenue", "flow_and_lead_time", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["service-delivery/intake"] },
  reads: ["service-delivery/offers", "service-delivery/engagements", "foundation/telos", "foundation/goals", "validation/pricing", "product", "customers", "it/connections", "supply-chain/suppliers", "assets/register", "decisions/*"],
  steps: [
    person("delivery-goals", { do: "Read the venture's telos and goals and propose the delivery targets for the next period (the on-time share, the days from signature to the first deliverable, the forecast margin and the cap on the founder's weekly delivery hours), each tied to one named goal, and ask the founder to set the numbers.", skill: "establish-service-delivery-governance-and", activity: "5.1.2.1", ask: true, raises: ["set-priorities"] }),
    consider(generate("labor-policies", { do: "Draft the rules for who may do delivery work and on what terms (which work agents do, which the founder keeps, the weekly hours cap, the response time promised to clients, what a supplier may see of a client's data) and bring any payment for delivery work to the founder as a decision.", skill: "establish-service-delivery-governance-and", activity: "5.1.2.2", raises: ["spend-money"] }), { why: "Delivery work done by anyone other than the founder needs its terms settled before it is handed over.", when: "The venture pays someone other than the founder to deliver, or has promised a client a response time." }),
    generate("resource-availability", { do: "Add up the hours every committed deliverable still needs from the engagements, compare them week by week with the hours the founder and the agents actually have for the next eight weeks, and put the week-by-week figure and its sources on the handoff.", skill: "establish-service-delivery-governance-and", activity: "5.1.2.3", writes: ["operations/handoff/[id]"] }),
    generate("network-and-supply-constraints", { do: "List, for each live offer, the tools, licences, accounts, client inputs and suppliers its delivery depends on with the notice each one needs, write them as that offer's prerequisites, and name on the handoff every part only one supplier provides.", skill: "establish-service-delivery-governance-and", activity: "5.1.2.4", writes: ["service-delivery/offers/[id]", "operations/handoff/[id]"] }),
    generate("delivery-process", { do: "Write each live offer's delivery procedure as ordered steps from signature to acceptance, with the check that ends each step and the days it usually takes, and set the offer's runbook and duration_days from it.", skill: "establish-service-delivery-governance-and", activity: "5.1.2.5", writes: ["service-delivery/offers/[id]"] }),
    consider(generate("review-procedures", { do: "Replay each live offer's procedure against the last two closed engagements, mark every step that was skipped, added or ran long, and either correct the procedure or record on the handoff why the exception stands.", skill: "establish-service-delivery-governance-and", activity: "5.1.2.6", writes: ["service-delivery/offers/[id]", "operations/handoff/[id]"] }), { why: "A procedure nobody followed describes a hope, not the delivery.", when: "Two or more engagements have closed since the procedure was last reviewed." }, twoEngagementsClosed),
    consider(generate("workplace-and-infrastructure", { do: "Say where each offer is delivered and what it needs there (the client site, the room, the equipment, the network, the licences on the machine that does the work), name what is missing, and bring any purchase or lease to the founder as a decision.", skill: "establish-service-delivery-governance-and", activity: "5.1.2.7", raises: ["spend-money"] }), { why: "Work done on a client site, or with equipment the venture does not have, cannot be promised a date until the place and the kit are settled.", when: "An offer is delivered on a client site, or needs equipment, space or a licence the venture does not already hold." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Write each proposed offer, price model, duration or procedure change as a decision for the founder with the evidence behind it, and say which one to settle first.", writes: ["decisions/*"], raises: ["strategy-or-constitution"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "offers-deliverable-as-written", kind: "review", check: "Could someone other than the founder deliver each live offer from its procedure and prerequisites alone, and is every price, inclusion and exclusion one a person approved?", reviewer: "product-lead" },
  ],
});
