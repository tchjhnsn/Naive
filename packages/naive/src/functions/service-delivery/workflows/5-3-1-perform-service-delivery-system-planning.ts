// service-delivery/5-3-1-perform-service-delivery-system-planning as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 5-3-1-perform-service-delivery-system-planning.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "5-3-1-perform-service-delivery-system-planning",
  function: "service-delivery",
  process: "5.3.1",
  title: "Perform service delivery system planning",
  goal: "The venture knows what its delivery system must carry next quarter: every part each live offer runs on is listed with its owner, the load the agreed forecast puts on it is stated, and each gap carries its cost and the week it is first needed.",
  measures: ["flow_and_lead_time", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["service-delivery/intake"] },
  reads: ["service-delivery/offers", "service-delivery/engagements", "it/connections", "assets/register", "assets/leases", "supply-chain/suppliers", "finance/budget", "operations/handoff", "decisions/*"],
  steps: [
    generate("list-the-parts", { do: "List every part delivery runs on for each live offer (the tools and licences, the accounts and access, the environments, the templates, the data the client supplies) with who owns it, taking what is already recorded from the venture's connection and asset records and marking the rest as unrecorded.", skill: "manage-and-operate-service-delivery-system", writes: ["operations/handoff/[id]"] }),
    generate("size-the-load", { do: "From the agreed forecast and the active engagements, say how many engagements run at once in each of the next thirteen weeks and what that asks of each part: seats, storage, supplier lead time and the founder's attention.", skill: "manage-and-operate-service-delivery-system", writes: ["operations/handoff/[id]"] }),
    generate("name-the-gap", { do: "Name each part that is missing, at its limit or held by a single supplier, with what it would cost, how long it takes to put in place and the week it is first needed, and bring any purchase or commitment to the founder as a decision.", skill: "manage-and-operate-service-delivery-system", writes: ["operations/handoff/[id]"], raises: ["spend-money"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add the gaps to the decisions they bear on as evidence, and recommend to the product lead which part to put in place first and which load to refuse instead.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "every-part-named-and-sized", kind: "review", check: "Is every part each live offer's delivery depends on listed with its owner, and does each gap name its cost and the week it is first needed?", reviewer: "product-lead" },
  ],
});
