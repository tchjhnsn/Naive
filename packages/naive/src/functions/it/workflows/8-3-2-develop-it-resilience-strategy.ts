// it/8-3-2-develop-it-resilience-strategy as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 8-3-2-develop-it-resilience-strategy.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "8-3-2-develop-it-resilience-strategy",
  function: "it",
  process: "8.3.2",
  title: "Develop IT resilience strategy",
  goal: "The venture knows which of its systems it could not work without and for how long, the founder has ordered the risks to those systems, and each one at the top has a written mitigation with an owner and a date.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["it/intake"] },
  reads: ["venture", "it/connections", "legal/risks", "finance/spend", "operations/handoff", "foundation/goals", "decisions/*"],
  steps: [
    generate("determine-it-delivery-resiliency", { do: "For each system, write what the venture could still do without it, for how long, and what it would lose for good, and record on the connection the longest outage the work could absorb.", skill: "develop-and-manage-it-resilience-and-risk", activity: "8.3.2.1", writes: ["it/connections/[id]"] }),
    judge("determine-critical-it-risks", { do: "Pick out the risks that would stop the venture or lose records it cannot recreate (the single credential holder, the account without MFA, the system with no export, the provider with no notice period), each with the evidence that it is real here.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Pick out the risks that would stop the venture or lose records it cannot recreate (the single credential holder, the account without MFA, the system with no export, the provider with no notice period), each with the evidence that it is real here." }], detector: "step-criteria" }, skill: "develop-and-manage-it-resilience-and-risk", activity: "8.3.2.2" }),
    person("prioritize-it-risks", { do: "Put the critical risks to the founder as one decision, ordered by what would be lost against what the fix costs, with your recommendation, and let the founder set the order and say which risks the venture accepts as they are.", skill: "develop-and-manage-it-resilience-and-risk", activity: "8.3.2.3", ask: true, writes: ["decisions/*"], raises: ["set-priorities"] }),
    generate("establish-mitigation-approaches-for-it-risks", { do: "For each risk the founder put at the top, write the mitigation, its owner, its date and how anyone would know it is in place, carry out the part that only narrows access or adds a backup, and leave every widening, purchase or new term to the founder.", skill: "develop-and-manage-it-resilience-and-risk", activity: "8.3.2.4", writes: ["it/connections/[id]"], raises: ["security-tightening", "spend-money", "security-loosening"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "develop-and-manage-it-resilience-and-risk", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Record the order the founder set and each mitigation as evidence on the decision it settles, and name on the handoff every accepted risk with the date it was accepted so it is revisited rather than forgotten.", skill: "develop-and-manage-it-resilience-and-risk", writes: ["decisions/*"], raises: ["domain-fact"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "connections-valid", kind: "conformance", check: "node packages/naive/src/checks/check-connections.ts \"$NAIVE_VENTURE\"" },
    { id: "critical-risks-ordered", kind: "review", check: "Does every system say how long the venture could work without it, did the founder order the critical risks and name the ones it accepts, and does every top risk have a mitigation with an owner and a date?", reviewer: "product-lead" },
  ],
});
