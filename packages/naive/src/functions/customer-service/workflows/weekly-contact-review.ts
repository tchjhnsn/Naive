// customer-service/weekly-contact-review as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// weekly-contact-review.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "weekly-contact-review",
  function: "customer-service",
  title: "Review contact reasons and response times each week",
  goal: "The week's contact reasons, response times and repeat contacts are counted from the cases, and the top reason has a proposal open or decided.",
  measures: ["usage_or_adoption", "revenue"],
  trigger: { kind: "schedule", cadence: "weekly" },
  reads: ["support/policy", "support/cases", "customers", "product/bugs"],
  steps: [
    generate("close-stale", { do: "Close cases resolved more than seven days ago with no reply from the customer, and reopen any the customer wrote about again.", writes: ["support/cases/[id]"] }),
    code("measure", { do: "Count this week's cases per active customer by reason, the share answered within target, and repeat contacts within seven days.", skill: "support-triage" }),
    code("send-to-product", { do: "Send products the top contact reasons with counts and the cases behind them, as a handoff.", writes: ["operations/handoff/[id]"], raises: ["defer-or-route"] }),
    generate("propose-removal", { do: "For the top contact reason by volume, propose to the growth lead whether to remove it with a product or policy fix, answer it with published help, or keep handling it.", raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "top-reason-decided", kind: "review", check: "Does the top contact reason this week have a proposal open or decided, and does every count cite the cases it came from?", reviewer: "growth-lead" },
  ],
});
