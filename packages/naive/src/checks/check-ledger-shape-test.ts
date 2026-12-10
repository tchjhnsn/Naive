// Breaks each rule of check-ledger-shape.ts on a copy, and runs it on the repository.
// One case restores the old combined ledger and must fail.
//
//   node packages/naive/src/checks/check-ledger-shape-test.ts

import assert from "node:assert/strict";
import { test } from "node:test";
import { entryId, formatEntry } from "./check-not-built.ts";
import { checkLedgerShape, ledgerShapeErrors, SPLIT_FILES } from "./check-ledger-shape.ts";
import { runMain } from "../core/effect/run.ts";

const entry = { file: "a/README.md", anchor: "0123456789abcdef", owner: "V1", text: "The lock is not built." };

test("a repository with one file per item passes", () => {
  assert.deepEqual(ledgerShapeErrors([], ["README.md"], [{ name: `${entryId(entry)}.json`, body: entry }]), []);
});

test("restoring the old not-built ledger fails", () => {
  const out = ledgerShapeErrors(["docs/debt/not-built.json"], [], []);
  assert.equal(out.length, 1);
  assert.match(out[0], /docs\/debt\/not-built\.json is back/);
});

test("restoring the old decisions log fails", () => {
  const out = ledgerShapeErrors(["docs/decisions/decisions.json"], [], []);
  assert.equal(out.length, 1);
  assert.match(out[0], /docs\/decisions\/decisions\.json is back/);
});

test("a new single-file ledger under docs/debt fails", () => {
  const out = ledgerShapeErrors([], ["other.json"], []);
  assert.equal(out.length, 1);
  assert.match(out[0], /docs\/debt\/other\.json is a single-file ledger/);
});

test("an item file not named by its id fails", () => {
  const out = ledgerShapeErrors([], [], [{ name: "wrong.json", body: entry }]);
  assert.equal(out.length, 1);
  assert.match(out[0], new RegExp(entryId(entry)));
  assert.equal(formatEntry(entry).includes(entry.text), true);
});

test("every split file is one this check names", () => {
  assert.deepEqual([...SPLIT_FILES], ["docs/debt/not-built.json", "docs/decisions/decisions.json"]);
});

test("the repository passes", async () => {
  const root = new URL("../../../..", import.meta.url).pathname;
  const errors = await runMain(checkLedgerShape(root));
  assert.deepEqual(errors, []);
});
