// finance/intake as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// intake.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// Every step to consider carries a test, because each one's `when` names the phase or a record: the accounts, the
// spend register, the budget, the ownership record and the venture's own legal form and funding. This workflow has
// no code step: every step of it asks the founder, writes a record or checks citations.

import { Effect } from "effect";
import { consider, generate, judge, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import { atLeast, moneyAccounts, phaseOf, readRecord, recordsIn } from "../workflow-rules.ts";
import type { Budget, Ownership, SpendRegister, Venture } from "../../../records/types/records.d.ts";

/** The legal forms that are a company of their own, which the founder does not own as themselves. */
const COMPANY = new Set(["llc", "s-corp", "c-corp", "benefit-corp", "nonprofit"]);

/** What the business holds of each kind the intake asks after, with the phase it stands in. */
const moneyKept = Effect.fnUntraced(function* (dir: string) {
  return {
    phase: yield* phaseOf(dir),
    accounts: (yield* moneyAccounts(dir)).length,
    spend: (yield* recordsIn<SpendRegister>(dir, "finance/spend")).length,
    budgets: (yield* recordsIn<Budget>(dir, "finance/budget")).length,
  };
});

/** How a phase reads in a sentence. Pure. */
const standing = (phase: string | null): string => (phase === null ? "the business records no phase" : `the business is in ${phase}`);

/** The test of "a bank, card or payment account in the venture's name already exists". */
export const hasAnAccount = Effect.fn("hasAnAccount")(function* (ctx: StepContext) {
  const accounts = yield* moneyAccounts(ctx.dir);
  if (!accounts.length) return { holds: false, why: "the business records no money account, so there is no balance to ask after" };
  return { holds: true, why: `the business records ${accounts.length} money account${accounts.length === 1 ? "" : "s"}` };
});

/** The test of "the business is in Beachhead or later, or the venture already pays for a subscription or recurring cost". */
export const beachheadOrRecurringSpend = Effect.fn("beachheadOrRecurringSpend")(function* (ctx: StepContext) {
  const phase = yield* phaseOf(ctx.dir);
  if (atLeast(phase, "beachhead")) return { holds: true, why: `${standing(phase)}, which is beachhead or later` };
  const recurring = (yield* recordsIn<SpendRegister>(ctx.dir, "finance/spend"))
    .map((r) => r.record)
    .filter((r) => r.cadence !== "one-time" && r.status !== "cancelled");
  if (recurring.length) return { holds: true, why: `${standing(phase)}, and the spend register holds ${recurring.length} recurring cost${recurring.length === 1 ? "" : "s"}: ${recurring.map((r) => `${r.id} (${r.cadence})`).join(", ")}` };
  return { holds: false, why: `${standing(phase)}, which is before beachhead, and the spend register holds no recurring cost` };
});

/**
 * The test of "the business is in Scale or later, or anyone besides one founder owns or will own a share, or the
 * venture is an LLC or corporation or takes outside money".
 */
export const ownershipIsShared = Effect.fn("ownershipIsShared")(function* (ctx: StepContext) {
  const phase = yield* phaseOf(ctx.dir);
  if (atLeast(phase, "scale")) return { holds: true, why: `${standing(phase)}, which is scale or later` };
  const holders = (yield* readRecord<Ownership>(ctx.dir, "governance/ownership.json"))?.holders ?? [];
  const form = (yield* readRecord<Venture>(ctx.dir, "venture.json"))?.form;
  const found = [
    holders.length > 1 ? `${holders.length} holders in the ownership record (${holders.map((h) => h.id).join(", ")})` : "",
    form?.legal_form && COMPANY.has(form.legal_form) ? `a legal form of ${form.legal_form}` : "",
    form?.funding && form.funding !== "bootstrapped" ? `funding of ${form.funding}` : "",
  ].filter(Boolean);
  if (found.length) return { holds: true, why: `${standing(phase)}, and the business records ${found.join(" and ")}` };
  return { holds: false, why: `${standing(phase)}, which is before scale, the ownership record holds ${holders.length} holder${holders.length === 1 ? "" : "s"}, and the venture is neither a company of its own nor funded from outside` };
});

/** The test of "the business is in Beachhead or later, or the venture has spend or accounts to plan". */
export const beachheadOrSomethingToPlan = Effect.fn("beachheadOrSomethingToPlan")(function* (ctx: StepContext) {
  const { phase, accounts, spend } = yield* moneyKept(ctx.dir);
  if (atLeast(phase, "beachhead")) return { holds: true, why: `${standing(phase)}, which is beachhead or later` };
  if (accounts || spend) return { holds: true, why: `${standing(phase)}, and the business records ${accounts} money account${accounts === 1 ? "" : "s"} and ${spend} spend line${spend === 1 ? "" : "s"} to plan` };
  return { holds: false, why: `${standing(phase)}, which is before beachhead, and the business records no account and no spend, so there is nothing to budget` };
});

/** The test of "the business is in Beachhead or later, or the venture has accounts, spend or a budget". */
export const beachheadOrSomethingToSummarize = Effect.fn("beachheadOrSomethingToSummarize")(function* (ctx: StepContext) {
  const { phase, accounts, spend, budgets } = yield* moneyKept(ctx.dir);
  if (atLeast(phase, "beachhead")) return { holds: true, why: `${standing(phase)}, which is beachhead or later` };
  if (accounts || spend || budgets) return { holds: true, why: `${standing(phase)}, and the business records ${accounts} money account${accounts === 1 ? "" : "s"}, ${spend} spend line${spend === 1 ? "" : "s"} and ${budgets} budget${budgets === 1 ? "" : "s"}` };
  return { holds: false, why: `${standing(phase)}, which is before beachhead, and the business records no account, no spend and no budget, so there is nothing to summarize` };
});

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
    consider(person("ask-accounts", { do: "Ask the founder which bank, card and payment accounts the venture uses and their balances today.", ask: true, writes: ["money/[id]"] }), { why: "Balances say how long the money lasts.", when: "A bank, card or payment account in the venture's name already exists." }, hasAnAccount),
    consider(person("ask-spend", { do: "Ask which subscriptions and recurring costs the venture pays, and draft one spend register entry for each.", ask: true, writes: ["finance/spend/[id]"], raises: ["spend-register-upkeep"] }), { why: "Recurring costs renew whether anyone watches them or not.", when: "The business is in Beachhead or later, or the venture already pays for a subscription or recurring cost." }, beachheadOrRecurringSpend),
    consider(person("ask-ownership", { do: "Ask who owns the venture and in what shares, and record it; any change to it goes to the founder.", skill: "equity-and-share-classes", ask: true, writes: ["governance/ownership"], raises: ["ownership-or-control"] }), { why: "Who owns the venture decides who must agree to every change of control.", when: "The business is in Scale or later, or anyone besides one founder owns or will own a share, or the venture is an LLC or corporation or takes outside money." }, ownershipIsShared),
    consider(person("draft-budget", { do: "Draft a base budget for the next 12 months from the spend register, the accounts and what the founder expects to earn, one line per category and month, each citing its record or marked as an assumption, and ask the founder to confirm the categories.", skill: "budget-and-runway", ask: true, writes: ["finance/budget/[id]"] }), { why: "A budget shows when the money runs out.", when: "The business is in Beachhead or later, or the venture has spend or accounts to plan." }, beachheadOrSomethingToPlan),
    consider(generate("summarize", { do: "Write the money summary: cash, monthly burn and months of runway projected from the budget, each figure citing the records it came from. Set source to records and as_of to the time you write it, and leave synced_at out, since it is only for a summary that came from a sync.", writes: ["purpose/money/summary"] }), { why: "One money summary lets every function read where money stands.", when: "The business is in Beachhead or later, or the venture has accounts, spend or a budget." }, beachheadOrSomethingToSummarize),
    consider(judge("summarize-check-citations", { do: "Check that each record the words before cite supports the sentence that cites it, and send back as an open decision any sentence a cited record contradicts or does not hold.", judge: { questions: "packages/naive/src/engine/citation-check.questions.json", detector: "citation-check" }, writes: ["decisions/*"] }), { why: "One money summary lets every function read where money stands.", when: "The business is in Beachhead or later, or the venture has accounts, spend or a budget." }, beachheadOrSomethingToSummarize),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "summary-cites", kind: "review", check: "Does every figure in the money summary cite the account or spend entries it came from?", reviewer: "finance-lead" },
  ],
});
