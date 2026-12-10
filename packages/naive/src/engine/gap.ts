#!/usr/bin/env node
// The baseline and the gap (EE-267, EE-269, docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md sections 3 and 5).
// The target architecture (packages/naive/src/engine/target.ts) says what the maker means; the baseline is the thing as
// made, read on each call from cited evidence and never stored; the gap compares the two part by part.
//
//   naive target gap [--product <id>] [--json] [--propose]
//   node packages/naive/src/engine/gap.ts <venture dir> [--product <id>] [--json] [--propose]
//
// Only accepted parts have a gap: a part nobody accepted is not the maker's target yet, and is listed apart.
//
// A part's baseline:
//   - a Venture Anatomy part that names a cell reads that cell. On a record type whose schema has cells (a market, an
//     industry) the cell's value counts only when the cell is not unknown and carries an evidence item that supports
//     it. On the Lean Canvas sub-matrix the cell is a box, read at the box's record and attribute. On any other record
//     type the cell is a field path of the record (customer_type of an ICP profile).
//   - a Product Anatomy part reads the product's answer to that column in the venture's answers file.
//   - a field (or an answer) counts only when its record cites evidence: an evidence item of its own that supports it,
//     or its bytes are those of its last provenance line and a person wrote that line. An agent's write is an
//     estimate, not evidence.
//   - a part that names no cell is unknown: a whole sub-matrix holds no single value to compare.
//   - a linked part reads its record's own status: a goal met matches and missed differs, a bet supported matches and
//     refuted differs, and any other status is unknown. The telos is the goal of kind venture the telos framework
//     renders it from (telosRecord in packages/naive/src/engine/telos-record.ts), so it reads that goal's status the same way;
//     an unmigrated foundation/telos.json keeps no status and is unknown. A requirement's status says only whether it
//     is in force (active or deleted), and verified_by names how it is verified while no record says it was, so a
//     requirement is unknown (not built).
// What counts as a match: the target's value and an evidenced baseline value are equal once both are normalized
// (normalize in packages/naive/src/engine/gap-state.ts: trimmed, white space made one space, a final period dropped,
// lower-cased, and numbers compared as numbers). With several records (two markets) one evidenced value equal to the
// target is a match. Nothing else is compared: no synonym, no range and no judge.
//
// Each part is met, open (differs) or open (unknown), and its gap's state follows the gap kind
// (packages/naive/src/engine/kinds/gap.ts), one node kind of the venture graph, read with the part's decision,
// gap-business-<part> or gap-product-<product>-<part>. A gap blocks only when the part's slot reads
// a record type the current phase's gate names as evidence (packages/naive/src/phases/<phase>/phase.json) and its state
// is open or changing_thing. Gaps on other parts are reported only. --propose files one open decision per blocking gap
// that has none, drafted by strategy-agent, with two EE-211 candidates: change-the-thing, which writes nothing and
// records the maker's intent to bring the baseline to the target, and change-the-target, whose patch replaces the part
// with the evidenced baseline value when the baseline differs (merge stamps it accepted by the person who merges) and
// which is a label when the baseline is unknown, so the maker proposes the new part with naive target propose. A rerun
// leaves a decision already filed as it is, whatever its status. Only a person decides. A decided change-the-target
// clears the block when the person gave a reason (mentura decide <id> --answer change-the-target --reason <text>),
// and a decided change-the-thing clears it once the evidence matches.
//
// The phase change refuses on a blocking gap (build plan item 6): gateGaps gives the phase gate
// (packages/naive/src/engine/phase-gate.ts) every blocking gap with its decision and what clears it, and
// packages/naive/src/engine/lifecycle.ts adds each to the blocking list, so `naive phase <next>` refuses until the gap
// clears or a person passes --override with a reason. A venture with no target, or with no accepted part, does no
// gap work there and is never held. A gap that was met and later differs under the same decided change-the-thing
// stays changing_thing, because the engine keeps no history of readings, and a part whose target changed is not
// given a fresh gap decision (both not built).
//
// Reading is an Effect over VentureFs (EE-125). The rules are pure (baselineOf, gateOf and the gap kind), and the
// decision doors in packages/naive/src/engine/decisions.ts write the decisions.

import { createHash } from "node:crypto";
import { Effect } from "effect";
import { CannotRun, Refused, type NaiveError } from "../core/effect/errors.ts";
import { VentureFs, readJson } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { entriesEffect, type Entry } from "../core/provenance.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { loadPhase } from "../phases/phases.ts";
import { nowIso } from "../platform/clock.ts";
import type { Instant } from "../platform/graph/machine.ts";
import { readDataModel, venturePaths } from "../records/index.ts";
import { addCandidate, decisionFile, propose } from "./decisions.ts";
import { CHANGE_THE_TARGET, CHANGE_THE_THING, normalize, readValues, type GapDecision, type Reading } from "./gap-state.ts";
import { gapStateOf, holds, type GapState } from "./kinds/gap.ts";
import { CANVAS } from "./lean-canvas.ts";
import { filesFor } from "./phase-gate.ts";
import { SETTLES } from "./phase-proof.ts";
import { TELOS_ROUTE, telosRecord } from "./telos-record.ts";
import { productTargets, readTarget, where, type Level } from "./target.ts";
import { isAccepted, partsById, slotText, unaccepted, type Part } from "./target-parts.ts";
import { cellNamesOf, definitionEffect, recordsOf } from "./venture-anatomy.ts";
import type { DecisionRecord, VentureAnatomy } from "../records/types/records.d.ts";

/** Who drafts the gap decisions, and the class they carry: the target says what the venture is for. */
const DRAFTER = "strategy-agent";
const CLASS = "strategy-or-constitution";

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const pick = (o: unknown, path: string): unknown => (path === "." ? o : path.split(".").reduce<unknown>((x, k) => (isObject(x) ? x[k] : undefined), o));
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const MODEL = readDataModel() as { records: { id: string; paths?: string[] }[] };
const globsOf = (type: string): string[] => venturePaths(MODEL.records.find((r) => r.id === type));

// ---- The domain ----

/** One baseline value read from a record with the evidence it cites. */
export type Evidenced = { value: unknown; file: string; cites: string[] };
/** What reading a slot found: the evidenced values, and a line for each record that holds a value with no evidence or none. */
export type Look = { evidenced: Evidenced[]; notes: string[] };
/** A linked record's status, or null when the record is missing. */
export type Linked = { route: string; kind: "telos" | "goal" | "requirement" | "bet"; status: string | null; exists: boolean };

/** One part's gap. */
export type PartGap = {
  part: string; slot: string; reads: string[];
  target: string | null; baseline: string | null; reading: Reading; why: string; evidence: string[];
  state: GapState; differed: number; gated: boolean; blocking: boolean;
  decision: { id: string; status: string; answer: string | null } | null;
};
export type TargetGap = { level: "business" | "product"; product: string | null; target: string; parts: PartGap[]; unaccepted: string[] };
export type GapReport = {
  phase: string; gate: { name: string; reads: string[] };
  targets: TargetGap[];
  counts: { met: number; differs: number; unknown: number; blocking: number };
  proposed: { decision: string; part: string; filed: boolean; why?: string }[];
};

// ---- Pure rules ----

/** The linked record's kind from its route. */
export const linkedKind = (route: string): Linked["kind"] =>
  route === TELOS_ROUTE ? "telos" : route.startsWith("foundation/goals/") ? "goal" : route.startsWith("foundation/requirements/") ? "requirement" : "bet";

/** The record types a part's slot reads: the sub-matrix's (a Lean Canvas cell reads its box's record), the Product Anatomy answers, or the linked record's type. Pure. */
export function readsOf(slot: Part["slot"], def: VentureAnatomy): string[] {
  if ("record" in slot) return [linkedKind(slot.record)];
  if ("product_anatomy" in slot) return ["anatomy-answers"];
  const sub = def.submatrices.find((s) => s.id === slot.anatomy);
  if (!sub) return [];
  if (sub.boxes?.length) return [...new Set(CANVAS.boxes.filter((b) => sub.boxes?.includes(b.id) && (!slot.cell || b.id === slot.cell)).map((b) => b.record))];
  return recordsOf(sub);
}

/** What a linked part means, and what its record's status says against it. Pure. */
export function linkedBaseline(l: Linked): { target: string | null; baseline: string | null; reading: Reading; why: string } {
  if (!l.exists) return { target: null, baseline: null, reading: "unknown", why: `${l.route} is missing, so nothing says where it stands` };
  switch (l.kind) {
    case "goal": {
      const s = l.status ?? "proposed";
      return { target: "met", baseline: s, reading: s === "met" ? "matches" : s === "missed" ? "differs" : "unknown", why: `the goal is ${s}${s === "met" || s === "missed" ? ", as a person settled it" : ": not settled yet"}` };
    }
    case "bet": {
      const s = l.status ?? "proposed";
      return { target: "supported", baseline: s, reading: s === "supported" ? "matches" : s === "refuted" ? "differs" : "unknown", why: `the bet is ${s}${s === "supported" || s === "refuted" ? ", a person's verdict on the evidence" : ": no verdict yet"}` };
    }
    case "requirement":
      return { target: "verified", baseline: null, reading: "unknown", why: "a requirement's status says only whether it is in force, and verified_by names how it is verified while no record says it was (not built)" };
    case "telos": {
      if (l.status === null) return { target: "met", baseline: null, reading: "unknown", why: "an unmigrated telos keeps no status: naive upgrade folds it into the goal of kind venture, which a person settles" };
      const s = l.status;
      return { target: "met", baseline: s, reading: s === "met" ? "matches" : s === "missed" ? "differs" : "unknown", why: `the telos is the goal of kind venture, which is ${s}${s === "met" || s === "missed" ? ", as a person settled it" : ": not settled yet"}` };
    }
    default: { const _exhaustive: never = l.kind; return _exhaustive; }
  }
}

/** A value part's reading from what the slot holds. Pure. */
export function valueBaseline(target: string | undefined, look: Look): { baseline: string | null; reading: Reading; why: string; evidence: string[] } {
  const reading = readValues(target, look.evidenced.map((e) => e.value));
  const hit = look.evidenced.find((e) => normalize(e.value) !== null && normalize(e.value) === normalize(target)) ?? look.evidenced[0];
  if (!hit) return { baseline: null, reading, why: look.notes.length ? look.notes.join("; ") : "no record holds a value for this slot", evidence: [] };
  return { baseline: String(hit.value), reading, why: `${hit.file} holds ${JSON.stringify(hit.value)}, citing evidence`, evidence: hit.cites };
}

/** The citations of evidence items that support a value: those whose supports is not false. Pure. */
export const supporting = (items: unknown, where: string): string[] =>
  (Array.isArray(items) ? items : []).filter((e): e is Record<string, unknown> => isObject(e) && e.supports !== false)
    .map((e) => { const src = isObject(e.source) ? (e.source.path ?? e.source.url ?? e.source.title) : undefined; return `${where} evidence ${String(e.id ?? "?")}${src ? ` (${String(src)})` : ""}`; });

/** The citation a record's provenance gives it: its bytes are its last settling line's and a person wrote that line. Pure. */
export function personBacked(file: string, bytesSha: string, lines: readonly Entry[]): string | null {
  const last = [...lines].reverse().find((l) => l.entity === file && SETTLES.has(l.activity));
  if (!last || last.sha256 !== bytesSha || last.agent?.kind !== "person") return null;
  return `${file}: written by ${last.agent.id ?? "a person"} at ${last.at} (provenance ${String(last.hash ?? "").slice(0, 12)})`;
}

/** The decision id of a part's gap. Pure. */
export const gapId = (level: Level, part: string): string => (level.product ? `gap-product-${level.product}-${part}` : `gap-business-${part}`);

/** A decision record as the statechart reads it. Pure. */
export function decisionOf(d: Partial<DecisionRecord>): GapDecision {
  const reason = (d.reasons ?? []).map((r) => r.claim).filter((c) => typeof c === "string" && c.trim() !== "").join("; ");
  const who = typeof d.provenance?.approved_by === "string" ? d.provenance.approved_by : null;
  return { status: String(d.status ?? "open"), answer: typeof d.answer === "string" ? d.answer : null, by: who ? "person" : null, who, reason: reason || null };
}

// ---- Reading (Effect, through VentureFs) ----

/** What one report reads a venture with: its folder, its provenance, the anatomy definition, and the instant the baselines are read at, which stamps the gap kind's events. */
type Ctx = { dir: string; lines: Entry[]; def: VentureAnatomy; at: Instant };

/** The evidence a whole record cites: its own supporting evidence items, else its provenance when a person wrote these bytes. */
const recordCites = Effect.fnUntraced(function* (ctx: Ctx, file: string, rec: unknown) {
  const own = supporting(isObject(rec) ? rec.evidence : undefined, file);
  if (own.length) return own;
  const fs = yield* VentureFs;
  const bytes = yield* Effect.orElseSucceed(fs.readBytes(ventureFile(ctx.dir, file)), () => null);
  const backed = bytes ? personBacked(file, sha(bytes), ctx.lines) : null;
  return backed ? [backed] : [];
});

const readRecord = (dir: string, file: string) => Effect.orElseSucceed(readJson(ventureFile(dir, file)), (): unknown => null);

/** A field (or an answer) at a path in every file of the given record types. */
const fieldLook = Effect.fnUntraced(function* (ctx: Ctx, types: readonly string[], path: (rec: unknown) => unknown, label: string) {
  const look: Look = { evidenced: [], notes: [] };
  for (const type of types) for (const file of yield* filesFor(ctx.dir, globsOf(type))) {
    const rec = yield* readRecord(ctx.dir, file);
    const v = path(rec);
    if (v === undefined || v === null || v === "") { look.notes.push(`${file} holds no ${label}`); continue; }
    if (normalize(v) === null) { look.notes.push(`${file} holds ${label} as more than one value, which is not compared (not built)`); continue; }
    const cites = yield* recordCites(ctx, file, rec);
    if (cites.length) look.evidenced.push({ value: v, file, cites });
    else look.notes.push(`${file} holds ${label} ${JSON.stringify(v)} but cites no evidence, so it counts as unknown`);
  }
  if (!look.evidenced.length && !look.notes.length) look.notes.push(`no ${types.join(" or ")} record exists`);
  return look;
});

/** A cell of a record type whose schema has cells: its value counts only with a supporting evidence item. */
const cellLook = Effect.fnUntraced(function* (ctx: Ctx, types: readonly string[], cell: string) {
  const look: Look = { evidenced: [], notes: [] };
  for (const type of types) for (const file of yield* filesFor(ctx.dir, globsOf(type))) {
    const rec = yield* readRecord(ctx.dir, file);
    const c = pick(rec, `cells.${cell}`);
    if (!isObject(c) || c.status === "unknown" || c.value === undefined) { look.notes.push(`${file} cell ${cell} is unknown`); continue; }
    const cites = supporting(c.evidence, `${file} cells.${cell}`);
    if (cites.length) look.evidenced.push({ value: c.value, file, cites });
    else look.notes.push(`${file} cell ${cell} holds ${JSON.stringify(c.value)} with no evidence item, so it counts as unknown`);
  }
  if (!look.evidenced.length && !look.notes.length) look.notes.push(`no ${types.join(" or ")} record exists`);
  return look;
});

/** One part's baseline, reading and evidence. */
const baselineOf = Effect.fnUntraced(function* (ctx: Ctx, p: Part, level: Level) {
  const s = p.slot;
  if ("record" in s && s.record === TELOS_ROUTE) {
    const telos = yield* telosRecord(ctx.dir);
    return { ...linkedBaseline({ route: s.record, kind: "telos", status: telos?.status ?? null, exists: telos !== null }), evidence: telos ? [telos.file] : [] };
  }
  if ("record" in s) {
    const fs = yield* VentureFs;
    const file = `${s.record}.json`;
    const exists = yield* fs.exists(ventureFile(ctx.dir, file));
    const rec = exists ? yield* readRecord(ctx.dir, file) : null;
    const status = isObject(rec) && typeof rec.status === "string" ? rec.status : null;
    return { ...linkedBaseline({ route: s.record, kind: linkedKind(s.record), status, exists }), evidence: exists ? [file] : [] };
  }
  const target = p.value ?? null;
  if ("product_anatomy" in s) {
    const column = s.product_anatomy;
    const look = yield* fieldLook(ctx, ["anatomy-answers"], (rec) => pick(rec, `answers.${level.product}.${column}`), `an answer for ${level.product} ${column}`);
    return { target, ...valueBaseline(p.value, look) };
  }
  if (!s.cell) return { target, baseline: null, reading: "unknown" as Reading, why: `the part fills the whole ${s.anatomy} sub-matrix, which holds no single value to compare: name a cell`, evidence: [] };
  const cell = s.cell;
  const sub = ctx.def.submatrices.find((x) => x.id === s.anatomy);
  if (sub?.boxes?.length) {
    const box = CANVAS.boxes.find((b) => b.id === cell && sub.boxes?.includes(b.id));
    if (!box) return { target, baseline: null, reading: "unknown" as Reading, why: `${cell} is not a box of the ${s.anatomy} sub-matrix (${sub.boxes.join(", ")})`, evidence: [] };
    return { target, ...valueBaseline(p.value, yield* fieldLook(ctx, [box.record], (rec) => pick(rec, box.attribute), `${box.record} ${box.attribute}`)) };
  }
  const types = sub ? recordsOf(sub) : [];
  const withCells = types.filter((t) => cellNamesOf(t).includes(cell));
  const look = withCells.length ? yield* cellLook(ctx, withCells, cell) : yield* fieldLook(ctx, types, (rec) => pick(rec, cell), cell);
  return { target, ...valueBaseline(p.value, look) };
});

/** The gap decision filed for a part, or null. */
const readDecision = Effect.fnUntraced(function* (dir: string, id: string) {
  const file = decisionFile(dir, id);
  if (!file) return null;
  const rec = yield* readRecord(dir, file);
  return isObject(rec) ? (rec as Partial<DecisionRecord>) : null;
});

/** One target's gaps against the gate's record types. */
const targetGap = Effect.fnUntraced(function* (ctx: Ctx, level: Level, gate: ReadonlySet<string>) {
  const w = where(level);
  const stored = yield* readTarget(ctx.dir, level);
  const out: TargetGap = { level: level.product ? "product" : "business", product: level.product ?? null, target: w.file, parts: [], unaccepted: [] };
  for (const p of partsById(stored).values()) {
    if (!isAccepted(p)) { out.unaccepted.push(p.id); continue; }
    const b = yield* baselineOf(ctx, p, level);
    const reads = readsOf(p.slot, ctx.def);
    const id = gapId(level, p.id);
    const d = yield* readDecision(ctx.dir, id);
    const node = gapStateOf({ reading: b.reading, decision: d ? decisionOf(d) : null, id, at: ctx.at });
    const state = node.s;
    const gated = reads.some((r) => gate.has(r));
    out.parts.push({
      part: p.id, slot: slotText(p.slot), reads, target: b.target, baseline: b.baseline, reading: b.reading, why: b.why, evidence: b.evidence,
      state, differed: node.data.differed, gated, blocking: gated && holds(state),
      decision: d ? { id, status: String(d.status ?? "open"), answer: typeof d.answer === "string" ? d.answer : null } : null,
    });
  }
  return out;
});

/** The gap report for a venture: every target, or one product's with product, against its current phase's gate or the phase named. */
export const gapReport = Effect.fn("gapReport")(function* (dir: string, opts: Level & { phase?: string } = {}): Effect.fn.Return<GapReport, NaiveError, "naive/VentureFs"> {
  const venture = yield* readRecord(dir, "venture.json");
  const phase = opts.phase ?? (isObject(venture) && typeof venture.phase === "string" ? venture.phase : "discovery");
  const mod = yield* loadPhase(phase);
  const reads = [...new Set(mod.gate.evidence.map((e) => e.source))];
  const ctx: Ctx = { dir, lines: yield* Effect.orElseSucceed(entriesEffect(dir), (): Entry[] => []), def: yield* definitionEffect, at: nowIso() as Instant };
  const levels: Level[] = opts.product ? [{ product: opts.product }] : [{}, ...(yield* productTargets(dir)).map((product) => ({ product }))];
  const targets: TargetGap[] = [];
  for (const level of levels) targets.push(yield* targetGap(ctx, level, new Set(reads)));
  const all = targets.flatMap((t) => t.parts);
  return {
    phase, gate: { name: mod.gate.name, reads }, targets,
    counts: { met: all.filter((p) => p.reading === "matches").length, differs: all.filter((p) => p.reading === "differs").length, unknown: all.filter((p) => p.reading === "unknown").length, blocking: all.filter((p) => p.blocking).length },
    proposed: [],
  };
});

// ---- The phase gate (build plan item 6) ----

/** One gap that holds the phase back: the part, the gated record types its slot reads, its decision and what clears it. */
export type GapBlock = {
  target: string; product: string | null; part: string; slot: string; gated: string[];
  reading: Reading; state: GapState; decision: string; status: string | null; answer: string | null; clears: string;
};

/** What clears one blocking gap, from its state and its decision. Pure. */
export function clearsOf(g: PartGap, id: string): string {
  const decide = `mentura decide ${id} --by <person> --answer change-the-target --reason "<why>" clears it, or --answer change-the-thing holds it until a record cites evidence that matches`;
  if (g.state === "changing_thing") return `a person chose change-the-thing in ${id}; it clears once a record cites evidence that matches ${JSON.stringify(g.target)} (now: ${g.why})`;
  if (!g.decision) return `no decision is filed yet: naive target gap --propose files ${id}, then a person decides it (${decide})`;
  if (g.decision.status === "open") return `${id} is open: a person decides it (${decide})`;
  if (g.decision.status === "decided") return `${id} is decided ${g.decision.answer ?? "with no answer"}, which leaves the gap open (change-the-target needs the person's reason): a person reopens it with mentura reopen ${id} --by <person> and decides again`;
  return `${id} is ${g.decision.status}: a person reopens it with mentura reopen ${id} --by <person> and decides it`;
}

/** Every blocking gap of a report, each with its decision and what clears it. Pure. */
export function blockingGaps(r: GapReport): GapBlock[] {
  const gate = new Set(r.gate.reads);
  return r.targets.flatMap((t) => t.parts.filter((p) => p.blocking).map((p): GapBlock => {
    const id = gapId(t.product ? { product: t.product } : {}, p.part);
    return {
      target: t.target, product: t.product, part: p.part, slot: p.slot, gated: p.reads.filter((x) => gate.has(x)),
      reading: p.reading, state: p.state, decision: id, status: p.decision?.status ?? null, answer: p.decision?.answer ?? null, clears: clearsOf(p, id),
    };
  }));
}

/** A blocking gap as one line of the phase gate's blocking list. Pure. */
export const gapSentence = (b: GapBlock, gate: string): string =>
  `part ${b.part} of ${b.target} is ${b.state === "changing_thing" ? "changing the thing" : b.reading === "differs" ? "open (the baseline differs)" : "open (the baseline is unknown)"} and the ${gate} gate reads ${b.gated.join(", ")}: ${b.clears}`;

/** Whether any target of the venture holds an accepted part, so a venture with none does no gap work at the gate. */
const anyAccepted = Effect.fnUntraced(function* (dir: string) {
  for (const level of [{}, ...(yield* productTargets(dir)).map((product) => ({ product }))] as Level[])
    if ([...partsById(yield* readTarget(dir, level)).values()].some(isAccepted)) return true;
  return false;
});

/** The gaps that block a phase's gate (the venture's current phase unless named), with the gate's name. None when no target holds an accepted part. */
export const gateGaps = Effect.fnUntraced(function* (dir: string, phase?: string): Effect.fn.Return<{ gate: string | null; blocking: GapBlock[] }, NaiveError, "naive/VentureFs"> {
  if (!(yield* anyAccepted(dir))) return { gate: null, blocking: [] };
  const r = yield* gapReport(dir, { phase });
  return { gate: r.gate.name, blocking: blockingGaps(r) };
});

/** The change-the-target candidate: a patch to the evidenced baseline value when it differs, else a label. Pure. */
export function changeTargetCandidate(p: Part, gap: PartGap, level: Level) {
  const why = "The maker keeps what was made and changes the target to match. Deciding this needs the person's reason (mentura decide --reason).";
  if (gap.reading === "differs" && gap.baseline !== null && !("record" in p.slot)) {
    const part: Part = { ...unaccepted(p), value: gap.baseline, why: `Changed to what was made: ${gap.why}` };
    return { id: CHANGE_THE_TARGET, label: `Change the target: ${p.id} becomes ${JSON.stringify(gap.baseline)}`.slice(0, 200), why, file: where(level).file, patch: [{ field: "parts", value: [part] }], evidence: gap.evidence };
  }
  return { id: CHANGE_THE_TARGET, label: `Change the target: propose the part you now mean for ${p.id} with naive target propose`.slice(0, 200), why };
}

/** File one open decision per blocking gap that has none. A rerun files nothing for a decision already filed. */
export const proposeGaps = Effect.fn("proposeGaps")(function* (dir: string, opts: Level & { via?: string } = {}): Effect.fn.Return<GapReport, NaiveError, "naive/VentureFs"> {
  const report = yield* gapReport(dir, opts);
  const via = opts.via ?? "cli";
  for (const t of report.targets) {
    const level: Level = t.product ? { product: t.product } : {};
    const w = where(level);
    const parts = partsById(yield* readTarget(dir, level));
    for (const g of t.parts.filter((x) => x.blocking)) {
      const id = gapId(level, g.part);
      if (g.decision) { report.proposed.push({ decision: id, part: g.part, filed: false, why: `${id} is already filed (${g.decision.status}), so it is left as it is` }); continue; }
      const p = parts.get(g.part);
      if (!p) continue;
      const filed = yield* Effect.sync(() => propose(dir, {
        id, at: w.at, name: id, class: CLASS,
        question: `Part ${g.part} of ${w.what} is open (${g.reading === "differs" ? "the baseline differs" : "the baseline is unknown"}) and the ${report.gate.name} gate reads it: change the thing, or change the target?`,
        decides: { record: "target-architecture", path: w.file },
        note: `Target ${g.target ?? "(linked)"}; baseline ${g.baseline ?? "unknown"}: ${g.why}. change-the-thing records the intent to bring the baseline to the target and writes nothing; change-the-target needs the person's reason (EE-269).`,
      }, { agentId: DRAFTER, via }));
      if (!filed.ok) return yield* new Refused({ rule: "gap-decision", message: filed.error });
      const thing = yield* Effect.sync(() => addCandidate(dir, id, { id: CHANGE_THE_THING, label: `Change the thing: bring ${g.part} to ${JSON.stringify(g.target)}`.slice(0, 200), why: "The maker keeps the target and works on what is made until the evidence matches.", evidence: g.evidence }, { agentId: DRAFTER, via }));
      if (!thing.ok) return yield* new Refused({ rule: "gap-decision", message: thing.error });
      const target = yield* Effect.sync(() => addCandidate(dir, id, changeTargetCandidate(p, g, level), { agentId: DRAFTER, via }));
      if (!target.ok) return yield* new Refused({ rule: "gap-decision", message: target.error });
      report.proposed.push({ decision: id, part: g.part, filed: true });
    }
  }
  return report;
});

const READING: Record<Reading, string> = { matches: "met", differs: "open (differs)", unknown: "open (unknown)" };
const STATE: Record<GapState, string> = { unread: "unread", met: "met", open: "open", changing_thing: "changing the thing", target_changed: "target changed" };

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const flag = (name: string): string | undefined => { const i = argv.indexOf(name); return i < 0 ? undefined : argv[i + 1]; };
  const [dir] = argv.filter((a, i) => !a.startsWith("--") && argv[i - 1] !== "--product");
  const json = argv.includes("--json");
  const product = flag("--product");
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    if (!dir) return yield* new CannotRun({ message: "usage: node packages/naive/src/engine/gap.ts <venture dir> [--product <id>] [--json] [--propose]" });
    const r = argv.includes("--propose") ? yield* proposeGaps(dir, { product }) : yield* gapReport(dir, { product });
    if (json) { console.log(JSON.stringify(r, null, 2)); return; }
    console.log(`${r.phase}: the ${r.gate.name} gate reads ${r.gate.reads.join(", ")}`);
    for (const t of r.targets) {
      console.log(`\n${t.target} (${t.product ? `the target for product ${t.product}` : "the business target"})`);
      if (!t.parts.length) console.log("  no accepted parts");
      for (const p of t.parts) {
        console.log(`  ${READING[p.reading].padEnd(15)} ${p.part}  ${p.slot}  target ${p.target ?? "-"}, baseline ${p.baseline ?? "unknown"}`);
        console.log(`      ${p.why}`);
        if (p.state !== "met" && p.state !== "open") console.log(`      ${STATE[p.state]}${p.decision ? ` (${p.decision.id})` : ""}`);
        if (p.blocking) console.log(`      blocks the ${r.gate.name} gate${p.decision ? `: ${p.decision.id} is ${p.decision.status}` : ": naive target gap --propose files its decision"}`);
      }
      if (t.unaccepted.length) console.log(`  not accepted, so no gap yet: ${t.unaccepted.join(", ")}`);
    }
    for (const x of r.proposed) console.log(x.filed ? `filed ${x.decision}: a person decides with mentura decide ${x.decision} --by <person> --answer change-the-thing, or --answer change-the-target --reason <why>` : `not filed: ${x.why}`);
    console.log(`\n${r.counts.met} met, ${r.counts.differs} open (differs), ${r.counts.unknown} open (unknown); ${r.counts.blocking} block the ${r.gate.name} gate${r.counts.blocking ? `, so naive phase refuses to move on until each clears or a person passes --override` : ""}.`);
  });
  await runMain(program);
}
