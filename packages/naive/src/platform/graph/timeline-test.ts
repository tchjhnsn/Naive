// The one timeline (packages/naive/src/platform/graph/timeline.ts). One counter under one lock, a retry that
// returns the line it wrote, a crash that repairs the counter from the journals' tails, old provenance
// lines decoded with no events on them, and the ledgers: a detector's trials and a recipe's experiment log, each
// one file that takes its numbers from the same counter.
//
//   node packages/naive/src/platform/graph/timeline-test.ts

import assert from "node:assert/strict";
import { Effect } from "effect";
import { IoError } from "../../core/effect/errors.ts";
import { memoryFs, VentureFs } from "../../core/effect/fs.ts";
import { recordEffect } from "../../core/provenance.ts";
import { nodeId, type KindId } from "./machine.ts";
import {
  appendLine, comparePlaces, decodeProvenance, repairedNext, reserve, type JournalId, type Place, type RawEvent,
} from "./timeline.ts";

const DIR = "/v";
const on = <A, E>(fs: ReturnType<typeof memoryFs>, effect: Effect.Effect<A, E, "naive/VentureFs">) => {
  const exit = Effect.runSyncExit(Effect.provideService(effect, VentureFs, fs));
  if (exit._tag === "Failure") throw exit.cause;
  return exit.value;
};

let passed = 0;
const test = (name: string, fn: () => void): void => { fn(); passed++; console.log(`ok ${name}`); };

const place = (over: Partial<Place> & Pick<Place, "journal" | "seq">): Place =>
  ({ line: 1, at: "2026-01-01T00:00:00.000Z", index: 0, ...over });

test("lines written before the counter come first, then sequence and index", () => {
  const old: Place[] = [
    place({ journal: "judge", seq: null, at: "2026-01-02T00:00:00.000Z", line: 1 }),
    place({ journal: "provenance", seq: null, at: "2026-01-01T00:00:00.000Z", line: 2 }),
    place({ journal: "runs", seq: null, at: "2026-01-01T00:00:00.000Z", line: 1 }),
  ];
  const counted: Place[] = [
    place({ journal: "judge", seq: 2, index: 0 }),
    place({ journal: "provenance", seq: 1, index: 1 }),
    place({ journal: "provenance", seq: 1, index: 0 }),
  ];
  const ordered = [...counted, ...old].sort(comparePlaces);
  assert.deepEqual(ordered.map((p) => `${p.journal}:${p.seq ?? "old"}:${p.line}:${p.index}`), [
    "provenance:old:2:0", "runs:old:1:0", "judge:old:1:0", "provenance:1:1:0", "provenance:1:1:1", "judge:2:1:0",
  ]);
});

test("a counter left behind a written line moves to one past it, and a reservation ahead of the lines stays", () => {
  assert.equal(repairedNext(1, [1]), 2);
  assert.equal(repairedNext(1, [1, 4]), 5);
  assert.equal(repairedNext(8, [1, 2]), 8);
  assert.equal(repairedNext(Number.NaN, []), 1);
});

test("an old provenance line with no events is a baseline of the record, and a stored blob is the activity", () => {
  const line = { entity: "goals/a.json", activity: "write", sha256: "ab", agent: { kind: "person", id: "ada" } };
  const missing = decodeProvenance(line, () => null, { title: "now" });
  assert.equal(missing.ok, true);
  if (!missing.ok) return;
  assert.equal(missing.value[0]?.kind, "baseline");
  assert.deepEqual(missing.value[0]?.payload, { title: "now" });
  assert.equal(missing.value[0]?.node, nodeId("record" as KindId, "goals/a.json"));
  const held = decodeProvenance(line, () => ({ title: "then" }));
  assert.equal(held.ok && held.value[0]?.kind, "write");
  assert.deepEqual(held.ok && held.value[0]?.payload, { title: "then" });
  const named = decodeProvenance({ entity: "goals/a.json", events: [{ node: "goal/a", kind: "adopt", payload: { by: "ada" } }] }, () => null);
  assert.deepEqual(named.ok && named.value, [{ node: "goal/a", kind: "adopt", payload: { by: "ada" } }]);
});

const event: RawEvent = { node: nodeId("record" as KindId, "a.json"), kind: "write", payload: { n: 1 } };

test("two journals take sequence numbers from one counter, and the same key returns the same line", () => {
  const fs = memoryFs();
  const first = on(fs, appendLine(DIR, "provenance", { entity: "a.json", activity: "write", sha256: "aa" }, [event], "k1"));
  const again = on(fs, appendLine(DIR, "provenance", { entity: "a.json", activity: "write", sha256: "aa" }, [event], "k1"));
  const second = on(fs, appendLine(DIR, "judge", { at: "2026-01-01T00:00:00.000Z", site: "proof", questions: [], cached: [], asked: [] }, [], "k2"));
  assert.equal(first.seq, 1);
  assert.equal(again.text, first.text);
  assert.equal(second.seq, 2);
  assert.equal(first.events[0]?.kind, "write");
  assert.equal(first.line.prev, "genesis");
  assert.equal(second.line.prev, "genesis");
  assert.notEqual(second.line.hash, first.line.hash);
  const log = fs.files.get("/v/provenance.jsonl") ?? "";
  assert.equal(log.trim().split("\n").length, 1);
  const counter = JSON.parse(fs.files.get("/v/.naive/timeline.json") ?? "{}") as { next: number };
  assert.equal(counter.next, 3);
});

test("a crash that wrote the line and not the counter is repaired from the journal's tail", () => {
  const fs = memoryFs();
  on(fs, appendLine(DIR, "provenance", { entity: "a.json", activity: "baseline", sha256: "aa" }, [], "k1"));
  const counterPath = "/v/.naive/timeline.json";
  const counter = JSON.parse(fs.files.get(counterPath) ?? "{}") as { next: number; counted_from: string };
  fs.files.set(counterPath, `${JSON.stringify({ ...counter, next: 1 })}\n`);
  const repaired = on(fs, appendLine(DIR, "runs", { workflow: "strategy/intake", at: "2026-01-02T00:00:00.000Z", outcome: "done", by: "ada" }, [], "k2"));
  assert.equal(repaired.seq, 2);
  assert.equal((JSON.parse(fs.files.get(counterPath) ?? "{}") as { next: number }).next, 3);
});

test("reserve takes a block and releases it before the body, and appendLine fills one number in", () => {
  const fs = memoryFs();
  const seqs = on(fs, reserve(DIR, "judge" as JournalId, 3));
  assert.deepEqual(seqs.map(Number), [1, 2, 3]);
  assert.equal(fs.files.has("/v/.naive/judge-answers.jsonl"), false);
  const body = on(fs, appendLine(DIR, "judge", { at: "2026-01-01T00:00:00.000Z", site: "proof", questions: [], cached: [], asked: [] }, [], "k", 2));
  const next = on(fs, appendLine(DIR, "judge", { at: "2026-01-01T00:00:01.000Z", site: "proof", questions: ["q"], cached: [], asked: ["q"] }, [], "k2"));
  assert.equal(body.seq, 2);
  assert.equal(next.seq, 4);
});

test("record and a run line take the next numbers from the one counter", () => {
  const fs = memoryFs({ "/v/goals/a.json": "{}\n" });
  on(fs, recordEffect(DIR, { entity: "goals/a.json", activity: "write", agent: { kind: "person", id: "ada" } }));
  const run = on(fs, appendLine(DIR, "runs", { workflow: "strategy/intake", at: "2026-01-02T00:00:00.000Z", outcome: "done", by: "ada" }, [], "run-1"));
  const raw = (fs.files.get("/v/provenance.jsonl") ?? "").trim();
  const line = JSON.parse(raw) as { seq?: number; timeline_key?: string; events?: { node: string; kind: string; payload: { sha256?: string } }[]; hash?: string; prev?: string };
  assert.equal(line.seq, 1);
  assert.equal(line.prev, "genesis");
  assert.equal(typeof line.hash, "string");
  assert.equal(line.timeline_key?.length, 64);
  assert.equal(line.events?.[0]?.kind, "write");
  assert.equal(line.events?.[0]?.node, "record/goals/a.json");
  assert.equal(typeof line.events?.[0]?.payload.sha256, "string");
  assert.equal(run.seq, 2);
  assert.equal((JSON.parse(fs.files.get("/v/.naive/timeline.json") ?? "{}") as { next: number }).next, 3);
});

const refusedRule = (fs: ReturnType<typeof memoryFs>, effect: Effect.Effect<unknown, { readonly _tag: string }, "naive/VentureFs">): string => {
  const exit = Effect.runSyncExit(Effect.provideService(Effect.flip(effect), VentureFs, fs));
  if (exit._tag === "Failure") throw exit.cause;
  const e = exit.value as { _tag: string; rule?: string };
  return `${e._tag}:${e.rule ?? ""}`;
};

test("a detector's ledger and a recipe's experiment log are each one file, numbered by the one counter", () => {
  const fs = memoryFs();
  const trial = { kind: "trial", id: "t1", detector: "gate-confidence", at: "2026-01-01T00:00:00.000Z", score: 0.4, criterion: { yes: 0.7 }, call: "no" };
  const a = on(fs, appendLine(DIR, { journal: "detection", name: "gate-confidence" }, trial, [], "t1"));
  const b = on(fs, appendLine(DIR, "provenance", { entity: "a.json", activity: "write", sha256: "aa" }, [], "p1"));
  const c = on(fs, appendLine(DIR, { journal: "experiments", name: "competitors/[id]/signals" }, { kind: "experiment", id: "e1", at: "2026-01-01T00:00:01.000Z" }, [], "e1"));
  const d = on(fs, appendLine(DIR, { journal: "detection", name: "gate-confidence" }, { ...trial, id: "t2" }, [], "t2"));
  assert.deepEqual([a.seq, b.seq, c.seq, d.seq].map(Number), [1, 2, 3, 4]);
  const ledger = (fs.files.get("/v/governance/detectors/gate-confidence.trials.jsonl") ?? "").trim().split("\n").map((l) => JSON.parse(l) as { prev: string; hash: string; seq: number });
  assert.equal(ledger.length, 2);
  assert.equal(ledger[0]?.prev, "genesis");
  assert.equal(ledger[1]?.prev, ledger[0]?.hash);
  assert.ok(fs.files.has("/v/competitors/[id]/signals.experiments.jsonl"));
  assert.equal((JSON.parse(fs.files.get("/v/.naive/timeline.json") ?? "{}") as { next: number }).next, 5);
});

test("a ledger moves the counter before its line, so a crash in between leaves a gap and never a number twice", () => {
  const fs = memoryFs();
  const path = "/v/governance/detectors/gate-confidence.trials.jsonl";
  const failing = { ...fs, append: (p: string, text: string | Buffer) => (p === path ? Effect.fail(new IoError({ path: p, op: "append", cause: "crash" })) : fs.append(p, text)) };
  assert.equal(refusedRule(failing, appendLine(DIR, { journal: "detection", name: "gate-confidence" }, { kind: "trial", id: "t1" }, [], "t1")), "IoError:");
  assert.equal(fs.files.has(path), false);
  assert.equal((JSON.parse(fs.files.get("/v/.naive/timeline.json") ?? "{}") as { next: number }).next, 2);
  const after = on(fs, appendLine(DIR, "provenance", { entity: "a.json", activity: "write", sha256: "aa" }, [], "p1"));
  assert.equal(after.seq, 2);
});

test("a ledger journal with no ledger named, a name the ledger does not take and the definitions ledger are refused", () => {
  const fs = memoryFs();
  assert.equal(refusedRule(fs, appendLine(DIR, "detection", { kind: "trial" }, [], "k")), "Refused:journal");
  assert.equal(refusedRule(fs, appendLine(DIR, { journal: "detection", name: "../escape" }, { kind: "trial" }, [], "k")), "Refused:journal");
  assert.equal(refusedRule(fs, appendLine(DIR, { journal: "experiments", name: "/abs" }, { kind: "experiment" }, [], "k")), "Refused:journal");
  assert.equal(refusedRule(fs, appendLine(DIR, "definitions", { kind: "activate" }, [], "k")), "Refused:journal");
  assert.equal(fs.files.size, 0);
});

console.log(`\n${passed} tests passed`);
