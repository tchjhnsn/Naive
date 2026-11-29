// Tests the merge train's plan (scripts/merge-train.ts, EE-273): pure, no network.
import assert from "node:assert/strict";
import { checksOf, planTrain, LABEL, type TrainPr } from "./merge-train.ts";

const pr = (number: number, over: Partial<TrainPr> = {}): TrainPr => ({ number, title: `feat(x): pr ${number}`, draft: true, labels: [LABEL], mergeable_state: "clean", head_sha: `sha${number}`, checks: "pending", ...over });
let failures = 0;
const test = (name: string, fn: () => void) => { try { fn(); console.log(`ok    ${name}`); } catch (e) { failures++; console.log(`FAIL  ${name}\n      ${e instanceof Error ? e.message : String(e)}`); } };

test("no labelled pull request leaves the train idle", () => {
  assert.equal(planTrain([pr(1, { labels: [] })])[0]?.kind, "idle");
});
test("with none ready, the oldest draft is made ready", () => {
  assert.deepEqual(planTrain([pr(5), pr(3)]), [{ kind: "ready", pr: 3 }]);
});
test("a draft behind main gets main once, then is made ready", () => {
  assert.deepEqual(planTrain([pr(3, { mergeable_state: "behind" })]), [{ kind: "update-branch", pr: 3 }, { kind: "ready", pr: 3 }]);
});
test("a conflicting draft is ejected and the next one goes", () => {
  assert.deepEqual(planTrain([pr(3, { mergeable_state: "dirty" }), pr(4)]), [{ kind: "eject", pr: 3, why: "it conflicts with main" }, { kind: "ready", pr: 4 }]);
});
test("only one pull request is ready at a time: while it runs the rest wait", () => {
  assert.deepEqual(planTrain([pr(3, { draft: false }), pr(2)]), [{ kind: "wait", pr: 3, why: "its checks are running" }]);
});
test("the ready one merges on green, squashed with its number in the title", () => {
  assert.deepEqual(planTrain([pr(3, { draft: false, checks: "green" })]), [{ kind: "merge", pr: 3, title: "feat(x): pr 3 (#3)", sha: "sha3" }]);
});
test("the ready one is ejected when a check fails", () => {
  assert.equal(planTrain([pr(3, { draft: false, checks: "red" })])[0]?.kind, "eject");
});
test("the ready one is brought up to main when main moved", () => {
  assert.deepEqual(planTrain([pr(3, { draft: false, checks: "green", mergeable_state: "behind" })]), [{ kind: "update-branch", pr: 3 }]);
});
test("a pull request outside the train is never touched", () => {
  assert.deepEqual(planTrain([pr(1, { draft: false, labels: [], checks: "green" }), pr(2)]), [{ kind: "ready", pr: 2 }]);
});
test("checks are green only when every run finished well and the test job passed", () => {
  assert.equal(checksOf([{ name: "test", status: "completed", conclusion: "success" }, { name: "site", status: "completed", conclusion: "skipped" }]), "green");
  assert.equal(checksOf([{ name: "test", status: "in_progress", conclusion: null }]), "pending");
  assert.equal(checksOf([{ name: "test", status: "completed", conclusion: "success" }, { name: "site", status: "completed", conclusion: "failure" }]), "red");
  assert.equal(checksOf([{ name: "docs-required", status: "completed", conclusion: "success" }]), "pending");
});

if (failures > 0) { console.log(`\n${failures} failing`); process.exit(1); }
console.log("\nall passed");
