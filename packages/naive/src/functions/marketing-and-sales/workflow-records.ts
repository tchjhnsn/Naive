// The readers the marketing and sales workflow modules share
// (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md). A code step's body and a step to consider's test are
// Effect programs over these, so nothing judges a rule by reading prose.
//
// They are a copy of the service delivery readers rather than an import, because a function module imports only
// `core` and `engine` and never another function. Moving them into `engine` is not built.
//
// A test is written only when the whole of its `when` is decidable. A test that does not hold settles its step as
// not needed, so a rule that covers half a `when` would skip work a person or an agent must still do.

import { Effect } from "effect";
import { readJson, VentureFs } from "../../core/effect/fs.ts";
import { ventureFile } from "../../core/venture-paths.ts";
import { localDate, now, zoneOf } from "../../platform/clock.ts";
import type { DataMaster, Opportunity, SupportCase, ValidationInterview, Venture } from "../../records/types/records.d.ts";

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

/** The lifecycle order of the `phase` enum in venture.schema.json. marketing-and-sales-code-test.ts holds it to that schema. */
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

/** The business's sales opportunities. */
export const opportunities = Effect.fnUntraced(function* (dir: string) {
  return (yield* recordsIn<Opportunity>(dir, "sales/opportunities")).map((o) => o.record);
});

/** The business's customers. The customer master record declares id, name, summary and party and nothing else. */
export const customers = Effect.fnUntraced(function* (dir: string) {
  return (yield* recordsIn<DataMaster>(dir, "customers")).map((c) => c.record);
});

/** The business's interviews. */
export const interviews = Effect.fnUntraced(function* (dir: string) {
  return (yield* recordsIn<ValidationInterview>(dir, "validation/interviews")).map((i) => i.record);
});

/** The business's support cases. */
export const supportCases = Effect.fnUntraced(function* (dir: string) {
  return (yield* recordsIn<SupportCase>(dir, "support/cases")).map((c) => c.record);
});

/** An opportunity nobody has closed yet: still somewhere between a lead and a negotiation. */
export const open = (o: Opportunity): boolean => o.pipeline_stage !== "won" && o.pipeline_stage !== "lost";

/** An opportunity that was won or lost. */
export const closed = (o: Opportunity): boolean => !open(o);
