// Breaks each rule of check-graph-coverage.ts on copies, and runs it on the repository (EE-305).
import { test } from "node:test";
import assert from "node:assert/strict";
import { coverageErrors, statusFields, checkGraphCoverage } from "./check-graph-coverage.ts";
import { runMain } from "../core/effect/run.ts";

const found = ["graph:worker", "schema:bug.schema.json#status"];
const ok = { covered: { "graph:worker": "worker" }, exceptions: { "schema:bug.schema.json#status": "not-built: no table yet" } };

test("a covered or excepted key passes", () => assert.deepEqual(coverageErrors(found, ["worker"], ok), []));
test("a new status field with neither a kind nor a reason fails", () => {
  const out = coverageErrors([...found, "schema:risk.schema.json#status"], ["worker"], ok);
  assert.match(out.join("\n"), /risk.schema.json#status: uncovered/);
});
test("a covered key naming a kind that does not exist fails", () => {
  assert.match(coverageErrors(found, [], ok).join("\n"), /covered by worker, which is not a kind/);
});
test("a key both covered and excepted fails, so building a kind removes its exception", () => {
  const both = { covered: { ...ok.covered, "schema:bug.schema.json#status": "worker" }, exceptions: ok.exceptions };
  assert.match(coverageErrors(found, ["worker"], both).join("\n"), /both covered and an exception/);
});
test("a listed key that no longer exists fails, so the exceptions only shrink", () => {
  const stale = { covered: ok.covered, exceptions: { ...ok.exceptions, "graph:gone": "event: gone" } };
  assert.match(coverageErrors(found, ["worker"], stale).join("\n"), /graph:gone: listed .* no longer exists/);
});
test("a reason with no known class, or no sentence, fails", () => {
  for (const reason of ["because", "later: someday", "event:"]) {
    const bad = { covered: ok.covered, exceptions: { "schema:bug.schema.json#status": reason } };
    assert.match(coverageErrors(found, ["worker"], bad).join("\n"), /must start with one of/, reason);
  }
});
test("status fields are found at the top, inside arrays, inside definitions and as the last word of a name, and other enums are not", () => {
  const schema = {
    properties: { status: { enum: ["a", "b"] }, pipeline_stage: { enum: ["lead"] }, substate: { enum: ["s"] }, kind: { enum: ["x"] }, items: { type: "array", items: { properties: { state: { enum: ["on", "off"] } } } } },
    $defs: { part: { properties: { stage: { enum: ["p"] } } } },
  };
  assert.deepEqual(statusFields("t.schema.json", schema).map((f) => f.key).sort(), ["schema:t.schema.json##part.stage", "schema:t.schema.json#items[].state", "schema:t.schema.json#pipeline_stage", "schema:t.schema.json#status"]);
});
test("the repository passes, and the route and the worker are on the graph", async () => {
  const r = await runMain(checkGraphCoverage);
  assert.ok(r, "the check ran");
  assert.deepEqual(r.errors, []);
  assert.equal(r.coverage.covered["graph:route"], "route");
  assert.ok(r.kinds.includes("route"));
});
