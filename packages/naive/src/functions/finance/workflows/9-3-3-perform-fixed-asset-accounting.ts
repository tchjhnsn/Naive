// finance/9-3-3-perform-fixed-asset-accounting as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// 9-3-3-perform-fixed-asset-accounting.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.
//
// scripts/workflow-module.ts wrote this module from that JSON. What has moved from prose into code since: three
// steps to consider carry a test, because the asset register answers each of their sentences on its own. Whether
// to calculate depreciation turns on an asset being in use with a useful life set; whether to fill the asset
// master data turns on the register holding anything; and whether to track assets turns on one being held by
// somebody who is not a founder. No step carries a code body: depreciation needs the method the fixed-asset policy
// sets, which is a person's step here and no record holds, so a rule cannot pick one.

import { Effect } from "effect";
import { code, consider, generate, judge, person, workflow, type StepContext } from "../../../engine/workflow-module.ts";
import { assetsRecorded, readRecord, recordsIn } from "../workflow-rules.ts";
import type { FixedAsset, People } from "../../../records/types/records.d.ts";

/** The assets of the register that are in use, which is the state the register's own `status` names. */
const inUse = Effect.fnUntraced(function* (dir: string) {
  return (yield* recordsIn<FixedAsset>(dir, "assets/register")).map((a) => a.record).filter((a) => a.status === "in-use");
});

/** An asset in use has a useful life set, so there is something to depreciate. */
export const assetInUseWithUsefulLife = Effect.fn("assetInUseWithUsefulLife")(function* (ctx: StepContext) {
  const lived = (yield* inUse(ctx.dir)).filter((a) => typeof a.useful_life_months === "number" && a.useful_life_months > 0);
  if (!lived.length) return { holds: false, why: "no asset in the register is in use with a useful life set, so there is nothing to depreciate" };
  return { holds: true, why: `${lived.length} asset${lived.length === 1 ? " is" : "s are"} in use with a useful life set: ${lived.map((a) => `${a.id} (${a.useful_life_months} months)`).join(", ")}` };
});

/** An asset in use is held by somebody who is no founder of the business, by the people record. */
export const assetHeldByAnother = Effect.fn("assetHeldByAnother")(function* (ctx: StepContext) {
  const people = yield* readRecord<People>(ctx.dir, "people/people.json");
  const founders = new Set((people?.people ?? []).filter((p) => p.founder_file).map((p) => p.id));
  if (!founders.size) return { holds: false, why: "the people record names no founder, so nobody can be told apart from one and no asset is reported as held by another person" };
  const held = (yield* inUse(ctx.dir)).filter((a) => a.custodian && !founders.has(a.custodian));
  if (!held.length) return { holds: false, why: "every asset in use is held by a founder or by nobody, so none is held by another person" };
  return { holds: true, why: `${held.length} asset${held.length === 1 ? " is" : "s are"} held by somebody who is no founder: ${held.map((a) => `${a.id} (${a.custodian})`).join(", ")}` };
});

export default workflow({
  id: "9-3-3-perform-fixed-asset-accounting",
  function: "finance",
  process: "9.3.3",
  title: "Perform fixed-asset accounting",
  goal: "The capitalization rule is set, every asset above it is in the register with the document that bought it and its useful life, and depreciation, improvements and disposals are prepared for the books.",
  measures: ["cost_or_time_saved"],
  trigger: { kind: "request" },
  requires: { meetings: ["finance/intake"] },
  reads: ["assets/register", "assets/leases", "finance/spend", "finance/budget", "money", "purpose/money/summary", "supply-chain/purchase-orders", "legal/obligations"],
  steps: [
    person("fixed-asset-policy", { do: "Draft the rule for what counts as an asset rather than a cost of the month, the amount above which a purchase is capitalized, the useful life for each kind of thing the venture buys and the depreciation method, and ask the founder to confirm it with their accountant.", skill: "perform-general-accounting-and-reporting", activity: "9.3.3.1", ask: true }),
    consider(generate("asset-master-data", { do: "Fill each asset's record from its invoice and order, what it is, when it was bought, what was paid, where it is, who uses it and its useful life, and list every asset with no document behind it.", skill: "perform-general-accounting-and-reporting", activity: "9.3.3.2" }), { why: "An asset with no document behind it cannot be depreciated, insured or sold cleanly.", when: "The venture owns something recorded in the asset register." }, assetsRecorded(false)),
    consider(generate("additions-and-retires", { do: "Record each asset bought and each one disposed of in the period with its amount, date and document, and prepare the entry that takes it onto or off the books.", skill: "perform-general-accounting-and-reporting", activity: "9.3.3.3" }), { why: "An asset bought or scrapped and never recorded leaves the books overstating what the venture owns.", when: "The venture bought or disposed of an asset above the capitalization amount in the period." }),
    consider(generate("adjustments-and-transfers", { do: "Record each improvement, revaluation, move and reassignment with what changed, what it cost and the evidence for any new value, keeping the original cost visible beside it.", skill: "perform-general-accounting-and-reporting", activity: "9.3.3.4" }), { why: "A revaluation with no evidence is a number someone preferred.", when: "An asset was improved, revalued, moved or reassigned in the period." }),
    consider(judge("maintenance-and-repair", { do: "Separate what was spent keeping an asset working, which is a cost of the period, from what was spent making it better or longer-lived, which is added to the asset, and say which test you applied to each.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Separate what was spent keeping an asset working, which is a cost of the period, from what was spent making it better or longer-lived, which is added to the asset, and say which test you applied to each." }], detector: "step-criteria" }, skill: "perform-general-accounting-and-reporting", activity: "9.3.3.5" }), { why: "Treating a repair as an improvement moves this month's cost into next year's books.", when: "The venture paid to maintain or repair an asset in the period." }),
    consider(code("depreciation", { do: "Calculate the period's depreciation for each asset from its cost, its useful life and the method the policy sets, and prepare the entry with the working shown.", skill: "perform-general-accounting-and-reporting", activity: "9.3.3.6" }), { why: "Depreciation is how an asset's cost reaches the period that used it.", when: "An asset in the register is in use and has a useful life set." }, assetInUseWithUsefulLife),
    consider(code("reconcile-asset-ledger", { do: "Reconcile the asset register against the asset figures in the books and list every asset that appears in one and not the other.", skill: "perform-general-accounting-and-reporting", activity: "9.3.3.7" }), { why: "The register and the books drift apart quietly, and only a comparison finds it.", when: "The venture keeps assets in both the asset register and a bookkeeping tool." }),
    consider(judge("track-assets", { do: "Check the assets in the register against what is physically there and who holds each one, and list every asset missing, idle or held by someone no longer with the venture.", judge: { questions: [{ id: "meets", type: "Noul", criteria: "Check the assets in the register against what is physically there and who holds each one, and list every asset missing, idle or held by someone no longer with the venture." }], detector: "step-criteria" }, skill: "perform-general-accounting-and-reporting", activity: "9.3.3.8" }), { why: "An asset held by someone who has left is a loss nobody has written down.", when: "The venture owns assets held by someone other than the founder." }, assetHeldByAnother),
    consider(generate("asset-data-for-reporting", { do: "Assemble the asset figures a tax or regulatory return needs, cost, accumulated depreciation, additions and disposals, and hand them to the founder or their preparer with the records behind each.", skill: "perform-general-accounting-and-reporting", activity: "9.3.3.9" }), { why: "A return that asks about assets asks for figures nobody assembles until it is due.", when: "The venture must file a tax or regulatory return that asks about its assets." }),
    judge("feed-decisions", { do: "Match each finding of this run to the open decision it bears on, and attach it as evidence where the match is sure.", judge: { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }, writes: ["decisions/*"] }),
    generate("feed-decisions-write", { do: "Raise each asset with no document and each idle or missing asset as a decision for the founder, and tell the finance lead which of them changes the venture's reported position most.", writes: ["decisions/*"], raises: ["set-priorities"] }),
  ],
  done_criteria: [
    { id: "records-valid", kind: "conformance", check: "node packages/naive/src/platform/check-records.ts \"$NAIVE_VENTURE\"" },
    { id: "assets-match-documents", kind: "review", check: "Does every asset in the register cite the invoice or order behind it, and is each depreciation figure traceable to the cost, the life and the method the policy sets?", reviewer: "finance-lead" },
  ],
});
