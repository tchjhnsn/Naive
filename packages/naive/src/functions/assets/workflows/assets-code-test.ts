// Tests the rule the assets workflow modules carry (../workflow-rules.ts): on the coaching example venture, which is
// a real business folder, and on an in-memory business (MemoryFs) for the case the example does not hold. It also
// holds the touched workflow's shipped JSON to its module, and asks `ruledStep` what the runner would do.
//
//   node packages/naive/src/functions/assets/workflows/assets-code-test.ts

import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import { MemoryFs, NodeFs } from "../../../core/effect/fs.ts";
import { definitionText, ruledStep, type StepContext } from "../../../engine/workflow-module.ts";
import { needsServicing } from "../workflow-rules.ts";
import maintenance from "./10-3-1-plan-asset-maintenance.ts";
import monthly from "./monthly-asset-review.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };

/** The coaching example venture, a real business folder: two production assets in use, one still under warranty. */
const COACHING = fileURLToPath(new URL("../../../records/examples/coaching/ventures/steadfast", import.meta.url));
const onDisk = <A>(e: Effect.Effect<A, unknown, "naive/VentureFs">): A => Effect.runSync(e.pipe(Effect.provide(NodeFs)));
const inMemory = <A>(files: Record<string, unknown>, e: Effect.Effect<A, unknown, "naive/VentureFs">): A =>
  Effect.runSync(e.pipe(Effect.provide(MemoryFs(Object.fromEntries(Object.entries(files).map(([k, v]) => [k, typeof v === "string" ? v : JSON.stringify(v)]))))));
const ctx = (dir: string, step = "specify-maintenance-policies"): StepContext => ({ dir, workflow: "assets/10-3-1-plan-asset-maintenance", run: "r1", step });

// ---- The shipped JSON is still the module's, to the byte.
expect("10-3-1-plan-asset-maintenance.json is the module's definition to the byte",
  definitionText(maintenance) === readFileSync(new URL("./10-3-1-plan-asset-maintenance.json", import.meta.url), "utf8"));

// ---- Something the venture holds needs servicing.
const coaching = onDisk(needsServicing(ctx(COACHING)));
expect("the coaching venture holds a squat rack and a camera kit, so the rule holds and names them",
  coaching.holds && /2 assets beyond computers and phones \(camera-kit: production-equipment, squat-rack: production-equipment\)/.test(coaching.why), coaching);

const asset = (id: string, category: string, extra: Record<string, unknown> = {}) =>
  ({ id, name: id, category, holds_data: false, custodian: null, acquired: "2026-01-01", cost: 1, currency: "USD", ownership: "owned", status: "in-use", ...extra });
const lease = (id: string, extra: Record<string, unknown> = {}) =>
  ({ id, kind: "premises", counterparty: "a landlord", start: "2026-01-01", end: null, rent: { amount: 1, currency: "USD", cadence: "monthly" }, auto_renews: true, notice_days: 30, personal_guarantee: false, status: "active", ...extra });

const desksOnly = { "/v/assets/register/laptop.json": asset("laptop", "computer"), "/v/assets/register/handset.json": asset("handset", "phone"), "/v/assets/register/old-rack.json": asset("old-rack", "production-equipment", { status: "disposed" }), "/v/assets/leases/desk.json": lease("desk", { kind: "coworking" }) };
const nothing = inMemory(desksOnly, needsServicing(ctx("/v")));
expect("computers, phones, a disposed rack and a lease that names no cover do not hold the rule",
  !nothing.holds && /none beyond a computer or a phone and none under warranty/.test(nothing.why), nothing);
const warranty = inMemory({ ...desksOnly, "/v/assets/register/laptop.json": asset("laptop", "computer", { warranty_end: "2999-01-01" }) }, needsServicing(ctx("/v")));
expect("a computer still under warranty holds the rule on its own", warranty.holds && /1 asset still under warranty \(laptop to 2999-01-01\)/.test(warranty.why), warranty);
const expired = inMemory({ ...desksOnly, "/v/assets/register/laptop.json": asset("laptop", "computer", { warranty_end: "2000-01-01" }) }, needsServicing(ctx("/v")));
expect("a warranty that has run out does not hold the rule", !expired.holds, expired);
const insured = inMemory({ ...desksOnly, "/v/assets/leases/desk.json": lease("desk", { insurance_required: "public liability to 2m" }) }, needsServicing(ctx("/v")));
expect("a live lease that names cover holds the rule on its own", insured.holds && /1 live lease requiring cover \(desk\)/.test(insured.why), insured);
const ended = inMemory({ ...desksOnly, "/v/assets/leases/desk.json": lease("desk", { insurance_required: "public liability to 2m", status: "ended" }) }, needsServicing(ctx("/v")));
expect("an ended lease is not a live one, so its cover does not hold the rule", !ended.holds, ended);

// ---- What the runner does with the step this rule settles.
const onCoaching = onDisk(ruledStep(maintenance, ctx(COACHING), "run:r1/specify-maintenance-policies"));
expect("a test that holds leaves its step to its engine", onCoaching === null);
const skipped = inMemory(desksOnly, ruledStep(maintenance, ctx("/v"), "run:r1/specify-maintenance-policies"));
expect("a test that does not hold settles its step as not needed, by rule, with why",
  skipped?.status === "not-needed" && skipped.engine?.by === "rule" && skipped.engine.declared === "generate" && /nothing on record needs servicing/.test(skipped.why ?? ""), skipped);
expect("a code step the module holds no body for is left to its engine, so the agent still runs it",
  onDisk(ruledStep(monthly, { dir: COACHING, workflow: "assets/monthly-asset-review", run: "r1", step: "check-warranties-and-life" }, "run:r1/check-warranties-and-life")) === null);

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passing");
