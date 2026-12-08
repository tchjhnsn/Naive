// finance/9-6-3-manage-corporate-credit-cards as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-6-3-manage-corporate-credit-cards.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and
// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's
// sentence states in prose belongs in a body or a test here, written one step at a time.

import { consider, generate, judge, person, workflow } from "../../../engine/workflow-module.ts";

export default workflow({
  id: "9-6-3-manage-corporate-credit-cards",
  function: "finance",
  process: "9.6.3",
  title: "Manage corporate credit cards",
  goal: "Each card the venture holds has a written rule and a limit the founder set, every statement line is matched to a spend entry with its receipt, and no card is ordered, changed or cancelled except by the founder.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["money", "money/[id]", "finance/spend", "finance/spend/[id]", "finance/budget", "purpose/money/summary", "people/team", "it/connections", "legal/obligations"],
  steps: [
    person("card-policy", { do: "Draft the card rule, who may hold one, what it may be used for, the per-transaction and monthly limits and how a receipt is submitted, and bring it to the founder to set.", skill: "process-accounts-payable-and-expense", activity: "9.6.3.1", ask: true, raises: ["spend-money"] }),
    consider(generate("card-requests", { do: "Take each card request with what it is for, the limit asked for and what it would replace, check it against the rule, and hand the founder a recommendation.", skill: "process-accounts-payable-and-expense", activity: "9.6.3.2" }), { why: "A second card is a second place spend can start without anyone seeing it.", when: "Someone other than the founder has asked for a card." }),
    consider(person("order-cards", { do: "Prepare everything the bank's application needs and hand it to the founder, who applies; the agent never opens an account or orders a card.", skill: "process-accounts-payable-and-expense", activity: "9.6.3.3", ask: true, raises: ["move-payment-method"] }), { why: "Opening a card account is a credit agreement in the venture's name.", when: "The founder has approved a card for someone." }),
    judge("manage-card-accounts", { do: "Match every line on each card statement to a spend register entry with its receipt, set the card account's balance from the statement, and list every line nobody can account for.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Match every line on each card statement to a spend register entry with its receipt, set the card account's balance from the statement, and list every line nobody can account for." }], detector: "step-criteria" }, skill: "process-accounts-payable-and-expense", activity: "9.6.3.4", writes: ["money/[id]", "finance/spend/[id]"], raises: ["spend-register-upkeep"] }),
    person("credit-limits", { do: "Prepare the case for each limit change, what the card carries now, what the change would allow and what it exposes if the card is lost, and leave asking the bank to the founder.", skill: "process-accounts-payable-and-expense", activity: "9.6.3.5", ask: true, raises: ["move-payment-method"] }),
    consider(generate("cancel-cards", { do: "List every subscription and recurring charge on the card to be stopped and where each must move first, and hand the founder the order of operations; the agent never cancels a card.", skill: "process-accounts-payable-and-expense", activity: "9.6.3.6", raises: ["move-payment-method"] }), { why: "Cancelling a card before its subscriptions are moved stops services the venture still needs.", when: "A card is unused, compromised, or held by someone no longer with the venture." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise each unaccounted statement line and each card or subscription that should move or stop as a decision for the founder, with the saving and the risk of each.", writes: ["decisions/*"], raises: ["move-payment-method", "cancel-or-downgrade"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "statement-lines-matched", kind: "review", check: "Is every card statement line matched to a spend entry with a receipt or listed as unaccounted for, and was every card order, limit change and cancellation done by the founder?", reviewer: "finance-lead" },
  ],
});
