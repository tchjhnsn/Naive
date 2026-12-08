// The rules the supply-chain function's workflow modules share (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md).
// A workflow module imports from here so one reading of a record type is written once: a `when` that two workflows
// state in the same words is one rule, not two. Each exported `holds` rule is a `Test` the `consider` builder takes.
// Nothing here writes: a rule reads the business and answers.
//
// It sits beside the workflows rather than in them, because scripts/workflow-json.ts takes every .ts file under
// workflows/ for a workflow module and asks it for a definition.

import { Effect } from "effect";
import { readJson, VentureFs } from "../../core/effect/fs.ts";
import { ventureFile } from "../../core/venture-paths.ts";
import type { StepContext } from "../../engine/workflow-module.ts";
import type { FixedAsset, Supplier } from "../../records/types/records.d.ts";

/** Every JSON record in one logical folder of the business, each with its file name. Unreadable files are left out. */
export const recordsIn = Effect.fnUntraced(function* <T>(dir: string, folder: string) {
  const fs = yield* VentureFs;
  const at = ventureFile(dir, folder);
  if (!(yield* fs.exists(at))) return [] as { name: string; record: T }[];
  const out: { name: string; record: T }[] = [];
  for (const name of (yield* fs.list(at)).toSorted()) {
    if (!name.endsWith(".json")) continue;
    const record = yield* readJson(`${at}/${name}`).pipe(Effect.orElseSucceed((): unknown => null));
    if (record !== null && typeof record === "object") out.push({ name, record: record as T });
  }
  return out;
});

/**
 * The third-party logistics providers the venture uses. The supplier record says what counts: "a third-party
 * logistics provider (3PL) is warehouse or logistics" (supplier.schema.json, `kind`). A candidate has not been
 * approved and a retired one is gone, so neither holds the venture's goods; a suspended one takes no new order but
 * may still be holding what it has.
 */
export const thirdPartyLogistics = Effect.fn("thirdPartyLogistics")(function* (dir: string) {
  return (yield* recordsIn<Supplier>(dir, "supply-chain/suppliers"))
    .map((s) => s.record)
    .filter((s) => (s.kind === "warehouse" || s.kind === "logistics") && s.status !== "candidate" && s.status !== "retired");
});

/** Whether a third party stores, ships or reorders the venture's goods, read from the supplier list. */
export const usesThirdPartyLogistics = Effect.fn("usesThirdPartyLogistics")(function* (ctx: StepContext) {
  const found = yield* thirdPartyLogistics(ctx.dir);
  if (!found.length) return { holds: false, why: "no supplier in the list is a warehouse or a logistics provider, so no third party stores, ships or reorders the venture's goods on record" };
  return { holds: true, why: `the supplier list holds ${found.length} third-party logistics provider${found.length === 1 ? "" : "s"}: ${found.map((s) => `${s.id} (${s.kind ?? "unstated"})`).join(", ")}` };
});

/**
 * The equipment, tooling and test gear a build depends on: the assets the register holds under production or lab
 * equipment that have not been disposed of. The register holds only what the venture owns, leases, was given or
 * borrows, so an asset on it is equipment the venture holds.
 */
export const buildEquipment = Effect.fn("buildEquipment")(function* (dir: string) {
  return (yield* recordsIn<FixedAsset>(dir, "assets/register"))
    .map((a) => a.record)
    .filter((a) => (a.category === "production-equipment" || a.category === "lab-equipment") && a.status !== "disposed");
});

/** Whether the venture holds equipment, tooling or test gear a build depends on. */
export const holdsBuildEquipment = Effect.fn("holdsBuildEquipment")(function* (ctx: StepContext) {
  const found = yield* buildEquipment(ctx.dir);
  if (!found.length) return { holds: false, why: "the asset register holds no production or lab equipment in use, so no build depends on equipment, tooling or test gear on record" };
  return { holds: true, why: `the asset register holds ${found.length} item${found.length === 1 ? "" : "s"} of production or lab equipment: ${found.map((a) => `${a.id} (${a.ownership}, ${a.status})`).join(", ")}` };
});

/** Whether equipment or tooling a build depends on has failed: the register marks it in repair. */
export const buildEquipmentFailed = Effect.fn("buildEquipmentFailed")(function* (ctx: StepContext) {
  const found = (yield* buildEquipment(ctx.dir)).filter((a) => a.status === "in-repair");
  if (!found.length) return { holds: false, why: "no production or lab asset in the register is in repair, so no equipment or tooling a build depends on has failed on record" };
  return { holds: true, why: `the asset register marks ${found.length} item${found.length === 1 ? "" : "s"} in repair: ${found.map((a) => a.id).join(", ")}` };
});
