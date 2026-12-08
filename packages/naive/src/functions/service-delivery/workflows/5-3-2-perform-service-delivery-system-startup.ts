// service-delivery/5-3-2-perform-service-delivery-system-startup as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 5-3-2-perform-service-delivery-system-startup.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "5-3-2-perform-service-delivery-system-startup",
  function: "service-delivery",
  process: "5.3.2",
  title: "Perform service delivery system startup",
  goal: "Before an engagement's first deliverable is worked, every part its offer needs is in place and reachable, the procedure has been run once on something that is not the client's work, and the founder has confirmed the start date on the engagement.",
  measures: ["flow_and_lead_time", "revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["service-delivery/intake"] },
  reads: ["service-delivery/engagements", "service-delivery/offers", "it/connections", "operations/handoff", "customers", "decisions/*"],
  steps: [
    generate("provision-and-check", { do: "For the engagement about to start, check that each part its offer's prerequisites name exists and the venture can reach it, set up what the venture owns itself, and list what is missing with who must provide it; ask nobody outside the venture for anything.", skill: "manage-and-operate-service-delivery-system", writes: ["operations/handoff/[id]"] }),
    generate("dry-run", { do: "Run the first steps of the offer's procedure once on test data or an internal case, record what broke, what was missing and how long it took, and correct the procedure before any of the client's work is touched.", skill: "manage-and-operate-service-delivery-system", writes: ["service-delivery/offers/[id]", "operations/handoff/[id]"] }),
    person("confirm-start", { do: "Put the readiness list and the dry run's result in front of the founder, and once the founder confirms, write the start date on the engagement and open the handoff for its first deliverable.", skill: "manage-and-operate-service-delivery-system", ask: true, writes: ["service-delivery/engagements/[id]", "operations/handoff/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Record what is still missing on the decision that bears on the start, and recommend to the product lead whether this engagement starts now or waits for the missing part.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "ready-before-the-client-work", kind: "review", check: "Was every prerequisite checked and the procedure run once on something that is not the client's work before the first deliverable was opened, and did the founder confirm the start?", reviewer: "product-lead" },
  ],
});
