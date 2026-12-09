// customer-service/6-3-1-register-products as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-3-1-register-products.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "6-3-1-register-products",
  function: "customer-service",
  process: "6.3.1",
  title: "Register products",
  goal: "What every customer bought, which version and when, is either known from the records or asked of the founder, and every open case names the product it is about.",
  measures: ["usage_or_adoption"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["customers", "deals", "product", "money", "support/cases", "support/policy"],
  steps: [
    generate("list-what-was-bought", { do: "Read the customer, deal and product records and write, per customer, what they bought, which version and when, naming every customer whose purchase the records cannot say.", skill: "service-products-after-sales" }),
    person("ask-the-gaps", { do: "Ask the founder what the unknown customers bought and when, taking the ones with an open case first, and record each answer on its case rather than guessing a version.", skill: "service-products-after-sales", ask: true, writes: ["support/cases/[id]"] }),
    generate("name-the-product-on-cases", { do: "On every open case record the product and the version the contact is about, so a contact reason can later be counted per version instead of per customer.", skill: "service-products-after-sales", writes: ["support/cases/[id]"], raises: ["domain-fact"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Report how many customers have a known purchase and how many do not, name the decision this bears on, and recommend to the growth lead whether keeping a purchase record is worth the founder's time yet.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "purchases-known", kind: "review", check: "Does every open case name the product and version it is about, and is every customer whose purchase is unknown listed for the founder?", reviewer: "growth-lead" },
  ],
});
