// The route kind's rule (EE-305): locked beats held beats open, and the route has no events of its own.
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Cause, CauseKey, EdgeKind, Effective, Instant, NodeId } from "../../platform/graph/machine.ts";
import { graphStates, type Edge, type OwnView } from "../../platform/graph/propagate.ts";
import { REGISTERED, routeState } from "./route.ts";

const node = (id: string, stage: Effective["stage"], held = false): Effective => ({
  id: id as NodeId, own: { s: "x", data: null, causes: [] }, stage, standing: held ? "note" : "sound", level: null, capped_by: [],
  causes: held ? [{ key: "held:draft" as CauseKey, kind: "held", about: "a draft", weight: "note", roots: [] } satisfies Cause] : [],
});
const edges = (m: Partial<Record<EdgeKind, Effective[]>>) => (e: EdgeKind) => m[e] ?? [];

test("open when nothing it requires is undone and nothing it contains is held", () => {
  assert.equal(routeState(edges({ requires: [node("capability/site-build", "done")], contains: [node("marketing-message/hero", "open")] })).s, "open");
});
test("locked while its capability or a prerequisite is not done, and it names them", () => {
  const r = routeState(edges({ requires: [node("capability/site-build", "proposed"), node("record/foundation/pre-registration", "done")] }));
  assert.equal(r.s, "locked");
  assert.deepEqual(r.data.locks, ["capability/site-build"]);
});
test("held when open and the gate holds a draft on it", () => {
  const r = routeState(edges({ contains: [node("version-scope/v1", "proposed", true)] }));
  assert.equal(r.s, "held");
  assert.deepEqual(r.data.held, ["version-scope/v1"]);
});
test("locked beats held", () => {
  assert.equal(routeState(edges({ requires: [node("capability/x", "open")], contains: [node("r/1", "open", true)] })).s, "locked");
});
test("a route has no events: every event is refused", () => {
  const [k] = REGISTERED;
  assert.equal(k!.source, "edges");
  assert.equal(k!.stepRaw({ s: "open", data: null, causes: [] }, "lock", {}, { actor: { kind: "person", id: "p", verified: true }, at: "2026-01-01T00:00:00Z" as never, depends: () => [], override: null, party: () => false, admitted: false }).refused?.rule, "no-event");
});

// The same rule, reached the way a read reaches it: `graphStates` resolves the route from its edges, so the
// route's own state comes out of propagation and not out of what the caller already knew (EE-300 section 7).
test("graphStates derives a route from its edges", () => {
  const kinds = new Map(REGISTERED.map((k) => [k.id, k]));
  const route = "route/product%2Fversions" as NodeId;
  const view = (id: string, stage: Effective["stage"], causes: Cause[] = []): OwnView =>
    ({ id: id as NodeId, own: { s: "x", data: null, causes }, stage, level: null, version: null });
  const held: Cause = { key: "held:draft" as CauseKey, kind: "held", about: "a draft", weight: "note", roots: [] };
  const at = "2026-12-08T00:00:00Z" as Instant;
  const edge = (kind: EdgeKind, on: string): Edge =>
    ({ kind, dependent: route, on: on as NodeId, pin: null, valid: null, source: { from: "catalog", at: "t" } });

  const open = graphStates({
    own: [view("capability/site-build", "done"), view("version-scope/v1", "open")],
    edges: [edge("requires", "capability/site-build"), edge("contains", "version-scope/v1")], kinds, on: at,
  });
  assert.equal((open.get(route) as Effective).own.s, "open");

  const drafted = graphStates({
    own: [view("capability/site-build", "done"), view("version-scope/v1", "open", [held])],
    edges: [edge("requires", "capability/site-build"), edge("contains", "version-scope/v1")], kinds, on: at,
  });
  assert.equal((drafted.get(route) as Effective).own.s, "held");

  const shut = graphStates({
    own: [view("capability/site-build", "proposed"), view("version-scope/v1", "open", [held])],
    edges: [edge("requires", "capability/site-build"), edge("contains", "version-scope/v1")], kinds, on: at,
  });
  assert.equal((shut.get(route) as Effective).own.s, "locked");
  // And the third stratum still runs over it: the unmet requirement brings the route itself down.
  assert.equal((shut.get(route) as Effective).standing, "down");
});
