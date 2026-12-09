// Tests propagation over the venture graph's edges (packages/naive/src/platform/graph/propagate.ts), EE-300.
//
//   node packages/naive/src/platform/graph/propagate-test.ts
//
// The four graphs of docs/design/models/graph-propagation/Propagate.tla are run here against the same
// synchronous reference the model checks the chaotic order against, so the code and the model answer alike; two
// of TLC's bug paths are regression tests of their own. Then each rule of EE-300 section 6 that the shapes do
// not reach: the pin, the window, the dangling edge, the self edge, `whatIf` and the derived pass.

import assert from "node:assert/strict";
import { nodeId } from "./machine.ts";
import type { Cause, Effective, Instant, KindId, NodeId, NodeState, RegisteredKind } from "./machine.ts";
import { EDGE_RULES, graphStates, propagate, unknownNode, whatIf } from "./propagate.ts";
import type { Edge, EdgeRule, OwnView } from "./propagate.ts";

let passed = 0;
const test = (name: string, fn: () => void): void => { fn(); passed++; console.log(`ok ${name}`); };

const AT = "2026-01-01T00:00:00Z" as Instant;
const id = (key: string): NodeId => nodeId("element" as KindId, key);
const cause = (about: string): Cause =>
  ({ key: `run-failed:${about}` as Cause["key"], kind: "run-failed", about, weight: "impaired", roots: [] });

/** A node with its own state: down by its own events, or sound. */
const own = (key: string, o: { down?: boolean; level?: number | null; version?: string | null } = {}): OwnView => ({
  id: id(key),
  own: { s: o.down ? "degraded" : "operating", data: null, causes: o.down ? [cause(key)] : [] },
  stage: "done",
  level: o.level ?? null,
  version: (o.version ?? null) as OwnView["version"],
});

const feeds = (dependent: string, on: string): Edge => ({
  kind: "feeds", dependent: id(dependent), on: id(on), pin: null, valid: null,
  source: { from: "workflow", at: "test" },
});

const rootsOf = (e: Effective): readonly string[] =>
  [...new Set(e.causes.flatMap((c) => c.roots))].sort().map((r) => r.split("/")[1] as string);

// The four shapes of Propagate.tla, with its own `Deps`, `Down` and `OwnLevel`.
const SHAPES: readonly {
  readonly name: string;
  readonly deps: Readonly<Record<string, readonly string[]>>;
  readonly down: readonly string[];
  readonly levels: Readonly<Record<string, number>>;
}[] = [
  { name: "a cycle through every node", deps: { a: ["c"], b: ["a"], c: ["b"] }, down: ["a", "c"], levels: { a: 3, b: 2, c: 4 } },
  { name: "a diamond", deps: { a: [], b: ["a"], c: ["a", "b"] }, down: ["a"], levels: { a: 1, b: 5, c: 5 } },
  { name: "a two-cycle feeding a third", deps: { a: ["b"], b: ["a"], c: ["b"] }, down: ["b"], levels: { a: 4, b: 2, c: 5 } },
  { name: "a chain", deps: { a: [], b: ["a"], c: ["b"] }, down: ["a"], levels: { a: 0, b: 5, c: 5 } },
];
const SLACK = 1;

/** The model's `Answer`: synchronous rounds, one per node and one more, which is enough on three nodes. */
function reference(shape: typeof SHAPES[number]): { roots: Record<string, string[]>; level: Record<string, number> } {
  const names = Object.keys(shape.deps).sort();
  let roots: Record<string, string[]> = Object.fromEntries(names.map((n) => [n, shape.down.includes(n) ? [n] : []]));
  let level: Record<string, number> = { ...shape.levels };
  for (let k = 0; k <= names.length; k++) {
    const r = roots, l = level;
    roots = Object.fromEntries(names.map((n) => [n,
      [...new Set([...(shape.down.includes(n) ? [n] : []), ...(shape.deps[n] as string[]).flatMap((u) => r[u] as string[])])].sort()]));
    level = Object.fromEntries(names.map((n) => [n,
      Math.min(shape.levels[n] as number, ...(shape.deps[n] as string[]).map((u) => (l[u] as number) + SLACK))]));
  }
  return { roots, level };
}

const runShape = (shape: typeof SHAPES[number], rules = EDGE_RULES): ReadonlyMap<NodeId, Effective> => propagate(
  Object.keys(shape.deps).map((n) => own(n, { down: shape.down.includes(n), level: shape.levels[n] })),
  Object.entries(shape.deps).flatMap(([n, ds]) => ds.map((u) => feeds(n, u))),
  rules, AT,
);

for (const shape of SHAPES) {
  test(`the fixpoint over ${shape.name} is the model's synchronous answer`, () => {
    const got = runShape(shape);
    const want = reference(shape);
    for (const n of Object.keys(shape.deps).sort()) {
      const e = got.get(id(n)) as Effective;
      assert.deepEqual(rootsOf(e), want.roots[n], `roots of ${n} in ${shape.name}`);
      assert.equal(e.level, want.level[n], `level of ${n} in ${shape.name}`);
    }
  });
}

test("the order the nodes and the edges are given in does not change the answer", () => {
  const shape = SHAPES[0] as typeof SHAPES[number];
  const nodes = Object.keys(shape.deps).map((n) => own(n, { down: shape.down.includes(n), level: shape.levels[n] }));
  const edges = Object.entries(shape.deps).flatMap(([n, ds]) => ds.map((u) => feeds(n, u)));
  const straight = runShape(shape);
  const shuffled = propagate([...nodes].reverse(), [...edges].reverse(), EDGE_RULES, AT);
  for (const n of Object.keys(shape.deps)) {
    assert.deepEqual(shuffled.get(id(n)), straight.get(id(n)), n);
  }
});

test("a node keeps the roots that reached it (TLC: a step that drops them never settles)", () => {
  // The cycle. Every node is reached by both down nodes once the roots have gone round, which is the answer a
  // step that recomputes a node from its own state alone can never reach.
  const got = runShape(SHAPES[0] as typeof SHAPES[number]);
  assert.deepEqual(rootsOf(got.get(id("b")) as Effective), ["a", "c"]);
  assert.deepEqual(rootsOf(got.get(id("c")) as Effective), ["a", "c"]);
});

test("a level cap travels past one hop (TLC: a cap on the dependency's own level does not)", () => {
  // The chain, where a is 0: b is capped at 1 by a, and c at 2 by b. A cap read from c's dependency's own level
  // would leave c at 5, which is the counter-example TLC gives.
  const got = runShape(SHAPES[3] as typeof SHAPES[number]);
  assert.equal((got.get(id("b")) as Effective).level, 1);
  assert.equal((got.get(id("c")) as Effective).level, 2);
  assert.deepEqual((got.get(id("c")) as Effective).capped_by, [id("b")]);
});

test("a node is sound when nothing upstream is harmed", () => {
  const got = propagate([own("a"), own("b")], [feeds("b", "a")], EDGE_RULES, AT);
  assert.equal((got.get(id("b")) as Effective).standing, "sound");
  assert.deepEqual((got.get(id("b")) as Effective).causes, []);
});

test("a node's own causes stay its own, and standing reads both", () => {
  const got = propagate([own("a", { down: true }), own("b")], [feeds("b", "a")], EDGE_RULES, AT);
  const a = got.get(id("a")) as Effective;
  const b = got.get(id("b")) as Effective;
  assert.equal(a.standing, "impaired");
  assert.equal(a.own.causes.length, 1);
  assert.equal(b.own.causes.length, 0);
  assert.equal(b.causes.length, 1);
  assert.equal((b.causes[0] as Cause).kind, "upstream");
  assert.equal(b.standing, "impaired");
});

test("requires brings a node down while what it requires is not done", () => {
  const waiting: OwnView = { ...own("gate"), stage: "open" };
  const edge: Edge = { ...feeds("route", "gate"), kind: "requires" };
  const got = propagate([own("route"), waiting], [edge], EDGE_RULES, AT);
  const route = got.get(id("route")) as Effective;
  assert.equal(route.standing, "down");
  assert.equal((route.causes[0] as Cause).kind, "blocked");
  const done = propagate([own("route"), { ...waiting, stage: "done" }], [edge], EDGE_RULES, AT);
  assert.equal((done.get(id("route")) as Effective).standing, "sound");
});

test("a pinned edge raises stale only once the dependency's bytes have moved", () => {
  const pinned: Edge = { ...feeds("page", "fact"), kind: "binds", pin: "sha-1" as Edge["pin"] };
  const same = propagate([own("page"), own("fact", { version: "sha-1" })], [pinned], EDGE_RULES, AT);
  assert.deepEqual((same.get(id("page")) as Effective).causes, []);
  const moved = propagate([own("page"), own("fact", { version: "sha-2" })], [pinned], EDGE_RULES, AT);
  const page = moved.get(id("page")) as Effective;
  assert.equal((page.causes[0] as Cause).kind, "stale");
  assert.equal(page.standing, "note");
  // An edge with no pin reads nothing of the bytes.
  const unpinned = propagate([own("page"), own("fact", { version: "sha-2" })], [{ ...pinned, pin: null }], EDGE_RULES, AT);
  assert.deepEqual((unpinned.get(id("page")) as Effective).causes, []);
});

test("an edge outside its window is not read", () => {
  const windowed: Edge = {
    ...feeds("b", "a"),
    valid: { from: "2026-02-01T00:00:00Z" as Instant, to: "2026-03-01T00:00:00Z" as Instant },
  };
  const nodes = [own("a", { down: true }), own("b")];
  assert.deepEqual(propagate(nodes, [windowed], EDGE_RULES, AT).get(id("b"))?.causes, []);
  const inside = propagate(nodes, [windowed], EDGE_RULES, "2026-02-15T00:00:00Z" as Instant);
  assert.equal((inside.get(id("b")) as Effective).standing, "impaired");
  const after = propagate(nodes, [windowed], EDGE_RULES, "2026-03-01T00:00:00Z" as Instant);
  assert.deepEqual(after.get(id("b"))?.causes, []);
});

test("an edge from a node to itself is dropped", () => {
  const got = propagate([own("a", { down: true })], [feeds("a", "a")], EDGE_RULES, AT);
  // Its own cause and nothing else: a node is not upstream of itself, whatever a catalog says.
  assert.deepEqual((got.get(id("a")) as Effective).causes.map((c) => c.kind), ["run-failed"]);
});

test("an edge naming a node nothing knows reads it as absent, and never throws", () => {
  const edge: Edge = { ...feeds("b", "ghost"), kind: "requires" };
  const got = propagate([own("b")], [edge], EDGE_RULES, AT);
  assert.deepEqual(got.get(id("ghost")), unknownNode(id("ghost")));
  assert.equal((got.get(id("b")) as Effective).standing, "down");
});

test("a rule that raises nothing brings nothing", () => {
  const quiet: Edge = { ...feeds("b", "a"), kind: "follows" };
  const got = propagate([own("a", { down: true }), own("b")], [quiet], EDGE_RULES, AT);
  assert.deepEqual((got.get(id("b")) as Effective).causes, []);
});

test("two lines of one rule are one cause, whichever order they are written in", () => {
  // `feeds` raises `upstream` from the stage and from the standing. A dependency that is both absent and harmed
  // fires both, and the dependent carries one cause with the roots of each.
  const gone: OwnView = { ...own("a", { down: true }), stage: "absent" };
  const forward = propagate([gone, own("b")], [feeds("b", "a")], EDGE_RULES, AT);
  const b = forward.get(id("b")) as Effective;
  assert.equal(b.causes.length, 1);
  const reversed: Record<string, EdgeRule> = {
    ...EDGE_RULES,
    feeds: { ...EDGE_RULES.feeds, raises: [...EDGE_RULES.feeds.raises].reverse() },
  };
  const back = propagate([gone, own("b")], [feeds("b", "a")], reversed as typeof EDGE_RULES, AT);
  assert.deepEqual(back.get(id("b")), b);
});

test("whatIf reports every node that moves and nothing else", () => {
  const nodes = [own("a"), own("b"), own("c")];
  const edges = [feeds("b", "a"), feeds("c", "b")];
  const moved = whatIf(nodes, edges, EDGE_RULES, AT, own("a", { down: true }));
  assert.deepEqual(moved.map((m) => m.id), [id("a"), id("b"), id("c")]);
  assert.equal(moved[0]?.now.standing, "sound");
  assert.equal(moved[0]?.then.standing, "impaired");
  assert.deepEqual(whatIf(nodes, edges, EDGE_RULES, AT, own("a")), []);
  // A node the graph does not have yet is added rather than replaced. Only `a` moves: an absent node already
  // feeds its dependent the same harm, so `b` reads the same either way.
  const added = whatIf([own("b")], [feeds("b", "a")], EDGE_RULES, AT, own("a", { down: true }));
  assert.deepEqual(added.map((m) => m.id), [id("a")]);
  assert.equal(added[0]?.now.stage, "absent");
  assert.equal(added[0]?.then.stage, "done");
});

test("graphStates resolves a derived kind from its edges before the fixpoint", () => {
  // A kind with no events of its own, whose state is read from what it requires: the route kind's shape.
  const kind = {
    id: "gatelike" as KindId,
    source: "edges" as const,
    machine: "none" as RegisteredKind["machine"],
    stageOf: (s: string): Effective["stage"] => (s === "open" ? "done" : "open"),
    stepRaw: null as never,
    stepByGuards: null as never,
    table: null as never,
    after: [] as readonly KindId[],
    reads: ["requires"] as const,
    derive: (depends: (edge: "requires") => readonly Effective[]): NodeState<string, unknown> => ({
      s: depends("requires").every((d) => d.stage === "done") ? "open" : "locked",
      data: null,
      causes: [],
    }),
    stored: null,
  } as unknown as RegisteredKind;
  const kinds = new Map<KindId, RegisteredKind>([[kind.id, kind]]);
  const route = nodeId("gatelike" as KindId, "marketing/message");
  const edge = (stage: OwnView["stage"]): { nodes: OwnView[]; edges: Edge[] } => ({
    nodes: [{ ...own("prereq"), stage }],
    edges: [{ kind: "requires", dependent: route, on: id("prereq"), pin: null, valid: null, source: { from: "ref", at: "test" } }],
  });
  const open = edge("done");
  const got = graphStates({ own: open.nodes, edges: open.edges, kinds, on: AT });
  assert.equal((got.get(route) as Effective).own.s, "open");
  assert.equal((got.get(route) as Effective).stage, "done");
  const shut = edge("open");
  const locked = graphStates({ own: shut.nodes, edges: shut.edges, kinds, on: AT });
  assert.equal((locked.get(route) as Effective).own.s, "locked");
  // The third stratum still runs over the derived node: `requires` on an unmet prerequisite brings it down.
  assert.equal((locked.get(route) as Effective).standing, "down");
});

console.log(`\n${passed} tests passed`);
