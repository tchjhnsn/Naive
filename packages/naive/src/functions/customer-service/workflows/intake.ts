// customer-service/intake as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// intake.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "intake",
  function: "customer-service",
  title: "Learn how the venture supports its customers",
  goal: "The support policy is drafted for the founder with its channels, response targets and refund rule, and every customer contact open today is a case with a kind and a reason.",
  measures: ["usage_or_adoption"],
  trigger: { kind: "intake" },
  reads: ["venture", "foundation/telos", "customers", "support/policy", "support/cases", "product/bugs", "it/connections"],
  steps: [
    generate("read-what-exists", { do: "Read the support policy, open cases, customers, open bugs and any helpdesk connection, and list what is missing, most needed first." }),
    consider(person("ask-channels", { do: "Ask the founder where customers reach the venture, when each channel is answered and how fast a first reply should come, and draft the support policy's channels and targets.", ask: true, writes: ["support/policy"], raises: ["public-commitment"] }), { why: "Customers need to know where to ask and how fast they will hear back.", when: "The business is in Beachhead or later, or the venture already has customers who ask for help." }),
    consider(person("ask-refunds", { do: "Ask when a customer gets a refund or credit and up to how much, and what must always go to a person, and add it to the draft policy.", ask: true, writes: ["support/policy"], raises: ["legal-or-terms"] }), { why: "Refund rules decide what an agent may grant and what goes to a person.", when: "The business is in Beachhead or later, or the venture already takes payment." }),
    consider(person("ask-open-cases", { do: "Ask which customer questions, problems or complaints are open now, and write one case for each, tagged with a contact reason.", skill: "support-triage", ask: true, writes: ["support/cases/[id]"] }), { why: "Open customer problems should not be lost.", when: "The business is in Beachhead or later, or a customer question, problem or complaint is open now." }),
    generate("summarize", { do: "Tell the founder how many cases are open, which are past the response target, which are complaints, and the most common contact reasons, each count citing the cases." }),
    judge("summarize-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "policy-and-cases", kind: "review", check: "Is the support policy drafted for the founder with channels, targets and a refund rule, and does every open contact the founder named have a case with a kind, a reason and a status?", reviewer: "growth-lead" },
  ],
});
