// customer-service/6-4-1-initiate-recall as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-4-1-initiate-recall.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "6-4-1-initiate-recall",
  function: "customer-service",
  process: "6.4.1",
  title: "Initiate recall",
  goal: "The decision to recall is in front of the founder with who is affected, what they hold, what the hazard is and the words to send, and nothing has reached a customer without the founder's word.",
  measures: ["usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["customers", "deals", "product", "product/bugs", "support/cases", "support/policy", "legal/obligations", "legal/risks"],
  steps: [
    generate("find-affected", { do: "List every customer who holds the affected product, version, batch or release, from the customer, deal and case records, and name every holder the records cannot identify.", skill: "manage-product-recalls-and-regulatory-audits" }),
    generate("state-the-hazard", { do: "Write what fails, under what use, how often the cases and bugs have shown it and what harm it could do, keeping what the records show apart from what is inferred.", skill: "manage-product-recalls-and-regulatory-audits" }),
    person("put-the-decision-up", { do: "Put the options in front of the founder, recall, repair in place, a notice or nothing, each with who it reaches, what it costs and what it admits, with a recommendation and a draft of the first message, and leave the choice to the founder and counsel.", skill: "manage-product-recalls-and-regulatory-audits", raises: ["legal-or-terms", "public-commitment"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Record the founder's decision with the scope it covers and the date it was taken, which is the recall's starting point, name the decisions it changes, and open the work it needs as handoffs.", writes: ["decisions/*", "operations/handoff/[id]"], raises: ["defer-or-route"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "recall-decided", kind: "review", check: "Is the recall decision recorded with its scope, its date and the hazard evidence behind it, and has nothing gone to a customer without the founder?", reviewer: "growth-lead" },
  ],
});
