// The canonical core (Torian, 2026-10-30: an opinionated schema, swappable frameworks for thinking).
// Goals, requirements, exit criteria and constraints are framework-neutral records under foundation/.
// Core code reads them through here, never a framework's own record. A venture not yet migrated by
// telos-to-goals is read through its frameworks' adapters as a fallback, so nothing breaks before it upgrades.
//
//   goals(dir)             every canonical goal
//   exitCriteria(dir, ph)  { file, criteria, source } for a phase: canonical, else the telos fallback
//   scale(dir)             the venture's scale goal's value, else the ambition-tier fallback
//   measures(dir)          every goal's measures, else the unmigrated telos's measures
//   telosRecord(dir)       where the telos is held and its status (an Effect over VentureFs)

import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { Effect } from "effect";
import { VentureFs, readJson } from "../core/effect/fs.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { telosExitCriteria, telosMeasures } from "../../../../frameworks/telos/adapter.ts";
import { ambitionOf } from "../../../../frameworks/ambition-tier/adapter.ts";
import type { ExitCriteria, Goal, Requirement, Telos, Venture } from "../records/types/records.d.ts";

const load = (f: string) => JSON.parse(readFileSync(f, "utf8"));
const collection = (dir: string, rel: string): { file: string; rec: unknown }[] => { const d = ventureFile(dir, rel); return existsSync(d) ? readdirSync(d).filter((f) => f.endsWith(".json")).sort().map((f) => ({ file: `${rel}/${f}`, rec: load(join(d, f)) })) : []; };

const PHASES = ["discovery", "validation", "beachhead", "scale", "platform"];

export const goals = (dir: string): Goal[] => collection(dir, "foundation/goals").map((x) => x.rec as Goal);
/** Requirements in force: a deleted requirement stays as a record but constrains nothing. */
export const requirements = (dir: string): Requirement[] => collection(dir, "foundation/requirements").map((x) => x.rec as Requirement).filter((r) => r.status !== "deleted");
export const exitCriteriaFile = (phase: string) => `foundation/exit-criteria/${phase}.json`;
/** True once the venture has canonical goals or exit criteria (it ran telos-to-goals, or started canonical). */
export const migrated = (dir: string) => collection(dir, "foundation/goals").length > 0 || collection(dir, "foundation/exit-criteria").length > 0;

/** A phase's exit criteria and where they came from. A telos fallback's record is the telos and its criteria the telos phase's. */
export type PhaseCriteria = { file: string | null; source: "canonical" | "telos" | null; record: ExitCriteria | Telos | null; criteria: ExitCriteria["criteria"] };

/** A phase's exit criteria: the canonical record, or the unmigrated telos's phase (source "telos"). */
export function exitCriteria(dir: string, phase: string): PhaseCriteria {
  const f = ventureFile(dir, exitCriteriaFile(phase));
  if (existsSync(f)) return { file: exitCriteriaFile(phase), source: "canonical", record: load(f), criteria: load(f).criteria ?? [] };
  if (migrated(dir)) return { file: null, source: "canonical", record: null, criteria: [] };
  const t = telosExitCriteria(dir, phase);
  return t ? { ...t, source: "telos" } : { file: null, source: null, record: null, criteria: [] };
}

/** Phases that have exit criteria, canonical or (unmigrated) the telos's. */
export function phasesWithCriteria(dir: string): string[] {
  // A record's phase becomes a file path, so only a real phase counts.
  const c = collection(dir, "foundation/exit-criteria").map((x) => (x.rec as ExitCriteria).phase).filter((p) => PHASES.includes(p));
  if (c.length || migrated(dir)) return c;
  return PHASES.filter((p) => telosExitCriteria(dir, p)?.criteria.length);
}

/** Where a venture's exit criteria live: each phase that has them, else the current phase's file, still to be written. */
function criteriaFiles(dir: string): string[] {
  const phases = phasesWithCriteria(dir);
  return (phases.length ? phases : [(load(ventureFile(dir, "venture.json")) as Venture).phase]).map(exitCriteriaFile);
}

/** The canonical files and attribute that hold a telos statement of a migrated venture. */
export const canonicalHome = (dir: string, statement: string) => statement === "vision"
  ? { files: ["foundation/goals/telos.json"], attribute: "end_state" }
  : { files: criteriaFiles(dir), attribute: "criteria" };

/** The venture's measures ({ id, statement, kind, primary }): every canonical goal's, else the unmigrated telos's.
 *  telos-to-goals keeps measure ids, so a lead plan's measure ids hold across the migration. */
export const measures = (dir: string): NonNullable<Goal["measures"]> => migrated(dir) ? goals(dir).flatMap((g) => g.measures ?? []) : telosMeasures(dir);

/** How far the venture means to go: its scale goal's value, else venture.json through the ambition-tier adapter.
 *  The adapter is pure, so the venture record is read here, through ventureFile, which finds a hidden venture's copy. */
export function scale(dir: string, v?: Venture): string | null {
  const g = goals(dir).find((x) => x.kind === "scale");
  return g?.value ?? ambitionOf(v ?? (load(ventureFile(dir, "venture.json")) as Venture));
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** The route a linked part names for the telos. */
export const TELOS_ROUTE = "foundation/telos";

/**
 * Where a venture holds its telos: an unmigrated foundation/telos.json, which keeps no status (status null), else the
 * goal of kind venture that the telos framework renders the foundation/telos route from (frameworks/telos/adapter.ts),
 * the first by file name as the adapter reads it, whose status a person sets (EE-210; a goal with none is proposed).
 * null when the venture holds neither.
 */
export const telosRecord = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<{ file: string; status: string | null } | null, never, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  if (yield* fs.exists(ventureFile(dir, `${TELOS_ROUTE}.json`))) return { file: `${TELOS_ROUTE}.json`, status: null };
  const names = (yield* Effect.orElseSucceed(fs.list(ventureFile(dir, "foundation/goals")), (): string[] => [])).filter((f) => f.endsWith(".json")).sort();
  for (const name of names) {
    const file = `foundation/goals/${name}`;
    const goal = yield* Effect.orElseSucceed(readJson(ventureFile(dir, file)), (): unknown => null);
    if (isObject(goal) && goal.kind === "venture") return { file, status: typeof goal.status === "string" ? goal.status : "proposed" };
  }
  return null;
});
