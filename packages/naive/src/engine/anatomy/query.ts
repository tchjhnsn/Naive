// Framework cells of one element (EE-302, A3b). Pure.
//
// A cell is a query over the element graph. For each part in anatomy-parts.json, the members are
// that element's neighbours along the part's edges, and cellOf grades them. This file does not
// read workflows, roles or record types. The graph already did.
//
//   membersAlong(graph, element, part)  // the neighbours, each built
//   frameworkShow(graph, parts, profiles, element, performer)
//
// Edges that sit on the element are read in either direction: uses, measures, raises, follows and
// governed-by go out, and belongs-to, performs, raci and deployed-for come in. feeds goes both ways.
// reads, writes and resolves do not touch the element. They continue from the workflows attached
// to it, the ones with a belongs-to or performs edge. writes then resolves reaches a record type.
// A route those workflows read, write or listen to, which itself resolves, is an interface when
// the part names resolves and names neither reads nor writes.
// A document that reads a record the element writes, or that a role on the element produces, is a
// document kind.
//
// The identity part has no edge. Its member is the element node, the identity the graph holds.
// Every other part with no edge has no member. Stakeholders are the raci neighbours that are
// consulted or informed. Roles are every raci neighbour.
//
// A neighbour that resolved is built. A framework cell is never verified here: built is the ceiling,
// and the show says so. A part, level and performer the profiles do not cover once is the RuleDefect
// cellOf already returns.

import { Graph, Option } from "effect";
import type { AnatomyParts, AnatomyProfiles, AnatomyProfilesPerformer } from "../../records/types/records.d.ts";
import { cellOf, grade, type Cell, type Grade, type Level, type Member, type RuleDefect } from "./cells.ts";
import { elementOf, keyOf, type ElementGraph, type ElementNode, type GraphEdge, type GraphNode } from "../element-graph.ts";

const CEILING = "Built is the ceiling. No test or example exercises a framework cell.";
const STAKEHOLDER = new Set(["consulted", "informed"]);

const nodeAt = (g: ElementGraph, i: Graph.NodeIndex): GraphNode => Option.getOrThrow(Graph.getNode(g.graph, i));
const edgeAt = (g: ElementGraph, i: Graph.EdgeIndex): Graph.Edge<GraphEdge> => Option.getOrThrow(Graph.getEdge(g.graph, i));

const asLevel = (n: number): Level | null => (n === 1 || n === 2 || n === 3 || n === 4 || n === 5 ? n : null);

const byId = (a: Member, b: Member): number => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

type Part = AnatomyParts["parts"][number];

/** The element's neighbours along one part's edges. Each one resolved, so each one is built. */
export function membersAlong(g: ElementGraph, element: ElementNode, part: Part): Member[] {
  if (part.id === "identity") return [{ id: element.id, state: "built" }];
  const index = g.index.get(keyOf(element));
  if (index === undefined || part.edges.length === 0) return [];
  const edgeKinds = new Set(part.edges);
  const nodeKinds = new Set(part.nodes);
  const members = new Map<string, Member>();
  const add = (n: GraphNode) => {
    if (!nodeKinds.has(n.kind) || members.has(n.id)) return;
    members.set(n.id, { id: n.id, state: "built" });
  };

  for (const e of [...Graph.outgoingEdges(g.graph, index), ...Graph.incomingEdges(g.graph, index)].map((x) => edgeAt(g, x))) {
    if (!edgeKinds.has(e.data.kind)) continue;
    if (part.id === "stakeholders" && e.data.kind === "raci" && !STAKEHOLDER.has(e.data.raci)) continue;
    add(nodeAt(g, e.source === index ? e.target : e.source));
  }

  const workflows = Graph.incomingEdges(g.graph, index).map((x) => edgeAt(g, x))
    .flatMap((e) => (e.data.kind === "belongs-to" || e.data.kind === "performs" ? [e.source] : []));
  const workEdge = (kind: string): boolean => kind === "reads" || kind === "writes" || kind === "listens";
  const resolvesOnly = edgeKinds.has("resolves") && !edgeKinds.has("reads") && !edgeKinds.has("writes") && !edgeKinds.has("listens");
  const routes: Graph.NodeIndex[] = [];
  for (const w of workflows) {
    for (const e of Graph.outgoingEdges(g.graph, w).map((x) => edgeAt(g, x))) {
      if (!workEdge(e.data.kind)) continue;
      const route = nodeAt(g, e.target);
      if (route.kind !== "route") continue;
      if (edgeKinds.has(e.data.kind)) add(route);
      if (edgeKinds.has(e.data.kind) || resolvesOnly) routes.push(e.target);
    }
  }
  if (edgeKinds.has("resolves")) {
    for (const r of routes) {
      const resolved = Graph.outgoingEdges(g.graph, r).map((x) => edgeAt(g, x)).filter((e) => e.data.kind === "resolves");
      if (resolved.length) add(nodeAt(g, r));
      for (const e of resolved) add(nodeAt(g, e.target));
    }
  }
  if (edgeKinds.has("reads") && nodeKinds.has("document")) {
    const written = workflows.flatMap((w) => Graph.outgoingEdges(g.graph, w).map((x) => edgeAt(g, x))
      .filter((e) => e.data.kind === "writes")
      .flatMap((e) => Graph.outgoingEdges(g.graph, e.target).map((x) => edgeAt(g, x)).filter((r) => r.data.kind === "resolves").map((r) => r.target)));
    for (const rec of written) {
      for (const e of Graph.incomingEdges(g.graph, rec).map((x) => edgeAt(g, x))) {
        if (e.data.kind !== "reads") continue;
        const from = nodeAt(g, e.source);
        if (from.kind === "document") add(from);
      }
    }
  }
  if (edgeKinds.has("produces")) {
    for (const e of Graph.incomingEdges(g.graph, index).map((x) => edgeAt(g, x))) {
      if (e.data.kind !== "raci") continue;
      for (const p of Graph.outgoingEdges(g.graph, e.source).map((x) => edgeAt(g, x))) {
        if (p.data.kind === "produces") add(nodeAt(g, p.target));
      }
    }
  }
  return [...members.values()].sort(byId);
}

export type BadLevel = { readonly _tag: "BadLevel"; readonly id: string; readonly level: number };

/** One element's framework cells, in the catalog's order, and the grade of those cells. */
export type FrameworkShow = {
  readonly element: { readonly id: string; readonly name: string; readonly level: Level; readonly function: string | null };
  readonly layer: "framework";
  readonly performer: AnatomyProfilesPerformer;
  readonly ceiling: "built";
  readonly note: string;
  readonly grade: Grade["grade"];
  readonly counts: Grade["counts"];
  readonly cells: readonly Cell[];
};

/** The framework cells of one element. Undefined when the graph has no such element. */
export function frameworkShow(
  g: ElementGraph,
  parts: AnatomyParts,
  profiles: AnatomyProfiles,
  ref: string,
  performer: AnatomyProfilesPerformer,
): FrameworkShow | RuleDefect | BadLevel | undefined {
  const element = elementOf(g, ref);
  if (!element) return undefined;
  const level = asLevel(element.level);
  if (!level) return { _tag: "BadLevel", id: element.id, level: element.level };
  const cells: Cell[] = [];
  for (const part of parts.parts) {
    const made = cellOf({ element: element.id, level, performer, part: part.id, layer: "framework", members: membersAlong(g, element, part), profiles });
    if ("_tag" in made) return made;
    cells.push(made);
  }
  const graded = grade(cells);
  return {
    element: { id: element.id, name: element.name, level, function: element.function },
    layer: "framework",
    performer,
    ceiling: "built",
    note: CEILING,
    grade: graded.grade,
    counts: graded.counts,
    cells,
  };
}
