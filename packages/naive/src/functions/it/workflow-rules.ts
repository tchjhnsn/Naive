// The rules IT's workflow modules run (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md): the helpers a step's
// test reads the business with, and the three rules every one of them keeps.
//
// A code body writes no record. A write goes through the router like any other step's, and no router entry is open
// to a body, so a step whose sentence records something keeps its agent and carries no body here.
//
// A step's test says the step is not needed only when its `when` is certainly false. Where no record can answer part
// of a `when`, the test holds and the step goes to its engine, because a test that guessed false would drop work
// nobody asked it to drop. A count read from the records is used only where the records can only overstate it: the
// business cannot pay for more outside systems than it has vendors, nor keep its records in more systems than it has
// connections, so "three or fewer" read that way is certainly three or fewer.
//
// Naive ships no threshold. Every number here is one its step's own sentence states, or one a record holds.

import { Effect } from "effect";
import type { IoError } from "../../core/effect/errors.ts";
import { readJson, VentureFs } from "../../core/effect/fs.ts";
import { ventureFile } from "../../core/venture-paths.ts";
import { readRuns } from "../../engine/due.ts";
import type { StepContext } from "../../engine/workflow-module.ts";
import { loadPhases } from "../../phases/phases.ts";
import type { Connection, SpendRegister, SupportCase, Venture } from "../../records/types/records.d.ts";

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

/** One JSON record of the business by its logical path, or null when it is missing or unreadable. */
export const recordAt = Effect.fnUntraced(function* <T>(dir: string, path: string) {
  const fs = yield* VentureFs;
  const at = ventureFile(dir, path);
  if (!(yield* fs.exists(at))) return null;
  const record = yield* readJson(at).pipe(Effect.orElseSucceed((): unknown => null));
  return record !== null && typeof record === "object" ? (record as T) : null;
});

/** Every connection the business holds, whatever its status. */
export const connectionsOf = (dir: string): Effect.Effect<Connection[], IoError, "naive/VentureFs"> =>
  Effect.map(recordsIn<Connection>(dir, "it/connections"), (all) => all.map((c) => c.record));

/** The connections a person has not revoked: declared, connected or failing. */
export const liveConnections = (dir: string): Effect.Effect<Connection[], IoError, "naive/VentureFs"> =>
  Effect.map(connectionsOf(dir), (all) => all.filter((c) => (c.status ?? "declared") !== "revoked"));

/** Every spend line the business has not cancelled. */
export const activeSpend = (dir: string): Effect.Effect<SpendRegister[], IoError, "naive/VentureFs"> =>
  Effect.map(recordsIn<SpendRegister>(dir, "finance/spend"), (all) => all.map((s) => s.record).filter((s) => s.status !== "cancelled"));

/** Every support case the business holds. */
export const casesOf = (dir: string): Effect.Effect<SupportCase[], IoError, "naive/VentureFs"> =>
  Effect.map(recordsIn<SupportCase>(dir, "support/cases"), (all) => all.map((c) => c.record));

/** When this workflow last finished a run before this one, or null. */
export const sinceLastRun = Effect.fnUntraced(function* (ctx: StepContext) {
  const runs = (yield* readRuns(ctx.dir)).filter((r) => r.workflow === ctx.workflow && r.outcome === "done" && r.run !== ctx.run);
  return runs.length ? runs.map((r) => r.at).toSorted().at(-1) ?? null : null;
});

/**
 * Whether the business stands at `phase` or later, and null when it cannot be read: the business names no phase, or
 * the phase modules cannot be listed. A caller reads null as unknown and never as no.
 */
export const atPhaseOrLater = Effect.fnUntraced(function* (dir: string, phase: string) {
  const venture = yield* recordAt<Venture>(dir, "venture.json");
  const order = (yield* loadPhases().pipe(Effect.orElseSucceed((): { id: string }[] => []))).map((p) => p.id);
  const standing = order.indexOf(venture?.phase ?? "");
  const asked = order.indexOf(phase);
  return standing < 0 || asked < 0 ? null : standing >= asked;
});
