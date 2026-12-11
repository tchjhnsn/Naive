// Tests the products workflows written as TypeScript modules: the one code body products has (the week's
// touchpoints) and every test a step to consider carries, each run on an in-memory business (MemoryFs) for a case
// that holds and a case that does not, and then over the coaching example venture on disk, the richest business
// Naive ships. Nothing here copies that venture, because a code body and a test only read: a body may not write a
// record (packages/naive/src/engine/workflow-module.ts), so there is nothing a run of these could change.
//
//   node packages/naive/src/functions/products/workflows/products-code-test.ts

import { Effect } from "effect";
import { MemoryFs, NodeFs } from "../../../core/effect/fs.ts";
import { ruledStep, type StepContext } from "../../../engine/workflow-module.ts";
import { aProductInUse } from "../workflow-rules.ts";
import weeklyProductReview, { checkTouchpoints } from "./weekly-product-review.ts";
import { moreThanOneOffering } from "./2-2-3-define-product-service-development-requirements.ts";
import { validationOrAProductInUse } from "./intake.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
const on = <A>(files: Record<string, unknown>, e: Effect.Effect<A, unknown, "naive/VentureFs">): A =>
  Effect.runSync(e.pipe(Effect.provide(MemoryFs(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]))))));
const ctx = (workflow: string, step: string, dir = "/v"): StepContext => ({ dir, workflow, run: "r2", step });

// The coaching example venture, read where it sits, with the real file system.
const coaching = new URL("../../../records/examples/coaching/ventures/steadfast", import.meta.url).pathname;
const live = <A>(e: Effect.Effect<A, unknown, "naive/VentureFs">): A => Effect.runSync(e.pipe(Effect.provide(NodeFs)));

// ---- weekly-product-review check-touchpoints, the one code body.
const touch = (files: Record<string, unknown>) => on(files, checkTouchpoints(ctx("products/weekly-product-review", "check-touchpoints")));
const runs = (at: string) => ({ "/v/.naive/workflow-runs.jsonl": JSON.stringify({ workflow: "products/weekly-product-review", run: "r1", outcome: "done", at }) });
const interview = (id: string, at: string) => ({ [`/v/validation/interviews/${id}.json`]: { id, at } });
const feedback = (id: string, at: string) => ({ [`/v/validation/feedback/${id}.json`]: { id, at } });

const quiet = touch(runs("2026-11-01T00:00:00Z"));
expect("a week with no interview and no session is flagged, and says a call is not counted because no record holds one",
  quiet.ok && /^flagged: 0 interviews and 0 checkpoint sessions since this review last finished on 2026-11-01/.test(quiet.why) && /no record type holds a call/.test(quiet.why), quiet);

const heard = touch({ ...runs("2026-11-01T00:00:00Z"), ...interview("a", "2026-11-04"), ...feedback("b", "2026-11-05T10:00:00Z") });
expect("the week counts the interviews and checkpoint sessions written since the review last finished, and names them",
  heard.ok && /^1 interview and 1 checkpoint session since this review last finished on 2026-11-01/.test(heard.why) && /a \(2026-11-04\), b \(2026-11-05\)/.test(heard.why), heard);

const stale = touch({ ...runs("2026-11-01T00:00:00Z"), ...interview("old", "2026-10-20") });
expect("an interview from before the last finished review is not this week's", stale.ok && /^flagged: 0 interviews/.test(stale.why), stale);

const first = touch(interview("a", "2026-01-02"));
expect("with no earlier run every touchpoint counts and the window says so",
  first.ok && /1 interview and 0 checkpoint sessions since the business began, because this review has not finished a run before/.test(first.why), first);

const ruled = on(runs("2026-11-01T00:00:00Z"), ruledStep(weeklyProductReview, ctx("products/weekly-product-review", "check-touchpoints"), "run:r2/check-touchpoints"));
expect("the runner settles the step as nothing to record, by rule, carrying what the count found",
  ruled?.status === "nothing-to-record" && ruled.engine?.by === "rule" && ruled.engine.declared === "code" && !ruled.failed && /flagged: 0 interviews/.test(ruled.why ?? ""), ruled);
expect("a step the module holds no rule for is left to its engine", on({}, ruledStep(weeklyProductReview, ctx("products/weekly-product-review", "triage-bugs"), "run:r2/triage-bugs")) === null);

// ---- aProductInUse, which 2.2.2 and the intake share.
const idea = { "/v/products/one.json": { id: "one", name: "One", status: "idea" } };
const nobody = on(idea, aProductInUse(ctx("products/2-2-2-generate-new-product-service-concepts", "improvements-to-existing")));
const byProduct = on({ "/v/products/one.json": { id: "one", name: "One", status: "live" } }, aProductInUse(ctx("products/2-2-2-generate-new-product-service-concepts", "improvements-to-existing")));
const byCapability = on({ ...idea, "/v/product/capabilities/c.json": { id: "c", name: "C", status: "live" } }, aProductInUse(ctx("products/2-2-2-generate-new-product-service-concepts", "improvements-to-existing")));
expect("improvements-to-existing holds on a live product or a live capability, and not while everything is an idea",
  !nobody.holds && /nobody uses a product of this business yet/.test(nobody.why) && byProduct.holds && /1 live product \(one\)/.test(byProduct.why) && byCapability.holds && /1 live capability \(c\)/.test(byCapability.why), [nobody, byProduct, byCapability]);

// ---- 2.2.3 bundling-opportunities.
const bundleStep = ctx("products/2-2-3-define-product-service-development-requirements", "bundling-opportunities");
const alone = on(idea, moreThanOneOffering(bundleStep));
const twoProducts = on({ ...idea, "/v/products/two.json": { id: "two", name: "Two", status: "building" } }, moreThanOneOffering(bundleStep));
const withKit = on({ ...idea, "/v/venture.json": { id: "v", kits: ["coaching-kit"] } }, moreThanOneOffering(bundleStep));
const lineupless = on({}, moreThanOneOffering(bundleStep));
expect("bundling holds on a second product or a kit, and not on one product alone or on no lineup at all",
  !alone.holds && /one offering, one \(product\)/.test(alone.why) && twoProducts.holds && /2 offerings/.test(twoProducts.why) && withKit.holds && /coaching-kit \(kit\)/.test(withKit.why) && !lineupless.holds && /no product card and no kit/.test(lineupless.why), [alone, twoProducts, withKit, lineupless]);

// ---- products/intake ask-bugs.
const bugStep = ctx("products/intake", "ask-bugs");
const discovery = on({ "/v/venture.json": { id: "v", phase: "discovery" }, ...idea }, validationOrAProductInUse(bugStep));
const validating = on({ "/v/venture.json": { id: "v", phase: "validation" } }, validationOrAProductInUse(bugStep));
const usedEarly = on({ "/v/venture.json": { id: "v", phase: "discovery" }, "/v/products/one.json": { id: "one", name: "One", status: "live" } }, validationOrAProductInUse(bugStep));
expect("ask-bugs holds in validation or on a live product, and not in discovery with only an idea",
  !discovery.holds && /nobody hits a defect yet/.test(discovery.why) && validating.holds && /which is validation or later/.test(validating.why) && usedEarly.holds && /1 live product \(one\)/.test(usedEarly.why), [discovery, validating, usedEarly]);

// ---- The coaching example venture, read as it sits.
const coachingLive = live(aProductInUse(ctx("products/2-2-2-generate-new-product-service-concepts", "improvements-to-existing", coaching)));
expect("the coaching venture has a live product and live capabilities, so improvements and bugs both hold",
  coachingLive.holds && /1 live product \(coaching\)/.test(coachingLive.why) && /5 live capabilities/.test(coachingLive.why) &&
  live(validationOrAProductInUse(ctx("products/intake", "ask-bugs", coaching))).holds, coachingLive);
const coachingBundle = live(moreThanOneOffering(ctx("products/2-2-3-define-product-service-development-requirements", "bundling-opportunities", coaching)));
expect("the coaching venture has one product card and no kit, so there is nothing to bundle it with",
  !coachingBundle.holds && /one offering, coaching \(product\)/.test(coachingBundle.why), coachingBundle);
const coachingTouch = live(checkTouchpoints(ctx("products/weekly-product-review", "check-touchpoints", coaching)));
expect("the coaching venture has never run this review, so every interview and session it recorded counts",
  coachingTouch.ok && /5 interviews and 2 checkpoint sessions since the business began/.test(coachingTouch.why), coachingTouch);

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passing");
