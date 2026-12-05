// Tests the one machine every node kind runs (packages/naive/src/platform/graph/machine.ts), EE-300. The node id,
// the cause list, every outcome of `step`, `replay` with its timers and anomalies, `describe` and `register`, and
// each rule of `kindProblems` on a table that breaks it.
//
//   node packages/naive/src/platform/graph/machine-test.ts
//
// The Lean model in packages/naive/lean/Naive/Graph/ proves the control and the cause list for every table; this
// tests the parts Lean does not model: the data, the causes a step raises, the timers and the table rules.

import assert from "node:assert/strict";
import { conformance, type ConformanceData, type ConformanceState } from "./conformance.ts";
import {
  causeKey, clearCauses, describe, kindProblems, kinds, mayFire, nodeId, parseNodeId, principalOf, raiseCauses,
  register, replay, standingOf, step,
} from "./machine.ts";
import type {
  Actor, Cause, CauseKey, EventOf, Instant, KindId, NodeKind, NodeState, Occurrence, Outcome, Parsed, RegisteredKind,
  StepCtx,
} from "./machine.ts";

let passed = 0;
const test = (name: string, fn: () => void): void => { fn(); passed++; console.log(`ok ${name}`); };

const AT = "2026-01-01T00:00:00Z" as Instant;
const PERSON: Actor = { kind: "person", id: "torian", verified: true };
const AGENT: Actor = { kind: "agent", id: "strategy-agent", session: null };
const WORKER: Actor = { kind: "worker", id: "w1", role: "strategy-agent", token: null };
const EVIDENCE: Actor = { kind: "system", id: "evidence" };
const CLOCK: Actor = { kind: "system", id: "clock" };

/** A door's context: nothing admitted, no override, nobody the party, unless the case says otherwise. */
const ctx = (actor: Actor, over?: Partial<StepCtx>): StepCtx =>
  ({ actor, at: AT, depends: () => [], override: null, party: () => false, admitted: false, ...over });

const START: NodeState<ConformanceState, ConformanceData> =
  { s: "absent", data: { writes: [], owner: null, expires: null, observed: 0 }, causes: [] };
const at = (s: ConformanceState, data: Partial<ConformanceData> = {}, causes: readonly Cause[] = []):
  NodeState<ConformanceState, ConformanceData> => ({ s, data: { ...START.data, ...data }, causes });
/** One event through the real kind, with the payload untyped so a case can fire an event the kind does not have. */
const loose = conformance as unknown as NodeKind<ConformanceState, ConformanceData, Record<string, unknown>>;
const fire = (
  state: NodeState<ConformanceState, ConformanceData>, event: { readonly kind: string; readonly payload: unknown }, c: StepCtx,
): Outcome<ConformanceState, ConformanceData> => step(loose, state, event, c);
const propose = { kind: "propose", payload: { named: true, writes: ["a", "b"], owner: "torian", expires: null } };
const EXPIRED = causeKey("expired", "the conformance node");

test("a node id is its kind, its key and its part, and reads back", () => {
  assert.equal(nodeId("goal" as KindId, "g1"), "goal/g1");
  assert.equal(nodeId("handoff" as KindId, "h1", "step2"), "handoff/h1#step2");
  assert.deepEqual(parseNodeId("goal/g1"), { kind: "goal", key: "g1", part: null });
  assert.deepEqual(parseNodeId("handoff/h1#step2"), { kind: "handoff", key: "h1", part: "step2" });
  assert.equal(parseNodeId("goal"), null);
  assert.equal(parseNodeId("/g1"), null);
  assert.equal(parseNodeId("goal/"), null);
  assert.equal(parseNodeId("goal/g1#a#b"), null);
  assert.throws(() => nodeId("" as KindId, "g1"));
  assert.throws(() => nodeId("a/b" as KindId, "g1"));
  assert.throws(() => nodeId("goal" as KindId, "g#1"));
  assert.throws(() => nodeId("goal" as KindId, "g1", ""));
});

test("a worker is an agent, and every other actor is its own principal", () => {
  assert.equal(principalOf(PERSON), "person");
  assert.equal(principalOf(AGENT), "agent");
  assert.equal(principalOf(WORKER), "agent");
  assert.equal(principalOf(CLOCK), "system");
});

test("the cause list is sorted by key, holds a key once and takes the heaviest weight", () => {
  const one = raiseCauses([], [{ kind: "stale", about: "b", weight: "note" }, { kind: "expired", about: "a", weight: "down" }]);
  assert.deepEqual(one.map((c) => c.key), ["expired:a", "stale:b"]);
  assert.equal(standingOf(one), "down");
  const twice = raiseCauses(one, [{ kind: "stale", about: "b", weight: "impaired" }]);
  assert.equal(twice.length, 2);
  assert.equal(twice[1]?.weight, "impaired");
  assert.deepEqual(twice.map((c) => c.key), ["expired:a", "stale:b"]);
  assert.deepEqual(clearCauses(twice, ["expired:a" as CauseKey]).map((c) => c.key), ["stale:b"]);
  assert.equal(standingOf([]), "sound");
  assert.equal(standingOf(raiseCauses([], [{ kind: "hole", about: "x", weight: "note" }])), "note");
  // The order the reasons were raised in does not show: two replays give the same list, so a checkpoint compares equal.
  const other = raiseCauses([], [{ kind: "expired", about: "a", weight: "down" }, { kind: "stale", about: "b", weight: "impaired" }]);
  assert.deepEqual(other, twice);
});

test("who may fire an event, by its authority", () => {
  const party = (party: boolean) => ({ actor: AGENT, party: () => party });
  assert.ok(mayFire({ who: "anyone" }, { actor: AGENT, party: () => false }));
  assert.ok(mayFire({ who: "person" }, { actor: PERSON, party: () => false }));
  assert.ok(!mayFire({ who: "person" }, { actor: WORKER, party: () => false }));
  assert.ok(mayFire({ who: "party", field: conformance.fields!.proposed!.frozen![0]! }, party(true)));
  assert.ok(!mayFire({ who: "party", field: conformance.fields!.proposed!.frozen![0]! }, party(false)));
  assert.ok(mayFire({ who: "system", id: "clock" }, { actor: CLOCK, party: () => false }));
  assert.ok(!mayFire({ who: "system", id: "clock" }, { actor: EVIDENCE, party: () => false }));
});

test("an event the kind does not have is refused for a person too", () => {
  const out = fire(START, { kind: "vanish", payload: {} }, ctx(PERSON));
  assert.equal(out.moved, false);
  assert.equal(out.refused?.rule, "no-event");
  assert.equal(out.to, START);
});

test("an event the state has no row for is refused, and the refusal names the state", () => {
  const out = fire(START, { kind: "settle", payload: { ready: true } }, ctx(PERSON));
  assert.equal(out.refused?.rule, "no-row");
  assert.match(out.refused?.why ?? "", /absent/);
});

test("a failed guard refuses, and the refusal is the guard's own sentence", () => {
  const out = fire(START, { kind: "propose", payload: {} }, ctx(PERSON));
  assert.equal(out.refused?.rule, "guard");
  assert.equal(out.refused?.why, "a conformance node is proposed with a name");
  assert.equal(out.refused?.refuse_rule, null);
});

test("a person passes a failed guard on an overridable event with a reason, and an agent never does", () => {
  const running = at("running", { writes: ["a"] });
  const held = fire(running, { kind: "settle", payload: {} }, ctx(PERSON));
  assert.equal(held.refused?.rule, "guard");
  const over = fire(running, { kind: "settle", payload: {} }, ctx(PERSON, { override: "the evidence is in the thread" }));
  assert.equal(over.moved, true);
  assert.equal(over.to.s, "settled");
  const agent = fire(running, { kind: "settle", payload: {} }, ctx(AGENT, { override: "I am sure" }));
  assert.equal(agent.refused?.rule, "guard");
});

test("an act only a person may fire refuses an agent with its rule, and the state is unchanged", () => {
  const out = fire(at("proposed"), { kind: "start", payload: { writes: ["a"] } }, ctx(AGENT));
  assert.equal(out.moved, false);
  assert.equal(out.held, false);
  assert.equal(out.refused?.rule, "authority");
  assert.equal(out.refused?.refuse_rule, "grants-reach");
  assert.equal(out.to.s, "proposed");
});

test("an act whose column holds is held for an agent, with no refusal", () => {
  const out = fire(at("running"), { kind: "settle", payload: { ready: true } }, ctx(AGENT));
  assert.equal(out.held, true);
  assert.equal(out.moved, false);
  assert.equal(out.refused, null);
  assert.equal(out.to.s, "running");
});

test("only the party a field names fires a party's act", () => {
  const running = at("running", { owner: "torian" });
  assert.equal(fire(running, { kind: "handover", payload: { to: "sam" } }, ctx(AGENT)).refused?.refuse_rule, "wrong-party");
  const ok = fire(running, { kind: "handover", payload: { to: "sam" } }, ctx(AGENT, { party: () => true }));
  assert.equal(ok.moved, true);
  assert.equal(ok.to.s, "running");
  assert.equal(ok.to.data.owner, "sam");
});

test("an observation fired by the system its authority names is admitted, and another system is refused", () => {
  const ok = fire(at("running"), { kind: "observe", payload: { note: "it happened" } }, ctx(EVIDENCE));
  assert.equal(ok.moved, true);
  assert.equal(ok.to.data.observed, 1);
  assert.equal(fire(at("running"), { kind: "observe", payload: { note: "x" } }, ctx(CLOCK)).refused?.rule, "authority");
});

test("an admitted event is not judged on authority again, because the door judged it when it was written", () => {
  const out = fire(at("proposed"), { kind: "start", payload: { writes: ["a"] } }, ctx(AGENT, { admitted: true }));
  assert.equal(out.moved, true);
  assert.equal(out.to.s, "running");
});

test("nothing leaves an absorbing state", () => {
  for (const e of [{ kind: "close", payload: { why: "again" } }, { kind: "observe", payload: { note: "x" } }]) {
    const out = fire(at("closed"), e, ctx(PERSON));
    assert.equal(out.moved, false);
    assert.equal(out.refused?.rule, "no-row");
  }
});

test("a move reduces the data, a self move keeps the status, and the causes are raised and cleared", () => {
  const first = fire(START, propose, ctx(AGENT));
  assert.equal(first.to.s, "proposed");
  assert.deepEqual(first.to.data.writes, ["a", "b"]);
  const started = fire(first.to, { kind: "start", payload: { writes: ["a"] } }, ctx(PERSON));
  assert.deepEqual(started.to.data.writes, ["a"], "a start narrows the writes and never widens them");
  const lapsed = fire(started.to, { kind: "lapse", payload: {} }, ctx(CLOCK));
  assert.equal(lapsed.to.s, "closed");
  assert.deepEqual(lapsed.to.causes.map((c) => c.key), [EXPIRED]);
  assert.equal(standingOf(lapsed.to.causes), "down");
  const cleared = fire(at("running", {}, lapsed.to.causes), { kind: "observe", payload: { note: "it is back" } }, ctx(EVIDENCE));
  assert.deepEqual(cleared.to.causes, []);
  assert.equal(cleared.to.s, "running", "a self move keeps the status and still runs reduce and clears");
  assert.equal(cleared.to.data.observed, 1);
});

test("replay folds a node's logged events in order and never judges authority again", () => {
  const log = (kind: string, payload: unknown, actor: Actor, t: string): Occurrence =>
    ({ node: nodeId("conformance" as KindId, "c1"), kind, payload, actor, at: t as Instant, override: null });
  const out = replay(conformance, [
    log("propose", propose.payload, AGENT, "2026-01-02T00:00:00Z"),
    log("start", { writes: ["a"] }, AGENT, "2026-01-03T00:00:00Z"),
    log("observe", { note: "x" }, EVIDENCE, "2026-01-04T00:00:00Z"),
  ], "2026-01-05T00:00:00Z" as Instant);
  assert.equal(out.state.s, "running");
  assert.equal(out.state.data.observed, 1);
  assert.deepEqual(out.anomalies, []);
  assert.equal(out.next_timer, null);
});

test("a logged event the table has no row for is an anomaly, and replay keeps going", () => {
  const log = (kind: string, payload: unknown, t: string): Occurrence =>
    ({ node: nodeId("conformance" as KindId, "c1"), kind, payload, actor: PERSON, at: t as Instant, override: null });
  const out = replay(conformance, [
    log("settle", { ready: true }, "2026-01-02T00:00:00Z"),
    log("propose", propose.payload, "2026-01-03T00:00:00Z"),
  ], "2026-01-09T00:00:00Z" as Instant);
  assert.equal(out.state.s, "proposed");
  assert.equal(out.anomalies.length, 1);
  assert.equal(out.anomalies[0]?.kind, "settle");
  assert.equal(out.anomalies[0]?.refusal.rule, "no-row");
});

test("the clock fires the timers the state names, and a read before one does not see it", () => {
  const log: Occurrence = {
    node: nodeId("conformance" as KindId, "c1"), kind: "propose", at: "2026-01-02T00:00:00Z" as Instant,
    payload: { named: true, writes: [], owner: "torian", expires: "2026-01-06T00:00:00Z" }, actor: PERSON, override: null,
  };
  const before = replay(conformance, [log], "2026-01-05T00:00:00Z" as Instant);
  assert.equal(before.state.s, "proposed");
  assert.equal(before.next_timer, "2026-01-06T00:00:00Z");
  const after = replay(conformance, [log], "2026-01-07T00:00:00Z" as Instant);
  assert.equal(after.state.s, "closed");
  assert.deepEqual(after.state.causes.map((c) => c.key), [EXPIRED]);
  assert.equal(after.next_timer, null, "an absorbing state names no timer");
});

test("replay goes on from a checkpoint and gives the state the whole log gives", () => {
  const log = (kind: string, payload: unknown, t: string): Occurrence =>
    ({ node: nodeId("conformance" as KindId, "c1"), kind, payload, actor: PERSON, at: t as Instant, override: null });
  const all = [log("propose", propose.payload, "2026-01-02T00:00:00Z"), log("start", { writes: ["a"] }, "2026-01-03T00:00:00Z")];
  const on = "2026-01-05T00:00:00Z" as Instant;
  const checkpoint = replay(conformance, all.slice(0, 1), on);
  const from = replay(conformance, all.slice(1), on, checkpoint.state);
  assert.deepEqual(from.state, replay(conformance, all, on).state);
});

/** A kind whose state keeps naming a timer: the one shape replay bounds rather than looping. */
const forever: NodeKind<"on", null, { tick: Record<string, never> }> = {
  id: "forever" as KindId,
  source: "events",
  states: { on: { stage: "open" } },
  initial: { s: "on", data: null },
  events: { tick: { class: "timer", by: { who: "system", id: "clock" }, agent: "refuse", refuse_rule: "wrong-party", why: "the clock ticks", parse: (raw: unknown): Parsed<Record<string, never>> => ({ ok: true, value: raw as Record<string, never> }) } },
  moves: [{ from: "on", on: "tick", to: "same" }],
  timers: () => [{ at: "2026-01-01T00:00:00Z" as Instant, fire: { kind: "tick", payload: {} } }],
};

test("a state that keeps naming one timer is an anomaly, not a loop", () => {
  const out = replay(forever, [], "2026-01-02T00:00:00Z" as Instant);
  assert.equal(out.anomalies.length, 1);
  assert.match(out.anomalies[0]?.refusal.why ?? "", /fired 1000 timers/);
});

test("describe gives the table, a stable sha, the stage of each state and a step with the types erased", () => {
  const k = describe(conformance);
  assert.equal(k.id, "conformance");
  assert.equal(k.source, "events");
  assert.equal(k.machine, describe(conformance).machine, "the sha is the table alone, so two runs agree");
  assert.notEqual(k.machine, describe(forever).machine);
  assert.equal(k.stageOf("running"), "open");
  assert.throws(() => k.stageOf("nowhere"));
  assert.deepEqual(k.table.guards, ["named", "ready"]);
  assert.equal(k.table.moves.filter((m) => m.on === "observe").length, 2, "one row per from");
  assert.equal(k.table.moves.find((m) => m.on === "handover")?.to, "same");
  assert.equal(k.stored, null, "the conformance kind is a fixture and no record projects it");
  assert.equal(k.stepRaw({ s: "proposed", data: START.data, causes: [] }, "start", { writes: [] }, ctx(PERSON)).moved, true);
});

test("stepByGuards reads the guards by name, which is what the Lean model reads", () => {
  const k = describe(conformance);
  const state = { s: "absent", data: START.data, causes: [] };
  assert.equal(k.stepByGuards([])(state, "propose", {}, ctx(PERSON)).refused?.rule, "guard");
  const moved = k.stepByGuards(["named"])(state, "propose", {}, ctx(PERSON));
  assert.equal(moved.moved, true);
  assert.equal(moved.to.s, "proposed");
  assert.equal(moved.to.data, START.data, "the driven step leaves the data as it was");
});

test("register holds a kind once, and kinds() is every one registered", () => {
  const registered = register(forever);
  assert.equal(registered.id, "forever");
  assert.equal(kinds().get("forever" as KindId)?.id, "forever");
  assert.throws(() => register(forever), /registered already/);
});

/** One kind described, with the fields the case changes. Only the table matters to `kindProblems`. */
const broken = (over: Partial<NodeKind<string, null, Record<string, unknown>>>): ReadonlyMap<KindId, RegisteredKind> => {
  const base: NodeKind<string, null, Record<string, unknown>> = {
    id: "broken" as KindId, source: "events", states: { a: { stage: "open" } }, initial: { s: "a", data: null },
    events: { go: { class: "act", by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone goes", parse: (raw: unknown): Parsed<unknown> => ({ ok: true, value: raw }) } },
    moves: [{ from: "a", on: "go", to: "a" }],
  };
  const k = describe({ ...base, ...over });
  return new Map([[k.id, k]]);
};
const only = (over: Partial<NodeKind<string, null, Record<string, unknown>>>, like: RegExp): void => {
  const out = kindProblems(broken(over));
  assert.ok(out.some((p) => like.test(p)), `expected a problem matching ${like}, got ${JSON.stringify(out)}`);
};

test("the shipped tables break no rule", () => {
  assert.deepEqual(kindProblems(new Map([[describe(conformance).id, describe(conformance)]])), []);
  assert.deepEqual(kindProblems(broken({})), []);
});

test("kindProblems names every rule a table breaks", () => {
  const k = describe(conformance);
  assert.match(kindProblems(new Map([["other" as KindId, k]]))[0]!, /under another id/);
  only({ states: {} }, /at least one state/);
  only({ states: { a: { stage: "live" as "open" } } }, /the state a has no stage/);
  only({ moves: [{ from: "b", on: "go", to: "a" }] }, /comes from a state the kind lacks/);
  only({ moves: [{ from: "a", on: "go", to: "b" }] }, /goes to a state the kind lacks/);
  only({ moves: [{ from: "a", on: "stop", to: "a" }] }, /names an event the kind lacks/);
  only({ states: { a: { stage: "gone", absorbing: true } } }, /which is absorbing/);
  only({ moves: [{ from: "a", on: "go", to: "a", when: ["ready"] }] }, /names a guard the kind does not define/);
  only({ moves: [] }, /a dead event/);
  const spec = (over: Partial<NodeKind<string, null, Record<string, unknown>>["events"][string]>) =>
    ({ events: { go: { class: "act" as const, by: { who: "anyone" as const }, agent: "hold" as const, refuse_rule: null, why: "anyone goes", parse: (raw: unknown): Parsed<unknown> => ({ ok: true, value: raw }), ...over } } });
  only(spec({ by: { who: "person" }, agent: "refuse" }), /names no refuse rule/);
  only(spec({ by: { who: "person" }, refuse_rule: "grants-reach" }), /holds and names a refuse rule/);
  only(spec({ refuse_rule: "grants-reach" }), /is anyone's and names a refuse rule/);
  only({ guards: { ready: () => null } }, /a dead guard/);
});

test("an overridable event never reaches an absorbing state", () => {
  const states = { a: { stage: "open" as const }, z: { stage: "gone" as const, absorbing: true as const } };
  const events = { go: { class: "act" as const, by: { who: "person" as const }, agent: "hold" as const, refuse_rule: null, why: "a person goes", overridable: true as const, parse: (raw: unknown): Parsed<unknown> => ({ ok: true, value: raw }) } };
  only({ states, events, moves: [{ from: "a", on: "go", to: "z" }] }, /a person never overrides a guard on a one-way move/);
});

test("two acts that carry one pair of statuses need the write to name the event", () => {
  const events = {
    go: { class: "act" as const, by: { who: "anyone" as const }, agent: "hold" as const, refuse_rule: null, why: "anyone goes", parse: (raw: unknown): Parsed<unknown> => ({ ok: true, value: raw }) },
    leave: { class: "act" as const, by: { who: "anyone" as const }, agent: "hold" as const, refuse_rule: null, why: "anyone leaves", parse: (raw: unknown): Parsed<unknown> => ({ ok: true, value: raw }) },
  };
  const stored = {
    record: "things/[id]", read: (): null => null,
    write: (): Readonly<Record<string, unknown>> => ({}),
  };
  const moves = [{ from: "a", on: "go", to: "a" }, { from: "a", on: "leave", to: "a" }];
  only({ events, moves, stored }, /both carry a -> a/);
  // The same two acts, with the kind reading the command's name: no ambiguity is left for the diff to guess.
  assert.deepEqual(kindProblems(broken({ events, moves, stored: { ...stored, intents: () => [] } })), []);
});

test("a derived kind that runs after an unregistered kind, and a cycle among derived kinds", () => {
  const derived = (id: string, after: readonly string[]): RegisteredKind => describe({
    id: id as KindId, source: "edges", states: { a: { stage: "open" } }, reads: ["feeds"],
    after: after as readonly KindId[], derive: () => ({ s: "a", data: null }),
  });
  const one = derived("one", ["missing"]);
  assert.match(kindProblems(new Map([[one.id, one]]))[0]!, /it runs after missing, which is not registered/);
  const a = derived("a", ["b"]);
  const b = derived("b", ["a"]);
  const out = kindProblems(new Map([[a.id, a], [b.id, b]]));
  assert.ok(out.some((p) => /run in a cycle/.test(p)), JSON.stringify(out));
  // A derived kind refuses every event: it has no table of its own to fire one against.
  assert.equal(a.stepRaw({ s: "a", data: null, causes: [] }, "go", {}, ctx(PERSON)).refused?.rule, "no-event");
  assert.equal(a.stepByGuards([])({ s: "a", data: null, causes: [] }, "go", {}, ctx(PERSON)).refused?.rule, "no-event");
});

test("baseline sets the state to what the record claims, and a record that claims nothing is refused", () => {
  const kind = {
    id: "thing" as KindId, source: "events" as const,
    states: { absent: { stage: "absent" as const }, open: { stage: "open" as const } },
    initial: { s: "absent" as const, data: { n: 0 } },
    events: {},
    moves: [],
    stored: {
      record: "things/[id]",
      read: (record: unknown) => {
        const n = (record as { n?: unknown }).n;
        return typeof n === "number" ? { s: "open" as const, data: { n } } : null;
      },
      write: (state: NodeState<"absent" | "open", { n: number }>) => ({ n: state.data.n }),
    },
  };
  const opened = step(kind, { s: "absent", data: { n: 0 }, causes: [] }, { kind: "baseline", payload: { n: 4 } }, ctx(PERSON, { admitted: true }));
  assert.equal(opened.moved, true);
  assert.equal(opened.to.s, "open");
  assert.equal(opened.to.data.n, 4);
  assert.deepEqual(opened.to.causes, []);
  const none = step(kind, { s: "absent", data: { n: 0 }, causes: [] }, { kind: "baseline", payload: {} }, ctx(PERSON, { admitted: true }));
  assert.equal(none.moved, false);
  assert.equal(none.refused?.rule, "no-event");
});

console.log(`\n${passed} tests passed`);
