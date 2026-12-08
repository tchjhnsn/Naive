// check-timeline on the example ventures, and a judge log that was edited after it was chained.
//
//   node packages/naive/src/platform/check-timeline-test.ts

import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { createHash } from "node:crypto";
import { blobFile } from "../core/blobs.ts";
import { chainLine } from "./run-chain.ts";
import { checkTree, reportText } from "./check-timeline.ts";

const EXAMPLES = [
  "packages/naive/src/records/examples/workspace",
  "packages/naive/src/records/examples/software",
  "packages/naive/src/records/examples/coaching",
];

let passed = 0;
const test = (name: string, fn: () => void): void => { fn(); passed++; console.log(`ok ${name}`); };

test("every example venture's old logs decode to the records as they stand", () => {
  const root = fileURLToPath(new URL("../../../..", import.meta.url));
  let lines = 0, explained = 0, baseline = 0, ventures = 0;
  for (const rel of EXAMPLES) {
    const report = checkTree(join(root, rel));
    assert.deepEqual(report.errors, [], `${rel}\n${report.errors.join("\n")}`);
    lines += report.lines;
    explained += report.explained;
    baseline += report.baseline;
    ventures += report.ventures;
  }
  assert.ok(lines > 0 && explained > 0, "the examples have provenance the log explains");
  console.log(`  ${reportText({ errors: [], warnings: [], ventures, lines, explained, baseline })}`);
});

test("a hand-edited judge line fails the chain, and a line from before the chain does not", () => {
  const dir = mkdtempSync(join(tmpdir(), "timeline-"));
  writeFileSync(join(dir, "venture.json"), `${JSON.stringify({ id: "t", name: "T" })}\n`);
  mkdirSync(join(dir, ".naive"));
  const first = chainLine("genesis", { at: "2026-01-01T00:00:00.000Z", site: "proof", questions: ["a"], cached: [], asked: ["a"], seq: 1, timeline_key: "k1" });
  const second = chainLine(String(first.hash), { at: "2026-01-01T00:00:01.000Z", site: "proof", questions: ["b"], cached: [], asked: ["b"], seq: 2, timeline_key: "k2" });
  const file = join(dir, ".naive/judge-answers.jsonl");
  writeFileSync(file, `${JSON.stringify({ at: "2020-01-01T00:00:00.000Z", site: "old", questions: [], cached: [], asked: [] })}\n${JSON.stringify(first)}\n${JSON.stringify(second)}\n`);
  assert.deepEqual(checkTree(dir).errors, []);
  const edited = { ...first, site: "changed" };
  writeFileSync(file, `${JSON.stringify({ at: "2020-01-01T00:00:00.000Z", site: "old", questions: [], cached: [], asked: [] })}\n${JSON.stringify(edited)}\n${JSON.stringify(second)}\n`);
  const broken = checkTree(dir);
  assert.ok(broken.errors.some((e) => e.includes("judge")), broken.errors.join("\n"));
});

test("older versions of a record are not errors, and a hand edit after the last line is a warning", () => {
  const dir = mkdtempSync(join(tmpdir(), "timeline-edit-"));
  writeFileSync(join(dir, "venture.json"), `${JSON.stringify({ id: "t", name: "T" })}\n`);
  const store = (text: string): string => {
    const sha = createHash("sha256").update(text).digest("hex");
    const file = blobFile(dir, sha);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, text);
    return sha;
  };
  const v1 = `${JSON.stringify({ n: 1 })}\n`, v2 = `${JSON.stringify({ n: 2 })}\n`;
  const a = chainLine("genesis", { at: "2026-01-01T00:00:00.000Z", entity: "a.json", activity: "write", sha256: store(v1), seq: 1, timeline_key: "p1" });
  const b = chainLine(String(a.hash), { at: "2026-01-01T00:00:01.000Z", entity: "a.json", activity: "write", sha256: store(v2), seq: 2, timeline_key: "p2" });
  writeFileSync(join(dir, "provenance.jsonl"), `${JSON.stringify(a)}\n${JSON.stringify(b)}\n`);
  writeFileSync(join(dir, "a.json"), v2);
  const held = checkTree(dir);
  assert.deepEqual(held.errors, [], held.errors.join("\n"));
  assert.equal(held.explained, 1);
  writeFileSync(join(dir, "a.json"), `${JSON.stringify({ n: 3 })}\n`);
  const edited = checkTree(dir);
  assert.deepEqual(edited.errors, [], edited.errors.join("\n"));
  assert.ok(edited.warnings.some((w) => w.includes("a.json") && w.includes("outside the router")), edited.warnings.join("\n"));
});

test("a sequence number two journals share fails, and two different numbers do not", () => {
  const dir = mkdtempSync(join(tmpdir(), "timeline-seq-"));
  writeFileSync(join(dir, "venture.json"), `${JSON.stringify({ id: "t", name: "T" })}\n`);
  writeFileSync(join(dir, "a.json"), "{}\n");
  mkdirSync(join(dir, ".naive"));
  const prov = chainLine("genesis", { at: "2026-01-01T00:00:00.000Z", entity: "a.json", activity: "write", sha256: "aa", seq: 1, timeline_key: "p" });
  const run = chainLine("genesis", { at: "2026-01-01T00:00:01.000Z", workflow: "strategy/intake", outcome: "done", seq: 1, timeline_key: "r" });
  writeFileSync(join(dir, "provenance.jsonl"), `${JSON.stringify(prov)}\n`);
  writeFileSync(join(dir, ".naive/workflow-runs.jsonl"), `${JSON.stringify(run)}\n`);
  const shared = checkTree(dir);
  assert.ok(shared.errors.some((e) => e.includes("sequence 1") && e.includes("provenance:1") && e.includes("runs:1")), shared.errors.join("\n"));
  const next = chainLine("genesis", { at: "2026-01-01T00:00:01.000Z", workflow: "strategy/intake", outcome: "done", seq: 2, timeline_key: "r2" });
  writeFileSync(join(dir, ".naive/workflow-runs.jsonl"), `${JSON.stringify(next)}\n`);
  assert.deepEqual(checkTree(dir).errors, []);
});

test("a detector's ledger and an experiment log share the one timeline, so a number they share with a journal fails", () => {
  const dir = mkdtempSync(join(tmpdir(), "timeline-ledgers-"));
  writeFileSync(join(dir, "venture.json"), `${JSON.stringify({ id: "t", name: "T" })}\n`);
  writeFileSync(join(dir, "a.json"), "{}\n");
  mkdirSync(join(dir, "governance/detectors"), { recursive: true });
  mkdirSync(join(dir, "competitors/[id]"), { recursive: true });
  const prov = chainLine("genesis", { at: "2026-01-01T00:00:00.000Z", entity: "a.json", activity: "write", sha256: "aa", seq: 1, timeline_key: "p" });
  const trial = chainLine("genesis", { kind: "trial", id: "t1", detector: "gate-confidence", at: "2026-01-01T00:00:01.000Z", seq: 2, timeline_key: "t" });
  const experiment = chainLine("genesis", { kind: "experiment", id: "e1", at: "2026-01-01T00:00:02.000Z", seq: 3, timeline_key: "e" });
  writeFileSync(join(dir, "provenance.jsonl"), `${JSON.stringify(prov)}\n`);
  writeFileSync(join(dir, "governance/detectors/gate-confidence.trials.jsonl"), `${JSON.stringify(trial)}\n`);
  writeFileSync(join(dir, "competitors/[id]/signals.experiments.jsonl"), `${JSON.stringify(experiment)}\n`);
  assert.deepEqual(checkTree(dir).errors, []);
  writeFileSync(join(dir, "competitors/[id]/signals.experiments.jsonl"), `${JSON.stringify({ ...experiment, seq: 2 })}\n`);
  const shared = checkTree(dir).errors;
  assert.ok(shared.some((e) => e.includes("sequence 2") && e.includes("gate-confidence.trials.jsonl:1") && e.includes("signals.experiments.jsonl:1")), shared.join("\n"));
});

console.log(`\n${passed} tests passed`);
