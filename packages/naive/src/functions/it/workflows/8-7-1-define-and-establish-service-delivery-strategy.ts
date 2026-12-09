// it/8-7-1-define-and-establish-service-delivery-strategy as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 8-7-1-define-and-establish-service-delivery-strategy.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "8-7-1-define-and-establish-service-delivery-strategy",
  function: "it",
  process: "8.7.1",
  title: "Define and establish service delivery strategy",
  goal: "The venture knows which IT services it has to keep running, what each one promises, how and where each is run, and which of them it runs itself rather than buys.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["it/intake"] },
  reads: ["venture", "foundation/telos", "foundation/goals", "product", "it/connections", "finance/spend", "finance/budget", "supply-chain/suppliers", "decisions/*"],
  steps: [
    generate("assess-objectives", { do: "Read the venture's goals and telos measures and write, for each one, what has to keep running for it to be met, so the service list comes from the venture's ends and not from the tools it happens to have.", skill: "create-and-manage-support-services-solutions", activity: "8.7.1.1", writes: ["operations/handoff/[id]"] }),
    generate("delivery-portfolio", { do: "List the IT services the venture actually delivers to itself and its customers, naming for each one who uses it, what it promises in plain words, what it costs to run and what stops without it.", skill: "create-and-manage-support-services-solutions", activity: "8.7.1.2", writes: ["operations/handoff/[id]"] }),
    generate("delivery-model", { do: "For each service, write how it is actually delivered: which system runs it, who or which agent role operates it, what is automated, what is still done by hand, and how a person knows it is working.", skill: "create-and-manage-support-services-solutions", activity: "8.7.1.3", writes: ["it/connections/[id]"] }),
    person("delivery-locations", { do: "Write where each service runs and where its data sits, by region and provider, and name any service whose location the venture's own commitments or a customer's contract would not allow.", skill: "create-and-manage-support-services-solutions", activity: "8.7.1.4", writes: ["it/connections/[id]"], raises: ["legal-or-terms"] }),
    generate("sourcing-strategy", { do: "For each service, write whether the venture runs it itself, buys it or has someone else operate it, with the cost and the way out of each, and bring to the founder every change that would cost money or hand an outside party access.", skill: "create-and-manage-support-services-solutions", activity: "8.7.1.5", writes: ["operations/handoff/[id]"], raises: ["spend-money", "security-loosening", "cancel-or-downgrade"] }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add the service list and its sourcing answers as evidence to the decision each one bears on, and raise to the product lead which service to make reliable or to stop running first.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "services-traced-to-goals", kind: "review", check: "Does every service on the list trace to a goal or a measure it keeps alive, name who operates it and where it runs, and carry one answer of run, buy or have operated?", reviewer: "product-lead" },
  ],
});
