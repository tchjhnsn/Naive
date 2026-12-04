#!/usr/bin/env node
// One accountable element per record type (EE-302, docs/design/ELEMENT_ANATOMY_2026-12-04.md, Overlap).
// A record type overlaps when steps the element graph attaches to more than one element write it.
// A step is attached to its activity, every ancestor, and its function's category. That attachment
// is read off the graph element-graph.ts already built. This file does not read workflow files.
//
// Settlement, in order. The first one that holds is the one element, and nothing is filed:
//   1. writer function settles to that record's function category.
//   2. writer person and writer projection settle to that named writer.
//   3. A source map that resolves to one rule and no tie settles (EE-042). check-sources.ts only
//      refuses a tie. It does not file, and this command does not copy that check.
//   4. A function field that is a departments.json id settles to that function's category.
// Anything still unsettled is one open decision, overlap-<record type>, filed through propose
// (packages/naive/src/engine/decisions.ts). A rerun files nothing already filed. A person decides.
//
//   node packages/naive/src/engine/anatomy/overlap.ts <venture dir> [--propose] [--json]

import { Effect } from "effect";
import { CannotRun, Refused, type NaiveError } from "../../core/effect/errors.ts";
import { readJson, VentureFs } from "../../core/effect/fs.ts";
import { runMain } from "../../core/effect/run.ts";
import { ventureFile } from "../../core/venture-paths.ts";
import { readDataModel } from "../../records/index.ts";
import { MAP } from "../../store/connectors/index.ts";
import { resolve, type SourceMap, type SourceRule } from "../../store/connectors/resolve.ts";
import { decisionFile, propose } from "../decisions.ts";
import { buildGraph, narrowTo, shippedInput, toJson, type ElementGraph } from "../element-graph.ts";
import { functionsOf } from "../research-programs.ts";

/** Who the data model says may write a record type. any is the default. */
export type WriterName = "any" | "person" | "function" | "projection";
/** Which rule kept the one element. */
export type SettleBy = "writer-function" | "writer-person" | "writer-projection" | "source-map" | "function";
/** Why an overlap settled, or that it did not. */
export type Settlement =
  | { readonly settled: true, readonly by: SettleBy, readonly element: string | null }
  | { readonly settled: false };

/** The facts settle reads. categoryOf maps a departments.json id to its category element. */
export type SettleInput = {
  readonly writer: WriterName,
  readonly functionId: string | null,
  readonly categoryOf: ReadonlyMap<string, string>,
  /** resolve() returned one rule and its ties list is empty. */
  readonly sourceSettles: boolean,
};

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const writerOf = (v: unknown): WriterName => v === "person" || v === "function" || v === "projection" ? v : "any";

/** Hierarchy ids in numeric order, then other ids by name. Same order the element graph prints. */
const byElement = (a: string, b: string): number => {
  const na = /^\d/.test(a), nb = /^\d/.test(b);
  if (na !== nb) return na ? -1 : 1;
  if (!na) return a < b ? -1 : a > b ? 1 : 0;
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] ?? -1) - (pb[i] ?? -1);
    if (d !== 0) return d;
  }
  return 0;
};

const keyId = (key: string): string => key.slice(key.indexOf(":") + 1);

const chainOf = (parent: ReadonlyMap<string, string>, id: string): string[] => {
  const out: string[] = [];
  for (let at: string | undefined = id; at !== undefined && !out.includes(at); at = parent.get(at)) out.push(at);
  return out;
};

/**
 * Record types whose writing steps the graph attaches to more than one element.
 * Pure over the graph: the activity, its ancestors through contains, and the workflow's category.
 */
export function overlapsOf(g: ElementGraph): { record: string, elements: string[] }[] {
  const { edges } = toJson(g);
  const parent = new Map<string, string>();
  const activity = new Map<string, string>();
  const category = new Map<string, string>();
  const records = new Map<string, string[]>();
  for (const e of edges) {
    if (e.kind === "contains") parent.set(keyId(e.to), keyId(e.from));
    else if (e.kind === "performs") activity.set(`${keyId(e.from)}#${e.step}`, keyId(e.to));
    else if (e.kind === "belongs-to") category.set(keyId(e.from), keyId(e.to));
    else if (e.kind === "resolves") {
      const list = records.get(keyId(e.from)) ?? [];
      list.push(keyId(e.to));
      records.set(keyId(e.from), list);
    }
  }
  const byRecord = new Map<string, Set<string>>();
  for (const e of edges) {
    if (e.kind !== "writes") continue;
    const wf = keyId(e.from);
    const act = activity.get(`${wf}#${e.step}`);
    const cat = category.get(wf);
    const attached = new Set<string>([...(act === undefined ? [] : chainOf(parent, act)), ...(cat === undefined ? [] : [cat])]);
    for (const record of records.get(keyId(e.to)) ?? []) {
      const set = byRecord.get(record) ?? new Set<string>();
      for (const id of attached) set.add(id);
      byRecord.set(record, set);
    }
  }
  return [...byRecord.entries()]
    .filter(([, set]) => set.size > 1)
    .map(([record, set]) => ({ record, elements: [...set].sort(byElement) }))
    .sort((a, b) => (a.record < b.record ? -1 : a.record > b.record ? 1 : 0));
}

/**
 * The one element an overlap keeps, or unsettled. Plain: no I/O.
 * Order: writer function, writer person or projection, one source-map rule, then the function field.
 */
export function settle(input: SettleInput): Settlement {
  const category = input.functionId === null ? undefined : input.categoryOf.get(input.functionId);
  if (input.writer === "function" && category !== undefined) return { settled: true, by: "writer-function", element: category };
  if (input.writer === "person") return { settled: true, by: "writer-person", element: null };
  if (input.writer === "projection") return { settled: true, by: "writer-projection", element: null };
  if (input.sourceSettles) return { settled: true, by: "source-map", element: null };
  if (category !== undefined) return { settled: true, by: "function", element: category };
  return { settled: false };
}

const PHASES = ["*", "discovery", "validation", "beachhead", "scale", "platform"] as const;
const ACTORS = ["*", "person", "agent"] as const;
const isOneOf = <T extends string>(values: readonly T[], v: unknown): v is T => typeof v === "string" && values.some((x) => x === v);

const ruleOf = (v: unknown): SourceRule | null => {
  if (!isRecord(v)) return null;
  const { record, attribute, phase, product, account, actor, system_of_record, owner } = v;
  if (typeof record !== "string" || typeof attribute !== "string" || typeof product !== "string" || typeof account !== "string" || typeof system_of_record !== "string" || typeof owner !== "string") return null;
  if (!isOneOf(PHASES, phase) || !isOneOf(ACTORS, actor)) return null;
  return { record, attribute, phase, product, account, actor, system_of_record, owner };
};

/** The part of a source map resolve reads. A file that is not that shape settles nothing. */
export function sourceMapOf(raw: unknown): SourceMap | null {
  if (!isRecord(raw)) return null;
  const records: Record<string, string> = {};
  if (isRecord(raw.records)) for (const [k, v] of Object.entries(raw.records)) if (typeof v === "string") records[k] = v;
  const rules = Array.isArray(raw.rules) ? raw.rules.flatMap((r) => { const rule = ruleOf(r); return rule ? [rule] : []; }) : [];
  return { records, rules };
}

/** Whether the source map names one rule for this record type and no tie. */
export function sourceSettles(map: SourceMap | null, record: string): boolean {
  if (!map) return false;
  const hit = resolve(map, { record });
  return hit !== null && hit.ties.length === 0;
}

/** The decision id for one unsettled record type. */
export const decisionId = (record: string): string => `overlap-${record}`;

/** The framework names itself as the drafter. A person still answers. */
export const DRAFTER = "anatomy-overlap";

/** One overlap after settlement, and what a propose run did with it. */
export type OverlapRow = {
  readonly record: string,
  readonly elements: readonly string[],
  readonly settled: boolean,
  readonly by: SettleBy | null,
  readonly element: string | null,
  readonly decision: string | null,
  readonly filed: boolean,
};

export type OverlapReport = {
  readonly rows: readonly OverlapRow[],
  readonly filed: readonly string[],
  readonly kept: readonly string[],
};

const questionFor = (record: string): string => `Which element is accountable for ${record}? Steps attached to more than one element write it, and the writer, the source map and the function field do not name one (EE-302).`;

/** Reads the venture's graph and source map and settles each overlap. With propose, files each unsettled decision once. */
export const overlapReport = (dir: string, opts: { propose?: boolean, via?: string } = {}): Effect.Effect<OverlapReport, NaiveError, "naive/VentureFs"> => Effect.gen(function* () {
  const fs = yield* VentureFs;
  if (!(yield* fs.exists(ventureFile(dir, "venture.json")))) return yield* new CannotRun({ message: `${dir} has no venture.json` });
  const full = yield* shippedInput();
  const listed = functionsOf(dir);
  const g = buildGraph(listed.length ? narrowTo(full, listed) : { ...full, functions: [], workflows: [], records: {} });
  const categoryOf = new Map(full.functions.map((f) => [f.id, f.category]));
  const facts = new Map(readDataModel().records.map((r) => [r.id, { writer: writerOf(r.writer), functionId: r.function }]));
  const mapPath = ventureFile(dir, MAP);
  const map = (yield* fs.exists(mapPath)) ? sourceMapOf(yield* readJson(mapPath)) : null;
  const rows: OverlapRow[] = [];
  const filed: string[] = [];
  const kept: string[] = [];
  for (const overlap of overlapsOf(g)) {
    const fact = facts.get(overlap.record) ?? { writer: "any" as const, functionId: null };
    const result = settle({ writer: fact.writer, functionId: fact.functionId, categoryOf, sourceSettles: sourceSettles(map, overlap.record) });
    if (result.settled) {
      rows.push({ record: overlap.record, elements: overlap.elements, settled: true, by: result.by, element: result.element, decision: null, filed: false });
      continue;
    }
    const id = decisionId(overlap.record);
    if (!/^[a-z0-9][a-z0-9-]*$/.test(id)) return yield* new CannotRun({ message: `${overlap.record} is not a decision id` });
    const existing = yield* Effect.sync(() => decisionFile(dir, id));
    if (existing || !opts.propose) {
      if (existing) kept.push(id);
      rows.push({ record: overlap.record, elements: overlap.elements, settled: false, by: null, element: null, decision: id, filed: false });
      continue;
    }
    const proposed = yield* Effect.sync(() => {
      try {
        return propose(dir, {
          id,
          question: questionFor(overlap.record),
          decides: { record: overlap.record },
          note: `Elements: ${overlap.elements.join(", ")}. Filed by the overlap rule (EE-302). A person decides. A rerun leaves this decision as it is.`,
        }, { agentId: DRAFTER, via: opts.via ?? "cli", framework: true });
      } catch (e) {
        return { ok: false as const, error: e instanceof Error ? e.message : "propose failed" };
      }
    });
    if (!proposed.ok) return yield* new Refused({ rule: "overlap", message: proposed.error });
    filed.push(id);
    rows.push({ record: overlap.record, elements: overlap.elements, settled: false, by: null, element: null, decision: id, filed: true });
  }
  return { rows, filed, kept };
});

const printReport = (r: OverlapReport): void => {
  for (const row of r.rows) {
    if (row.settled) console.log(`${row.record}  settled by ${row.by}${row.element ? `  ${row.element}` : ""}  ${row.elements.length} elements`);
    else console.log(`${row.record}  unsettled  ${row.elements.length} elements  ${row.filed ? `filed ${row.decision}` : row.decision}`);
  }
  console.log(`${r.rows.length} overlaps, ${r.rows.filter((row) => !row.settled).length} unsettled, ${r.filed.length} filed, ${r.kept.length} already filed.`);
};

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const file = args.includes("--propose");
  const dir = args.find((a) => !a.startsWith("--"));
  await runMain(Effect.gen(function* () {
    if (!dir) return yield* new CannotRun({ message: "usage: node packages/naive/src/engine/anatomy/overlap.ts <venture dir> [--propose] [--json]" });
    const report = yield* overlapReport(dir, { propose: file });
    if (json) console.log(JSON.stringify(report, null, 2));
    else printReport(report);
  }));
}
