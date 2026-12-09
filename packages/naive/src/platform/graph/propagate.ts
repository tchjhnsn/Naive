// Propagation over the venture graph's edges (EE-300 section 6). Every edge reads one way: the `dependent`
// depends on `on`, and harm flows from `on` to the dependent, whatever the kind. This file is the third stratum
// of the read: the own state of every node is replayed first, the derived kinds are resolved in `after` order
// second, and causes and levels are then taken to their least fixpoint, where cycles are allowed because `feeds`
// has them.
//
//   propagate(own, edges, EDGE_RULES, on)   every node's effective state: stage, causes, standing, level
//   graphStates({ own, edges, kinds, on })  the second and third strata together, derived kinds included
//   whatIf(own, edges, rules, on, change)   what moves downstream if one node's own view were different
//
// Why it stops, and why the order cannot change the answer. A rule reads the dependency's own stage and its pin,
// which this stratum never changes, or its effective standing as at least this bad, which only grows. So the
// round is monotone and inflationary on a finite lattice: a set of cause keys per node out of a finite universe,
// and a level that only falls. Each round reads only the round before, so visiting order cannot change the
// result, and the bound is the height of the lattice. A rule that is not of this shape cannot be written,
// because `Raise` has no field for it. docs/design/models/graph-propagation/Propagate.tla checks exactly that in
// TLC: over four graphs, one of them a cycle through every node, any order of recomputation settles on the
// synchronous answer and settles at all. Two of its bug paths are regression tests in propagate-test.ts: a
// recomputed node that drops the roots that reached it, and a level cap that reads the dependency's own level
// rather than its capped one, which never travels past one hop.
//
// Not built: the `deprecated` note the design's table puts on `instance-of` and `on`. `Raise.when` reads the
// dependency's stage, its standing and its pin, and a definition that is deprecated rather than retired is none
// of the three, which is the design's own section 15, point 4. The rules below raise `orphaned` for a retired
// definition and leave the note out rather than widen `Raise`.

import type {
  Cause, CauseKind, CauseSeed, EdgeKind, Effective, Instant, KindId, NodeId, NodeState, RegisteredKind, Sha,
  Stage, Standing, Weight,
} from "./machine.ts";
import { parseNodeId, raiseCauses, standingOf } from "./machine.ts";

/** The venture's clock at a read, and nothing else a propagation needs of time. */
export type { Instant };

/**
 * One edge. `dependent` depends on `on`, so harm flows from `on` to `dependent`. An edge from a node to itself
 * is dropped: a node is not upstream of itself, whatever a catalog says.
 */
export interface Edge {
  readonly kind: EdgeKind;
  readonly dependent: NodeId;
  readonly on: NodeId;
  /** The version of `on` the dependent was written against, for `cites` and `binds`. Null is no pin. */
  readonly pin: Sha | null;
  /** When the edge holds in the world. Null is always. */
  readonly valid: { readonly from: Instant; readonly to: Instant | null } | null;
  readonly source: { readonly from: "ref" | "workflow" | "catalog" | "phase" | "link"; readonly at: string };
}

/**
 * A node's own view: what its own events left behind, before any edge is read. `own` carries the status, the
 * data and the causes the node's own events raised, which is what `Effective.own` wants, so nothing is copied.
 */
export interface OwnView {
  readonly id: NodeId;
  readonly own: NodeState<string, unknown>;
  readonly stage: Stage;
  /** Its capability level from its own evidence, or null for a kind that keeps none. */
  readonly level: number | null;
  /** The sha256 of the node's bytes now, which a pinned edge is compared with. */
  readonly version: Sha | null;
}

/** One line of a rule: when the dependency is so, the dependent carries this cause. Every named part must hold. */
export interface Raise {
  readonly when: {
    readonly stage?: readonly Stage[];
    /** The dependency's effective standing is at least this bad. */
    readonly standing?: Weight;
    /** The dependency's bytes are not the ones the edge pinned. */
    readonly moved_past_pin?: true;
  };
  readonly cause: CauseKind;
  readonly weight: Weight;
}

export interface EdgeRule {
  readonly kind: EdgeKind;
  readonly raises: readonly Raise[];
  /** The dependent's level is capped at the dependency's plus this. Null is no link between levels. */
  readonly level_slack: number | null;
  readonly link: "declared-only" | "auto" | "person";
  readonly acyclic: boolean;
}

const rule = (
  kind: EdgeKind, raises: readonly Raise[],
  rest: { level_slack?: number; link?: EdgeRule["link"]; acyclic?: boolean } = {},
): EdgeRule => ({
  kind, raises, level_slack: rest.level_slack ?? null, link: rest.link ?? "declared-only", acyclic: rest.acyclic ?? true,
});

/** The rules of EE-300 section 6, as data. One line per row of that table. */
export const EDGE_RULES: Readonly<Record<EdgeKind, EdgeRule>> = {
  feeds: rule("feeds", [
    { when: { stage: ["absent", "gone"] }, cause: "upstream", weight: "impaired" },
    { when: { standing: "impaired" }, cause: "upstream", weight: "impaired" },
  ], { level_slack: 1, acyclic: false }),
  requires: rule("requires", [{ when: { stage: ["absent", "proposed", "open"] }, cause: "blocked", weight: "down" }]),
  derives: rule("derives", [
    { when: { stage: ["gone"] }, cause: "orphaned", weight: "impaired" },
    { when: { stage: ["proposed"] }, cause: "unsupported", weight: "note" },
  ], { link: "person" }),
  cites: rule("cites", [
    { when: { moved_past_pin: true }, cause: "stale", weight: "note" },
    { when: { stage: ["gone"] }, cause: "unsupported", weight: "impaired" },
  ], { link: "auto" }),
  binds: rule("binds", [{ when: { moved_past_pin: true }, cause: "stale", weight: "note" }]),
  contains: rule("contains", [{ when: { stage: ["absent"] }, cause: "hole", weight: "note" }]),
  "instance-of": rule("instance-of", [{ when: { stage: ["gone"] }, cause: "orphaned", weight: "impaired" }]),
  decides: rule("decides", [{ when: { stage: ["proposed", "open"] }, cause: "undecided", weight: "note" }], { link: "person" }),
  follows: rule("follows", []),
  supersedes: rule("supersedes", [], { link: "person" }),
  accountable: rule("accountable", [{ when: { stage: ["absent", "gone"] }, cause: "unowned", weight: "note" }]),
  on: rule("on", [{ when: { stage: ["gone"] }, cause: "deprecated", weight: "note" }], { link: "person" }),
  relates: rule("relates", [], { link: "auto" }),
};

const WEIGHTS: readonly Weight[] = ["note", "impaired", "down"];
/** Whether a standing is at least as bad as a weight. `sound` is never as bad as anything. */
const atLeast = (s: Standing, w: Weight): boolean => s !== "sound" && WEIGHTS.indexOf(s) >= WEIGHTS.indexOf(w);

const byText = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);
const byId = (a: NodeId, b: NodeId): number => byText(a, b);
/** An edge holds when the clock is inside its window. An edge with no window always holds. */
const holdsAt = (e: Edge, on: Instant): boolean =>
  e.valid === null || (e.valid.from <= on && (e.valid.to === null || on < e.valid.to));

/** A node nothing knows: absent, with no data and no causes. Every reader gets the same answer for one. */
export const unknownNode = (id: NodeId): Effective => ({
  id, own: { s: "absent", data: null, causes: [] }, stage: "absent", causes: [], standing: "sound",
  level: null, capped_by: [],
});

/**
 * A node's own view as the effective state the rounds start from. A cause a node's own events raised is rooted
 * in that node, so one a kind left unrooted is given the node itself: a kind says what went wrong and this
 * stratum says whose it is. `own` is left exactly as replay wrote it.
 */
const effectiveOf = (o: OwnView): Effective => {
  const causes = o.own.causes.map((c) => (c.roots.length ? c : { ...c, roots: [o.id] }));
  return { id: o.id, own: o.own, stage: o.stage, causes, standing: standingOf(causes), level: o.level, capped_by: [] };
};

/**
 * The nodes whose own state started the harm a dependency hands on: the dependency itself when it is harmed in
 * itself, and every root that reached it. A node with nothing to name is its own root, so a reader is never told
 * a node is harmed and shown nobody.
 */
const rootsOf = (dep: Effective, startedHere: boolean): readonly NodeId[] => {
  const here = startedHere || dep.own.causes.length > 0 ? [dep.id] : [];
  const all = [...new Set([...here, ...dep.causes.flatMap((c) => c.roots)])].sort(byId);
  return all.length ? all : [dep.id];
};

const heavier = (a: Weight, b: Weight): Weight => (WEIGHTS.indexOf(a) >= WEIGHTS.indexOf(b) ? a : b);

/**
 * The causes one edge brings the dependent, by its rule. Two lines of one rule that raise the same cause are one
 * cause, with the heavier weight and the roots of both, so the order the lines are written in cannot change the
 * answer any more than the order the nodes are visited in can.
 */
function alongEdge(e: Edge, dep: Effective, r: EdgeRule, version: Sha | null): readonly CauseSeed[] {
  const out = new Map<CauseKind, { weight: Weight; roots: NodeId[] }>();
  for (const raise of r.raises) {
    const byStage = raise.when.stage === undefined || raise.when.stage.includes(dep.stage);
    const byStanding = raise.when.standing === undefined || atLeast(dep.standing, raise.when.standing);
    const byPin = raise.when.moved_past_pin === undefined
      || (e.pin !== null && version !== null && version !== e.pin);
    if (!byStage || !byStanding || !byPin) continue;
    // The harm started in the dependency itself unless this line reads its standing, which may have reached it
    // from further upstream.
    const roots = rootsOf(dep, raise.when.standing === undefined);
    const held = out.get(raise.cause);
    if (held) { held.weight = heavier(held.weight, raise.weight); held.roots.push(...roots); }
    else out.set(raise.cause, { weight: raise.weight, roots: [...roots] });
  }
  return [...out].map(([kind, v]) => ({
    kind, about: `${e.kind}:${dep.id}`, weight: v.weight, roots: [...new Set(v.roots)].sort(byId),
  }));
}

const sameCauses = (a: readonly Cause[], b: readonly Cause[]): boolean =>
  a.length === b.length && a.every((c, i) => {
    const o = b[i] as Cause;
    return c.key === o.key && c.weight === o.weight && c.roots.length === o.roots.length && c.roots.every((r, j) => r === o.roots[j]);
  });
const same = (a: Effective, b: Effective): boolean =>
  a.stage === b.stage && a.level === b.level && a.standing === b.standing
  && a.capped_by.length === b.capped_by.length && a.capped_by.every((x, i) => x === b.capped_by[i])
  && sameCauses(a.causes, b.causes);

/**
 * The least fixpoint of the edge rules over the own views. Pure, deterministic, and terminating on cycles: every
 * round only adds causes and only lowers levels, and each round reads the round before alone.
 *
 * A node an edge names that no own view has is read as absent, so a dangling edge is a hole and never a throw.
 */
export function propagate(
  own: readonly OwnView[], edges: readonly Edge[], rules: Readonly<Record<EdgeKind, EdgeRule>>, on: Instant,
): ReadonlyMap<NodeId, Effective> {
  const base = new Map<NodeId, Effective>();
  const versions = new Map<NodeId, Sha | null>();
  for (const o of [...own].sort((a, b) => byId(a.id, b.id))) {
    base.set(o.id, effectiveOf(o));
    versions.set(o.id, o.version);
  }
  const live = edges.filter((e) => e.dependent !== e.on && holdsAt(e, on));
  for (const e of live) {
    for (const id of [e.dependent, e.on]) if (!base.has(id)) base.set(id, unknownNode(id));
  }
  const ids = [...base.keys()].sort(byId);
  const incoming = new Map<NodeId, Edge[]>();
  for (const e of live) incoming.set(e.dependent, [...(incoming.get(e.dependent) ?? []), e]);

  let round = new Map(base);
  // The height of the lattice: each node may gain a cause per edge and lose its level step by step.
  const bound = ids.length * (live.length + 8) + 2;
  for (let i = 0; i <= bound; i++) {
    const next = new Map<NodeId, Effective>();
    for (const id of ids) {
      const node = base.get(id) as Effective;
      const ins = (incoming.get(id) ?? []).slice().sort((a, b) => byId(a.on, b.on) || (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0));
      const seeds: CauseSeed[] = [];
      let level = node.level;
      const capped: NodeId[] = [];
      for (const e of ins) {
        const dep = round.get(e.on) ?? unknownNode(e.on);
        seeds.push(...alongEdge(e, dep, rules[e.kind], versions.get(e.on) ?? null));
        const slack = rules[e.kind].level_slack;
        if (slack === null || dep.level === null) continue;
        const cap = dep.level + slack;
        if (level === null || cap < level) { level = cap; capped.length = 0; capped.push(e.on); }
        else if (cap === level && node.level !== null && cap < node.level && !capped.includes(e.on)) capped.push(e.on);
      }
      const causes = raiseCauses(node.causes, seeds);
      next.set(id, { ...node, causes, standing: standingOf(causes), level, capped_by: capped });
    }
    if (ids.every((id) => same(next.get(id) as Effective, round.get(id) as Effective))) return next;
    round = next;
  }
  // Unreachable: every round is at or above the one before on a lattice no higher than `bound`, so one of them
  // changes nothing (`settles` in packages/naive/lean/Naive/Graph/Propagate.lean). Returning the last round
  // rather than throwing keeps this function total, which is what lets every caller stay pure.
  return round;
}

/** What one node's own view being different would do downstream: every node whose effective state moves. */
export function whatIf(
  own: readonly OwnView[], edges: readonly Edge[], rules: Readonly<Record<EdgeKind, EdgeRule>>, on: Instant,
  change: OwnView,
): readonly { readonly id: NodeId; readonly now: Effective; readonly then: Effective }[] {
  const now = propagate(own, edges, rules, on);
  const then = propagate(own.some((o) => o.id === change.id) ? own.map((o) => (o.id === change.id ? change : o)) : [...own, change], edges, rules, on);
  const ids = [...new Set([...now.keys(), ...then.keys()])].sort(byId);
  return ids.flatMap((id) => {
    const a = now.get(id) ?? unknownNode(id);
    const b = then.get(id) ?? unknownNode(id);
    return same(a, b) ? [] : [{ id, now: a, then: b }];
  });
}

/** What `graphStates` reads: the own views replay gave, the edges, and the kinds the derived pass runs. */
export interface GraphInput {
  readonly own: readonly OwnView[];
  readonly edges: readonly Edge[];
  readonly kinds: ReadonlyMap<KindId, RegisteredKind>;
  readonly on: Instant;
  readonly rules?: Readonly<Record<EdgeKind, EdgeRule>>;
}

/** The derived kinds in `after` order. `kindProblems` keeps them a DAG, so this is one walk and never a loop. */
function derivedOrder(kinds: ReadonlyMap<KindId, RegisteredKind>): readonly RegisteredKind[] {
  const out: RegisteredKind[] = [];
  const done = new Set<KindId>();
  const open = new Set<KindId>();
  const walk = (id: KindId): void => {
    const k = kinds.get(id);
    if (!k || k.source !== "edges" || done.has(id) || open.has(id)) return;
    open.add(id);
    for (const a of k.after) walk(a);
    open.delete(id);
    done.add(id);
    out.push(k);
  };
  for (const id of [...kinds.keys()].sort(byText)) walk(id);
  return out;
}

/**
 * The second and third strata as one read: the derived kinds resolved in `after` order over the own views, then
 * causes and levels to their least fixpoint over every node. The first stratum, each node's own state by replay,
 * is `checkpoints.ts`, which hands its answer in as `own`.
 *
 * A derived node is any node an edge names whose kind is a derived kind. Its `derive` reads what it depends on as
 * the strata before it left them, which is why the order is `after` order and why `kindProblems` refuses a cycle
 * among derived kinds.
 */
export function graphStates(input: GraphInput): ReadonlyMap<NodeId, Effective> {
  const rules = input.rules ?? EDGE_RULES;
  const own = [...input.own];
  const named = new Set<NodeId>(own.map((o) => o.id));
  const live = input.edges.filter((e) => e.dependent !== e.on && holdsAt(e, input.on));
  for (const k of derivedOrder(input.kinds)) {
    const settled = propagate(own, live, rules, input.on);
    const nodes = [...new Set(live.flatMap((e) => [e.dependent, e.on]).filter((id) => !named.has(id) && parseNodeId(id)?.kind === k.id))].sort(byId);
    for (const id of nodes) {
      const depends = (edge: EdgeKind): readonly Effective[] =>
        live.filter((e) => e.dependent === id && e.kind === edge).map((e) => settled.get(e.on) ?? unknownNode(e.on));
      const state = (k.derive as NonNullable<RegisteredKind["derive"]>)(depends, input.on);
      own.push({ id, own: state, stage: k.stageOf(state.s), level: null, version: null });
      named.add(id);
    }
  }
  return propagate(own, live, rules, input.on);
}
