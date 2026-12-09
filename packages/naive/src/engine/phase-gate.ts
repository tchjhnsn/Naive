#!/usr/bin/env node
// Gate strength (EE-156): how strong the evidence behind each item of a phase gate is, and whether that is enough
// under the venture's policy. Each gate item (packages/naive/src/phases/gate-policies.json) has an evidence ladder
// on the levels very low, low, moderate and high, the way a password meter has one, and the policy gives each item a
// minimum level and a boundary: fail-closed refuses the phase change, fail-open lets it pass and reports the
// shortfall as an open risk. Interviews are the strongest common proof but not the only one: a record's own evidence
// is graded by packages/naive/src/engine/evidence-grade.ts (adapted from GRADE), so desk research from three
// independent sources can reach moderate.
//
//   node packages/naive/src/engine/phase-gate.ts <venture dir> [--preset <name>] [--json]
//
// The measures:
//   grade      the record's evidence grade
//   count      the higher of the level its counted records reach (count_levels) and the record's own grade; what is
//              counted is one row of COUNTED: interviews in discovery, accounts, processes, connections or updates later
//   present    high once the record is written with the fields it requires, for a record type with no evidence
//   coverage   the share of the other items below high that a validation plan assumption (open or passed) names
//   authority  high only when a person decided; otherwise pending
//   ambiguity  the premise lint's ambiguity rate per record type against the lines the venture set; not set when
//              it set none (EE-264)
// A record that is missing, or has a required field empty, is very low whatever else it holds.
//
// The ambiguity item is the one measure Naive ships no number for. Its lines are per record type under
// phase_gates.ambiguity in naive.config.json, with set_by naming the person who set them, and with no line, or a
// line nobody set, the item is reported as not set: it is neither blocking nor an open risk, and it never passes.
// The rate itself is read from the venture's own records through packages/naive/src/engine/premise-graph.ts, with no
// judge and whatever premise_lint.rules say, so a rule set off does not lower it.
//
// The policy is a preset (default standard) from naive.config.json phase_gates.preset, with per-item overrides under
// phase_gates.items.<phase>.<item>; phase_gates.count_levels replaces the interview counts per level and
// phase_gates.staleness_months how old evidence may be before it drops a level (both proposed by gate-calibration.ts, EE-157). Scoring is pure; reading the venture is an Effect over VentureFs (EE-125), and
// phaseGate runs it with runSync. Exit 0 for a report, 2 on a bad call.
// A .mjs file because packages/naive/src/engine/lifecycle.ts imports it and the router runs it as a command route.
//
// Gaps (EE-269): the report also lists, under gaps, every gap between an accepted part of the venture's target
// architecture and its baseline that holds this phase's gate back (gateGaps in packages/naive/src/engine/gap.ts: the
// gap holds, and its slot reads a record type the phase module's gate names as evidence), each with its decision and
// what clears it. Gaps are not gate strength: lifecycle.ts adds each to the blocking list whatever enforce says, and
// ready and passed here stay about the items. The gaps are read by the same rules, with no judge, so the gate still
// calls no model.

import { Effect } from "effect";
import { join } from "node:path";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { runSync } from "../core/effect/run.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { ROOT } from "../phases/phases.ts";
import { readDataModel, venturePaths } from "../records/index.ts";
import { gradeRecord, LEVELS } from "./evidence-grade.ts";
import { gapSentence, gateGaps } from "./gap.ts";
import { CONFIG } from "./naive-config.ts";
import { ambiguityRates, cells, graph, RECORD_TYPES, type AmbiguityRate } from "./premise-graph.ts";
import type { NaiveConfig, PhaseGatePolicies, PhaseGatePoliciesLevel } from "../records/types/records.d.ts";
import { now } from "../platform/clock.ts";

export type Level = PhaseGatePoliciesLevel;
export type Boundary = "fail-open" | "fail-closed";
export type Policies = PhaseGatePolicies;
export type PhasePolicies = Policies["phases"][string];
/** One gate item. The gate never reads `ask`, so a caller may leave it out. */
export type GateItem = Omit<PhasePolicies["items"][number], "ask"> & { ask?: string };
export type Measure = GateItem["measure"];
export type ItemPolicy = { min: Level, boundary: Boundary };
export type Policy = { preset: string, items: Record<string, ItemPolicy & { overridden?: boolean }> };
export type GateConfig = Pick<NaiveConfig, "phase_gates">;
export type Found = { file: string, value: Record<string, unknown> | null };
/** What the gate reads of an interview file, which it does not validate. */
export type Interview = { id?: string, icp?: string, consent?: { given?: boolean }, current_solutions?: unknown[] };
export type Icp = { id?: string, primary?: boolean };
/** What the gate reads for an ambiguity item: the rates, the lines the venture set, and who set them. */
export type Ambiguity = { rates: readonly AmbiguityRate[], max: Readonly<Record<string, number>>, setBy: string | null };
export type GateContext = {
  records: Record<string, Found>, interviews: Interview[], icps: Icp[], countLevels: Record<string, number>,
  decidedBy?: string | null, levels?: Record<string, Level>, items?: GateItem[], today?: Date, staleMonths?: number,
  ambiguity?: Ambiguity,
  /** Every record of each record type a count item counts, other than interviews, which come in `interviews`. */
  lists?: Record<string, Record<string, unknown>[]>,
};
export type Strength = { level: Level, missing: string[], why: string[], next: string | null, pending?: boolean, unset?: boolean, count?: number };
export type GateRow = { id: string, label: string, record: string | null, file: string | null, level: Level, min: Level, boundary: Boundary, passed: boolean, missing: string[], why: string[], next: string | null, unset?: boolean };
export type GateOpts = { preset?: string, phase?: string, decidedBy?: string | null, root?: string, today?: Date };

/** The policy file. */
export const POLICIES = "packages/naive/src/phases/gate-policies.json";
/** The preset a venture has when it names none. */
export const DEFAULT_PRESET = "standard";
/** Where a venture's validation plan lives while the data model does not list the record type yet. */
const PLAN_FALLBACK = "validation/plan.json";
/** How much a fail-open item counts toward strictness against a fail-closed one. */
export const OPEN_WEIGHT = 0.25;

const rank = (l: string) => LEVELS.indexOf(l);
const at = (i: number): Level => LEVELS[Math.max(0, Math.min(LEVELS.length - 1, i))] as Level;
const empty = (v: unknown) => v == null || v === "" || (Array.isArray(v) && v.length === 0) || (typeof v === "object" && !Array.isArray(v) && Object.keys(v as object).length === 0);

/** The level a count of interviews reaches, by the minimum counts in count_levels. */
export function levelFromCount(n: number, countLevels: Record<string, number>): Level {
  for (const l of ["high", "moderate", "low"]) if (typeof countLevels[l] === "number" && n >= countLevels[l]) return l as Level;
  return "very low";
}

/** What reaches each next level under the GRADE rules (evidence-grade.ts), for a graded record. */
export const GRADE_NEXT = Object.freeze({
  low: "add desk research about the target audience, or specific stated answers from 5 or more of the target audience (one such source reaches low)",
  moderate: "add commitment from the target audience with a sample of 5 or more (a deposit, a pre-order, a letter of intent), or three distinct sources that each grade low or better",
  high: "add behavior from the target audience with a sample of 5 or more (what they paid, used or switched)",
});

export type CountOf = NonNullable<Measure["of"]>;
type Row = Record<string, unknown>;
const consented = (r: Row) => (r as Interview).consent?.given === true;
const primaryIcps = (ctx: GateContext) => {
  const ids = ctx.icps.filter((p) => p.primary === true).map((p) => p.id);
  return new Set(ids.length ? ids : ctx.icps.map((p) => p.id));
};

/**
 * What a count item counts: the record type it reads, which of its records count, the noun the hint prints, and
 * whether the item's own record carries evidence a grade could raise. One row per measure.of, so the rule and its
 * words are named once.
 */
export const COUNTED: Readonly<Record<CountOf, { from: string, keep: (_row: Row, _ctx: GateContext) => boolean, noun: string, graded: boolean }>> = {
  "interviews-with-primary-icp": { from: "validation-interview", graded: true, noun: "consenting interviews with someone who fits the primary ICP",
    keep: (r, ctx) => consented(r) && typeof r.icp === "string" && primaryIcps(ctx).has(r.icp) },
  "interviews-with-current-solutions": { from: "validation-interview", graded: true, noun: "consenting interviews that record how the person copes today (current_solutions)",
    keep: (r) => consented(r) && Array.isArray(r.current_solutions) && r.current_solutions.length > 0 },
  "accounts-won": { from: "account", graded: false, noun: "active customer or client accounts",
    keep: (r) => r.status === "active" && (r.relationship === "customer" || r.relationship === "client") },
  "processes-in-use": { from: "process", graded: false, noun: "active processes", keep: (r) => r.status === "active" },
  "connections-connected": { from: "connection", graded: false, noun: "connected connections", keep: (r) => r.status === "connected" },
  "updates-sent": { from: "stakeholder-update", graded: false, noun: "stakeholder updates sent", keep: (r) => r.status === "sent" },
};

/** The records a count measure counts. Pure. */
export function counted(of: CountOf, ctx: GateContext): Row[] {
  const c = COUNTED[of];
  const rows: Row[] = c.from === "validation-interview" ? ctx.interviews : ctx.lists?.[c.from] ?? [];
  return rows.filter((r) => c.keep(r, ctx));
}

/** The record types the premise lint rates, which are the record types an ambiguity line may name. */
export const RATED: readonly string[] = Object.values(RECORD_TYPES);
/** A rate as the gate prints it. */
const rateText = (n: number) => n.toFixed(2);

/**
 * The strength of an ambiguity item (EE-264). Not set when the venture set no line, or set one nobody signed; not set
 * too when no record type with a line has a record yet, because there is nothing to measure. Otherwise high while
 * every measured record type is at or below its line, and very low as soon as one is over. Pure.
 */
export function ambiguityStrength(a: Ambiguity | undefined): Strength {
  const unset = (why: string, next: string): Strength => ({ level: "very low", missing: [], why: [why], next, unset: true });
  const setBy = a?.setBy?.trim();
  const lines = Object.entries(a?.max ?? {});
  const how = "phase_gates.ambiguity in naive.config.json";
  if (!lines.length) return unset("not set: no ambiguity rate line, and Naive ships none", `a person sets the highest rate each record type may hold under ${how}, naming themselves in set_by`);
  if (!setBy) return unset("not set: the ambiguity lines name nobody in set_by, so they are ignored", `the person who set the lines names themselves in set_by under ${how}`);
  const read = lines.map(([type, max]) => ({ type, max, rate: a?.rates.find((r) => r.record_type === type)?.rate ?? null }));
  const measured = read.filter((r) => r.rate !== null) as { type: string, max: number, rate: number }[];
  const holes = read.filter((r) => r.rate === null).map((r) => r.type);
  if (!measured.length) return unset(`not measured: the venture holds no ${holes.join(" or ")} record`, `write a ${holes[0]} record, or set a line for a record type the venture holds under ${how}`);
  const why = [`set by ${setBy}`, ...measured.map((r) => `${r.type}: ${rateText(r.rate)} of its records read more than one way, line ${rateText(r.max)}`)];
  if (holes.length) why.push(`not measured: no ${holes.join(" or ")} record`);
  const over = measured.filter((r) => r.rate > r.max);
  return over.length
    ? { level: "very low", missing: [], why, next: `${over.map((r) => `${r.type} is ${rateText(r.rate)} against its line of ${rateText(r.max)}`).join(", ")}: name the undefined term or the conflict in each record (naive lint premises)` }
    : { level: "high", missing: [], why, next: null };
}

/** What is wrong with the ambiguity lines under phase_gates in a venture's naive.config.json. Pure. */
export function ambiguityLineProblems(a: NonNullable<GateConfig["phase_gates"]>["ambiguity"]): string[] {
  if (!a || typeof a !== "object") return [];
  const out: string[] = [];
  const person = a.set_by?.person;
  if (typeof person !== "string" || !person.trim()) out.push("phase_gates.ambiguity: set_by names no person, and only a person sets a line");
  const max: unknown = a.max;
  if (!max || typeof max !== "object" || Array.isArray(max)) { out.push(`phase_gates.ambiguity.max: no line; name a record type (${RATED.join(", ")})`); return out; }
  for (const [type, line] of Object.entries(max as Record<string, unknown>)) {
    if (!RATED.includes(type)) out.push(`phase_gates.ambiguity.max ${type}: the premise lint rates no such record type (${RATED.join(", ")})`);
    if (typeof line !== "number" || !Number.isFinite(line) || line < 0 || line > 1) out.push(`phase_gates.ambiguity.max ${type}: ${JSON.stringify(line)} is no rate; it is a share of the records, 0 to 1`);
  }
  if (!Object.keys(max as object).length) out.push(`phase_gates.ambiguity.max: no line; name a record type (${RATED.join(", ")})`);
  return out;
}

/**
 * The strength of one gate item. Pure: ctx holds the records already read. For a coverage item, ctx.levels holds the
 * other items' levels and ctx.items the phase's items.
 */
export function itemStrength(item: GateItem, ctx: GateContext): Strength {
  const kind = item.measure.kind;
  if (kind === "authority") {
    const who = typeof ctx.decidedBy === "string" && ctx.decidedBy.trim() ? ctx.decidedBy.trim() : null;
    return who
      ? { level: "high", missing: [], why: [`decided by ${who}`], next: null }
      : { level: "very low", missing: [], why: ["pending: no person has decided yet"], next: "a person weighs the evidence and decides (naive phase advance)", pending: true };
  }
  if (kind === "ambiguity") return ambiguityStrength(ctx.ambiguity);
  const found = item.record ? ctx.records[item.record] : undefined;
  const rec = found?.value ?? null;
  if (!rec) return { level: "very low", missing: [...item.requires], why: [`no ${item.record} record${found?.file ? ` at ${found.file}` : ""}`], next: `write ${found?.file ?? `the ${item.record} record`}${item.requires.length ? ` with ${item.requires.join(", ")}` : ""}` };
  const missing = item.requires.filter((f) => empty(rec[f]));
  if (missing.length) return { level: "very low", missing, why: [`${missing.join(", ")} ${missing.length === 1 ? "is" : "are"} empty`], next: `fill ${missing.join(", ")} in ${found?.file}` };

  if (kind === "present") return { level: "high", missing: [], why: [`${found?.file ?? item.record} is written${item.requires.length ? ` with ${item.requires.join(", ")}` : ""}`], next: null };

  if (kind === "grade") {
    const g = gradeRecord(rec, ctx.today ?? now(), ctx.staleMonths);
    const level = g.level as Level;
    const up = rank(level) < 3 ? (at(rank(level) + 1) as "low" | "moderate" | "high") : null;
    return { level, missing: [], why: [`evidence grades ${level}`, ...g.why], next: up ? `${up}: ${GRADE_NEXT[up]}` : null };
  }

  if (kind === "count") {
    const of = item.measure.of ?? "interviews-with-primary-icp";
    const { noun, graded } = COUNTED[of];
    const n = counted(of, ctx).length;
    const byCount = levelFromCount(n, ctx.countLevels);
    const g = graded ? gradeRecord(rec, ctx.today ?? now(), ctx.staleMonths).level as Level : "very low";
    const level = rank(g) > rank(byCount) ? g : byCount;
    const why = [`${n} ${noun} (${byCount})`, ...(rank(g) > rank(byCount) ? [`the record's own evidence grades ${g}`] : [])];
    if (rank(level) >= 3) return { level, missing: [], why, next: null, count: n };
    const up = at(rank(level) + 1);
    const need = Math.max(1, (ctx.countLevels[up] ?? 0) - n);
    return { level, missing: [], why, count: n, next: `${up}: ${need} more ${noun}${graded ? `, or ${GRADE_NEXT[up as "low" | "moderate" | "high"]} on the record` : ""}` };
  }

  // coverage: the other items below high, each named by an open or passed assumption.
  const assumptions = (Array.isArray(rec.assumptions) ? rec.assumptions : []) as { item?: string, status?: string }[];
  const named = new Set(assumptions.filter((a) => (a.status ?? "open") === "open" || a.status === "passed").map((a) => a.item));
  // An ambiguity item is about the words of the records, not evidence about the market, so a plan does not cover it.
  const others = (ctx.items ?? []).filter((i) => i.id !== item.id && !["authority", "coverage", "ambiguity"].includes(i.measure.kind) && rank(ctx.levels?.[i.id] ?? "very low") < 3);
  const unnamed = others.filter((i) => !named.has(i.id)).map((i) => i.id);
  const share = others.length ? (others.length - unnamed.length) / others.length : 1;
  const level = share >= 1 ? "high" : share >= 2 / 3 ? "moderate" : share >= 1 / 3 ? "low" : "very low";
  return { level, missing: [], why: [`${others.length - unnamed.length} of ${others.length} items below high have an open or passed assumption`], next: unnamed.length ? `add an assumption for ${unnamed.join(", ")}` : null };
}

/**
 * The policy for a phase: a preset (opts preset, else naive.config.json phase_gates.preset, else standard), then
 * per-item overrides from phase_gates.items.<phase>.<item>. Null when the phase has no gate policy. Throws on an
 * unknown preset.
 */
export function policyFor(policies: Policies, phase: string, config: GateConfig = {}, preset?: string): Policy | null {
  const def = policies.phases[phase];
  if (!def) return null;
  const name = preset ?? config.phase_gates?.preset ?? DEFAULT_PRESET;
  const base = def.presets[name];
  if (!base) throw new Error(`no gate preset ${name}; the presets are ${Object.keys(def.presets).join(", ")}`);
  const over = config.phase_gates?.items?.[phase] ?? {};
  const items: Policy["items"] = {};
  for (const item of def.items) {
    const o = over[item.id] ?? {};
    const p = base[item.id] ?? { min: "very low", boundary: "fail-open" };
    items[item.id] = { min: o.min ?? p.min, boundary: o.boundary ?? p.boundary, ...(o.min || o.boundary ? { overridden: true } : {}) };
  }
  return { preset: name, items };
}

const score = (items: Record<string, ItemPolicy>) => {
  const xs = Object.values(items);
  if (!xs.length) return 0;
  const sum = xs.reduce((s, p) => s + (rank(p.min) / 3) * (p.boundary === "fail-closed" ? 1 : OPEN_WEIGHT), 0);
  return Math.round((sum / xs.length) * 100);
};

/**
 * How strict a policy is, 0 to 100: each item's minimum level over 3, weighted 1 when fail-closed and 0.25 when
 * fail-open, averaged. The label names the nearest preset when presets are given.
 */
export function strictness(policy: { items: Record<string, ItemPolicy> }, presets: Record<string, Record<string, ItemPolicy>> = {}): { score: number, label: string } {
  const s = score(policy.items);
  let label = "custom", best = Infinity;
  for (const [name, items] of Object.entries(presets)) { const d = Math.abs(score(items) - s); if (d < best) { best = d; label = name; } }
  return { score: s, label };
}

/** Scores a phase's items against its policy. Pure. */
export function scoreItems(items: GateItem[], policy: Policy, ctx: GateContext): GateRow[] {
  const levels: Record<string, Level> = {};
  const strengths: Map<string, Strength> = new Map();
  for (const item of items.filter((i) => i.measure.kind !== "coverage")) { const s = itemStrength(item, ctx); strengths.set(item.id, s); levels[item.id] = s.level; }
  for (const item of items.filter((i) => i.measure.kind === "coverage")) strengths.set(item.id, itemStrength(item, { ...ctx, levels, items }));
  return items.map((item) => {
    const s = strengths.get(item.id) as Strength;
    const p = policy.items[item.id];
    const passed = item.measure.kind === "authority" ? !s.pending : !s.unset && rank(s.level) >= rank(p.min);
    return { id: item.id, label: item.label, record: item.record, file: item.record ? ctx.records[item.record]?.file ?? null : null, level: s.level, min: p.min, boundary: p.boundary, passed, missing: s.missing, why: s.why, next: passed ? null : s.next, ...(s.unset ? { unset: true } : {}) };
  });
}

const sentence = (r: GateRow, preset: string) => r.why[0]?.startsWith("pending") || r.unset
  ? `${r.id} (${r.label}): ${r.why[0]}${r.unset && r.next ? `. Next: ${r.next}` : ""}`
  : `${r.id} (${r.label}) is ${r.level}; the ${preset} policy needs ${r.min}, ${r.boundary}${r.next ? `. Next: ${r.next}` : ""}`;

/** Every venture file of a record type, as logical paths; a collection's glob is listed. */
export const filesFor = Effect.fn("filesFor")(function* (dir: string, globs: string[]) {
  const fs = yield* VentureFs;
  const out: string[] = [];
  for (const g of globs) {
    const star = g.indexOf("*");
    if (star < 0) { if (yield* fs.exists(ventureFile(dir, g))) out.push(g); continue; }
    const folder = g.slice(0, star), rest = g.slice(star + 1);
    if (rest.includes("*")) continue;
    // A star that names a folder (accounts/*/account.json) holds one file in each folder; one that names a file is
    // matched on its ending.
    for (const f of yield* fs.list(ventureFile(dir, folder))) {
      if (!rest.startsWith("/")) { if (f.endsWith(rest)) out.push(folder + f); continue; }
      if (yield* fs.exists(ventureFile(dir, folder + f + rest))) out.push(folder + f + rest);
    }
  }
  return out;
});

/**
 * The venture's ambiguity rate per record type, read from its own records: the same cells the premise lint reads
 * (packages/naive/src/engine/premise-graph.ts), with no judge, so the gate calls no model and no rule level changes
 * the number.
 */
export const rateOfRecords = (dir: string): AmbiguityRate[] => { const g = graph(dir); return ambiguityRates(g, cells(g)); };

/**
 * Reads what the gate needs from a venture and returns the report. A phase with no gate policy returns policy null
 * and never blocks.
 */
export const phaseGateEffect = Effect.fn("phaseGateEffect")(function* (dir: string, opts: GateOpts = {}) {
  const fs = yield* VentureFs;
  const root = opts.root ?? ROOT;
  const policies = (yield* readJson(join(root, POLICIES))) as Policies;
  const venture = (yield* readJson(ventureFile(dir, "venture.json"))) as { id: string, phase: string };
  const phase = opts.phase ?? venture.phase;
  const cfgFile = ventureFile(dir, CONFIG);
  const config = ((yield* fs.exists(cfgFile)) ? yield* readJson(cfgFile) : {}) as GateConfig;
  const policy = policyFor(policies, phase, config, opts.preset);
  // The gaps that hold this phase back, whatever the policy: a phase with no gate policy still names evidence.
  const held = yield* gateGaps(dir, phase);
  const gaps = held.blocking.map((b) => ({ ...b, sentence: gapSentence(b, held.gate ?? phase) }));
  if (!policy) return { venture: venture.id, phase, policy: null, preset: null, enforce: false, strictness: null, items: [], ready: true, passed: true, blocking: [] as string[], risks: [] as string[], not_set: [] as string[], gaps };
  const def = policies.phases[phase];

  const model = readDataModel() as { records: { id: string, paths?: string[] }[] };
  const globsOf = (type: string) => { const r = model.records.find((x) => x.id === type); const g = r ? venturePaths(r) : []; return g.length ? g : type === "validation-plan" ? [PLAN_FALLBACK] : []; };
  const read = (file: string) => Effect.map(readJson(ventureFile(dir, file)), (v) => v as Record<string, unknown>);
  const all = Effect.fnUntraced(function* (type: string) {
    const files = yield* filesFor(dir, globsOf(type));
    return yield* Effect.forEach(files, (f) => Effect.map(read(f), (value) => ({ file: f, value })));
  });

  const icps = yield* all("icp");
  const interviews = yield* all("validation-interview");
  const records: Record<string, Found> = {};
  for (const type of new Set(def.items.map((i) => i.record).filter((x) => typeof x === "string"))) {
    const t = type as string;
    if (t === "icp") {
      const live = icps.filter((x) => x.value.status !== "retired");
      const primary = live.find((x) => x.value.primary === true) ?? live[0];
      records[t] = primary ?? { file: globsOf(t)[0]?.replace("*", "<id>") ?? t, value: null };
      continue;
    }
    const found = yield* all(t);
    records[t] = found[0] ?? { file: globsOf(t)[0]?.replace("*", "<id>") ?? t, value: null };
  }

  // The ambiguity rate is read only for a phase whose gate has such an item and a venture that set a line: with no
  // line the item is not set, so there is nothing to measure.
  const lines = config.phase_gates?.ambiguity;
  const ambiguity: Ambiguity | undefined = def.items.some((i) => i.measure.kind === "ambiguity") && lines?.max && Object.keys(lines.max).length
    ? { rates: rateOfRecords(dir), max: lines.max, setBy: lines.set_by?.person ?? null }
    : lines ? { rates: [], max: lines.max ?? {}, setBy: lines.set_by?.person ?? null } : undefined;

  // Every record a count item counts, by record type; interviews are read above.
  const lists: Record<string, Record<string, unknown>[]> = {};
  for (const i of def.items) {
    const from = i.measure.kind === "count" && i.measure.of ? COUNTED[i.measure.of].from : null;
    if (from && from !== "validation-interview" && !lists[from]) lists[from] = (yield* all(from)).map((x) => x.value);
  }

  const ctx: GateContext = { lists, records, interviews: interviews.map((x) => x.value as Interview), icps: icps.map((x) => x.value as Icp), countLevels: { ...policies.count_levels, ...config.phase_gates?.count_levels }, staleMonths: config.phase_gates?.staleness_months, decidedBy: opts.decidedBy ?? null, today: opts.today, ambiguity };
  const items = scoreItems(def.items, policy, ctx);
  const authority = new Set(def.items.filter((i) => i.measure.kind === "authority").map((i) => i.id));
  const closed = items.filter((r) => r.boundary === "fail-closed" && !r.passed && !r.unset);
  const ready = !closed.some((r) => !authority.has(r.id));
  return {
    venture: venture.id, phase, preset: policy.preset, enforce: config.phase_gates?.enforce === true,
    strictness: strictness(policy, def.presets),
    items, ready,
    passed: ready && items.every((r) => !authority.has(r.id) || r.passed || r.boundary === "fail-open"),
    blocking: closed.filter((r) => !authority.has(r.id)).map((r) => sentence(r, policy.preset)),
    risks: items.filter((r) => r.boundary === "fail-open" && !r.passed && !r.unset).map((r) => sentence(r, policy.preset)),
    pending: closed.filter((r) => authority.has(r.id)).map((r) => sentence(r, policy.preset)),
    not_set: items.filter((r) => r.unset).map((r) => sentence(r, policy.preset)),
    gaps,
  };
});

/** The gate report as plain values. */
export const phaseGate = (dir: string, opts: GateOpts = {}) => runSync(phaseGateEffect(dir, opts));

/** A meter of four cells for a level, password-meter style: `[##  ]` is low. */
export const meter = (level: string) => `[${"#".repeat(rank(level) + 1).padEnd(4, " ")}]`;

/** The report as text, one meter per item. */
export function gateText(g: ReturnType<typeof phaseGate>) {
  const gaps = g.gaps.length ? [`Gaps that refuse the phase change until each clears or a person overrides: ${g.gaps.length}.`, ...g.gaps.map((x) => `  ○ ${x.sentence}`)] : [];
  if (!g.strictness) return [`${g.venture}: ${g.phase} has no gate policy, so gate strength never blocks.`, ...gaps].join("\n");
  const lines = [`${g.venture}: the ${g.phase} gate under the ${g.preset} policy (strictness ${g.strictness.score} of 100, nearest ${g.strictness.label})${g.enforce ? ", enforced" : ", reported only"}`];
  for (const r of g.items) {
    // An item the venture set no line for is neither passed nor failed, so it carries no meter and no verdict.
    lines.push(r.unset ? `  - [ -- ] ${r.label}: ${r.why[0]}` : `  ${r.passed ? "✓" : "○"} ${meter(r.level)} ${r.label}: ${r.level} / needs ${r.min}, ${r.boundary}`);
    if (!r.passed && r.next) lines.push(`      next: ${r.next}`);
  }
  lines.push(g.ready ? (g.passed ? "Passed." : "Ready: the evidence is enough; a person decides.") : `Not ready: ${g.blocking.length} fail-closed item${g.blocking.length === 1 ? "" : "s"} short.`);
  if (g.risks.length) lines.push(`Open risks: ${g.risks.length}.`);
  lines.push(...gaps);
  return lines.join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const dir = args[0];
  const flag = (n: string) => { const i = args.indexOf(n); return i > 0 ? args[i + 1] : undefined; };
  const usage = "usage: node packages/naive/src/engine/phase-gate.ts <venture dir> [--preset <name>] [--json]";
  if (!dir || dir.startsWith("--") || !runSync(Effect.flatMap(VentureFs, (fs) => fs.exists(join(dir, "venture.json"))))) { console.error(usage); process.exit(2); }
  const preset = flag("--preset");
  if (args.includes("--preset") && !preset) { console.error(usage); process.exit(2); }
  try {
    const g = phaseGate(dir, { preset });
    console.log(args.includes("--json") ? JSON.stringify(g, null, 2) : gateText(g));
  } catch (e) {
    console.error(String((e as { message?: string }).message ?? e));
    process.exit(2);
  }
}
