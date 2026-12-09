// finance/intake as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// intake.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "intake",
  function: "finance",
  title: "Learn the venture's money",
  goal: "The venture's accounts, recurring spend and ownership are recorded, and the money summary gives cash, burn and runway with every figure citing the records it came from.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "intake" },
  reads: ["venture", "foundation/telos", "finance/spend", "finance/budget", "money", "governance/ownership"],
  steps: [
    generate("read-what-exists", { do: "Read the money accounts, spend register, budget and ownership record, and list what is missing, most needed first." }),
    consider(person("ask-accounts", { do: "Ask the founder which bank, card and payment accounts the venture uses and their balances today.", ask: true, writes: ["money/[id]"] }), { why: "Balances say how long the money lasts.", when: "A bank, card or payment account in the venture's name already exists." }),
    consider(person("ask-spend", { do: "Ask which subscriptions and recurring costs the venture pays, and draft one spend register entry for each.", ask: true, writes: ["finance/spend/[id]"], raises: ["spend-register-upkeep"] }), { why: "Recurring costs renew whether anyone watches them or not.", when: "The business is in Beachhead or later, or the venture already pays for a subscription or recurring cost." }),
    consider(person("ask-ownership", { do: "Ask who owns the venture and in what shares, and record it; any change to it goes to the founder.", skill: "equity-and-share-classes", ask: true, writes: ["governance/ownership"], raises: ["ownership-or-control"] }), { why: "Who owns the venture decides who must agree to every change of control.", when: "The business is in Scale or later, or anyone besides one founder owns or will own a share, or the venture is an LLC or corporation or takes outside money." }),
    consider(person("draft-budget", { do: "Draft a base budget for the next 12 months from the spend register, the accounts and what the founder expects to earn, one line per category and month, each citing its record or marked as an assumption, and ask the founder to confirm the categories.", skill: "budget-and-runway", ask: true, writes: ["finance/budget/[id]"] }), { why: "A budget shows when the money runs out.", when: "The business is in Beachhead or later, or the venture has spend or accounts to plan." }),
    consider(generate("summarize", { do: "Write the money summary: cash, monthly burn and months of runway projected from the budget, each figure citing the records it came from. Set source to records and as_of to the time you write it, and leave synced_at out, since it is only for a summary that came from a sync.", writes: ["purpose/money/summary"] }), { why: "One money summary lets every function read where money stands.", when: "The business is in Beachhead or later, or the venture has accounts, spend or a budget." }),
    consider(judge("summarize-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }), { why: "One money summary lets every function read where money stands.", when: "The business is in Beachhead or later, or the venture has accounts, spend or a budget." }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "summary-cites", kind: "review", check: "Does every figure in the money summary cite the account or spend entries it came from?", reviewer: "finance-lead" },
  ],
});
