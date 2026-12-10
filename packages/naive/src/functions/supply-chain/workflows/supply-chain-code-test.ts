// Tests the rules the supply-chain workflow modules carry (../workflow-rules.ts): each one on the coaching example
// venture, which is a real business folder, and on an in-memory business (MemoryFs) for the case the example does
// not hold. It also holds each touched workflow's shipped JSON to its module, and asks `ruledStep` what the runner
// would do with the steps those rules settle.
//
//   node packages/naive/src/functions/supply-chain/workflows/supply-chain-code-test.ts

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import { MemoryFs, NodeFs } from "../../../core/effect/fs.ts";
import { definitionText, ruledStep, type StepContext, type WorkflowModule } from "../../../engine/workflow-module.ts";
import { buildEquipmentFailed, holdsBuildEquipment, usesThirdPartyLogistics } from "../workflow-rules.ts";
import distribution from "./4-1-5-plan-distribution-requirements.ts";
import schedule from "./4-3-1-schedule-production.ts";
import produce from "./4-3-2-produce-assemble-product.ts";
import warehousing from "./4-4-3-operate-warehousing.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };

/** The coaching example venture, a real business folder: eight suppliers, none a 3PL, and two production assets in use. */
const COACHING = fileURLToPath(new URL("../../../records/examples/coaching/ventures/steadfast", import.meta.url));
const onDisk = <A>(e: Effect.Effect<A, unknown, "naive/VentureFs">): A => Effect.runSync(e.pipe(Effect.provide(NodeFs)));
const inMemory = <A>(files: Record<string, unknown>, e: Effect.Effect<A, unknown, "naive/VentureFs">): A =>
  Effect.runSync(e.pipe(Effect.provide(MemoryFs(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]))))));
const ctx = (dir: string, workflow: string, step: string): StepContext => ({ dir, workflow, run: "r1", step });

// ---- Each touched workflow's shipped JSON is still the module's, to the byte.
for (const [id, m] of [["4-1-5-plan-distribution-requirements", distribution], ["4-3-1-schedule-production", schedule], ["4-3-2-produce-assemble-product", produce], ["4-4-3-operate-warehousing", warehousing]] as [string, WorkflowModule][])
  expect(`${id}.json is the module's definition to the byte`, definitionText(m) === readFileSync(new URL(`./${id}.json`, import.meta.url), "utf8"));

// ---- A third party stores, ships or reorders the venture's goods.
const coachingThird = onDisk(usesThirdPartyLogistics(ctx(COACHING, "supply-chain/4-4-3-operate-warehousing", "track-third-party-logistics-storage-and-shipping-performance")));
expect("the coaching venture uses no third-party logistics provider, so the rule does not hold",
  !coachingThird.holds && /no supplier in the list is a warehouse or a logistics provider/.test(coachingThird.why), coachingThird);
const supplier = (id: string, kind: string, status = "approved") => ({ id, name: id, supplies: ["freight"], kind, status });
const withThird = inMemory({ "/v/supply-chain/suppliers/parts.json": supplier("parts", "manufacturer"), "/v/supply-chain/suppliers/store-it.json": supplier("store-it", "warehouse"), "/v/supply-chain/suppliers/old-3pl.json": supplier("old-3pl", "logistics", "retired") },
  usesThirdPartyLogistics(ctx("/v", "supply-chain/4-4-3-operate-warehousing", "track-third-party-logistics-storage-and-shipping-performance")));
expect("an approved warehouse supplier holds the rule, and a retired logistics supplier is left out",
  withThird.holds && /holds 1 third-party logistics provider: store-it \(warehouse\)/.test(withThird.why), withThird);

// ---- The venture holds equipment, tooling or test gear a build depends on.
const coachingKit = onDisk(holdsBuildEquipment(ctx(COACHING, "supply-chain/4-3-2-produce-assemble-product", "report-maintenance-issues")));
expect("the coaching venture's register holds production equipment in use, so the rule holds",
  coachingKit.holds && /2 items of production or lab equipment: camera-kit \(owned, in-use\), squat-rack \(owned, in-use\)/.test(coachingKit.why), coachingKit);
const asset = (id: string, category: string, status = "in-use") => ({ id, name: id, category, holds_data: false, custodian: null, acquired: "2026-01-01", cost: 1, currency: "USD", ownership: "owned", status });
const noKit = inMemory({ "/v/assets/register/laptop.json": asset("laptop", "computer"), "/v/assets/register/old-rig.json": asset("old-rig", "production-equipment", "disposed") },
  holdsBuildEquipment(ctx("/v", "supply-chain/4-3-2-produce-assemble-product", "report-maintenance-issues")));
expect("a register of computers and a disposed rig does not hold the rule",
  !noKit.holds && /holds no production or lab equipment in use/.test(noKit.why), noKit);

// ---- Equipment or tooling a build depends on has failed.
const coachingFailed = onDisk(buildEquipmentFailed(ctx(COACHING, "supply-chain/4-3-1-schedule-production", "request-unplanned-maintenance")));
expect("nothing in the coaching register is in repair, so no equipment has failed",
  !coachingFailed.holds && /no production or lab asset in the register is in repair/.test(coachingFailed.why), coachingFailed);
const broken = inMemory({ "/v/assets/register/press.json": asset("press", "production-equipment", "in-repair"), "/v/assets/register/bench.json": asset("bench", "lab-equipment") },
  buildEquipmentFailed(ctx("/v", "supply-chain/4-3-1-schedule-production", "request-unplanned-maintenance")));
expect("a production asset in repair holds the rule and names it", broken.holds && /marks 1 item in repair: press/.test(broken.why), broken);

// ---- What the runner does with the steps these rules settle.
const ruled = (m: WorkflowModule, workflow: string, step: string) => onDisk(ruledStep(m, ctx(COACHING, workflow, step), `run:r1/${step}`));
const notNeeded = ruled(warehousing, "supply-chain/4-4-3-operate-warehousing", "track-third-party-logistics-storage-and-shipping-performance");
expect("a test that does not hold settles its step as not needed, by rule, with why",
  notNeeded?.status === "not-needed" && notNeeded.engine?.by === "rule" && /no supplier in the list is a warehouse/.test(notNeeded.why ?? ""), notNeeded);
const toEngine = ruled(produce, "supply-chain/4-3-2-produce-assemble-product", "report-maintenance-issues");
expect("a test that holds leaves its step to its engine", toEngine === null);
expect("both steps on the failed-equipment `when` are settled together, the generate step and its citation check",
  ruled(schedule, "supply-chain/4-3-1-schedule-production", "request-unplanned-maintenance")?.status === "not-needed"
  && ruled(schedule, "supply-chain/4-3-1-schedule-production", "request-unplanned-maintenance-check-citations")?.status === "not-needed");
expect("a code step the module holds no body for is left to its engine, so the agent still runs it",
  ruled(distribution, "supply-chain/4-1-5-plan-distribution-requirements", "manage-cost-of-supply") === null
  && ruled(produce, "supply-chain/4-3-2-produce-assemble-product", "manage-raw-material-inventory") === null);

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passing");
