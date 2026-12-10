// Says which records a venture needs now, which come soon, and which to hold back (EE-028), so a
// builder works only on what matters at this moment instead of overbuilding.
//
// What the next unmet checkpoint needs comes first (P8 of docs/design/PHASES_SUBPHASES_BUILD_PLAN_2026-11-30.md).
// The checkpoints standing in the way are positionOf's (packages/naive/src/engine/position.ts, P2), judged by the
// EE-217 lock's own code, so nothing here re-derives one: each entry they still need is carried through as a
// CheckpointNeed, with the workflows that would produce it and the capability ids the subphase's exit unlocks, so the
// founder sees why it comes first. Those records are ranked above the phase priors and everything else keeps the order
// it had. A record a checkpoint needs keeps the status its prior and the venture's layers give it, because a layer a
// venture turned off is the venture's own choice: the checkpoint says what is in the way, not what a venture runs.
//
// Priors per record type and phase are in packages/naive/src/engine/need-now.json; facts about the venture raise or lower them:
//   phase, ambition, funding, legal_form, offering (of any product), software (any product),
//   path (go-to-market record), people, founders, agents, products (counts), publishes (a handoff
//   under public-commitment), team (the answer to Naive's team question: solo, cofounders, looking),
//   type (the venture type, EE-082).
// Departments (EE-047) are scored the same way, from their priors in packages/naive/src/functions/departments.json, and
// held once venture.json lists them. Records that already exist are listed as held; a record in a layer the venture has turned off is
// listed as layer off, not suggested. The priors are the default for every venture: a judge re-scoring
// them per venture is not built.
//
//   node packages/naive/src/engine/need-now.ts <venture dir> [--json]

import { existsSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { actionScope } from "../core/action-scope.ts";
import { catalog } from "./departments.ts";
import { isVentureDir, ventureFile } from "../core/venture-paths.ts";
import { scale } from "./canonical.ts";
import { readDataModel, venturePaths } from "../records/index.ts";
import { resolve } from "../records/routes/routes.ts";
import { runSync } from "../core/effect/run.ts";
import { loadPhases } from "../phases/phases.ts";
import { positionOf } from "./position.ts";

import type { DataModel } from "../records/types/records.d.ts";
import type { CheckpointKind, Position } from "./position.ts";
import type { RequireKind } from "./prerequisites.ts";

/** A condition that raises or lowers a prior: a fact test (key, key:value or key>=n), optionally in one phase. */
export type Condition = { if: string; phase?: string; at_least?: number; at_most?: number };
/** Need-now priors for one record type, department or package: the probability per phase, and the conditions. */
export type Prior = { base: Record<string, number | undefined>; when?: Condition[]; why?: string };
/** Facts about a venture, by name, as the conditions test them. */
export type Facts = Record<string, unknown>;
/**
 * One entry a checkpoint standing in the way still needs (P8), as need-now ranks it: the subphase and the checkpoint
 * that needs it, the record type it is written as (null for a meeting, for a decision, and for a route this install
 * does not serve as a record), the sentence the lock gives, the function workflows that would produce it, and the
 * capability ids the subphase's exit unlocks. Every field comes from positionOf; none of it is derived here.
 */
export type CheckpointNeed = {
  readonly subphase: string;
  readonly title: string;
  readonly checkpoint: CheckpointKind;
  readonly kind: RequireKind;
  readonly ref: string;
  readonly record: string | null;
  readonly why: string;
  readonly produced_by: readonly string[];
  readonly unlocks: readonly string[];
};

const root = new URL("../../../..", import.meta.url).pathname;
const load = (p: string) => JSON.parse(readFileSync(p, "utf8"));
const PHASES: string[] = runSync(loadPhases()).map((p: { id: string }) => p.id);

const files = (d: string, base = d): string[] => existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap((e) =>
  e.isDirectory() ? files(join(d, e.name), base) : [join(d, e.name).slice(base.length + 1)]) : [];
const glob = (g: string) => new RegExp("^" + g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*\//g, "\0").replace(/\*/g, "[^/]*").replace(/\0/g, "(?:[^/]+/)*") + "$");

/** Facts about a venture that the need-now conditions test. */
export function factsOf(dir: string) {
  const v = load(ventureFile(dir, "venture.json"));
  const json = (p: string) => existsSync(ventureFile(dir, p)) ? load(ventureFile(dir, p)) : null;
  const products: { offering?: string; software?: boolean }[] = existsSync(join(ventureFile(dir, "products"))) ? readdirSync(join(ventureFile(dir, "products"))).filter((f) => f.endsWith(".json")).map((f) => load(join(ventureFile(dir, "products"), f))) : [];
  const members: { kind?: string; role?: string }[] = (v.members ?? []).map((m: string | { kind?: string; role?: string }) => typeof m === "string" ? { kind: "person", role: m } : m);
  const own = json("governance/ownership.json");
  const hDir = join(ventureFile(dir, "operations/handoffs"));
  const handoffs: { decision_classes?: string[]; escalations?: { class?: string }[] }[] = existsSync(hDir) ? readdirSync(hDir).filter((f) => f.endsWith(".json")).map((f) => load(join(hDir, f))) : [];
  // The founding team, as the founder answered Naive's team question (EE-060): solo, cofounders or looking.
  const teamFile = join(ventureFile(dir, "decisions/venture.team.decision.json"));
  const td: { status?: string; answer?: string } | null = existsSync(teamFile) ? load(teamFile) : null;
  const team = td?.status === "decided" ? ["solo", "cofounders", "looking"].find((t) => (td.answer ?? "").toLowerCase().startsWith(t)) ?? null : null;
  return {
    team, type: v.type ?? null, phase: v.phase, ambition: scale(dir, v), funding: v.form?.funding, legal_form: v.form?.legal_form,
    offering: products.map((p) => p.offering), software: products.some((p) => p.software),
    path: json("purpose/validation/go-to-market.json")?.path,
    people: members.filter((m) => m.kind !== "agent").length + (v.owner === "self" && !members.some((m) => m.kind !== "agent") ? 1 : 0),
    founders: own ? own.holders.filter((h: { kind?: string }) => h.kind === "founder").length : members.filter((m) => m.role === "founder").length,
    agents: members.filter((m) => m.kind === "agent").length, products: products.length,
    publishes: handoffs.some((h) => (h.decision_classes ?? []).includes("public-commitment") || (h.escalations ?? []).some((e) => e.class === "public-commitment")),
  };
}

export function holds(cond: string, f: Facts): boolean {
  const m = cond.match(/^([a-z_]+)(>=|:)?(.*)$/);
  if (!m) throw new Error(`not a need-now condition: ${cond}`);
  const [, key, op, val] = m;
  const fact = f[key];
  if (!op) return !!fact;
  if (op === ">=") return Number(fact ?? 0) >= Number(val);
  return Array.isArray(fact) ? fact.includes(val) : fact === val;
}

export function probability(spec: Prior, phase: string, f: Facts): number {
  let p = spec.base[phase] ?? 0;
  for (const w of spec.when ?? []) {
    if (w.phase && w.phase !== phase) continue;
    if (!holds(w.if, f)) continue;
    if (w.at_least !== undefined) p = Math.max(p, w.at_least);
    if (w.at_most !== undefined) p = Math.min(p, w.at_most);
  }
  return p;
}

/**
 * When a record type starts, from its prior: the first phase whose base prior reaches the suggest line (`start`, what
 * the route table's phase groups show and what every venture is suggested), and the first phase in which a condition
 * can lift it there (`earliest`, for some venture). Null when it never does: master data and records only a person asks
 * for. Need-now's priors are the one source of when a record starts; the tool catalog and intake workflows are checked
 * against this (check-tools.ts, check-functions.ts).
 */
export function startOf(spec: Prior | undefined, phases: readonly string[], suggest: number): { start: string | null; earliest: string | null } {
  if (!spec) return { start: null, earliest: null };
  const lifted = (p: string) => (spec.when ?? []).some((w) => (!w.phase || w.phase === p) && (w.at_least ?? 0) >= suggest);
  return {
    start: phases.find((p) => (spec.base[p] ?? 0) >= suggest) ?? null,
    earliest: phases.find((p) => (spec.base[p] ?? 0) >= suggest || lifted(p)) ?? null,
  };
}

/** The record type a route is written as, or null when this install does not serve it as a record route. */
export const recordOfRoute = (ref: string): string | null => { const r = resolve(ref).r; return r?.kind === "record" ? r.record : null; };

/**
 * What the checkpoints standing in the way still need, in the order position names them: the next checkpoint of each
 * blocked or active subphase, so a parallel group with three regions open gives all three. Pure over the position.
 */
export function needsOf(p: Pick<Position, "next">, typeOf: (_ref: string) => string | null = recordOfRoute): CheckpointNeed[] {
  return p.next.flatMap((cp) => cp.needs.map((n): CheckpointNeed => ({
    subphase: cp.subphase, title: cp.title, checkpoint: cp.kind, kind: n.kind, ref: n.ref,
    record: n.kind === "record" ? typeOf(n.ref) : null, why: n.why, produced_by: n.produced_by, unlocks: cp.unlocks,
  })));
}

/**
 * The record types those checkpoints need, each with the first need that names it, in that order. One record type can
 * stand in the way of two checkpoints at once; the first is the one that ranks it, and it is ranked once. Pure.
 */
export function neededRecords(needs: readonly CheckpointNeed[]): Map<string, CheckpointNeed> {
  const out = new Map<string, CheckpointNeed>();
  for (const n of needs) if (n.record !== null && !out.has(n.record)) out.set(n.record, n);
  return out;
}

export function needNow(dir: string) {
  const N: { suggest: number; records: Record<string, Prior> } = load(join(root, "packages/naive/src/engine/need-now.json"));
  const model: DataModel = readDataModel();
  const f = factsOf(dir);
  const v = load(ventureFile(dir, "venture.json"));
  const here = files(dir);
  const known = PHASES.includes(f.phase);
  const phase = known ? f.phase : "discovery";
  const next = PHASES[PHASES.indexOf(phase) + 1];
  // P8: the checkpoints in the way, from positionOf. A venture.json phase that is no phase of the lifecycle has no
  // position to walk, so only the priors rank it, the way the phase itself already falls back to Discovery above.
  // The walk and the record types are read in one action scope, so the route table the lock and recordOfRoute
  // resolve each entry against is built once a call instead of once an entry.
  const checkpoints = known ? actionScope(() => { const p = positionOf(dir); return { at_gate: p.at_gate, needs: needsOf(p) }; }) : null;
  const needs = checkpoints?.needs ?? [];
  const needed = neededRecords(needs);
  const order = new Map([...needed.keys()].map((type, i): [string, number] => [type, i]));
  const rank = (type: string) => order.get(type) ?? order.size;
  const rows = Object.entries(N.records).map(([type, spec]) => {
    const rec = model.records.find((r) => r.id === type);
    const rels = venturePaths(rec);
    const held = rels.some((g) => here.some((x) => glob(g).test(x)));
    const now = probability(spec, phase, f), soon = next ? probability(spec, next, f) : now;
    const off = rec?.layer && v.layers?.[rec.layer] === false;
    const status = held ? "held" : off ? "layer off" : now >= N.suggest ? "suggest now" : soon >= N.suggest ? "coming soon" : "hold back";
    return { type, layer: rec?.layer, now, next: soon, status, why: spec.why, needed_by: needed.get(type) ?? null };
  })
    // A record a checkpoint needs comes first, in the order the checkpoints named it. The sort is stable, so every
    // other row keeps the order the priors file gave it.
    .sort((a, b) => rank(a.type) - rank(b.type));
  // Departments are imported one by one (EE-047, EE-048), each with its own priors in the catalog.
  const departments = catalog().map((d: Prior & { id: string }) => {
    const now = probability(d, phase, f), soon = next ? probability(d, next, f) : now;
    const status = (v.departments ?? []).includes(d.id) ? "held" : now >= N.suggest ? "suggest now" : soon >= N.suggest ? "coming soon" : "hold back";
    return { type: `department:${d.id}`, layer: "operations", now, next: soon, status, why: d.why, needed_by: null };
  });
  return { phase, next: next ?? null, at_gate: checkpoints?.at_gate ?? false, facts: f, needs, rows, departments };
}

/**
 * What the checkpoints in the way need, as text: one block per checkpoint, in position's order, each entry with the
 * route it belongs at, the workflows that would produce it and what the checkpoint unlocks. Pure.
 */
export function needsText(needs: readonly CheckpointNeed[], atGate = false): string {
  if (!needs.length) return `\nNo checkpoint stands in the way${atGate ? ": the venture stands at its phase gate, where a person decides go, recycle or stop" : ""}.`;
  const lines = [`\nThe next checkpoint needs these first (${needs.length}), above the phase priors.`];
  for (const key of new Set(needs.map((n) => `${n.subphase} ${n.checkpoint}`))) {
    const block = needs.filter((n) => `${n.subphase} ${n.checkpoint}` === key);
    lines.push(`\n  ${key} (${block[0].title})${block[0].unlocks.length ? `, which unlocks ${block[0].unlocks.join(", ")}` : ""}`);
    for (const n of block) lines.push(`    ${(n.record ?? n.kind).padEnd(30)} ${n.ref.padEnd(30)} ${n.produced_by.length ? `run ${n.produced_by.join(" or ")}`
      : n.kind === "record" ? "no function workflow writes it" : "a person raises and decides it"}`);
  }
  return lines.join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2];
  if (!dir || !isVentureDir(dir)) { console.error("usage: node packages/naive/src/engine/need-now.ts <venture dir> [--json]"); process.exit(2); }
  const r = needNow(dir);
  if (process.argv.includes("--json")) { console.log(JSON.stringify(r, null, 2)); process.exit(0); }
  console.log(`Phase ${r.phase}${r.next ? `, next ${r.next}` : ""}. Work on what is needed now; the rest waits until it is.`);
  console.log(needsText(r.needs, r.at_gate));
  for (const status of ["suggest now", "coming soon", "held", "hold back", "layer off"]) {
    const rows = [...r.rows, ...r.departments].filter((x) => x.status === status);
    if (!rows.length) continue;
    console.log(`\n${status} (${rows.length})`);
    // A record a checkpoint needs comes first here too, so the ranking shows wherever the row is read.
    for (const x of rows.sort((a, b) => (a.needed_by ? 0 : 1) - (b.needed_by ? 0 : 1) || b.now - a.now))
      console.log(`  ${x.type.padEnd(32)} now ${x.now.toFixed(2)}  next ${x.next.toFixed(2)}  ${x.needed_by ? `${x.needed_by.subphase} ${x.needed_by.checkpoint} needs it. ` : ""}${["hold back", "layer off"].includes(status) ? "" : x.why}`);
  }
}
