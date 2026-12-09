// Tests the rules the marketing and sales workflow modules hold: the body a code step runs and the test a step to
// consider carries, which says whether its `when` holds (packages/naive/src/engine/workflow-module.ts,
// `ruledStep`). Each one runs on a copy of the coaching example business
// (packages/naive/src/records/examples/coaching) loaded into an in-memory file system, so a pass case is real
// records and a fail case is that copy with one thing changed.
//
// Time is pinned with NAIVE_NOW, because the campaign rule compares a date with today.
//
//   node packages/naive/src/functions/marketing-and-sales/workflows/marketing-and-sales-code-test.ts

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import { MemoryFs } from "../../../core/effect/fs.ts";
import { definitionText, ruledStep, type StepContext, type WorkflowModule } from "../../../engine/workflow-module.ts";
import { PHASES } from "../workflow-records.ts";
import intelligence, { enoughToGroup } from "./3-1-1-perform-customer-and-market-intelligence-analysis.ts";
import channels, { moreThanOneChannel } from "./3-2-4-define-and-manage-channel-strategy.ts";
import forecast, { orderInformation } from "./3-4-1-develop-sales-forecast.ts";
import budgets, { serviceableMarketKnown } from "./3-4-3-establish-overall-sales-budgets.ts";
import measures, { whatTheRecordsCanCount } from "./3-4-5-establish-customer-management-measures.ts";
import campaign, { countResponses } from "./campaign-daily-review.ts";
import intake, { aCustomerExists, sellingAlready } from "./intake.ts";

process.env.TZ = "UTC";
process.env.NAIVE_NOW = "2026-12-08T12:00:00Z";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };

/** The coaching example business as a map of path to text, every file under it, keyed at /v. */
const EXAMPLE = fileURLToPath(new URL("../../../records/examples/coaching/ventures/steadfast", import.meta.url));
const load = (from: string, at: string, into: Record<string, string>): Record<string, string> => {
  for (const name of readdirSync(from)) {
    const path = join(from, name);
    if (statSync(path).isDirectory()) load(path, `${at}/${name}`, into);
    else into[`${at}/${name}`] = readFileSync(path, "utf8");
  }
  return into;
};
const example = load(EXAMPLE, "/v", {});
/** A copy of the example business with some files replaced or, when the value is null, taken away. */
const copy = (changes: Record<string, unknown> = {}): Record<string, string> => {
  const files = { ...example };
  for (const [path, value] of Object.entries(changes)) {
    if (value === null) delete files[path];
    else files[path] = typeof value === "string" ? value : JSON.stringify(value);
  }
  return files;
};
const on = <A>(files: Record<string, string>, e: Effect.Effect<A, unknown, "naive/VentureFs">): A => Effect.runSync(e.pipe(Effect.provide(MemoryFs(files))));
const ctx = (workflow: string, step: string, run = "r2"): StepContext => ({ dir: "/v", workflow: `marketing-and-sales/${workflow}`, run, step });
const read = (path: string): unknown => JSON.parse(example[path] ?? "null");
/** The example business in an earlier phase, so a rule's phase half is out of the way and its record half decides. */
const inPhase = (phase: string) => ({ "/v/venture.json": { ...(read("/v/venture.json") as Record<string, unknown>), phase } });
/** Every opportunity the example business holds, taken away. */
const noOpportunities = { "/v/sales/opportunities/opp-instagram-dayton.json": null, "/v/sales/opportunities/opp-referral-columbus-couple.json": null };
/** Every customer the example business holds, taken away. */
const noCustomers = Object.fromEntries(Object.keys(example).filter((p) => p.startsWith("/v/customers/")).map((p) => [p, null]));
/** One opportunity, for a case the example business does not hold. */
const opp = (o: Record<string, unknown>) => ({ id: "x", title: "x", pipeline_stage: "lead", source: "inbound", created: "2026-12-03T10:00:00Z", value: { amount: 100, currency: "USD", cadence: "one-time" }, ...o });

// ---- The shipped JSON is each module's definition.
const modules: [string, WorkflowModule][] = [
  ["3-1-1-perform-customer-and-market-intelligence-analysis", intelligence],
  ["3-2-4-define-and-manage-channel-strategy", channels],
  ["3-4-1-develop-sales-forecast", forecast],
  ["3-4-3-establish-overall-sales-budgets", budgets],
  ["3-4-5-establish-customer-management-measures", measures],
  ["campaign-daily-review", campaign],
  ["intake", intake],
];
for (const [name, mod] of modules) {
  expect(`${name}.json is the module's definition to the byte`, definitionText(mod) === readFileSync(new URL(`./${name}.json`, import.meta.url), "utf8"));
}

// ---- The phase order the rules compare against is the one venture.schema.json declares.
const schema = JSON.parse(readFileSync(new URL("../../../records/venture.schema.json", import.meta.url), "utf8")) as { properties: { phase: { enum: string[] } } };
expect("the phase order the rules read is venture.schema.json's own enum", JSON.stringify(PHASES) === JSON.stringify(schema.properties.phase.enum), [PHASES, schema.properties.phase.enum]);

// ---- 3-4-1 gather-current-and-historic-order-information: the order history, the months it covers and its gaps.
const orders = on(example, orderInformation(ctx("3-4-1-develop-sales-forecast", "gather-current-and-historic-order-information")));
expect("the order history counts the opportunities, their stages and the months they cover",
  orders.ok && /2 opportunities, 1 closed and 1 open, over 2 months from 2026-10 to 2026-11/.test(orders.why), orders);
expect("each opportunity is listed with its value, source, channel and the dates the records hold",
  /opp-instagram-dayton lost, 499 USD one-time, inbound through Instagram, created 2026-10-02, first answered 2026-10-02/.test(orders.why), orders);
expect("the gap the records always have is named, not filled",
  /an opportunity keeps no history of the stages it moved through/.test(orders.why), orders);
const gappy = on(copy({ "/v/sales/opportunities/old.json": opp({ id: "old", created: "2026-08-04T10:00:00Z", channel: "Instagram" }) }), orderInformation(ctx("3-4-1-develop-sales-forecast", "gather-current-and-historic-order-information")));
expect("a month inside the span that produced no opportunity is named as a gap",
  gappy.ok && /1 month between 2026-08 and 2026-11 produced no opportunity: 2026-09/.test(gappy.why), gappy);
const noOrders = on(copy(noOpportunities), orderInformation(ctx("3-4-1-develop-sales-forecast", "gather-current-and-historic-order-information")));
expect("a business with no opportunity fails the step rather than forecasting from nothing",
  !noOrders.ok && /holds no opportunity, so there is no order history/.test(noOrders.why), noOrders);

// ---- 3-4-5 list-what-the-records-can-count: which customer measures the records answer today.
const can = on(example, whatTheRecordsCanCount(ctx("3-4-5-establish-customer-management-measures", "list-what-the-records-can-count")));
expect("the records can count open cases and last contact over the example's 8 customers",
  can.ok && /over 8 customers, the records can count 2/.test(can.why) && /3 support cases name a customer, 1 of them still open/.test(can.why), can);
expect("revenue cannot be counted while no won opportunity names a customer",
  /no won opportunity names both a customer and a value/.test(can.why), can);
expect("time as a customer names the field that would be needed",
  /no date the relationship began, so this needs a date on the customer record/.test(can.why), can);
const withRevenue = on(copy({ "/v/sales/opportunities/won.json": opp({ id: "won", pipeline_stage: "won", customer: "c-001" }) }), whatTheRecordsCanCount(ctx("3-4-5-establish-customer-management-measures", "list-what-the-records-can-count")));
expect("revenue becomes countable once a won opportunity names a customer and a value",
  withRevenue.ok && /the records can count 3/.test(withRevenue.why) && /1 won opportunity names a customer and a value/.test(withRevenue.why), withRevenue);
const noOne = on(copy(noCustomers), whatTheRecordsCanCount(ctx("3-4-5-establish-customer-management-measures", "list-what-the-records-can-count")));
expect("a business with no customer record fails the step", !noOne.ok && /holds no customer record/.test(noOne.why), noOne);

// ---- campaign-daily-review count-responses: the leads since the open campaign opened, by channel.
const winter = {
  "/v/operations/time-boxes/winter-push.json": {
    id: "winter-push", kind: "campaign", title: "Winter Push", goal: "Bring in at least 10 new clients before the new year.",
    starts: "2026-12-01T05:00:00Z", ends: "2026-12-31T05:00:00Z", status: "active",
    workflows: ["marketing-and-sales/campaign-daily-review"], set_by: { person: "p-maya", at: "2026-11-30T20:00:00Z" }, owner: "p-maya",
  },
  "/v/sales/opportunities/new-answered.json": opp({ id: "new-answered", channel: "Instagram", first_response: "2026-12-03T11:00:00Z" }),
  "/v/sales/opportunities/new-waiting.json": opp({ id: "new-waiting", channel: "client referrals", created: "2026-12-06T09:00:00Z" }),
};
const responses = on(copy(winter), countResponses(ctx("campaign-daily-review", "count-responses")));
expect("the campaign's leads are counted since it opened, by channel, with the replies",
  responses.ok && /since the campaign winter-push opened on 2026-12-01: 2 leads, 1 answered/.test(responses.why)
  && /by channel Instagram 1 lead, 1 answered; client referrals 1 lead, 0 answered/.test(responses.why), responses);
expect("the campaign's goal is set beside the counts and not judged",
  /Beside them, the campaign's goal is "Bring in at least 10 new clients before the new year."/.test(responses.why), responses);
const noGoal = on(copy({ ...winter, "/v/operations/time-boxes/winter-push.json": { ...(JSON.parse(JSON.stringify(winter["/v/operations/time-boxes/winter-push.json"])) as Record<string, unknown>), goal: undefined } }), countResponses(ctx("campaign-daily-review", "count-responses")));
expect("a campaign with no goal is said to have none rather than given one",
  noGoal.ok && /the campaign records no goal to set them against/.test(noGoal.why), noGoal);
const noCampaign = on(example, countResponses(ctx("campaign-daily-review", "count-responses")));
expect("with no campaign open the step fails rather than counting since nothing",
  !noCampaign.ok && /no campaign time box covering marketing-and-sales\/campaign-daily-review is open on 2026-12-08/.test(noCampaign.why), noCampaign);
process.env.NAIVE_NOW = "2027-01-05T12:00:00Z";
expect("a campaign past its end covers nothing, so the step fails there too",
  !on(copy(winter), countResponses(ctx("campaign-daily-review", "count-responses"))).ok);
process.env.NAIVE_NOW = "2026-12-08T12:00:00Z";

// ---- intake: two steps to consider.
const named = on(example, aCustomerExists(ctx("intake", "ask-customers")));
expect("ask-customers holds, because the example business names 8 customers",
  named.holds && /8 named customers: /.test(named.why), named);
const nobody = on(copy(noCustomers), aCustomerExists(ctx("intake", "ask-customers")));
expect("ask-customers does not hold with no customer record", !nobody.holds && /holds no customer record/.test(nobody.why), nobody);

const beachhead = on(example, sellingAlready(ctx("intake", "ask-pipeline")));
expect("ask-pipeline holds on the example business, which is in Beachhead", beachhead.holds && /in beachhead, Validation or later/.test(beachhead.why), beachhead);
const talking = on(copy(inPhase("discovery")), sellingAlready(ctx("intake", "ask-pipeline")));
expect("ask-pipeline holds in Discovery too, because one opportunity is still open",
  talking.holds && /in discovery and 1 opportunity is open: opp-referral-columbus-couple \(proposal\)/.test(talking.why), talking);
const quiet = on(copy({ ...inPhase("discovery"), "/v/sales/opportunities/opp-referral-columbus-couple.json": null }), sellingAlready(ctx("intake", "ask-pipeline")));
expect("ask-pipeline does not hold in Discovery when every opportunity is closed",
  !quiet.holds && /in discovery and no opportunity is open/.test(quiet.why), quiet);

// ---- 3-1-1 identify-market-segments: five records to group.
const enough = on(example, enoughToGroup(ctx("3-1-1-perform-customer-and-market-intelligence-analysis", "identify-market-segments")));
expect("identify-market-segments holds with 14 records to group",
  enough.holds && /14 records to group, five or more: 5 interviews, 8 customers and 1 closed opportunity/.test(enough.why), enough);
const thin = on(copy({ ...noCustomers, ...noOpportunities, "/v/validation/interviews/r-03.json": null, "/v/validation/interviews/r-07.json": null }), enoughToGroup(ctx("3-1-1-perform-customer-and-market-intelligence-analysis", "identify-market-segments")));
expect("identify-market-segments does not hold with three records to group",
  !thin.holds && /3 records to group, fewer than the five this step asks for/.test(thin.why), thin);

// ---- 3-2-4 orchestrate-seamless-customer-experience: more than one channel.
const many = on(example, moreThanOneChannel(ctx("3-2-4-define-and-manage-channel-strategy", "orchestrate-seamless-customer-experience-across-supported-channels")));
expect("the step holds with buyers arriving through two channels",
  many.holds && /buyers arrive through 2 channels: Instagram, client referrals/.test(many.why), many);
const one = on(copy({ "/v/sales/opportunities/opp-referral-columbus-couple.json": null }), moreThanOneChannel(ctx("3-2-4-define-and-manage-channel-strategy", "orchestrate-seamless-customer-experience-across-supported-channels")));
expect("the step does not hold when every opportunity names the same channel",
  !one.holds && /names the same one, Instagram/.test(one.why), one);
const unknown = on(copy(noOpportunities), moreThanOneChannel(ctx("3-2-4-define-and-manage-channel-strategy", "orchestrate-seamless-customer-experience-across-supported-channels")));
expect("the step does not hold when no opportunity names a channel", !unknown.holds && /no opportunity names the channel/.test(unknown.why), unknown);

// ---- 3-4-3 calculate-product-market-share: the serviceable market cell.
const market = read("/v/markets/primary.json") as { cells: Record<string, Record<string, unknown>> };
const estimated = on(example, serviceableMarketKnown(ctx("3-4-3-establish-overall-sales-budgets", "calculate-product-market-share")));
expect("the step holds on an estimated serviceable market, which the step's own words cover",
  estimated.holds && /the serviceable market of market primary is estimated at 9000000 USD a year/.test(estimated.why), estimated);
const unsized = on(copy({ "/v/markets/primary.json": { ...market, cells: { ...market.cells, serviceable_market_usd: { status: "unknown" } } } }), serviceableMarketKnown(ctx("3-4-3-establish-overall-sales-budgets", "calculate-product-market-share")));
expect("the step does not hold on an unknown serviceable market",
  !unsized.holds && /the serviceable market of market primary is unknown/.test(unsized.why), unsized);
const noMarket = on(copy({ "/v/markets/primary.json": null }), serviceableMarketKnown(ctx("3-4-3-establish-overall-sales-budgets", "calculate-product-market-share")));
expect("the step does not hold when the business holds no market record", !noMarket.holds && /holds no market record/.test(noMarket.why), noMarket);

// ---- What the runner does with a body, with a test and with a step that has no rule.
const recorded = on(example, ruledStep(forecast, ctx("3-4-1-develop-sales-forecast", "gather-current-and-historic-order-information"), "run:r2/gather"));
expect("a body that holds settles its step as nothing to record, by rule, with why",
  recorded?.status === "nothing-to-record" && recorded.engine?.by === "rule" && recorded.engine?.declared === "code" && /2 opportunities, 1 closed/.test(recorded.why ?? ""), recorded);
const stopped = on(copy(noOpportunities), ruledStep(forecast, ctx("3-4-1-develop-sales-forecast", "gather-current-and-historic-order-information"), "run:r2/gather"));
expect("a body that does not hold skips its step and says what failed",
  stopped?.status === "skipped" && stopped.failed === stopped.why && /no order history/.test(stopped.why ?? ""), stopped);
const skipped = on(copy(noCustomers), ruledStep(intake, ctx("intake", "ask-customers"), "run:r2/ask-customers"));
expect("a test that does not hold settles the step as not needed, by rule, with why",
  skipped?.status === "not-needed" && skipped.engine?.by === "rule" && /holds no customer record/.test(skipped.why ?? ""), skipped);
expect("a step the module holds no rule for is left to its engine",
  on(example, ruledStep(intake, ctx("intake", "summarize"), "run:r2/summarize")) === null
  && on(example, ruledStep(budgets, ctx("3-4-3-establish-overall-sales-budgets", "calculate-product-revenue"), "run:r2/revenue")) === null);

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passing");
