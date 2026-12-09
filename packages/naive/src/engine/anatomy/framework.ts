#!/usr/bin/env node
// Framework cells of the element anatomy (EE-302, A3b). The element graph owns the facts. A cell is one
// part of one element, and its members are that element's neighbours along the edges anatomy-parts.json
// names. cellOf grades them. This file does not grade, and it does not read a workflow, a role or a record
// type except as a node the graph already holds.
//
// Business cells are business.ts. This report is the framework layer, so its business field stays "not built".
// Practice and control come from the element-anatomy records. A control the catalog says is not enforced yet
// is a declared member, so it holds the cell at declared. A part whose framework text starts with "not built",
// and whose cell has no members, is reported as not built. No record is invented for it.
//
//   frameworkCells(graph, "3.5.1.6", parts, profiles, "agent")
//   node packages/naive/src/engine/anatomy/framework.ts show <element> [--json]
//   naive anatomy show <element> [--json]

import { Effect, Graph, Option } from "effect";
import { join } from "node:path";
import { readJson } from "../../core/effect/fs.ts";
import { CannotRun } from "../../core/effect/errors.ts";
import type { NaiveError } from "../../core/effect/errors.ts";
import { runMain } from "../../core/effect/run.ts";
import type { AnatomyParts, AnatomyProfiles, AnatomyProfilesPerformer } from "../../records/types/records.d.ts";
import { buildGraph, elementOf, keyOf, shippedInput } from "../element-graph.ts";
import type { ElementGraph, ElementNode, GraphEdge, GraphNode } from "../element-graph.ts";
import type { Exercised } from "./exercised.ts";
import { loadExercised } from "./exercised.ts";
import { cellOf, grade, type Cell, type Grade, type Level, type Member, type RuleDefect } from "./cells.ts";

/** Ties that hang a workflow or a role on an element, so a part edge that leaves that node can be reached. */
const TIES = new Set(["belongs-to", "performs", "raci", "deployed-for"]);
/** Edges from a workflow to a route. Followed when the part names them, and when it names resolves. */
const TO_ROUTE = ["reads", "writes", "listens"] as const;

export type FrameworkReport = {
  readonly element: { readonly id: string, readonly name: string, readonly level: Level, readonly function: string | null },
  readonly layer: "framework",
  /** The profile the cells are graded under. Business cells are a separate report. */
  readonly performer: AnatomyProfilesPerformer,
  readonly business: "not built",
  /** A member the graph holds is built. It is verified only when code exercises it (exercised.ts); with no evidence handed in, built is the ceiling. */
  readonly ceiling: "built" | "verified",
  readonly grade: Grade,
  /** Parts whose framework source says not built and whose cell has no members. */
  readonly not_built: readonly string[],
  readonly cells: readonly Cell[],
  readonly defects: readonly RuleDefect[],
};

const nodeAt = (g: ElementGraph, i: Graph.NodeIndex): GraphNode => Option.getOrThrow(Graph.getNode(g.graph, i));
const edgeAt = (g: ElementGraph, i: Graph.EdgeIndex): Graph.Edge<GraphEdge> => Option.getOrThrow(Graph.getEdge(g.graph, i));

type Hop = { readonly edge: Graph.Edge<GraphEdge>, readonly other: GraphNode, readonly otherIndex: Graph.NodeIndex };

/** Every edge that touches this node, with the node at the other end. */
const hops = (g: ElementGraph, index: Graph.NodeIndex): Hop[] => {
  const out: Hop[] = [];
  const take = (e: Graph.EdgeIndex) => {
    const edge = edgeAt(g, e);
    const otherIndex = edge.source === index ? edge.target : edge.source;
    out.push({ edge, other: nodeAt(g, otherIndex), otherIndex });
  };
  for (const e of Graph.outgoingEdges(g.graph, index)) take(e);
  for (const e of Graph.incomingEdges(g.graph, index)) take(e);
  return out;
};

const byId = (a: Member, b: Member): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

const levelOf = (n: number): Level | null => (n === 1 || n === 2 || n === 3 || n === 4 || n === 5 ? n : null);

/** A part whose catalog says the framework holds it nowhere yet. */
const sourceMissing = (framework: string): boolean => framework.startsWith("not built");

/**
 * The members of one part. Direct neighbours of the element along the part's edges come first.
 * A workflow tied by belongs-to or performs, and a role tied by raci, are how a part edge that
 * does not touch the element is still that element's. Stakeholders keep consulted and informed only.
 */
const membersAlong = (g: ElementGraph, element: ElementNode, part: AnatomyParts["parts"][number], exercised: Exercised): Member[] => {
  const wantEdge = new Set(part.edges);
  const wantNode = new Set(part.nodes);
  if (wantEdge.size === 0) return part.id === "identity" ? [{ id: element.id, state: "built" }] : [];
  const index = g.index.get(keyOf(element));
  if (index === undefined) return [];
  const found = new Map<string, Member>();
  const add = (node: GraphNode, edge: GraphEdge) => {
    if (!wantNode.has(node.kind)) return;
    if (node.kind === "element" && node.id === element.id) return;
    if (part.id === "stakeholders" && edge.kind === "raci" && edge.raci !== "consulted" && edge.raci !== "informed") return;
    const key = `${node.kind}:${node.id}`;
    // A control the catalog says is not enforced yet is declared. Anything else the graph holds is built, and verified
    // when code exercises it.
    if (!found.has(key)) found.set(key, { id: node.id, state: node.kind === "control" && !node.built ? "declared" : exercised.has(key) ? "verified" : "built" });
  };

  for (const hop of hops(g, index)) if (wantEdge.has(hop.edge.data.kind)) add(hop.other, hop.edge.data);

  const workflows: Graph.NodeIndex[] = [];
  const roles: Graph.NodeIndex[] = [];
  for (const hop of hops(g, index)) {
    if (!TIES.has(hop.edge.data.kind)) continue;
    if (hop.other.kind === "workflow") workflows.push(hop.otherIndex);
    else if (hop.other.kind === "role") roles.push(hop.otherIndex);
  }

  const toRoute = (kind: GraphEdge["kind"]): kind is "reads" | "writes" | "listens" => kind === "reads" || kind === "writes" || kind === "listens";
  const namedRoutes = TO_ROUTE.filter((kind) => wantEdge.has(kind));
  // A part that names resolves and no route edge still needs the routes the element's workflows use.
  const routeKinds: readonly ("reads" | "writes" | "listens")[] = namedRoutes.length > 0 ? namedRoutes : (wantEdge.has("resolves") ? ["reads", "writes"] : []);
  const routes: Graph.NodeIndex[] = [];
  const seenRoute = new Set<Graph.NodeIndex>();
  const takeRoute = (hop: Hop) => {
    if (!seenRoute.has(hop.otherIndex)) { seenRoute.add(hop.otherIndex); routes.push(hop.otherIndex); }
  };
  for (const w of workflows) for (const hop of hops(g, w)) {
    if (hop.other.kind !== "route" || !toRoute(hop.edge.data.kind) || !routeKinds.includes(hop.edge.data.kind)) continue;
    if (wantEdge.has(hop.edge.data.kind)) add(hop.other, hop.edge.data);
    takeRoute(hop);
  }

  const written = new Set<string>();
  const readRecords = (route: Graph.NodeIndex, keep: boolean) => {
    let resolves = false;
    for (const hop of hops(g, route)) {
      if (hop.edge.data.kind !== "resolves" || hop.other.kind !== "record") continue;
      resolves = true;
      if (keep && wantEdge.has("resolves")) add(hop.other, hop.edge.data);
      written.add(hop.other.id);
    }
    if (keep && resolves && wantEdge.has("resolves")) add(nodeAt(g, route), { kind: "resolves" });
  };
  if (wantEdge.has("resolves")) for (const route of routes) readRecords(route, true);
  // A document kind is built from the records the element's workflows write, which the reads edge then names.
  if (wantEdge.has("reads") && wantNode.has("document")) {
    for (const w of workflows) for (const hop of hops(g, w)) {
      if (hop.edge.data.kind === "writes" && hop.other.kind === "route") readRecords(hop.otherIndex, false);
    }
  }

  if (wantEdge.has("produces") || wantEdge.has("reads")) {
    for (const role of roles) for (const hop of hops(g, role)) {
      if (!wantEdge.has(hop.edge.data.kind)) continue;
      if (hop.edge.data.kind === "produces" || hop.edge.data.kind === "reads") add(hop.other, hop.edge.data);
    }
  }

  if (wantEdge.has("reads") && wantNode.has("document") && written.size > 0) {
    for (const [i, n] of Graph.entries(Graph.nodes(g.graph))) {
      if (n.kind !== "document") continue;
      for (const hop of hops(g, i)) {
        if (hop.edge.data.kind === "reads" && hop.other.kind === "record" && written.has(hop.other.id)) add(n, hop.edge.data);
      }
    }
  }

  return [...found.values()].sort(byId);
};

/**
 * The framework cells of one element, one per part, in catalog order. Null when the graph has no
 * such element or its level is outside 1 to 5. A coverage defect is returned on the report, not thrown.
 */
export function frameworkCells(g: ElementGraph, ref: string, parts: AnatomyParts, profiles: AnatomyProfiles, performer: AnatomyProfilesPerformer, exercised: Exercised = new Set()): FrameworkReport | null {
  const element = elementOf(g, ref);
  const level = element ? levelOf(element.level) : null;
  if (!element || level === null) return null;
  const cells: Cell[] = [];
  const defects: RuleDefect[] = [];
  const notBuilt: string[] = [];
  for (const part of parts.parts) {
    const members = membersAlong(g, element, part, exercised);
    const cell = cellOf({ element: element.id, level, performer, part: part.id, layer: "framework", members, profiles });
    if ("_tag" in cell) defects.push(cell);
    else cells.push(cell);
    if (sourceMissing(part.framework) && members.length === 0) notBuilt.push(part.id);
  }
  return {
    element: { id: element.id, name: element.name, level, function: element.function },
    layer: "framework",
    performer,
    business: "not built",
    ceiling: exercised.size > 0 ? "verified" : "built",
    grade: grade(cells),
    not_built: notBuilt,
    cells,
    defects,
  };
}

/** The text `naive anatomy show` prints. The same report as the JSON. */
export function formatFramework(report: FrameworkReport): string {
  const lines: string[] = [];
  const fn = report.element.function === null ? "" : `, function ${report.element.function}`;
  lines.push(`${report.element.id} ${report.element.name}`);
  lines.push(`level ${report.element.level}${fn}`);
  const who = report.performer === "agent" ? "an agent" : "a person";
  lines.push(`framework, graded as ${who}. Business cells are naive anatomy count and naive anatomy gaps.`);
  lines.push(report.ceiling === "verified" ? "A member is verified when code exercises it: an example record that passes its schema, or a workflow's own test." : "Built is the ceiling. No evidence of exercise was read.");
  lines.push("");
  const c = report.grade.counts;
  lines.push(`grade ${report.grade.grade}`);
  lines.push(`  absent ${c.absent}, declared ${c.declared}, built ${c.built}, verified ${c.verified}, not-applicable ${c["not-applicable"]}`);
  const missing = new Set(report.not_built);
  for (const cell of report.cells) {
    const reason = cell.state === "not-applicable" ? `  ${cell.reason.kind}${"rule" in cell.reason ? ` ${cell.reason.rule}` : ""}` : "";
    lines.push("");
    lines.push(`${cell.part}  ${cell.state}${reason}`);
    for (const member of cell.members) lines.push(`  ${member.id}  ${member.state}`);
    if (missing.has(cell.part)) lines.push("  not built");
  }
  if (report.defects.length) {
    lines.push("");
    for (const d of report.defects) lines.push(`defect ${d.part} level ${d.level} ${d.performer}: ${d.found} rules`);
  }
  return lines.join("\n");
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

const isParts = (v: unknown): v is AnatomyParts => {
  if (!isRecord(v) || !Array.isArray(v.parts)) return false;
  return v.parts.every((p) => isRecord(p) && typeof p.id === "string" && typeof p.framework === "string" && Array.isArray(p.nodes) && Array.isArray(p.edges) && p.nodes.every((n) => typeof n === "string") && p.edges.every((e) => typeof e === "string"));
};

const isProfiles = (v: unknown): v is AnatomyProfiles => isRecord(v) && Array.isArray(v.rules);

const repoRoot = new URL("../../../../../", import.meta.url).pathname;

/** The shipped graph and the shipped parts and profiles, read through VentureFs. */
export const loadFramework = Effect.fn("loadFramework")(function* (ref: string): Effect.fn.Return<FrameworkReport, NaiveError, "naive/VentureFs"> {
  const parts = yield* readJson(join(repoRoot, "packages/naive/src/functions/anatomy-parts.json"));
  const profiles = yield* readJson(join(repoRoot, "packages/naive/src/functions/anatomy-profiles.json"));
  if (!isParts(parts) || !isProfiles(profiles)) return yield* new CannotRun({ message: "anatomy-parts.json or anatomy-profiles.json is not the catalog" });
  const report = frameworkCells(buildGraph(yield* shippedInput()), ref, parts, profiles, "agent", yield* loadExercised());
  if (!report) return yield* new CannotRun({ message: `no element ${ref} in the graph: name a function, an APQC hierarchy id a workflow reaches, or a catalog activity a step performs` });
  return report;
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const usage = "usage: node packages/naive/src/engine/anatomy/framework.ts show <element> [--json]";
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    const [what, element, ...rest] = args;
    const stray = rest.filter((a) => a !== "--json");
    if (what !== "show" || !element || element.startsWith("--") || stray.length) return yield* new CannotRun({ message: usage });
    const report = yield* loadFramework(element);
    console.log(args.includes("--json") ? JSON.stringify(report, null, 2) : formatFramework(report));
  });
  await runMain(program);
}
