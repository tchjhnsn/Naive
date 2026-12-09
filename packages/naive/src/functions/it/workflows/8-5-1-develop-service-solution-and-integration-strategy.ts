// it/8-5-1-develop-service-solution-and-integration-strategy as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 8-5-1-develop-service-solution-and-integration-strategy.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "8-5-1-develop-service-solution-and-integration-strategy",
  function: "it",
  process: "8.5.1",
  title: "Develop service/solution and integration strategy",
  goal: "Every capability the venture needs has one written answer of build, buy or connect, the standards the venture's own code follows are written down, and the components it reuses are listed with the terms they come under.",
  measures: ["cost_or_time_saved", "compliance_met"],
  trigger: { kind: "request" },
  requires: { meetings: ["it/intake"] },
  reads: ["venture", "product", "product/capabilities", "foundation/requirements", "foundation/constraints", "it/connections", "finance/spend", "system/naive-config", "decisions/*"],
  steps: [
    judge("determine-development", { do: "List the capabilities the product needs, and for each one write whether the venture should build it, buy it or connect an existing system, with the evidence behind the answer (what the capability is worth to the customer, what it would cost to run, and whether it is the venture's own advantage), leaving the choice itself to the founder where money or a dependency is involved.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "List the capabilities the product needs, and for each one write whether the venture should build it, buy it or connect an existing system, with the evidence behind the answer (what the capability is worth to the customer, what it would cost to run, and whether it is the venture's own advantage), leaving the choice itself to the founder where money or a dependency is involved." }], detector: "step-criteria" }, skill: "develop-and-manage-services-solutions", activity: "8.5.1.1", writes: ["operations/handoff/[id]"], raises: ["spend-money", "new-dependency-free"] }),
    generate("development-standards", { do: "Write the standards the venture's own code follows: the languages and versions, where code lives, how a change is reviewed and tested, how secrets are kept out of the repository, and what has to be true before anything reaches a customer, and keep it to rules the venture can actually hold to at its size.", skill: "develop-and-manage-services-solutions", activity: "8.5.1.2", writes: ["operations/handoff/[id]"] }),
    judge("methodologies-and-tools", { do: "Score the candidate development tools and services against the venture's own criteria with the tool-selection skill, favouring the one that gives the venture a record of its own work, and record each tool the venture adopts as a connection with its scopes and what it is authoritative for.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Score the candidate development tools and services against the venture's own criteria with the tool-selection skill, favouring the one that gives the venture a record of its own work, and record each tool the venture adopts as a connection with its scopes and what it is authoritative for." }], detector: "step-criteria" }, skill: "develop-and-manage-services-solutions", activity: "8.5.1.3", writes: ["it/connections/[id]"], raises: ["new-dependency-free", "spend-money"] }),
    generate("component-criteria", { do: "Write the test a component has to pass before the venture depends on it: a licence the venture can live with, a maintainer still shipping, a way out, no secret sent to a third party, and a size the venture can read, and say which of these are absolute.", skill: "develop-and-manage-services-solutions", activity: "8.5.1.4", writes: ["operations/handoff/[id]"] }),
    person("select-components", { do: "For each capability marked buy or connect, name the candidate components, run each one against the criteria, record the licence and the terms it comes under, and bring any component whose terms the venture must accept, or that costs money, to the founder.", skill: "develop-and-manage-services-solutions", activity: "8.5.1.5", writes: ["operations/handoff/[id]"], raises: ["legal-or-terms", "new-dependency-free"] }),
    consider(generate("component-portfolio", { do: "Keep one list of every component the venture depends on, with its version, its licence, who maintains it, when it was last updated and which part of the product would stop without it, and mark the ones that are no longer maintained.", skill: "develop-and-manage-services-solutions", activity: "8.5.1.6", writes: ["operations/handoff/[id]"] }), { why: "A dependency list nobody keeps is how an unmaintained component stays in a product for years.", when: "The venture ships code of its own, or depends on more than a handful of components." }),
    consider(generate("standards-exceptions", { do: "Write how an exception to these standards is asked for and recorded: who may grant it, for how long, what evidence it needs, and what has to happen before it expires, and record each exception already in force.", skill: "develop-and-manage-services-solutions", activity: "8.5.1.7", writes: ["operations/handoff/[id]"] }), { why: "Without a way to record an exception, a standard is either broken quietly or blocks the work.", when: "More than one person or agent role writes the venture's code, or a standard has already been broken once." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Add each build, buy or connect answer as evidence to the decision it bears on, and raise to the product lead the order in which the capabilities should be built or connected.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "one-answer-per-capability", kind: "review", check: "Does every capability the product needs carry one answer of build, buy or connect with its evidence, and is every component the venture would depend on checked against the criteria with its licence recorded?", reviewer: "product-lead" },
  ],
});
