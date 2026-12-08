// Tests the rules the service delivery workflow modules hold: the test each step to consider carries, which says
// whether its `when` holds (packages/naive/src/engine/workflow-module.ts, `ruledStep`). Each one runs on a copy of
// the coaching example business (packages/naive/src/records/examples/coaching) loaded into an in-memory file
// system, so a pass case is real records and a fail case is that copy with one thing changed.
//
// Time is pinned with NAIVE_NOW, because every rule here compares a date with today.
//
//   node packages/naive/src/functions/service-delivery/workflows/service-delivery-code-test.ts

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import { MemoryFs } from "../../../core/effect/fs.ts";
import { definitionText, ruledStep, type StepContext, type WorkflowModule } from "../../../engine/workflow-module.ts";
import { PHASES } from "../workflow-records.ts";
import intake, { deliverableDueSoon, engagementRunningOrSigned, sellsAService } from "./intake.ts";
import strategies, { twoEngagementsClosed } from "./5-1-2-develop-service-delivery-strategies.ts";
import assure, { behindOnAPromise } from "./5-3-4-assure-service-delivery-system-service.ts";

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
const ctx = (workflow: string, step: string, run = "r2"): StepContext => ({ dir: "/v", workflow: `service-delivery/${workflow}`, run, step });
const read = (path: string): unknown => JSON.parse(example[path] ?? "null");
/** The example business in an earlier phase, so a rule's phase half is out of the way and its record half decides. */
const inPhase = (phase: string) => ({ "/v/venture.json": { ...(read("/v/venture.json") as Record<string, unknown>), phase } });

// ---- The shipped JSON is each module's definition.
for (const [name, mod] of [["intake", intake], ["5-1-2-develop-service-delivery-strategies", strategies], ["5-3-4-assure-service-delivery-system-service", assure]] as [string, WorkflowModule][]) {
  expect(`${name}.json is the module's definition to the byte`, definitionText(mod) === readFileSync(new URL(`./${name}.json`, import.meta.url), "utf8"));
}

// ---- The phase order the rules compare against is the one venture.schema.json declares.
const schema = JSON.parse(readFileSync(new URL("../../../records/venture.schema.json", import.meta.url), "utf8")) as { properties: { phase: { enum: string[] } } };
expect("the phase order the rules read is venture.schema.json's own enum", JSON.stringify(PHASES) === JSON.stringify(schema.properties.phase.enum), [PHASES, schema.properties.phase.enum]);

// ---- intake: three steps to consider, each "Beachhead or later, or something the records show".
const beachhead = on(example, sellsAService(ctx("intake", "ask-offers")));
expect("ask-offers holds on the example business, which is in Beachhead", beachhead.holds && /in beachhead, Beachhead or later/.test(beachhead.why), beachhead);
const sells = on(copy(inPhase("discovery")), sellsAService(ctx("intake", "ask-offers")));
expect("ask-offers holds in Discovery too, because the business already offers two services",
  sells.holds && /in discovery and already sells a service: 2 offers offered and 2 engagements active/.test(sells.why), sells);
const noOffers = on(copy({ ...inPhase("discovery"), "/v/service-delivery/offers/monthly-coaching.json": null, "/v/service-delivery/offers/twelve-week-reset.json": null, "/v/service-delivery/engagements/james-monthly.json": null, "/v/service-delivery/engagements/priya-founding-cohort.json": null }), sellsAService(ctx("intake", "ask-offers")));
expect("ask-offers does not hold in Discovery with no offer offered and no engagement active",
  !noOffers.holds && /sells no service yet/.test(noOffers.why), noOffers);
const noVenture = on(copy({ ...inPhase("discovery"), "/v/venture.json": null }), sellsAService(ctx("intake", "ask-offers")));
expect("a business with no venture record is read as having reached no phase, and the records decide",
  noVenture.holds && /no phase \(the venture record names none\) and already sells a service/.test(noVenture.why), noVenture);

const signed = on(copy(inPhase("discovery")), engagementRunningOrSigned(ctx("intake", "ask-engagements")));
expect("ask-engagements names the running engagements in Discovery",
  signed.holds && /2 engagements are running or signed: james-monthly, priya-founding-cohort/.test(signed.why), signed);
const closedOnly = on(copy({ ...inPhase("discovery"), "/v/service-delivery/engagements/james-monthly.json": null, "/v/service-delivery/engagements/priya-founding-cohort.json": null }), engagementRunningOrSigned(ctx("intake", "ask-engagements")));
expect("ask-engagements does not hold when the only engagement is closed, signed or not",
  !closedOnly.holds && /holds no engagement that is running or signed, of 1 in all/.test(closedOnly.why), closedOnly);

const dueSoon = on(copy(inPhase("discovery")), deliverableDueSoon(ctx("intake", "open-handoffs")));
expect("open-handoffs holds for the deliverables due inside two weeks of the pinned day",
  dueSoon.holds && /due on or before 2026-12-22: james-monthly\/block-3 due 2026-12-15, james-monthly\/first-review due 2026-12-15, priya-founding-cohort\/block-9 due 2026-12-14/.test(dueSoon.why), dueSoon);
process.env.NAIVE_NOW = "2026-11-01T12:00:00Z";
const nothingDue = on(copy(inPhase("discovery")), deliverableDueSoon(ctx("intake", "open-handoffs")));
expect("open-handoffs does not hold six weeks earlier, when nothing is due inside two weeks",
  !nothingDue.holds && /no deliverable of an engagement it is still working is due on or before 2026-11-15/.test(nothingDue.why), nothingDue);
process.env.NAIVE_NOW = "2026-12-08T12:00:00Z";

// ---- 5-3-4: the venture is behind on a written promise.
const onTime = on(example, behindOnAPromise(ctx("5-3-4-assure-service-delivery-system-service", "tell-the-client")));
expect("tell-the-client does not hold while no deliverable is past its date",
  !onTime.holds && /past its due date on 2026-12-08/.test(onTime.why), onTime);
process.env.NAIVE_NOW = "2026-12-20T12:00:00Z";
const late = on(example, behindOnAPromise(ctx("5-3-4-assure-service-delivery-system-service", "tell-the-client")));
expect("tell-the-client holds once the deliverables are past their date, naming each one and its state",
  late.holds && /3 deliverables are past the date/.test(late.why) && /priya-founding-cohort\/block-9 was due 2026-12-14 and is in-progress/.test(late.why), late);
process.env.NAIVE_NOW = "2026-12-08T12:00:00Z";

// ---- 5-1-2: two or more engagements closed since the procedures were last reviewed.
const oneClosed = on(example, twoEngagementsClosed(ctx("5-1-2-develop-service-delivery-strategies", "review-procedures")));
expect("review-procedures does not hold with one closed engagement and no finished run",
  !oneClosed.holds && /1 engagement has closed and this workflow has never finished/.test(oneClosed.why), oneClosed);
const ended = (id: string, end: string) => ({ id, client: "c-001", title: id, status: "closed", end, deliverables: [{ id: "d", description: "d", acceptance: "a", status: "accepted" }] });
const twoClosed = copy({ "/v/service-delivery/engagements/second.json": ended("second", "2026-10-20") });
const two = on(twoClosed, twoEngagementsClosed(ctx("5-1-2-develop-service-delivery-strategies", "review-procedures")));
expect("review-procedures holds with two closed engagements", two.holds && /2 engagements have closed/.test(two.why), two);
const runs = JSON.stringify({ workflow: "service-delivery/5-1-2-develop-service-delivery-strategies", run: "r1", outcome: "done", at: "2026-10-01T00:00:00Z" });
const reviewed = on({ ...twoClosed, "/v/.naive/workflow-runs.jsonl": runs }, twoEngagementsClosed(ctx("5-1-2-develop-service-delivery-strategies", "review-procedures")));
expect("review-procedures counts only the engagements that closed since the last finished run",
  !reviewed.holds && /1 engagement has closed since this workflow last finished on 2026-10-01/.test(reviewed.why), reviewed);

// ---- What the runner does with a test, and with a step that has no rule.
const ruled = on(copy({ ...inPhase("discovery"), "/v/service-delivery/engagements/james-monthly.json": null, "/v/service-delivery/engagements/priya-founding-cohort.json": null, "/v/service-delivery/offers/monthly-coaching.json": null, "/v/service-delivery/offers/twelve-week-reset.json": null }), ruledStep(intake, ctx("intake", "ask-offers"), "run:r2/ask-offers"));
expect("a test that does not hold settles the step as not needed, by rule, with why",
  ruled?.status === "not-needed" && ruled.engine?.by === "rule" && /sells no service yet/.test(ruled.why ?? ""), ruled);
expect("a step the module holds no rule for is left to its engine",
  on(example, ruledStep(intake, ctx("intake", "summarize"), "run:r2/summarize")) === null
  && on(example, ruledStep(assure, ctx("5-3-4-assure-service-delivery-system-service", "check-against-the-promise"), "run:r2/check")) === null);

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passing");
