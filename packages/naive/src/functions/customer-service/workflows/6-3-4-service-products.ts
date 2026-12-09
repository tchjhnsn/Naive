// customer-service/6-3-4-service-products as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 6-3-4-service-products.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { code, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "6-3-4-service-products",
  function: "customer-service",
  process: "6.3.4",
  title: "Service products",
  goal: "Each service a customer is owed has its agreed requirement, its schedule and its outcome recorded on the case, and what was delivered has been checked with the customer.",
  measures: ["usage_or_adoption", "revenue"],
  trigger: { kind: "request" },
  requires: { meetings: ["customer-service/intake"] },
  reads: ["support/policy", "support/cases", "customers", "product", "service-delivery/offers", "service-delivery/engagements", "people/team"],
  steps: [
    person("confirm-requirements", { do: "Read the request on the case, ask the founder what can be promised this customer and by when, and record on the case the product, the fault, the agreed outcome and the date, which together are the service order.", skill: "service-products-after-sales", activity: "6.3.4.1", ask: true, writes: ["support/cases/[id]"] }),
    generate("schedule-resources", { do: "Say what each open service case needs, whose hours, which part, which access, and propose the order and the dates they should be worked in, naming every promise the schedule cannot meet.", skill: "service-products-after-sales", activity: "6.3.4.2", raises: ["set-priorities"] }),
    generate("provide-service", { do: "Keep the day's service cases in order, record on each what was done, when and what it used, and hand to the person every step that needs hands, a site visit or an account the agent does not hold.", skill: "service-products-after-sales", activity: "6.3.4.3", writes: ["support/cases/[id]"] }),
    code("ensure-quality", { do: "List the service cases closed and the ones that failed or ran past the promised date, draft one short question to each served customer about what was delivered for the founder to send, and record their answers on the cases as reasons.", skill: "service-products-after-sales", activity: "6.3.4.4", writes: ["support/cases/[id]"], raises: ["public-commitment"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Report how many services were delivered on the agreed date and what the failures had in common, name the decision they bear on, and recommend to the growth lead whether to change the promise, the schedule or the product.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "service-recorded", kind: "review", check: "Does every service case carry its agreed outcome and date, what was done, and either the customer's answer or the reason it failed?", reviewer: "growth-lead" },
  ],
});
