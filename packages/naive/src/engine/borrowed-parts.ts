#!/usr/bin/env node
// Borrowed parts matched to original parts (EE-268, docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md section 7a).
// A maker may leave a slot of the business target empty while they make the thing. For each empty slot this module
// recommends building blocks from the pattern library (packages/naive/library/patterns/) that fit the parts the maker
// made up, and files them as candidates on an open decision. It adopts nothing: only a person adopts a block, by
// deciding the decision and merging it, or with naive target accept.
//
//   naive target recommend [--json] [--propose]
//   node packages/naive/src/engine/borrowed-parts.ts <venture dir> [--json] [--propose]
//
// The target as the maker accepted it is what counts, as in gap.ts: a part nobody accepted is not the maker's yet.
//
//   1. A slot is a sub-matrix of the Venture Anatomy Matrix that at least one block of the library fills. It is empty
//      when no accepted part of the business target fills that sub-matrix, with or without a cell.
//   2. The short list for an empty slot is computed by code (shortlist, pure). The pool is every block whose slot is an
//      empty sub-matrix. A block is dropped when it conflicts with a block the target has adopted (an accepted part
//      whose origin is adopted), in either block's conflicts list. Then, until nothing changes, a block is dropped when
//      a block it requires is neither adopted nor still in the pool. That is all "agrees with the target" means: the
//      catalog's requires and conflicts, read against what the maker adopted. Blocks still in the pool that conflict
//      with each other both stay, because the maker adopts one and the slot is then no longer empty.
//   3. The judge ranks each slot's short list in one request through the judge seam (judge() in caching.ts), with the
//      questions in borrowed-parts.questions.json beside this module: block, a Choice over the short-listed block ids
//      (each with its summary) and none, and block-none, a companion Noul that no block fits. The state is the
//      accepted original parts that carry a value, each with its slot and its value, redacted (redact.ts). The
//      recommendation is the top block when its confidence is at or above the yes line (0.7) and block-none is at or
//      below the no line (0.3), with at most MAX - 1 more whose probability is at or above the no line.
//   4. With no judge, no consent, a judge that fails, no accepted original part with a value, or no confident pick,
//      nothing is ranked: the short list is shown in catalog order, the report says why, and nothing is filed.
//
// --propose files one open decision per slot with a recommendation, target-borrow-<slot>, drafted by strategy-agent,
// with one EE-211 candidate per recommended block. Each candidate is a part with origin adopted and the block id, and
// its patch adds the part (patchFor in target.ts), so mentura merge after a person decides it writes the part stamped
// accepted by the person who merges (applyTargetPatch in target-parts.ts). Its why names the original parts the judge
// ranked it against and the judge's answer. A rerun leaves a decision already filed as it is, whatever its status.
// A person declines every candidate with mentura withdraw <id> --by <person>.
//
// Product targets are not covered: a product target's slots are Product Anatomy columns, and every block of the library
// fills a Venture Anatomy sub-matrix, which only the business target has.
//
// Reading is an Effect through VentureFs (EE-125). The short list, the request and the reading of the answers are pure.

import { Effect } from "effect";
import { CannotRun, Refused, type NaiveError } from "../core/effect/errors.ts";
import { runMain } from "../core/effect/run.ts";
import type { ChoiceAnswer, JudgeAnswer, JudgeQuestion, NoulAnswer } from "../core/judge-protocol.ts";
import { lineOf, question, questionsBeside } from "../core/judge-questions.ts";
import { judge } from "./caching.ts";
import { addCandidate, decisionFile, propose } from "./decisions.ts";
import { redact } from "../platform/redact.ts";
import { withheldWhy } from "./step-judge.ts";
import { catalogsEffect, patchFor, readTarget, where } from "./target.ts";
import { borrowId, borrowName, isAccepted, partsById, slotText, type Part } from "./target-parts.ts";
import type { PatternCatalog } from "../records/types/records.d.ts";
import { readJson } from "../core/effect/fs.ts";
import { ventureFile } from "../core/venture-paths.ts";

const QUESTIONS = questionsBeside(import.meta.url, "borrowed-parts");
export const LINE = { yes: lineOf(QUESTIONS).yes, no: lineOf(QUESTIONS).no ?? 1 - lineOf(QUESTIONS).yes };
/** At most this many blocks are recommended for one slot. */
export const MAX = 3;
const NONE = "none";
/** Who drafts the borrow decisions, and the class they carry: the target says what the venture is for. */
const DRAFTER = "strategy-agent";
const CLASS = "strategy-or-constitution";

// ---- The domain ----

/** One block of the library, keyed <catalog>/<block>, with its requires and conflicts as keys too. */
export type Block = { key: string; name: string; submatrix: string; summary: string; requires: string[]; conflicts: string[] };
/** One empty slot's short list, in catalog order, and the blocks dropped from it with why. */
export type SlotList = { slot: string; blocks: Block[]; dropped: { block: string; why: string }[] };
/** An original part as the judge sees it. */
export type Original = { id: string; slot: string; value: string };
/** What the judge's answers say for one slot. */
export type Ranking =
  | { kind: "ranked"; picks: { block: string; p: number }[]; top: string; p: number; none: number }
  | { kind: "unsure"; why: string };

export type SlotReport = {
  slot: string;
  shortlist: { block: string; name: string; summary: string; requires: string[] }[];
  dropped: { block: string; why: string }[];
  /** True when the judge ranked the short list; false when it is shown in catalog order, with why. */
  ranked: boolean;
  why: string | null;
  judge: { top: string; p: number; none: number; line: string | null } | null;
  picks: { block: string; part: string; p: number; why: string }[];
  decision: { id: string; status: string | null; filed: boolean; why?: string } | null;
};
export type Report = {
  target: string; originals: Original[]; adopted: string[]; filled: string[]; slots: SlotReport[];
  /** Why nothing could be ranked for any slot, or null. */
  why: string | null;
};

// ---- Pure rules ----

/** The library as blocks, in catalog file order and each catalog's own order. Pure. */
export function blocksOf(catalogs: readonly Partial<PatternCatalog>[]): Block[] {
  return catalogs.flatMap((c) => (Array.isArray(c.blocks) ? c.blocks : []).map((b): Block => ({
    key: `${c.id}/${b.id}`, name: b.name, submatrix: b.slot.submatrix, summary: b.summary,
    requires: (b.requires ?? []).map((r) => `${c.id}/${r}`), conflicts: (b.conflicts ?? []).map((r) => `${c.id}/${r}`),
  })));
}

/** The accepted parts of a target. Pure. */
const acceptedParts = (parts: readonly Part[]): Part[] => parts.filter(isAccepted);

/** The blocks the target has adopted: its accepted parts whose origin is adopted. Pure. */
export const adoptedOf = (parts: readonly Part[]): string[] => acceptedParts(parts).flatMap((p) => (p.origin?.kind === "adopted" ? [p.origin.block] : []));

/** The accepted original parts that carry a value, as the judge sees them, each value redacted. Pure. */
export const originalsOf = (parts: readonly Part[]): Original[] =>
  acceptedParts(parts).flatMap((p) => (p.origin?.kind !== "adopted" && p.value !== undefined ? [{ id: p.id, slot: slotText(p.slot), value: String(redact(p.value)) }] : []));

/** The sub-matrices some block fills that no accepted part fills, in the library's order. Pure. */
export function emptySlots(parts: readonly Part[], library: readonly Block[]): string[] {
  const filled = new Set(acceptedParts(parts).flatMap((p) => ("anatomy" in p.slot ? [p.slot.anatomy] : [])));
  return [...new Set(library.map((b) => b.submatrix))].filter((s) => !filled.has(s));
}

/**
 * The short list for each empty slot (see the header, step 2): the blocks whose slot is empty, less those that conflict
 * with an adopted block, less, until nothing changes, those that require a block neither adopted nor still listed.
 * Pure: no I/O and no model.
 */
export function shortlist(parts: readonly Part[], library: readonly Block[]): SlotList[] {
  const slots = emptySlots(parts, library);
  const adopted = new Set(adoptedOf(parts));
  const byKey = new Map(library.map((b) => [b.key, b]));
  const dropped = new Map<string, string>();
  const pool = new Map<string, Block>();
  for (const b of library.filter((x) => slots.includes(x.submatrix))) {
    const against = [...adopted].find((a) => b.conflicts.includes(a) || (byKey.get(a)?.conflicts ?? []).includes(b.key));
    if (against) dropped.set(b.key, `conflicts with ${against}, which the target adopted`);
    else pool.set(b.key, b);
  }
  for (let changed = true; changed;) {
    changed = false;
    for (const b of [...pool.values()]) {
      const missing = b.requires.find((r) => !adopted.has(r) && !pool.has(r));
      if (missing) { pool.delete(b.key); dropped.set(b.key, `requires ${missing}, which the target has not adopted and is not on the short list`); changed = true; }
    }
  }
  return slots.map((slot) => ({
    slot,
    blocks: library.filter((b) => b.submatrix === slot && pool.has(b.key)),
    dropped: library.filter((b) => b.submatrix === slot && dropped.has(b.key)).map((b) => ({ block: b.key, why: dropped.get(b.key) ?? "" })),
  }));
}

/** The judge request for one slot: a Choice over the short list and none, and the companion Noul. Pure. */
export function rankRequest(list: SlotList, originals: readonly Original[]): { state: Record<string, unknown>; questions: Record<string, JudgeQuestion> } {
  const blocks = Object.fromEntries([...list.blocks.map((b) => [b.key, `${b.name}: ${b.summary}`]), [NONE, "No block here fits the maker's own parts"]]);
  return {
    state: { slot: list.slot, original_parts: Object.fromEntries(originals.map((o) => [o.id, { slot: o.slot, value: o.value }])) },
    questions: { block: question(QUESTIONS, "block", { blocks, slot: list.slot }), "block-none": question(QUESTIONS, "block-none", { slot: list.slot }) },
  };
}

/** What the answers recommend for one slot, best first, or why nothing is. Pure. */
export function readRanking(a: Readonly<Record<string, JudgeAnswer>>, line = LINE): Ranking {
  const c = a.block as ChoiceAnswer | undefined, n = a["block-none"] as NoulAnswer | undefined;
  if (!c || !n) return { kind: "unsure", why: "the judge did not answer which block fits" };
  if (c.choice === NONE || n.noul > line.no || c.confidence < line.yes)
    return { kind: "unsure", why: `the judge picked no block with confidence (top ${c.choice} at ${c.confidence.toFixed(2)}, none fits at ${n.noul.toFixed(2)}; the lines are ${line.yes} and ${line.no})` };
  const more = Object.entries(c.probabilities ?? {}).filter(([k, p]) => k !== c.choice && k !== NONE && p >= line.no).sort((x, y) => y[1] - x[1]);
  return { kind: "ranked", picks: [{ block: c.choice, p: c.confidence }, ...more.map(([block, p]) => ({ block, p }))].slice(0, MAX), top: c.choice, p: c.confidence, none: n.noul };
}

/** The id a recommended block's part takes: the block's own id, unless the target already has a part by that id. Pure. */
export const partIdFor = (block: string, taken: ReadonlySet<string>): string => {
  const id = block.split("/").at(-1) ?? block;
  return taken.has(id) ? `adopted-${id}` : id;
};

/** Why a candidate fits: the original parts it was ranked against and the judge's answer. Pure. */
export const whyFor = (pick: { block: string; p: number }, r: Extract<Ranking, { kind: "ranked" }>, originals: readonly Original[], block: Block | undefined): string =>
  `Borrowed for an empty slot. Ranked against the maker's original parts ${originals.map((o) => `${o.id} (${o.slot})`).join(", ")}: the judge gave this block ${pick.p.toFixed(2)}, its top pick was ${r.top} at ${r.p.toFixed(2)}, and none fits at ${r.none.toFixed(2)}.${block?.requires.length ? ` It requires ${block.requires.join(", ")}.` : ""}`;

// ---- Reading and asking ----

/** The decision filed for a slot, its status, or null. */
const filedStatus = Effect.fnUntraced(function* (dir: string, id: string): Effect.fn.Return<string | null, NaiveError, "naive/VentureFs"> {
  const file = decisionFile(dir, id);
  if (!file) return null;
  const rec = yield* readJson(ventureFile(dir, file));
  return typeof rec === "object" && rec !== null && "status" in rec ? String((rec as { status: unknown }).status) : "open";
});

/** Asks the judge to rank one slot's short list. Never fails for a missing judge, consent or a judge that fails: the ranking is then unsure, with why. */
const rankSlot = (dir: string, list: SlotList, originals: readonly Original[], opts: { send?: boolean; cmd?: string | string[] }) =>
  Effect.promise(async (): Promise<{ ranking: Ranking; line: string | null }> => {
    try {
      const j = await judge(dir, rankRequest(list, originals), { site: "borrowed-parts", ...(opts.send ? { send: true } : {}), ...(opts.cmd ? { cmd: opts.cmd } : {}) });
      return { ranking: readRanking(j.answers), line: j.line };
    } catch (e) {
      return { ranking: { kind: "unsure", why: withheldWhy(e) }, line: null };
    }
  });

/**
 * The recommendations for the business target's empty slots, and with propose one open decision per slot that has
 * one. A rerun leaves a decision already filed as it is.
 */
export const recommend = Effect.fn("recommend")(function* (dir: string, opts: { propose?: boolean; send?: boolean; cmd?: string | string[]; via?: string } = {}): Effect.fn.Return<Report, NaiveError, "naive/VentureFs"> {
  const w = where({});
  const stored = yield* readTarget(dir, {});
  const parts = [...partsById(stored).values()];
  const library = blocksOf(yield* catalogsEffect());
  const originals = originalsOf(parts);
  const lists = shortlist(parts, library);
  const byKey = new Map(library.map((b) => [b.key, b]));
  const taken = new Set(parts.map((p) => p.id));
  const report: Report = {
    target: w.file, originals, adopted: adoptedOf(parts),
    filled: [...new Set(library.map((b) => b.submatrix))].filter((s) => !lists.some((l) => l.slot === s)),
    slots: [],
    why: originals.length ? null : "the business target has no accepted original part with a value, so there is nothing to fit a borrowed part to: accept a part of your own first (naive target propose, then naive target accept)",
  };
  for (const list of lists) {
    const id = borrowId(list.slot);
    const status = yield* filedStatus(dir, id);
    const out: SlotReport = {
      slot: list.slot,
      shortlist: list.blocks.map((b) => ({ block: b.key, name: b.name, summary: b.summary, requires: b.requires })),
      dropped: list.dropped, ranked: false, why: null, judge: null, picks: [],
      decision: status ? { id, status, filed: false, why: `${id} is already filed (${status}), so it is left as it is` } : null,
    };
    report.slots.push(out);
    if (!list.blocks.length) { out.why = "no block of the library agrees with the target here"; continue; }
    if (report.why) { out.why = report.why; continue; }
    const { ranking, line } = yield* rankSlot(dir, list, originals, opts);
    if (ranking.kind === "unsure") { out.why = `nothing is ranked: ${ranking.why}`; continue; }
    out.ranked = true;
    out.judge = { top: ranking.top, p: ranking.p, none: ranking.none, line };
    const ids = new Set(taken);
    out.picks = ranking.picks.filter((x) => byKey.has(x.block)).map((x) => {
      const part = partIdFor(x.block, ids);
      ids.add(part);
      return { block: x.block, part, p: x.p, why: whyFor(x, ranking, originals, byKey.get(x.block)) };
    });
    if (!opts.propose || status || !out.picks.length) continue;
    const via = opts.via ?? "cli";
    const filed = yield* Effect.sync(() => propose(dir, {
      id, at: w.at, name: borrowName(list.slot), class: CLASS,
      question: `The ${list.slot} slot of ${w.what} is empty: adopt one of these building blocks, which the judge ranked against the parts you made up?`,
      decides: { record: "target-architecture", path: w.file },
      note: "Each candidate adopts one block from the pattern library as a part (EE-268). A person decides with a candidate's id and merges, which accepts the part in their name (naive target accept <part> --by <person> does both), or withdraws the decision to adopt none. Nothing is adopted until a person does.",
    }, { agentId: DRAFTER, via }));
    if (!filed.ok) return yield* new Refused({ rule: "borrow-decision", message: filed.error });
    for (const pick of out.picks) {
      const block = byKey.get(pick.block);
      const part: Part = { id: pick.part, slot: { anatomy: list.slot }, origin: { kind: "adopted", block: pick.block }, why: pick.why };
      const added = yield* Effect.sync(() => addCandidate(dir, id, { id: pick.part, label: `Adopt ${block?.name ?? pick.block} (${pick.block}) for ${list.slot}`.slice(0, 200), why: pick.why, file: w.file, patch: patchFor(part, {}) }, { agentId: DRAFTER, via }));
      if (!added.ok) return yield* new Refused({ rule: "borrow-decision", message: added.error });
    }
    out.decision = { id, status: "open", filed: true };
  }
  return report;
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const [dir] = argv.filter((a) => !a.startsWith("--"));
  const json = argv.includes("--json");
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    if (!dir) return yield* new CannotRun({ message: "usage: node packages/naive/src/engine/borrowed-parts.ts <venture dir> [--json] [--propose]" });
    const r = yield* recommend(dir, { propose: argv.includes("--propose") });
    if (json) { console.log(JSON.stringify(r, null, 2)); return; }
    console.log(`${r.target} (the business target): ${r.originals.length} original part(s) with a value${r.adopted.length ? `, adopted ${r.adopted.join(", ")}` : ""}`);
    if (r.filled.length) console.log(`filled, so nothing is borrowed: ${r.filled.join(", ")}`);
    for (const s of r.slots) {
      console.log(`\nempty slot ${s.slot}: ${s.shortlist.length} block(s) on the short list`);
      if (s.ranked) for (const p of s.picks) console.log(`  ${p.p.toFixed(2)}  ${p.block}  as part ${p.part}`);
      else {
        console.log(`  ${s.why}`);
        for (const b of s.shortlist) console.log(`  ${b.block}  ${b.name}`);
      }
      for (const d of s.dropped) console.log(`  dropped ${d.block}: ${d.why}`);
      if (s.decision) console.log(s.decision.filed ? `  filed ${s.decision.id}: a person decides with mentura decide ${s.decision.id} --by <person> --answer <part> and merges, or runs naive target accept <part> --by <person>` : `  ${s.decision.why}`);
    }
    console.log(`\nNothing is adopted for you: only a person adopts a block. Product targets are not covered, since every block fills a Venture Anatomy sub-matrix.`);
  });
  await runMain(program);
}
