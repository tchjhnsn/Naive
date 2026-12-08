// service-delivery/5-3-4-assure-service-delivery-system-service as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 5-3-4-assure-service-delivery-system-service.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Its step to consider now carries the test that says
// whether its `when` holds: being behind on a written promise is a date comparison over the deliverables the
// engagement records already carry.
//
// `check-against-the-promise` carries no code body, though comparing an engagement with its offer is a rule: the
// step writes its findings to a handoff, and a code body settles its step as nothing to record, so that handoff
// would never be written. A code body cannot write a record, because the router is out of a module's reach
// (packages/naive/src/engine/workflow-module.ts, scripts/dependency-rules.json), so the step stays with its agent.

import { Effect } from "effect";
import { code, consider, generate, judge, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import { engagements, open, running, today } from "../workflow-records.ts";

/** The venture is behind on a written promise: a deliverable of an engagement it is still working is past its due date. */
export const behindOnAPromise = Effect.fn("behindOnAPromise")(function* (ctx: StepContext) {
  const day = today(ctx.dir);
  const late = (yield* engagements(ctx.dir)).filter(running)
    .flatMap((e) => e.deliverables.filter((d) => open(d) && d.due != null && d.due < day).map((d) => `${e.id}/${d.id} was due ${d.due} and is ${d.status}`));
  if (!late.length) return { holds: false, why: `no deliverable of an engagement the venture is still working is past its due date on ${day}, so nothing promised in writing is behind` };
  return { holds: true, why: `${late.length} deliverable${late.length === 1 ? " is" : "s are"} past the date the engagement record promised: ${late.join("; ")}` };
});

export default workflow({
  id: "5-3-4-assure-service-delivery-system-service",
  function: "service-delivery",
  process: "5.3.4",
  title: "Assure service delivery system service",
  goal: "Every active engagement is measured against what the venture promised it, each shortfall is recorded with the step of the procedure it started at and the check that now catches it, and what to tell the client is in front of the founder.",
  measures: ["flow_and_lead_time", "revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["service-delivery/intake"] },
  reads: ["service-delivery/engagements", "service-delivery/offers", "operations/handoff", "evidence", "support/cases", "legal/obligations", "customers", "decisions/*"],
  steps: [
    code("check-against-the-promise", { do: "Compare each active engagement with what was promised it (the offer's inclusions and duration, the dates and the response time in the statement of work) and list every place the venture is behind, each line citing the handoff or evidence that shows it.", skill: "manage-and-operate-service-delivery-system", writes: ["operations/handoff/[id]"] }),
    generate("find-the-cause", { do: "For each shortfall and each piece of rework, name the step of the offer's procedure where it started and the check that would have caught it, and add that check to the procedure so the next delivery cannot pass the step without it.", skill: "manage-and-operate-service-delivery-system", writes: ["service-delivery/offers/[id]"] }),
    consider(person("tell-the-client", { do: "Prepare for the founder what the client should be told, what the venture will do about it and by when, and the options if a credit, a discount or a new date is wanted; the founder decides and speaks.", skill: "manage-and-operate-service-delivery-system", ask: true, raises: ["public-commitment", "legal-or-terms"] }), { why: "A client hearing about a slip from the venture first is the difference between a problem and a complaint, and only the founder may speak to them.", when: "The venture is behind on something it promised a client in writing." }, behindOnAPromise),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add each shortfall and its cause to the decision it bears on as evidence, and recommend to the product lead which procedure change or promise to change first.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "shortfalls-have-a-cause-and-a-check", kind: "review", check: "Does every shortfall found in this run name the procedure step it started at and the check now added, and has anything the client should hear been put in front of the founder?", reviewer: "product-lead" },
  ],
});
