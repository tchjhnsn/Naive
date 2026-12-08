#!/usr/bin/env node
// The overlap rule (EE-302). One accountable element and one writer per record type.
// A record type is an overlap when steps attached to more than one element write it. Attachment is the
// element graph's own: a step's activity and its ancestors, and the function's category. The graph is the
// only reader of workflows, roles and record types.
//
// The data model settles an overlap when its function names one of the functions whose steps write the
// record type, and that function's category is one of the attached elements. That category is the
// accountable element. A null function settles nothing. The source map settles what the data model does
// not, the way a source-of-truth rule resolves (EE-042): one matching rule, no tie, and an owner that is
// one of the writing functions. An owner is a function id, a <function>-agent role, or a role whose
// accountable elements are that one function.
//
// Every overlap neither settles is one open decision, overlap-<record type>, filed through the decision
// door (the same door the router uses to propose). A decision already filed is left as it is.
//
//   node packages/naive/src/engine/anatomy/overlap.ts <venture dir> [--propose] [--json]

import { Effect, Graph, Option } from "effect";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { readJson } from "../../core/effect/fs.ts";
import { CannotRun, Refused } from "../../core/effect/errors.ts";
import type { NaiveError } from "../../core/effect/errors.ts";
import { runMain } from "../../core/effect/run.ts";
import { readDataModel } from "../../records/index.ts";
import { resolve, type SourceMap, type SourceRule } from "../../store/connectors/resolve.ts";
import { decisionFile, PHASES, propose } from "../decisions.ts";
import { buildGraph, narrowTo, shippedInput, type ElementGraph, type GraphNode } from "../element-graph.ts";
import { ventureFile } from "../../core/venture-paths.ts";

/** One write the graph attaches to an element. */
export type Claim = { readonly record: string; readonly element: string; readonly function: string };
/** The part of a data-model record type the rule reads. */
export type ModelType = { readonly id: string; readonly function: string | null };
/** An overlap the data model or the source map settled on one element. */
export type Kept = { readonly record: string; readonly element: string; readonly function: string; readonly by: "data-model" | "source-map" };
/** An overlap neither source settled. */
export type OpenCase = { readonly record: string; readonly decision: string; readonly functions: readonly string[]; readonly elements: readonly string[] };
/** What a run found, and which decisions this run filed. `already` is true when the decision was there before the run. */
export type Report = {
  readonly kept: readonly Kept[];
  readonly open: readonly (OpenCase & { readonly already: boolean })[];
  readonly filed: readonly string[];
};

const byString = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const byElement = (a: string, b: string): number => {
  const na = /^\d/.test(a), nb = /^\d/.test(b);
  if (na !== nb) return na ? -1 : 1;
  if (!na) return byString(a, b);
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) if ((pa[i] ?? -1) !== (pb[i] ?? -1)) return (pa[i] ?? -1) - (pb[i] ?? -1);
  return 0;
};

/** The decision id for one record type. */
export const decisionId = (record: string): string => `overlap-${record}`;

const nodeAt = (g: ElementGraph, i: Graph.NodeIndex): GraphNode => Option.getOrThrow(Graph.getNode(g.graph, i));
const outgoing = (g: ElementGraph, i: Graph.NodeIndex) => Graph.outgoingEdges(g.graph, i).map((e) => Option.getOrThrow(Graph.getEdge(g.graph, e)));

/** Record types written by steps, each with the elements that step is attached to. Pure over the graph. */
export function claimsOf(g: ElementGraph): Claim[] {
  const seen = new Set<string>();
  const out: Claim[] = [];
  for (const [wi, n] of Graph.entries(Graph.nodes(g.graph))) {
    if (n.kind !== "workflow") continue;
    const edges = outgoing(g, wi);
    const category = edges.flatMap((e) => (e.data.kind === "belongs-to" ? [nodeAt(g, e.target).id] : []))[0];
    const attached = new Map<string, Set<string>>();
    for (const e of edges) if (e.data.kind === "performs") {
      const set = attached.get(e.data.step) ?? new Set<string>();
      set.add(nodeAt(g, e.target).id);
      attached.set(e.data.step, set);
    }
    for (const e of edges) {
      if (e.data.kind !== "writes") continue;
      const els = new Set(attached.get(e.data.step) ?? []);
      if (category) els.add(category);
      const records = outgoing(g, e.target).flatMap((r) => (r.data.kind === "resolves" ? [nodeAt(g, r.target).id] : []));
      for (const record of records) for (const element of els) {
        const key = `${record}\u0000${element}\u0000${n.function}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ record, element, function: n.function });
      }
    }
  }
  return out;
}

/**
 * The function a source map names for a record type, or null when no rule matches, the rules tie, or the
 * owner is not exactly one of `writing`. `accountable` maps a role id to the functions of its accountable elements.
 */
export function sourceOwner(map: SourceMap, phase: string | undefined, accountable: ReadonlyMap<string, readonly string[]>, record: string, writing: ReadonlySet<string>): string | null {
  const hit = resolve(map, { record, attribute: "*", ...(phase ? { phase } : {}) });
  if (!hit || hit.ties.length > 0) return null;
  const owner = hit.rule.owner;
  if (!owner) return null;
  const named = owner.endsWith("-agent") ? owner.slice(0, -"-agent".length) : owner;
  if (writing.has(named)) return named;
  const fromRole = [...new Set(accountable.get(owner) ?? [])].filter((f) => writing.has(f));
  return fromRole.length === 1 ? fromRole[0] : null;
}

/** Role id to the functions of the elements it is accountable for. */
export function accountableOf(g: ElementGraph): Map<string, string[]> {
  const out = new Map<string, Set<string>>();
  for (const [i, n] of Graph.entries(Graph.nodes(g.graph))) {
    if (n.kind !== "role") continue;
    for (const e of outgoing(g, i)) if (e.data.kind === "raci" && e.data.raci === "accountable") {
      const el = nodeAt(g, e.target);
      if (el.kind !== "element" || !el.function) continue;
      const set = out.get(n.id) ?? new Set<string>();
      set.add(el.function);
      out.set(n.id, set);
    }
  }
  return new Map([...out].map(([id, fns]) => [id, [...fns].sort(byString)]));
}

/**
 * Splits overlaps into the ones a single element owns and the ones nobody settled.
 * A record type written from one element is not an overlap. Pure.
 */
export function classify(claims: readonly Claim[], types: readonly ModelType[], categoryOf: ReadonlyMap<string, string>, map: SourceMap = {}, phase?: string, accountable: ReadonlyMap<string, readonly string[]> = new Map()): { kept: Kept[]; open: OpenCase[] } {
  const byRecord = new Map<string, Claim[]>();
  for (const c of claims) {
    const list = byRecord.get(c.record);
    if (list) list.push(c);
    else byRecord.set(c.record, [c]);
  }
  const typeOf = new Map(types.map((t) => [t.id, t.function]));
  const kept: Kept[] = [];
  const open: OpenCase[] = [];
  for (const record of [...byRecord.keys()].sort(byString)) {
    const group = byRecord.get(record) ?? [];
    const elements = [...new Set(group.map((c) => c.element))].sort(byElement);
    if (elements.length < 2) continue;
    const functions = [...new Set(group.map((c) => c.function))].sort(byString);
    const writing = new Set(functions);
    const fn = typeOf.get(record) ?? null;
    const element = fn ? categoryOf.get(fn) : undefined;
    if (fn && element && writing.has(fn) && elements.includes(element)) { kept.push({ record, element, function: fn, by: "data-model" }); continue; }
    const picked = sourceOwner(map, phase, accountable, record, writing);
    const fromMap = picked ? categoryOf.get(picked) : undefined;
    if (picked && fromMap && writing.has(picked) && elements.includes(fromMap)) { kept.push({ record, element: fromMap, function: picked, by: "source-map" }); continue; }
    open.push({ record, decision: decisionId(record), functions, elements });
  }
  kept.sort((a, b) => byString(a.record, b.record));
  return { kept, open };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const PHASE_VALUES = new Set<string>(["*", ...PHASES]);
const ACTORS = new Set(["*", "person", "agent"]);

const sourceMapOf = (value: unknown): SourceMap => {
  if (!isObject(value)) return {};
  const records = isObject(value.records)
    ? Object.fromEntries(Object.entries(value.records).filter((e): e is [string, string] => typeof e[1] === "string"))
    : undefined;
  const rules = Array.isArray(value.rules) ? value.rules.flatMap((r): SourceRule[] => {
    if (!isObject(r)) return [];
    const fields = ["record", "attribute", "phase", "product", "account", "actor", "system_of_record", "owner"] as const;
    if (!fields.every((k) => typeof r[k] === "string")) return [];
    if (!PHASE_VALUES.has(r.phase as string) || !ACTORS.has(r.actor as string)) return [];
    return [r as SourceRule];
  }) : undefined;
  return { ...(records ? { records } : {}), ...(rules ? { rules } : {}) };
};

const textOf = (report: Report): string => [
  `kept ${report.kept.length}`,
  ...report.kept.map((k) => `  ${k.record}  ${k.element}  ${k.function}  ${k.by}`),
  `open ${report.open.length}`,
  ...report.open.map((o) => `  ${o.decision}  ${o.record}  ${o.functions.join(", ")}${o.already ? "  already filed" : ""}`),
  report.filed.length ? `filed ${report.filed.join(", ")}` : "filed nothing",
].join("\n");

/** Reads the venture and classifies. With propose, files each open decision that is not already there. */
export const overlap = Effect.fn("overlap")(function* (dir: string, proposeDecisions: boolean): Effect.fn.Return<Report, NaiveError, "naive/VentureFs"> {
  const venture = yield* readJson(ventureFile(dir, "venture.json"));
  if (!isObject(venture) || !Array.isArray(venture.departments)) return yield* new CannotRun({ message: `${dir}/venture.json lists no function in departments` });
  const listed = venture.departments.filter((d): d is string => typeof d === "string");
  if (!listed.length) return yield* new CannotRun({ message: `${dir}/venture.json lists no function in departments` });
  const phase = typeof venture.phase === "string" && (PHASES as readonly string[]).includes(venture.phase) ? venture.phase : undefined;
  const input = narrowTo(yield* shippedInput(), listed);
  const graph = buildGraph(input);
  const categoryOf = new Map(input.functions.map((f) => [f.id, f.category]));
  const map = sourceMapOf(yield* readJson(join(dir, "knowledge/sources.json")).pipe(Effect.catchTag("NotFound", () => Effect.succeed({}))));
  const types = readDataModel().records.map((r): ModelType => ({ id: r.id, function: r.function }));
  const found = classify(claimsOf(graph), types, categoryOf, map, phase, accountableOf(graph));
  const filed: string[] = [];
  const open = found.open.map((o) => ({ ...o, already: decisionFile(dir, o.decision) !== undefined }));
  if (proposeDecisions) {
    for (const o of open) {
      if (o.already) continue;
      if (!/^[a-z0-9][a-z0-9-]*$/.test(o.decision)) return yield* new Refused({ rule: "overlap-id", message: `${o.decision} is not a decision id` });
      const written = yield* Effect.sync(() => propose(dir, {
        id: o.decision,
        at: "",
        question: `Which element is accountable for ${o.record}, and who writes it?`,
        decides: { record: o.record },
        boundary: "fail-open",
        ...(phase ? { needed_in: phase } : {}),
        note: `Steps of ${o.functions.join(", ")} write it, and neither the data model nor the source map names one of them (EE-302).`,
      }, { framework: true, agentId: "anatomy-overlap", via: "router" }));
      if (!written.ok) return yield* new Refused({ rule: "overlap-decision", message: written.error });
      filed.push(o.decision);
    }
  }
  return { kept: found.kept, open, filed };
});

const usage = "usage: node packages/naive/src/engine/anatomy/overlap.ts <venture dir> [--propose] [--json]";

if (process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  const known = new Set(["--propose", "--json"]);
  const flags = args.filter((a) => a.startsWith("--"));
  const pos = args.filter((a) => !a.startsWith("--"));
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    if (pos.length !== 1 || flags.some((f) => !known.has(f))) return yield* new CannotRun({ message: usage });
    const report = yield* overlap(pos[0], flags.includes("--propose"));
    console.log(flags.includes("--json") ? JSON.stringify(report, null, 2) : textOf(report));
  });
  await runMain(program);
}
