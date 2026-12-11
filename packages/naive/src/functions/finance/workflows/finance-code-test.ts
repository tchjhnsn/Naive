// Tests the finance workflows written as TypeScript modules: the one code body finance has (the tax-compliance
// monitor) and every test a step to consider carries, each run on an in-memory business (MemoryFs) for a case that
// holds and a case that does not, and then over the coaching example venture on disk, the richest business Naive
// ships. Nothing here copies that venture, because a code body and a test only read: a body may not write a record
// (packages/naive/src/engine/workflow-module.ts), so there is nothing a run of these could change.
//
//   node packages/naive/src/functions/finance/workflows/finance-code-test.ts

import { Effect } from "effect";
import { MemoryFs, NodeFs } from "../../../core/effect/fs.ts";
import { ruledStep, type StepContext } from "../../../engine/workflow-module.ts";
import { atLeast, currencies, moreThanOneCurrency, assetsRecorded } from "../workflow-rules.ts";
import processTaxes, { monitorTaxCompliance } from "./9-9-2-process-taxes.ts";
import { assetHeldByAnother, assetInUseWithUsefulLife } from "./9-3-3-perform-fixed-asset-accounting.ts";
import { hasABoard, outsideHoldersOrAFiling } from "./9-3-4-perform-financial-reporting.ts";
import { beachheadOrRecurringSpend, beachheadOrSomethingToPlan, beachheadOrSomethingToSummarize, hasAnAccount, ownershipIsShared } from "./intake.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
const on = <A>(files: Record<string, unknown>, e: Effect.Effect<A, unknown, "naive/VentureFs">): A =>
  Effect.runSync(e.pipe(Effect.provide(MemoryFs(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]))))));
const ctx = (workflow: string, step: string, dir = "/v"): StepContext => ({ dir, workflow, run: "r2", step });
const today = new Date().toISOString().slice(0, 10);
const day = (offset: number): string => new Date(Date.now() + offset * 86400000).toISOString().slice(0, 10);

// The coaching example venture, read where it sits, with the real file system.
const coaching = new URL("../../../records/examples/coaching/ventures/steadfast", import.meta.url).pathname;
const live = <A>(e: Effect.Effect<A, unknown, "naive/VentureFs">): A => Effect.runSync(e.pipe(Effect.provide(NodeFs)));

// ---- atLeast, the phase comparison every intake test rests on.
expect("atLeast puts the phases in order and reads a business with no phase as earlier than every one",
  atLeast("beachhead", "beachhead") && atLeast("platform", "validation") && !atLeast("discovery", "beachhead") && !atLeast(null, "discovery"));

// ---- 9.9.2 monitor-tax-compliance, the one code body.
const obligation = (id: string, over: Record<string, unknown>) => ({ [`/v/legal/obligations/${id}.json`]: { id, kind: "tax", authority: "IRS", due_date: day(400), prep_days: 7, cure: "late-fee", status: "upcoming", ...over } });
const taxes = (files: Record<string, unknown>) => on(files, monitorTaxCompliance(ctx("finance/9-9-2-process-taxes", "monitor-tax-compliance")));

const none = taxes({});
expect("with no obligation recorded the monitor reports there is no deadline to check, and says registration is not checked",
  none.ok && /no tax or filing obligation/.test(none.why) && /registration is not checked/.test(none.why), none);

const clear = taxes(obligation("annual", {}));
expect("an obligation due far off and outside its preparation time is not flagged",
  clear.ok && /1 tax and filing obligation checked/.test(clear.why) && /none is late/.test(clear.why), clear);

const late = taxes({ ...obligation("q4", { due_date: day(-3), status: "upcoming" }) });
expect("an obligation past its due date and not met is flagged with what a miss costs",
  late.ok && /1 flagged/.test(late.why) && new RegExp(`q4 was due ${day(-3)} and is still upcoming`).test(late.why) && /a late fee, fee/.test(late.why) === false && /late fee, owed to IRS/.test(late.why), late);

const soon = taxes(obligation("prep", { due_date: day(3), prep_days: 10 }));
expect("an obligation whose preparation time has already started is flagged",
  soon.ok && /its preparation is already due/.test(soon.why), soon);

const missed = taxes(obligation("gone", { status: "missed", cure: "not-curable", fee: { amount: 500, currency: "USD" } }));
expect("an obligation recorded as missed is flagged with its fee and that it cannot be cured",
  missed.ok && /recorded as missed/.test(missed.why) && /a miss that cannot be cured, fee 500 USD/.test(missed.why), missed);

const unproven = taxes(obligation("met", { status: "met" }));
expect("an obligation recorded as met that names no evidence is flagged", unproven.ok && /names no evidence/.test(unproven.why), unproven);

const skipped = taxes(obligation("na", { status: "not-applicable", due_date: day(-100) }));
expect("an obligation the business marked not applicable is not watched", skipped.ok && /no tax or filing obligation/.test(skipped.why), skipped);

const ruled = on(obligation("q4", { due_date: day(-3) }), ruledStep(processTaxes, ctx("finance/9-9-2-process-taxes", "monitor-tax-compliance"), "run:r2/monitor-tax-compliance"));
expect("the runner settles the step as nothing to record, by rule, carrying what the monitor found",
  ruled?.status === "nothing-to-record" && ruled.engine?.by === "rule" && ruled.engine.declared === "code" && !ruled.failed && /1 flagged/.test(ruled.why ?? ""), ruled);

// ---- The currency test, which four steps to consider share.
const one = on({ "/v/finance/spend/a.json": { id: "a", currency: "USD" } }, moreThanOneCurrency(ctx("finance/9-10-1-monitor-international-rates", "record-the-rates")));
expect("one currency across the records does not hold, and the sentence names it and where it was read",
  !one.holds && /every amount the business records is in USD \(the spend register\)/.test(one.why), one);
const two = on({ "/v/finance/spend/a.json": { id: "a", currency: "USD" }, "/v/money/b.json": { id: "b", balance: { currency: "EUR" } }, "/v/money/_summary.json": { currency: "GBP" } },
  moreThanOneCurrency(ctx("finance/9-10-1-monitor-international-rates", "record-the-rates")));
expect("two currencies hold, and the derived money summary is not counted as an account",
  two.holds && /2 currencies: EUR \(the money accounts\); USD \(the spend register\)/.test(two.why), two);
const noCurrency = on({}, moreThanOneCurrency(ctx("finance/9-10-1-monitor-international-rates", "record-the-rates")));
expect("a business that records no amount at all does not hold, and says there is none to measure", !noCurrency.holds && /no account, spend line/.test(noCurrency.why), noCurrency);

// ---- 9.3.3 and 9.1.4, the asset tests.
const asset = (id: string, over: Record<string, unknown> = {}) => ({ [`/v/assets/register/${id}.json`]: { id, name: id, custodian: "p-maya", status: "in-use", useful_life_months: 48, ...over } });
const empty = on({}, assetsRecorded(true)(ctx("finance/9-1-4-perform-cost-management", "asset-utilization")));
expect("with neither register holding anything there is no asset to work on", !empty.holds && /hold nothing/.test(empty.why) && /lease register/.test(empty.why), empty);
const leased = on({ "/v/assets/leases/van.json": { id: "van" } }, assetsRecorded(true)(ctx("finance/9-1-4-perform-cost-management", "asset-utilization")));
expect("a lease alone holds for the step that asks about both registers", leased.holds && /1 in the lease register/.test(leased.why), leased);
const leasedOnly = on({ "/v/assets/leases/van.json": { id: "van" } }, assetsRecorded(false)(ctx("finance/9-3-3-perform-fixed-asset-accounting", "asset-master-data")));
expect("a lease alone does not hold for the step that asks only about what the venture owns", !leasedOnly.holds && !/lease register/.test(leasedOnly.why), leasedOnly);

const lived = on(asset("rack"), assetInUseWithUsefulLife(ctx("finance/9-3-3-perform-fixed-asset-accounting", "depreciation")));
const unlived = on(asset("rack", { useful_life_months: 0 }), assetInUseWithUsefulLife(ctx("finance/9-3-3-perform-fixed-asset-accounting", "depreciation")));
expect("depreciation's test holds for an asset in use with a useful life and not for one without",
  lived.holds && /rack \(48 months\)/.test(lived.why) && !unlived.holds && /nothing to depreciate/.test(unlived.why), [lived, unlived]);

const people = { "/v/people/people.json": { people: [{ id: "p-maya", name: "Maya", founder_file: "founders/maya.md" }, { id: "p-daniel", name: "Daniel" }] } };
const byFounder = on({ ...people, ...asset("rack") }, assetHeldByAnother(ctx("finance/9-3-3-perform-fixed-asset-accounting", "track-assets")));
const byOther = on({ ...people, ...asset("rack", { custodian: "p-daniel" }) }, assetHeldByAnother(ctx("finance/9-3-3-perform-fixed-asset-accounting", "track-assets")));
expect("track-assets holds only when an asset in use is held by somebody the people record does not mark a founder",
  !byFounder.holds && byOther.holds && /rack \(p-daniel\)/.test(byOther.why), [byFounder, byOther]);
const noFounder = on(asset("rack"), assetHeldByAnother(ctx("finance/9-3-3-perform-fixed-asset-accounting", "track-assets")));
expect("with no founder recorded the test does not hold and says why rather than guessing", !noFounder.holds && /names no founder/.test(noFounder.why), noFounder);

// ---- 9.3.4, the reporting tests.
const board = on({ "/v/governance/board.json": { boards: [{ id: "b", kind: "formal", seats: [{ id: "s1", type: "founder", appointed_by: "board" }] }] } }, hasABoard(ctx("finance/9-3-4-perform-financial-reporting", "board-statements")));
const noBoard = on({ "/v/governance/board.json": { boards: [] } }, hasABoard(ctx("finance/9-3-4-perform-financial-reporting", "board-statements")));
expect("board-statements holds with a board recorded and not with an empty board record",
  board.holds && /b \(formal, 1 seat\)/.test(board.why) && !noBoard.holds && /holds no board/.test(noBoard.why), [board, noBoard]);

const inside = { "/v/governance/ownership.json": { holders: [{ id: "p-maya", name: "Maya", kind: "founder" }] } };
const filings = (files: Record<string, unknown>) => on(files, outsideHoldersOrAFiling(ctx("finance/9-3-4-perform-financial-reporting", "filings-and-shareholder-reports")));
const closelyHeld = filings(inside);
const outside = filings({ "/v/governance/ownership.json": { holders: [{ id: "p-maya", name: "Maya", kind: "founder" }, { id: "angel", name: "An angel", kind: "investor" }] } });
const owed = filings({ ...inside, "/v/legal/obligations/f.json": { id: "form-1099", kind: "filing", authority: "IRS", status: "upcoming" } });
expect("filings holds for an outside holder or a filing obligation, and not for a business that has neither",
  !closelyHeld.holds && /every holder in the ownership record is of the venture/.test(closelyHeld.why) && outside.holds && /angel, investor/.test(outside.why) && owed.holds && /1 filing obligation \(form-1099\)/.test(owed.why), [closelyHeld, outside, owed]);

// ---- finance/intake.
const account = { "/v/money/checking.json": { id: "checking", balance: { currency: "USD", amount: 100 } } };
const hasOne = on(account, hasAnAccount(ctx("finance/intake", "ask-accounts")));
const hasNone = on({ "/v/money/_summary.json": { currency: "USD" } }, hasAnAccount(ctx("finance/intake", "ask-accounts")));
expect("ask-accounts holds with a money account and not with the derived summary alone",
  hasOne.holds && /1 money account/.test(hasOne.why) && !hasNone.holds, [hasOne, hasNone]);

const early = { "/v/venture.json": { id: "v", phase: "discovery" } };
const spendStep = ctx("finance/intake", "ask-spend");
const byPhase = on({ "/v/venture.json": { id: "v", phase: "beachhead" } }, beachheadOrRecurringSpend(spendStep));
const byRecurring = on({ ...early, "/v/finance/spend/a.json": { id: "a", cadence: "monthly", status: "active" } }, beachheadOrRecurringSpend(spendStep));
const neither = on({ ...early, "/v/finance/spend/a.json": { id: "a", cadence: "one-time", status: "active" } }, beachheadOrRecurringSpend(spendStep));
expect("ask-spend holds in beachhead or on a recurring cost, and not in discovery with only a one-time cost",
  byPhase.holds && /which is beachhead or later/.test(byPhase.why) && byRecurring.holds && /a \(monthly\)/.test(byRecurring.why) && !neither.holds && /no recurring cost/.test(neither.why), [byPhase, byRecurring, neither]);

const ownStep = ctx("finance/intake", "ask-ownership");
const soleProp = on({ ...early, "/v/venture.json": { id: "v", phase: "discovery", form: { legal_form: "sole-prop", funding: "bootstrapped" } }, "/v/governance/ownership.json": { holders: [{ id: "p-maya", name: "Maya", kind: "founder" }] } }, ownershipIsShared(ownStep));
const anLlc = on({ "/v/venture.json": { id: "v", phase: "discovery", form: { legal_form: "llc" } } }, ownershipIsShared(ownStep));
const funded = on({ "/v/venture.json": { id: "v", phase: "discovery", form: { legal_form: "sole-prop", funding: "angel" } } }, ownershipIsShared(ownStep));
const shared = on({ "/v/venture.json": { id: "v", phase: "discovery" }, "/v/governance/ownership.json": { holders: [{ id: "a", name: "A", kind: "founder" }, { id: "b", name: "B", kind: "founder" }] } }, ownershipIsShared(ownStep));
expect("ask-ownership holds for a company, outside funding or a second holder, and not for one bootstrapped sole proprietor",
  !soleProp.holds && /neither a company of its own nor funded from outside/.test(soleProp.why) && anLlc.holds && /a legal form of llc/.test(anLlc.why) && funded.holds && /funding of angel/.test(funded.why) && shared.holds && /2 holders/.test(shared.why), [soleProp, anLlc, funded, shared]);

const planStep = ctx("finance/intake", "draft-budget");
const nothingToPlan = on(early, beachheadOrSomethingToPlan(planStep));
const somethingToPlan = on({ ...early, ...account }, beachheadOrSomethingToPlan(planStep));
expect("draft-budget holds once the business records an account and not in discovery with nothing",
  !nothingToPlan.holds && /nothing to budget/.test(nothingToPlan.why) && somethingToPlan.holds && /1 money account/.test(somethingToPlan.why), [nothingToPlan, somethingToPlan]);

const sumStep = ctx("finance/intake", "summarize");
const nothingToSum = on(early, beachheadOrSomethingToSummarize(sumStep));
const budgeted = on({ ...early, "/v/finance/budget/2027.json": { id: "2027" } }, beachheadOrSomethingToSummarize(sumStep));
expect("summarize holds once the business records a budget and not in discovery with nothing",
  !nothingToSum.holds && /nothing to summarize/.test(nothingToSum.why) && budgeted.holds && /1 budget/.test(budgeted.why), [nothingToSum, budgeted]);

// ---- The coaching example venture, read as it sits.
const found = live(currencies(coaching));
expect("the coaching venture records one currency", found.size === 1 && found.has("USD"), [...found]);
expect("the coaching venture is in beachhead, so every intake step to consider holds",
  live(beachheadOrRecurringSpend(ctx("finance/intake", "ask-spend", coaching))).holds &&
  live(beachheadOrSomethingToPlan(ctx("finance/intake", "draft-budget", coaching))).holds &&
  live(beachheadOrSomethingToSummarize(ctx("finance/intake", "summarize", coaching))).holds);
expect("the coaching venture has money accounts and is an LLC", live(hasAnAccount(ctx("finance/intake", "ask-accounts", coaching))).holds && live(ownershipIsShared(ctx("finance/intake", "ask-ownership", coaching))).holds);
expect("the coaching venture has assets in use with a useful life, all held by its founder",
  live(assetsRecorded(false)(ctx("finance/9-3-3-perform-fixed-asset-accounting", "asset-master-data", coaching))).holds &&
  live(assetInUseWithUsefulLife(ctx("finance/9-3-3-perform-fixed-asset-accounting", "depreciation", coaching))).holds &&
  !live(assetHeldByAnother(ctx("finance/9-3-3-perform-fixed-asset-accounting", "track-assets", coaching))).holds);
expect("the coaching venture has no board and one filing obligation",
  !live(hasABoard(ctx("finance/9-3-4-perform-financial-reporting", "board-statements", coaching))).holds &&
  live(outsideHoldersOrAFiling(ctx("finance/9-3-4-perform-financial-reporting", "filings-and-shareholder-reports", coaching))).holds);
const coachingTaxes = live(monitorTaxCompliance(ctx("finance/9-9-2-process-taxes", "monitor-tax-compliance", coaching)));
expect("the tax monitor reads the coaching venture's three obligations and reports against today",
  coachingTaxes.ok && new RegExp(`3 tax and filing obligations checked against ${today}`).test(coachingTaxes.why), coachingTaxes);

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passing");
