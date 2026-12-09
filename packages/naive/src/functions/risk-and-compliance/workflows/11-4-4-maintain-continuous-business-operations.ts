// risk-and-compliance/11-4-4-maintain-continuous-business-operations as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 11-4-4-maintain-continuous-business-operations.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "11-4-4-maintain-continuous-business-operations",
  function: "risk-and-compliance",
  process: "11.4.4",
  title: "Maintain continuous business operations",
  goal: "The plan names only dependencies, people and credentials the records still show, every duty it created has a future date or evidence it was met, and the resiliency risks carry the ranges the last test supports.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["risk-and-compliance/intake"] },
  reads: ["it/connections", "governance/ownership", "people/team", "legal/obligations", "legal/risks", "operations/handoff", "evidence"],
  steps: [
    generate("check-the-plan-is-current", { do: "Read the plan against the records as they stand now and list every dependency, credential, contact, owner and backup location that has changed or disappeared since it was written.", skill: "manage-business-resiliency", writes: ["operations/handoff/[id]"] }),
    generate("refresh-the-duties", { do: "Roll each duty the plan created forward to its next date, mark the ones already met with their evidence, and add a duty for every new dependency the venture has taken on since the last run.", skill: "manage-business-resiliency", writes: ["legal/obligations/[id]"] }),
    generate("reprice-the-risks", { do: "Rewrite the ranges on the resiliency risks from what the last test and these changes showed, close the ones whose dependency the venture no longer has, and flag any whose review date has passed.", skill: "manage-business-resiliency", writes: ["legal/risks/[id]"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add each stale part of the plan to the decision it bears on, and raise to the finance lead whether the plan is worth maintaining as written or worth rewriting.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "plan-matches-the-records", kind: "review", check: "Does the plan name only dependencies the records still show, and does every duty it created have a future date or evidence that it was met?", reviewer: "finance-lead" },
  ],
});
