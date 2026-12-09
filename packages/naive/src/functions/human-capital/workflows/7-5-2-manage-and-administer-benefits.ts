// human-capital/7-5-2-manage-and-administer-benefits as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 7-5-2-manage-and-administer-benefits.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "7-5-2-manage-and-administer-benefits",
  function: "human-capital",
  process: "7.5.2",
  title: "Manage and administer benefits",
  goal: "Each benefit the founder decided on is set up with its provider, who is covered from when, every person's enrolment choice is recorded, each claim is tracked to an answer, and every provider invoice matches who was actually covered.",
  measures: ["compliance_met", "cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["human-capital/intake"] },
  reads: ["people", "people/founders", "finance/budget", "finance/spend", "purpose/money/summary", "legal/obligations", "it/connections", "operations/handoff", "decisions/*"],
  steps: [
    consider(generate("deliver-benefits-program", { do: "Set up each decided benefit with the provider the founder chose: who is covered, from which date, what it costs the venture each month, where the policy document is kept and who at the provider the venture deals with.", skill: "reward-and-retain-employees", activity: "7.5.2.1", raises: ["spend-money"] }), { why: "Nothing is delivered until the founder has chosen a benefit and a provider.", when: "The founder has decided on a benefit and chosen a provider." }),
    consider(person("administer-benefit-enrollment", { do: "Collect each person's enrolment choices from the person themselves, record what they chose and the date, keep the choice itself out of any record that does not need it, and ask the founder for anything that needs a signature.", skill: "reward-and-retain-employees", activity: "7.5.2.2", ask: true }), { why: "Enrolment exists only where a benefit is running.", when: "A benefit is set up and someone is eligible for it." }),
    consider(generate("process-benefits-claims", { do: "Record each claim a person makes with its date and what it concerns, pass it into the provider's own process, track it to an answer, and never judge a claim yourself or look at more of it than the handover needs.", skill: "reward-and-retain-employees", activity: "7.5.2.3" }), { why: "Claims arise only under a running benefit, and the provider decides them.", when: "A person has made a claim under a benefit the venture provides." }),
    consider(generate("reconcile-benefits", { do: "Set each provider's invoice against who was actually covered that month from `people`, and raise every difference with the amount, the month and the person it concerns, for the founder to settle with the provider.", skill: "reward-and-retain-employees", activity: "7.5.2.4", raises: ["spend-money"] }), { why: "Providers bill for people who have left, which only a month-by-month check catches.", when: "A provider has invoiced the venture for a benefit." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, skill: "reward-and-retain-employees", writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Open a decision for every provider invoice difference and every benefit change the founder must make, attach the reconciliation as evidence, and tell the strategy lead what the benefits cost the venture this period.", skill: "reward-and-retain-employees", writes: ["decisions/*"], raises: ["set-priorities", "spend-money"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "coverage-matches-invoices", kind: "review", check: "Does every provider invoice in this run match the people the records show were covered that month, with each difference raised?", reviewer: "strategy-lead" },
  ],
});
