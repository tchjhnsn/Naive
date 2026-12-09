// Tests one replay over every node and the checkpoint cache (packages/naive/src/platform/graph/checkpoints.ts),
// EE-300 section 10.
//
//   node packages/naive/src/platform/graph/checkpoints-test.ts
//
// The three bug paths docs/design/models/graph-propagation/Cache.tla gives when a key is dropped are the three
// tests named for them: a prefix rechained (`NoHead.cfg`), a kind rebuilt (`NoMachine.cfg`) and a clock past a
// timer the fold declined to fire (`NoClock.cfg`). In each the cached read must still be the full replay.

import assert from "node:assert/strict";
import { Effect } from "effect";
import { memoryFs, VentureFs } from "../../core/effect/fs.ts";
import { blobHash, blobRel } from "../../core/blobs.ts";
import { describe, nodeId } from "./machine.ts";
import type {
  EventOf, Instant, KindId, NodeKind, NodeState, Parsed, RegisteredKind, Timer,
} from "./machine.ts";
import { CHECKPOINTS, checkState, graphOf, readAll, stateOf, timelineOf } from "./checkpoints.ts";
import type { Edge } from "./propagate.ts";

const DIR = "/v";
const on = <A, E>(fs: ReturnType<typeof memoryFs>, effect: Effect.Effect<A, E, "naive/VentureFs">): A => {
  const exit = Effect.runSyncExit(Effect.provideService(effect, VentureFs, fs));
  if (exit._tag === "Failure") throw exit.cause;
  return exit.value;
};

let passed = 0;
const test = (name: string, fn: () => void): void => { fn(); passed++; console.log(`ok ${name}`); };

const NOW = "2026-06-01T00:00:00.000Z" as Instant;
const ok = <P>(raw: unknown): Parsed<P> => ({ ok: true, value: (raw ?? {}) as P });

type TallyState = "absent" | "open" | "closed";
interface TallyData { readonly n: number; readonly expires: string | null }
type TallyEvents = { readonly add: { readonly n: number }; readonly close: Record<string, never>; readonly lapse: Record<string, never> };

/** A kind that counts, and that lapses at a time its own events set, so the clock is a key of its fold. */
const tally = (over: { readonly extra?: boolean } = {}): NodeKind<TallyState, TallyData, TallyEvents> => ({
  id: "tally" as KindId,
  source: "events",
  states: {
    absent: { stage: "absent" },
    open: { stage: "open" },
    closed: { stage: "done", absorbing: true },
  },
  initial: { s: "absent", data: { n: 0, expires: null } },
  events: {
    add: { class: "act", by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone adds", parse: ok },
    close: { class: "act", by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone closes", parse: ok },
    lapse: { class: "timer", by: { who: "system", id: "clock" }, agent: "refuse", refuse_rule: null, why: "the clock closes it", parse: ok },
  },
  moves: [
    { from: ["absent", "open"], on: "add", to: "open" },
    { from: "open", on: "close", to: "closed" },
    { from: "open", on: "lapse", to: "closed" },
    // One more row, which changes the table's sha and nothing a fold of these events reads.
    ...(over.extra ? [{ from: "closed" as const, on: "add" as const, to: "closed" as const }] : []),
  ],
  reduce: (data, event) => (event.kind === "add"
    ? { ...data, n: data.n + ((event.payload as { n?: number }).n ?? 0) }
    : data),
  timers: (state): readonly Timer<TallyEvents>[] => (state.s === "open" && state.data.expires !== null
    ? [{ at: state.data.expires as Instant, fire: { kind: "lapse", payload: {} } as EventOf<TallyEvents> }]
    : []),
});

const kindsOf = (k: NodeKind<TallyState, TallyData, TallyEvents>): ReadonlyMap<KindId, RegisteredKind> =>
  new Map([[k.id, describe(k)]]);
const KINDS = kindsOf(tally());
const NODE = nodeId("tally" as KindId, "a");

/** A venture whose provenance log holds the lines given, chained the way a journal is not: the test reads only. */
const venture = (lines: readonly Record<string, unknown>[]): ReturnType<typeof memoryFs> => memoryFs({
  "/v/provenance.jsonl": `${lines.map((l) => JSON.stringify(l)).join("\n")}\n`,
});

const line = (seq: number, events: readonly { node: string; kind: string; payload?: unknown }[], at = "2026-01-0") => ({
  entity: "tallies/a.json", at: `${at}${seq}T00:00:00.000Z`, seq, hash: `h${seq}`,
  prev: seq === 1 ? "genesis" : `h${seq - 1}`, agent: { kind: "person", id: "ada" }, events,
});

const THREE = [
  line(1, [{ node: NODE, kind: "add", payload: { n: 1 } }]),
  line(2, [{ node: NODE, kind: "add", payload: { n: 2 } }]),
  line(3, [{ node: NODE, kind: "add", payload: { n: 4 } }]),
];

test("a node's state is the fold of its logged events in timeline order", () => {
  const fs = venture(THREE);
  const read = on(fs, stateOf(DIR, NODE, { on: NOW, kinds: KINDS }));
  assert.equal(read.from, "replay");
  assert.equal(read.state.s, "open");
  assert.equal((read.state.data as TallyData).n, 7);
  assert.deepEqual(read.anomalies, []);
});

test("the second read comes from the cache and gives the same answer", () => {
  const fs = venture(THREE);
  const first = on(fs, stateOf(DIR, NODE, { on: NOW, kinds: KINDS }));
  assert.equal(first.from, "replay");
  assert.equal(fs.files.has(`/v/${CHECKPOINTS}`), true);
  const second = on(fs, stateOf(DIR, NODE, { on: NOW, kinds: KINDS }));
  assert.equal(second.from, "cache");
  assert.deepEqual(second.state, first.state);
});

test("a line appended after the checkpoint is folded onto it", () => {
  const fs = venture(THREE);
  on(fs, readAll(DIR, { on: NOW, kinds: KINDS }));
  fs.files.set("/v/provenance.jsonl", `${[...THREE, line(4, [{ node: NODE, kind: "add", payload: { n: 8 } }])]
    .map((l) => JSON.stringify(l)).join("\n")}\n`);
  const read = on(fs, stateOf(DIR, NODE, { on: NOW, kinds: KINDS }));
  assert.equal(read.from, "cache");
  assert.equal((read.state.data as TallyData).n, 15);
});

test("a prefix rechained drops the checkpoint (TLC: no-head reads a cache the lines no longer back)", () => {
  const fs = venture(THREE);
  on(fs, readAll(DIR, { on: NOW, kinds: KINDS }));
  // Sync rewrites a line the cache saw: another payload, and so another hash down the chain.
  const rechained = [
    line(1, [{ node: NODE, kind: "add", payload: { n: 1 } }]),
    { ...line(2, [{ node: NODE, kind: "add", payload: { n: 20 } }]), hash: "h2-again" },
    { ...line(3, [{ node: NODE, kind: "add", payload: { n: 4 } }]), prev: "h2-again", hash: "h3-again" },
  ];
  fs.files.set("/v/provenance.jsonl", `${rechained.map((l) => JSON.stringify(l)).join("\n")}\n`);
  const read = on(fs, stateOf(DIR, NODE, { on: NOW, kinds: KINDS, write: false }));
  assert.equal(read.from, "replay");
  assert.equal((read.state.data as TallyData).n, 25);
  assert.deepEqual(on(fs, checkState(DIR, { on: NOW, kinds: KINDS, full: false })), []);
});

test("a kind rebuilt drops the checkpoint (TLC: no-machine folds one table's state under another)", () => {
  const fs = venture(THREE);
  on(fs, readAll(DIR, { on: NOW, kinds: KINDS }));
  const rebuilt = kindsOf(tally({ extra: true }));
  assert.notEqual(rebuilt.get("tally" as KindId)?.machine, KINDS.get("tally" as KindId)?.machine);
  const read = on(fs, stateOf(DIR, NODE, { on: NOW, kinds: rebuilt, write: false }));
  assert.equal(read.from, "replay");
  assert.equal(read.state.s, "open");
});

test("a clock past a timer the fold declined drops the checkpoint (TLC: no-clock)", () => {
  // The node's own events set a lapse for March. A fold at February declines it, so a read in April must not
  // come from that fold: the timer fires and the node is closed.
  const lines = [
    { ...line(1, [{ node: NODE, kind: "add", payload: { n: 1 } }]), at: "2026-01-01T00:00:00.000Z" },
  ];
  const withTimer = (k: NodeKind<TallyState, TallyData, TallyEvents>): NodeKind<TallyState, TallyData, TallyEvents> => ({
    ...k,
    initial: { s: "absent", data: { n: 0, expires: "2026-03-01T00:00:00.000Z" } },
  });
  const kinds = kindsOf(withTimer(tally()));
  const fs = venture(lines);
  const february = on(fs, stateOf(DIR, NODE, { on: "2026-02-01T00:00:00.000Z" as Instant, kinds }));
  assert.equal(february.state.s, "open");
  assert.equal(february.next_timer, "2026-03-01T00:00:00.000Z");
  const april = on(fs, stateOf(DIR, NODE, { on: "2026-04-01T00:00:00.000Z" as Instant, kinds, write: false }));
  assert.equal(april.from, "replay");
  assert.equal(april.state.s, "closed");
  // And a clock still before the timer reads the checkpoint.
  const later = on(fs, stateOf(DIR, NODE, { on: "2026-02-20T00:00:00.000Z" as Instant, kinds, write: false }));
  assert.equal(later.from, "cache");
  assert.equal(later.state.s, "open");
});

test("a read as of a time before a line does not see that line", () => {
  const fs = venture(THREE);
  const early = on(fs, stateOf(DIR, NODE, { on: "2026-01-02T12:00:00.000Z" as Instant, kinds: KINDS, write: false }));
  assert.equal((early.state.data as TallyData).n, 3);
});

test("checkState finds a cache that differs from a replay, and writes nothing", () => {
  const fs = venture(THREE);
  on(fs, readAll(DIR, { on: NOW, kinds: KINDS }));
  assert.deepEqual(on(fs, checkState(DIR, { on: NOW, kinds: KINDS, full: false })), []);
  const held = JSON.parse(fs.files.get(`/v/${CHECKPOINTS}`) ?? "{}") as { checkpoints: { state: NodeState<string, TallyData> }[] };
  const cp = held.checkpoints[0] as { upto: number; state: NodeState<string, TallyData> };
  // A cache that kept the right keys and the wrong state: the keys cannot catch it, and the check must.
  cp.state = { s: "open", data: { n: 99, expires: null }, causes: [] };
  const before = JSON.stringify(held);
  fs.files.set(`/v/${CHECKPOINTS}`, before);
  const found = on(fs, checkState(DIR, { on: NOW, kinds: KINDS, full: false }));
  assert.equal(found.length, 1);
  assert.equal((found[0]?.cached as NodeState<string, TallyData>).data.n, 99);
  assert.equal((found[0]?.replayed as NodeState<string, TallyData>).data.n, 7);
  assert.equal(fs.files.get(`/v/${CHECKPOINTS}`), before);
  // With `full` the cache is not read at all, so there is nothing to differ.
  assert.deepEqual(on(fs, checkState(DIR, { on: NOW, kinds: KINDS, full: true })), []);
});

test("a node of a kind the reader does not have is reported and never thrown", () => {
  const fs = venture([line(1, [{ node: "mystery/x", kind: "add", payload: {} }])]);
  const all = on(fs, readAll(DIR, { on: NOW, kinds: KINDS, write: false }));
  assert.equal(all.get("mystery/x" as never)?.from, "unknown-kind");
});

test("an old line with no events is one observation, read from the blob it names", () => {
  const bytes = `${JSON.stringify({ title: "then" })}\n`;
  const sha = blobHash(bytes);
  const old = { entity: "tallies/a.json", at: "2026-01-01T00:00:00.000Z", activity: "write", sha256: sha, agent: { kind: "person", id: "ada" } };
  const fs = venture([old]);
  fs.files.set(`/v/${blobRel(sha)}`, bytes);
  const timeline = on(fs, timelineOf(DIR));
  assert.equal(timeline.events.length, 1);
  assert.equal(timeline.events[0]?.kind, "write");
  assert.deepEqual(timeline.events[0]?.payload, { title: "then" });
  assert.equal(timeline.events[0]?.node, "record/tallies/a.json");
  // With no blob the line is a baseline, and a `sha256` that is no SHA-256 names no blob and never throws.
  const bare = on(venture([{ ...old, sha256: "ab" }]), timelineOf(DIR));
  assert.equal(bare.events[0]?.kind, "baseline");
});

test("graphOf runs the three strata: replay, then the derived kinds, then propagation", () => {
  const other = nodeId("tally" as KindId, "b");
  const fs = venture([
    line(1, [{ node: NODE, kind: "add", payload: { n: 1 } }]),
    line(2, [{ node: other, kind: "add", payload: { n: 1 } }, { node: other, kind: "close", payload: {} }]),
  ]);
  const edges: readonly Edge[] = [
    { kind: "requires", dependent: NODE, on: other, pin: null, valid: null, source: { from: "ref", at: "test" } },
  ];
  const graph = on(fs, graphOf(DIR, { on: NOW, kinds: KINDS, edges, write: false }));
  // b is closed, whose stage is done, so a requires edge brings nothing.
  assert.equal(graph.get(NODE)?.standing, "sound");
  const open = on(fs, graphOf(DIR, {
    on: "2026-01-01T12:00:00.000Z" as Instant, kinds: KINDS, edges, write: false,
  }));
  // Before b's line, b is absent: what requires it is blocked.
  assert.equal(open.get(other)?.stage, "absent");
  assert.equal(open.get(NODE)?.standing, "down");
  assert.equal(open.get(NODE)?.causes[0]?.kind, "blocked");
});

console.log(`\n${passed} tests passed`);
