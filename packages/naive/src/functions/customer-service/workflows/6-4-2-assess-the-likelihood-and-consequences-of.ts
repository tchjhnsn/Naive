// customer-service/6-4-2-assess-the-likelihood-and-consequences-of as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-4-2-assess-the-likelihood-and-consequences-of.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "6-4-2-assess-the-likelihood-and-consequences-of",
  function: "customer-service",
  process: "6.4.2",
  title: "Assess the likelihood and consequences of occurrence of any hazards",
  goal: "Each hazard the contacts and the defects point at has a written likelihood, a consequence and the evidence behind it, ranked for the founder and handed to risk and compliance.",
  measures: ["usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["support/cases", "product", "product/bugs", "legal/risks", "customers"],
  steps: [
    generate("list-hazards", { do: "List each way the product could harm a customer, their money or their data that the cases, the bugs and the risk records point at, one line each, with the records behind it.", skill: "manage-product-recalls-and-regulatory-audits" }),
    generate("rate-each-hazard", { do: "For each hazard write how likely it is from the counts, how bad the consequence would be and how certain the evidence is, keeping likelihood and consequence apart instead of collapsing them into one number.", skill: "manage-product-recalls-and-regulatory-audits" }),
    generate("rank-and-hand", { do: "Rank the hazards by consequence first and hand the ranking to risk and compliance as a handoff with its evidence, naming the hazards support cannot do anything about on its own.", skill: "manage-product-recalls-and-regulatory-audits", writes: ["operations/handoff/[id]"], raises: ["defer-or-route"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Name the decision each top hazard bears on, add its rating and evidence there, and recommend to the growth lead which hazard to answer before the next release.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "hazards-rated", kind: "review", check: "Does every hazard carry a likelihood, a consequence and the cases or bugs behind it, and has the ranking gone on with its evidence?", reviewer: "growth-lead" },
  ],
});
