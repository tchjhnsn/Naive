// A route as a node kind of the venture graph (EE-305, EE-300). A route is the address of a record collection,
// such as `product/versions/[id]`, and every runtime view and workflow view names it, because every step writes
// through one. It has no acts of its own: nobody opens or locks a route. Its state is derived from what acts on it
// at the route today, so it is a derived kind.
//
// - locked: something it requires is not done. The capability lock (engine/capabilities.ts) and the prerequisites
//   lock (engine/prerequisites.ts) both refuse a write to a covered route; each reaches the route as a `requires`
//   edge to a node whose stage is not `done`.
// - held: it is open, and a record it contains carries a `held` cause, a draft the gate (engine/gate.ts) holds for
//   a person to accept or reject.
// - open: nothing it requires is undone and nothing it contains is held.
//
// Propagation resolves it: `graphStates` in platform/graph/propagate.ts calls `derive` with the edges it is given,
// in `after` order, before the causes and levels settle, so a route read through `graphOf` comes out of the graph
// and not out of what the caller already knew. What is not built is a producer for those edges: a route's
// `requires` edges would point at a capability and a prerequisite, and neither is a node kind yet, so nothing can
// honestly emit them from a venture and the router still asks the locks and the gate directly. `routeState` is the
// rule those three already follow, written once.

import type { DerivedKind, EdgeKind, Effective, KindId, NodeId, RegisteredKind } from "../../platform/graph/machine.ts";
import { describe } from "../../platform/graph/machine.ts";

export const STATUSES = ["locked", "open", "held"] as const;
export type RouteState = typeof STATUSES[number];

/** Why a route is in its state: the nodes that lock it and the records held on it. */
export interface RouteData {
  readonly locks: readonly NodeId[];
  readonly held: readonly NodeId[];
}

/** The rule, pure: locked beats held beats open. */
export function routeState(depends: (edge: EdgeKind) => readonly Effective[]): { readonly s: RouteState; readonly data: RouteData } {
  const locks = depends("requires").filter((d) => d.stage !== "done").map((d) => d.id);
  const held = depends("contains").filter((d) => d.causes.some((c) => c.kind === "held")).map((d) => d.id);
  const s: RouteState = locks.length > 0 ? "locked" : held.length > 0 ? "held" : "open";
  return { s, data: { locks, held } };
}

export const route: DerivedKind<RouteState, RouteData> = {
  id: "route" as KindId,
  source: "edges",
  states: { locked: { stage: "open" }, open: { stage: "open" }, held: { stage: "open" } },
  reads: ["requires", "contains"],
  after: [],
  derive: (depends) => routeState(depends),
};

/** The kinds this module offers the registry, described. */
export const REGISTERED: readonly RegisteredKind[] = [describe(route)];
