// risk-and-compliance/11-4-2-perform-continuous-business-operations-planning as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 11-4-2-perform-continuous-business-operations-planning.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "11-4-2-perform-continuous-business-operations-planning",
  function: "risk-and-compliance",
  process: "11.4.2",
  title: "Perform continuous business operations planning",
  goal: "Each thing the venture cannot stop has a runbook someone could follow on a bad day, every single point of failure is named, and the recurring duties the plan creates are on the obligations register with owners and dates.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["risk-and-compliance/intake"] },
  reads: ["it/connections", "governance/ownership", "people/team", "legal/risks", "legal/obligations", "customers", "product"],
  steps: [
    generate("map-dependencies", { do: "For each thing the venture cannot stop, list every account, platform, key, payment rail and person it depends on, from the connections record and the ownership record, and mark the ones where a single account or a single person is the only way in.", skill: "manage-business-resiliency", writes: ["operations/handoff/[id]"] }),
    generate("write-the-runbook", { do: "Write the steps to keep going without each marked dependency, in the order someone would actually do them, naming who does it, which credential they need and where the backup is, short enough to follow on a bad day.", skill: "manage-business-resiliency", writes: ["operations/handoff/[id]"] }),
    generate("name-the-duties", { do: "Add to the obligations register the recurring duties the plan creates, a backup to verify, a contact list to refresh, a domain or certificate that must not lapse, each with an owner, a date and its preparation days.", skill: "manage-business-resiliency", writes: ["legal/obligations/[id]"] }),
    consider(generate("plan-the-notices", { do: "Draft what the venture would tell its customers, its platform and any regulator during an outage, using only the facts it would know at the time, and leave every word of sending it to the founder.", skill: "manage-business-resiliency", raises: ["public-commitment"] }), { why: "A venture with no customers and no duty to notify anyone has nobody to tell, and what it would say to outsiders is the founder's.", when: "The venture has a customer record or a live obligation to notify anyone." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add each single point of failure and each runbook step nobody can perform to the decision it bears on, and raise to the finance lead which one to fix first.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "runbook-followable", kind: "review", check: "Does each thing the venture cannot stop have a runbook naming who acts, which credential they need and where the backup is, and is every single point of failure named?", reviewer: "finance-lead" },
  ],
});
