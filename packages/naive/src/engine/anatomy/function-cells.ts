// Per-function anatomy cells (EE-302, A4).
//
//   rollTree(rows)
//   anatomyOf(graph, profiles, parts, functionId, performer)
//   functionAnatomy(functionId)   // Effect over VentureFs
//   node packages/naive/src/engine/anatomy/function-cells.ts rollup <function> [--person] [--json]
//   naive anatomy rollup <function> [--person] [--json]
//
// Each element's cells are frameworkCells. The roll-up calls rollUp, from the task through the activity to the
// category. A parent is complete only when its own cells are complete and every child is. The contains edges are the
// tree. This file does not read a workflow, a role or a record type.

import { Effect, Graph, Option } from "effect";
import { join } from "node:path";
import { readJson } from "../../core/effect/fs.ts";
import { CannotRun, ParseError } from "../../core/effect/errors.ts";
import { runMain } from "../../core/effect/run.ts";
import type { NaiveError } from "../../core/effect/errors.ts";
import type { AnatomyParts, AnatomyProfiles, AnatomyProfilesPerformer } from "../../records/types/records.d.ts";
import { buildGraph, elementOf, shippedInput, type ElementGraph, type ElementNode } from "../element-graph.ts";
import { complete, grade, rollUp, type Cell, type GradeName, type Layer, type Level, type RuleDefect } from "./cells.ts";
import { frameworkCells } from "./framework.ts";

const root = new URL("../../../../../", import.meta.url).pathname;
const profilesPath = join(root, "packages/naive/src/functions/anatomy-profiles.json");
const partsPath = join(root, "packages/naive/src/functions/anatomy-parts.json");

/** Task, then activity, then process, then process group, then category. A child level is rolled before its parent. */
const WALK: readonly Level[] = [5, 4, 3, 2, 1];

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const isLevel = (n: number): n is Level => n === 1 || n === 2 || n === 3 || n === 4 || n === 5;

const isProfiles = (v: unknown): v is AnatomyProfiles => {
  if (!isRecord(v) || !Array.isArray(v.rules)) return false;
  return v.rules.every((rule) => isRecord(rule) && typeof rule.id === "string" && typeof rule.part === "string" && typeof rule.outcome === "string" && Array.isArray(rule.levels) && Array.isArray(rule.performers));
};

const isParts = (v: unknown): v is AnatomyParts => {
  if (!isRecord(v) || !Array.isArray(v.parts)) return false;
  return v.parts.every((part) => isRecord(part) && typeof part.id === "string" && Array.isArray(part.edges));
};

const readCatalog = Effect.fnUntraced(function*<T>(path: string, ok: (v: unknown) => v is T): Effect.fn.Return<T, NaiveError, "naive/VentureFs"> {
  const value = yield* readJson(path);
  if (!ok(value)) return yield* new ParseError({ path, cause: "the file is not the anatomy catalog" });
  return value;
});

/** The shipped profiles, through VentureFs. */
export const readProfiles = (): Effect.Effect<AnatomyProfiles, NaiveError, "naive/VentureFs"> => readCatalog(profilesPath, isProfiles);

/** The shipped parts, through VentureFs. */
export const readParts = (): Effect.Effect<AnatomyParts, NaiveError, "naive/VentureFs"> => readCatalog(partsPath, isParts);

/** Hierarchy ids in numeric order, then other ids by name. The same order the element graph uses. */
const byElement = (a: string, b: string): number => {
  const na = /^\d/.test(a), nb = /^\d/.test(b);
  if (na !== nb) return na ? -1 : 1;
  if (!na) return a < b ? -1 : a > b ? 1 : 0;
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) if ((pa[i] ?? -1) !== (pb[i] ?? -1)) return (pa[i] ?? -1) - (pb[i] ?? -1);
  return 0;
};

/** The elements of one function, in hierarchy order. */
const elementsOf = (graph: ElementGraph, functionId: string): ElementNode[] => {
  const out: ElementNode[] = [];
  for (const [, node] of Graph.entries(Graph.nodes(graph.graph))) if (node.kind === "element" && node.function === functionId) out.push(node);
  return out.sort((a, b) => byElement(a.id, b.id));
};

/** The parent of each element, from the contains edges. An element with none is null. */
const parentsOf = (graph: ElementGraph, ids: ReadonlySet<string>): Map<string, string | null> => {
  const parent = new Map<string, string | null>();
  for (const id of ids) parent.set(id, null);
  for (const edge of Graph.values(Graph.edges(graph.graph))) {
    if (edge.data.kind !== "contains") continue;
    const source = Option.getOrThrow(Graph.getNode(graph.graph, edge.source));
    const target = Option.getOrThrow(Graph.getNode(graph.graph, edge.target));
    if (source.kind !== "element" || target.kind !== "element" || !ids.has(source.id) || !ids.has(target.id)) continue;
    parent.set(target.id, source.id);
  }
  return parent;
};

/** One element on the way up, with the cells it was rolled from. */
export type AnatomyRow = {
  element: string;
  level: Level;
  parent: string | null;
  cells: readonly Cell[];
};

/** An element after the roll-up. own is its grade before its children. children are the ids it contains. */
export type RolledElement = {
  element: string;
  level: Level;
  cells: readonly Cell[];
  own: GradeName;
  grade: GradeName;
  complete: boolean;
  children: readonly string[];
};

const childIdsOf = (rows: readonly AnatomyRow[]): Map<string, string[]> => {
  const known = new Set(rows.map((row) => row.element));
  const children = new Map<string, string[]>();
  for (const row of rows) {
    if (row.parent === null || !known.has(row.parent)) continue;
    const list = children.get(row.parent) ?? [];
    list.push(row.element);
    children.set(row.parent, list);
  }
  for (const [id, list] of children) children.set(id, [...new Set(list)].sort(byElement));
  return children;
};

/**
 * Roll every row from the task up to the category. A parent is rolled after its children. Its grade is rollUp of its
 * own grade and its children's grades, and it is complete only when complete() holds for its own cells and every
 * child is complete. A child still waiting, or one the rows name and the walk has not rolled, keeps the parent from
 * being complete.
 */
export function rollTree(rows: readonly AnatomyRow[]): RolledElement[] {
  const children = childIdsOf(rows);
  const pending = new Map(rows.map((row) => [row.element, row]));
  const rolled = new Map<string, RolledElement>();
  const out: RolledElement[] = [];
  const roll = (row: AnatomyRow): void => {
    const childIds = children.get(row.element) ?? [];
    const rolledChildren = childIds.flatMap((id) => {
      const child = rolled.get(id);
      return child ? [child] : [];
    });
    const missing = childIds.filter((id) => !rolled.has(id));
    const own = grade(row.cells);
    const ownDone = complete(row.cells);
    const up = rollUp(
      { grade: own.grade },
      [...rolledChildren.map((child) => ({ grade: child.grade })), ...missing.map(() => ({ grade: "absent" as const }))],
    );
    const everyChild = childIds.length === rolledChildren.length && rolledChildren.every((child) => child.complete);
    const result: RolledElement = {
      element: row.element,
      level: row.level,
      cells: row.cells,
      own: own.grade,
      grade: up.grade,
      complete: up.complete && ownDone && everyChild,
      children: childIds,
    };
    rolled.set(row.element, result);
    pending.delete(row.element);
    out.push(result);
  };
  const limit = rows.length + 1;
  for (let spin = 0; pending.size > 0 && spin < limit; spin++) {
    let moved = false;
    for (const level of WALK) {
      const ready = [...pending.values()]
        .filter((row) => row.level === level && (children.get(row.element) ?? []).every((id) => !pending.has(id)))
        .sort((a, b) => byElement(a.element, b.element));
      for (const row of ready) { roll(row); moved = true; }
    }
    if (!moved) break;
  }
  for (const row of [...pending.values()].sort((a, b) => byElement(a.element, b.element))) roll(row);
  return out;
}

export type FunctionCells = {
  function: string;
  performer: AnatomyProfilesPerformer;
  layer: Layer;
  elements: readonly RolledElement[];
  defects: readonly RuleDefect[];
};

const absentIdentity = (element: string, level: Level): Cell => ({ element, level, part: "identity", layer: "framework", members: [], state: "absent" });

/** Cells for every element of one function that the graph holds, rolled from the task up to the category. */
export function anatomyOf(graph: ElementGraph, profiles: AnatomyProfiles, parts: AnatomyParts, functionId: string, performer: AnatomyProfilesPerformer): FunctionCells {
  const nodes = elementsOf(graph, functionId);
  const parent = parentsOf(graph, new Set(nodes.map((node) => node.id)));
  const defects: RuleDefect[] = [];
  const rows: AnatomyRow[] = [];
  for (const node of nodes) {
    const report = frameworkCells(graph, node.id, parts, profiles, performer);
    const parentId = parent.get(node.id) ?? null;
    if (!report) {
      const level: Level = isLevel(node.level) ? node.level : 5;
      rows.push({ element: node.id, level, parent: parentId, cells: [absentIdentity(node.id, level)] });
      continue;
    }
    defects.push(...report.defects);
    rows.push({ element: node.id, level: report.element.level, parent: parentId, cells: report.cells });
  }
  return { function: functionId, performer, layer: "framework", elements: rollTree(rows), defects };
}

/** The framework cells of one function. Reads the profiles, the parts and the element graph through VentureFs. */
export const functionAnatomy = Effect.fnUntraced(function* (functionId: string, performer: AnatomyProfilesPerformer = "agent"): Effect.fn.Return<FunctionCells, NaiveError, "naive/VentureFs"> {
  const profiles = yield* readProfiles();
  const parts = yield* readParts();
  const graph = buildGraph(yield* shippedInput());
  if (!elementOf(graph, functionId)) return yield* new CannotRun({ message: `no function ${functionId} in the element graph` });
  return anatomyOf(graph, profiles, parts, functionId, performer);
});

/** The text `naive anatomy rollup` prints: one line per element as a tree from the category down, with its grade before
 *  and after its children, and whether it is complete. Pure. */
export function formatRollup(cells: FunctionCells): string {
  const byId = new Map(cells.elements.map((row) => [row.element, row]));
  const child = new Set(cells.elements.flatMap((row) => row.children));
  const lines: string[] = [];
  const who = cells.performer === "agent" ? "an agent" : "a person";
  lines.push(`${cells.function}: framework cells, graded as ${who}, rolled from the task up to the category.`);
  lines.push("A parent is complete only when its own cells and every child are. Built is the ceiling.");
  lines.push("");
  const walk = (id: string, depth: number) => {
    const row = byId.get(id);
    if (!row) return;
    const c = grade(row.cells).counts;
    lines.push(`${"  ".repeat(depth)}${row.element}  own ${row.own}, rolled ${row.grade}${row.complete ? ", complete" : ""}  (absent ${c.absent}, declared ${c.declared}, built ${c.built}, verified ${c.verified}, not-applicable ${c["not-applicable"]})`);
    for (const c of row.children) walk(c, depth + 1);
  };
  for (const row of cells.elements.filter((r) => !child.has(r.element)).sort((a, b) => byElement(a.element, b.element))) walk(row.element, 0);
  const done = cells.elements.filter((row) => row.complete).length;
  lines.push("");
  lines.push(`${done} of ${cells.elements.length} elements complete`);
  if (cells.defects.length) for (const d of cells.defects) lines.push(`defect ${d.part} level ${d.level} ${d.performer}: ${d.found} rules`);
  return lines.join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const usage = "usage: node packages/naive/src/engine/anatomy/function-cells.ts rollup <function> [--person] [--json]";
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    const [what, fn, ...rest] = args;
    const stray = rest.filter((a) => a !== "--json" && a !== "--person");
    if (what !== "rollup" || !fn || fn.startsWith("--") || stray.length) return yield* new CannotRun({ message: usage });
    const cells = yield* functionAnatomy(fn, args.includes("--person") ? "person" : "agent");
    console.log(args.includes("--json") ? JSON.stringify(cells, null, 2) : formatRollup(cells));
  });
  await runMain(program);
}
