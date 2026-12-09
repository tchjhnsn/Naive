// service-delivery/weekly-engagement-review as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// weekly-engagement-review.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "weekly-engagement-review",
  function: "service-delivery",
  title: "Review every engagement each week",
  goal: "Every deliverable's status is current, every scope change is approved or open as a decision with no work started on it, and every engagement's margin and the founder's delivery hours are compared with the plan.",
  measures: ["revenue", "flow_and_lead_time", "cost_or_time_saved"],
  trigger: { kind: "schedule", cadence: "weekly" },
  reads: ["service-delivery/engagements", "service-delivery/offers", "operations/handoff", "evidence", "operations/activity", "customers"],
  steps: [
    generate("update-status", { do: "Update each deliverable's status from its handoffs and evidence, and mark any that passed its due date.", writes: ["service-delivery/engagements/[id]"] }),
    person("log-changes", { do: "Write every scope change the client asked for as a change request with its price and date impact, and bring each to the founder before work on it starts.", skill: "engagement-delivery", writes: ["service-delivery/engagements/[id]"], raises: ["legal-or-terms"] }),
    code("check-margin-and-capacity", { do: "Compare each engagement's budget with the effort spent, flag any forecast margin under 35% and any week where delivery took more than half of the founder's time, and propose the order of work to the product lead.", skill: "engagement-delivery", raises: ["set-priorities"] }),
    generate("prepare-deliveries", { do: "For each deliverable ready to go to the client, prepare the message and the evidence that it meets its acceptance test, for the founder to send.", raises: ["public-commitment"] }),
    generate("close-and-review", { do: "For each engagement whose deliverables are all accepted, write the close review (what went well, why anything overran, what can be reused) and close it; on the third delivery of the same request, propose a fixed-scope offer.", skill: "engagement-delivery", writes: ["service-delivery/engagements/[id]", "service-delivery/offers/[id]"], raises: ["strategy-or-constitution"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "no-unapproved-scope", kind: "review", check: "Is every scope change on an active engagement either approved or open as a decision for the founder, with no work started on an unapproved one?", reviewer: "product-lead" },
  ],
});
