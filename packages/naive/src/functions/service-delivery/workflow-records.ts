// The readers the service delivery workflow modules share (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md).
// A step to consider carries a test built on these when its `when` is a rule over the business's own records, so
// nothing judges that `when` by reading prose. Each reader is an Effect over VentureFs, so a test runs on a copy of
// a business held in memory.
//
// A test is written only when the whole of its `when` is decidable. A test that does not hold settles its step as
// not needed, so a rule that covers half a `when` would skip work a person or an agent must still do.

import { Effect } from "effect";
import { readJson, VentureFs } from "../../core/effect/fs.ts";
import { ventureFile } from "../../core/venture-paths.ts";
import { localDate, now, zoneOf } from "../../platform/clock.ts";
import { readRuns } from "../../engine/due.ts";
import type { StepContext } from "../../engine/workflow-module.ts";
import type { Engagement, ServiceOffer, Venture } from "../../records/types/records.d.ts";

/** Every JSON record in one logical folder of the business, each with its file name. Unreadable files are left out. */
export const recordsIn = Effect.fnUntraced(function* <T>(dir: string, folder: string, suffix = ".json") {
  const fs = yield* VentureFs;
  const at = ventureFile(dir, folder);
  if (!(yield* fs.exists(at))) return [] as { name: string; record: T }[];
  const out: { name: string; record: T }[] = [];
  for (const name of (yield* fs.list(at)).toSorted()) {
    if (!name.endsWith(suffix)) continue;
    const record = yield* readJson(`${at}/${name}`).pipe(Effect.orElseSucceed((): unknown => null));
    if (record !== null && typeof record === "object") out.push({ name, record: record as T });
  }
  return out;
});

/** The lifecycle order of the `phase` enum in venture.schema.json. service-delivery-code-test.ts holds it to that schema. */
export const PHASES: readonly Venture["phase"][] = Object.freeze(["discovery", "validation", "beachhead", "scale", "platform"]);

/** Whether `phase` is `at` or later. Pure. */
export const reached = (phase: Venture["phase"], at: Venture["phase"]): boolean => PHASES.indexOf(phase) >= PHASES.indexOf(at);

/** The business's phase, or null when it keeps no venture record or that record names no phase Naive knows. */
export const phaseOf = Effect.fnUntraced(function* (dir: string) {
  const v = yield* readJson(ventureFile(dir, "venture.json")).pipe(Effect.orElseSucceed((): unknown => null));
  const phase = v !== null && typeof v === "object" && "phase" in v ? v.phase : null;
  return typeof phase === "string" && (PHASES as readonly string[]).includes(phase) ? (phase as Venture["phase"]) : null;
});

/** How a phase reads in a sentence when the venture record names none. */
export const PHASE_UNKNOWN = "no phase (the venture record names none)";

/** Today as a local date in the business's own zone, the way a person reads a date (packages/naive/src/platform/clock.ts). */
export const today = (dir: string): string => localDate(now(), zoneOf(dir));

/** The business's engagements. */
export const engagements = Effect.fnUntraced(function* (dir: string) {
  return (yield* recordsIn<Engagement>(dir, "service-delivery/engagements")).map((e) => e.record);
});

/** The business's service offers. */
export const offers = Effect.fnUntraced(function* (dir: string) {
  return (yield* recordsIn<ServiceOffer>(dir, "service-delivery/offers")).map((o) => o.record);
});

/** A deliverable the client has not taken yet: one that is neither delivered nor accepted, and was not rejected. */
export const open = (d: Engagement["deliverables"][number]): boolean => d.status === "planned" || d.status === "in-progress";

/** An engagement the venture is still working: neither closed nor cancelled. */
export const running = (e: Engagement): boolean => e.status === "proposed" || e.status === "active" || e.status === "paused";

/** When this workflow last finished a run, or null. The run being verified is left out, as it has not finished. */
export const lastFinished = Effect.fnUntraced(function* (ctx: StepContext) {
  const runs = (yield* readRuns(ctx.dir)).filter((r) => r.workflow === ctx.workflow && r.outcome === "done" && r.run !== ctx.run);
  return runs.length ? runs.map((r) => r.at).toSorted().at(-1) ?? null : null;
});
