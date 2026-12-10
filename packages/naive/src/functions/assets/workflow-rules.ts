// The rules the assets function's workflow modules share (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md).
// A workflow module imports from here so one reading of a record type is written once. Each exported `holds` rule
// is a `Test` the `consider` builder takes. Nothing here writes: a rule reads the business and answers.
//
// It sits beside the workflows rather than in them, because scripts/workflow-json.ts takes every .ts file under
// workflows/ for a workflow module and asks it for a definition.

import { Effect } from "effect";
import { readJson, VentureFs } from "../../core/effect/fs.ts";
import { ventureFile } from "../../core/venture-paths.ts";
import type { StepContext } from "../../engine/workflow-module.ts";
import { now } from "../../platform/clock.ts";
import type { FixedAsset, Lease } from "../../records/types/records.d.ts";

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

/** The assets the register holds that have not been disposed of. */
export const assetsHeld = Effect.fn("assetsHeld")(function* (dir: string) {
  return (yield* recordsIn<FixedAsset>(dir, "assets/register")).map((a) => a.record).filter((a) => a.status !== "disposed");
});

/** The leases the venture is still on the hook for: active, or ended but still running out its notice. */
export const leasesHeld = Effect.fn("leasesHeld")(function* (dir: string) {
  return (yield* recordsIn<Lease>(dir, "assets/leases")).map((l) => l.record).filter((l) => l.status === "active" || l.status === "notice-given");
});

/**
 * Whether anything the venture holds needs servicing: equipment beyond computers and phones, a lease that names
 * cover the venture must hold, or an asset still under warranty, which a maker's warranty usually makes conditional
 * on service. Each is read from a record; nothing here is a judgment about a thing the register does not hold.
 */
export const needsServicing = Effect.fn("needsServicing")(function* (ctx: StepContext) {
  const today = now().toISOString().slice(0, 10);
  const assets = yield* assetsHeld(ctx.dir);
  const beyond = assets.filter((a) => a.category !== "computer" && a.category !== "phone");
  const warranted = assets.filter((a) => typeof a.warranty_end === "string" && a.warranty_end >= today);
  const insured = (yield* leasesHeld(ctx.dir)).filter((l) => typeof l.insurance_required === "string" && l.insurance_required.length > 0);
  const found: string[] = [];
  if (beyond.length) found.push(`${beyond.length} asset${beyond.length === 1 ? "" : "s"} beyond computers and phones (${beyond.map((a) => `${a.id}: ${a.category}`).join(", ")})`);
  if (warranted.length) found.push(`${warranted.length} asset${warranted.length === 1 ? "" : "s"} still under warranty (${warranted.map((a) => `${a.id} to ${a.warranty_end}`).join(", ")})`);
  if (insured.length) found.push(`${insured.length} live lease${insured.length === 1 ? "" : "s"} requiring cover (${insured.map((l) => l.id).join(", ")})`);
  if (!found.length) return { holds: false, why: `the register holds ${assets.length} asset${assets.length === 1 ? "" : "s"}, none beyond a computer or a phone and none under warranty on ${today}, and no live lease requires cover, so nothing on record needs servicing` };
  return { holds: true, why: `what needs servicing on record: ${found.join("; ")}` };
});
