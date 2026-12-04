// Framework cells as queries over the element graph (EE-302, A7). Pure.
//
// A cell is the element's neighbours along the part's edges. membersOf returns those neighbours as members, each
// marked built, because the graph holds only what resolved. It does not mark a member declared or verified.
//
//   membersOf(graph, "1.1", part)
//   completeGaps(graph, parts, profiles)
//
// A part whose framework text starts with "new:" or says "not built" has no members. A part with no edges whose only
// node kind is the element, and whose source exists, has the element itself as its member. Other parts take the
// nodes of the kinds the part names that those edges reach.
//
// Edges that leave the element (uses, measures, raises, follows, governed-by, feeds) are one hop. Edges that arrive
// (raci, deployed-for, belongs-to, performs, feeds) are one hop the other way. Stakeholders keep consulted and
// informed only. reads, writes, resolves and produces are not incident on the element, so the walk goes through the
// workflow or the role the graph attaches, then along the part's edges. A route is one of the element's when a
// workflow attached to it reads or writes the route. resolves keeps a route that resolves, or the record it resolves
// to, as the part's nodes say. produces keeps what an attached role produces. A document that reads a record the
// element writes is a document-kind member.
//
// completeGaps grades every element for every performer. It fails a performer whose grade is not complete by naming
// each cell that is not verified or not applicable. A line names the performer only when the other performer does
// not have the same cell. A coverage defect is a line too, the same defect cellOf returns.

import { Graph, Option } from "effect";
import type { AnatomyParts, AnatomyProfiles, AnatomyProfilesPerformer } from "../../records/types/records.d.ts";
import { elementOf, keyOf, type ElementGraph, type ElementNode, type GraphEdge, type GraphNode } from "../element-graph.ts";
import { cellOf, grade, type Cell, type Layer, type Level, type Member, type RuleDefect } from "./cells.ts";

export type PartEdges = Pick<AnatomyParts["parts"][number], "id" | "nodes" | "edges" | "framework">;

const nodeAt = (g: ElementGraph, i: Graph.NodeIndex): GraphNode => Option.getOrThrow(Graph.getNode(g.graph, i));
const edgeAt = (g: ElementGraph, i: Graph.EdgeIndex): Graph.Edge<GraphEdge> => Option.getOrThrow(Graph.getEdge(g.graph, i));
const outgoing = (g: ElementGraph, i: Graph.NodeIndex) => Graph.outgoingEdges(g.graph, i).map((e) => edgeAt(g, e));
const incoming = (g: ElementGraph, i: Graph.NodeIndex) => Graph.incomingEdges(g.graph, i).map((e) => edgeAt(g, e));

const byElement = (a: string, b: string): number => {
  const na = /^\d/.test(a), nb = /^\d/.test(b);
  if (na !== nb) return na ? -1 : 1;
  if (!na) return a < b ? -1 : a > b ? 1 : 0;
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) if ((pa[i] ?? -1) !== (pb[i] ?? -1)) return (pa[i] ?? -1) - (pb[i] ?? -1);
  return 0;
};

const asLevel = (n: number): Level | null => (n === 1 || n === 2 || n === 3 || n === 4 || n === 5 ? n : null);
const isDefect = (made: Cell | RuleDefect): made is RuleDefect => "_tag" in made;

/** The framework text says the source is not in the graph yet. */
const sourceMissing = (framework: string): boolean => framework.startsWith("new:") || framework.includes("not built");

const elementsOf = (g: ElementGraph): ElementNode[] => {
  const out: ElementNode[] = [];
  for (const [, n] of Graph.entries(Graph.nodes(g.graph))) if (n.kind === "element") out.push(n);
  return out.sort((a, b) => byElement(a.id, b.id));
};

/**
 * The members of one part of one element. Each neighbour the part's edges reach is built.
 * A part with no source yet, or an element the graph does not hold, has none.
 */
export function membersOf(g: ElementGraph, elementId: string, part: PartEdges): Member[] {
  if (sourceMissing(part.framework)) return [];
  const element = elementOf(g, elementId);
  if (!element) return [];
  if (part.edges.length === 0) {
    return part.nodes.length === 1 && part.nodes[0] === "element" ? [{ id: element.id, state: "built" }] : [];
  }
  const at = g.index.get(keyOf(element));
  if (at === undefined) return [];
  const edges = new Set(part.edges);
  const kinds = new Set(part.nodes);
  const found = new Map<string, Member>();
  const add = (n: GraphNode) => {
    if (!kinds.has(n.kind) || (n.kind === "element" && n.id === element.id)) return;
    found.set(`${n.kind}:${n.id}`, { id: n.id, state: "built" });
  };
  const stake = part.id === "stakeholders";

  for (const x of outgoing(g, at)) if (edges.has(x.data.kind)) add(nodeAt(g, x.target));
  for (const x of incoming(g, at)) {
    if (!edges.has(x.data.kind)) continue;
    if (stake && x.data.kind === "raci" && x.data.raci !== "consulted" && x.data.raci !== "informed") continue;
    add(nodeAt(g, x.source));
  }

  const workflows = incoming(g, at).flatMap((x) => (x.data.kind === "belongs-to" || x.data.kind === "performs" ? [x.source] : []));
  const wantRoute = kinds.has("route");
  const wantRecord = kinds.has("record");
  const wantDocument = kinds.has("document");
  if (edges.has("reads") || edges.has("writes") || edges.has("resolves")) {
    for (const w of workflows) for (const x of outgoing(g, w)) {
      if (x.data.kind !== "reads" && x.data.kind !== "writes") continue;
      const route = nodeAt(g, x.target);
      if ((x.data.kind === "reads" && edges.has("reads")) || (x.data.kind === "writes" && edges.has("writes"))) add(route);
      if (route.kind !== "route") continue;
      const resolved = outgoing(g, x.target).filter((r) => r.data.kind === "resolves");
      if (edges.has("resolves") && wantRoute && resolved.length) add(route);
      if (edges.has("resolves") && wantRecord) for (const r of resolved) add(nodeAt(g, r.target));
      if (wantDocument && edges.has("reads")) for (const r of resolved) for (const back of incoming(g, r.target)) if (back.data.kind === "reads" && nodeAt(g, back.source).kind === "document") add(nodeAt(g, back.source));
    }
  }
  if (edges.has("produces") || (edges.has("reads") && wantDocument)) {
    for (const x of incoming(g, at)) {
      if (x.data.kind !== "raci") continue;
      if (stake && x.data.raci !== "consulted" && x.data.raci !== "informed") continue;
      for (const p of outgoing(g, x.source)) if (edges.has(p.data.kind) && (p.data.kind === "produces" || p.data.kind === "reads")) add(nodeAt(g, p.target));
    }
  }

  return [...found.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

const lineOf = (element: string, part: string, layer: Layer, state: string, performers: ReadonlySet<string>, all: number): string => {
  const who = performers.size === all ? "" : ` performer ${[...performers].sort().join(",")}`;
  return `element ${element}${who} part ${part} layer ${layer}: ${state}`;
};

/**
 * One line per cell that keeps an element from complete on the framework layer, and one line per coverage defect.
 * A performer is named only when the other performers do not share that cell.
 */
export function completeGaps(g: ElementGraph, parts: AnatomyParts, profiles: AnatomyProfiles): string[] {
  const all = profiles.performers.length;
  const lines: { at: string; text: string }[] = [];
  for (const element of elementsOf(g)) {
    const level = asLevel(element.level);
    if (level === null) {
      lines.push({ at: element.id, text: `element ${element.id}: level ${element.level} is not 1 to 5` });
      continue;
    }
    const held = new Map<string, { part: string; layer: Layer; state: string; performers: Set<string> }>();
    const memberCache = new Map<string, Member[]>();
    for (const performer of profiles.performers) {
      const cells: Cell[] = [];
      let defect = false;
      for (const part of parts.parts) {
        const cached = memberCache.get(part.id) ?? membersOf(g, element.id, part);
        if (!memberCache.has(part.id)) memberCache.set(part.id, cached);
        const made = cellOf({
          element: element.id,
          level,
          performer,
          part: part.id,
          layer: "framework",
          members: cached,
          profiles,
        });
        if (isDefect(made)) {
          defect = true;
          const key = `defect\u0000${part.id}\u0000${made.found}`;
          const row = held.get(key) ?? { part: part.id, layer: "framework" as const, state: `${made.found} profile rules`, performers: new Set<string>() };
          row.performers.add(performer);
          held.set(key, row);
          continue;
        }
        cells.push(made);
      }
      if (!defect && grade(cells).grade === "complete") continue;
      for (const cell of cells) {
        if (cell.state === "verified" || cell.state === "not-applicable") continue;
        const key = `${cell.part}\u0000${cell.state}`;
        const row = held.get(key) ?? { part: cell.part, layer: cell.layer, state: cell.state, performers: new Set<string>() };
        row.performers.add(performer);
        held.set(key, row);
      }
    }
    for (const row of held.values()) lines.push({ at: element.id, text: lineOf(element.id, row.part, row.layer, row.state, row.performers, all) });
  }
  return lines.sort((a, b) => byElement(a.at, b.at) || (a.text < b.text ? -1 : a.text > b.text ? 1 : 0)).map((l) => l.text);
}

/** The lines completeGaps would give for one element's cells, already built. Used when a caller passes members cellOf did not read from the graph. */
export function gapLines(element: string, cells: readonly Cell[], performers: readonly AnatomyProfilesPerformer[], performer: AnatomyProfilesPerformer): string[] {
  if (grade(cells).grade === "complete") return [];
  return cells
    .filter((cell) => cell.state !== "verified" && cell.state !== "not-applicable")
    .map((cell) => lineOf(element, cell.part, cell.layer, cell.state, new Set([performer]), performers.length));
}
