// Tests saved views: the schema's layout rules (packages/naive/src/records/saved-view.schema.json), viewProblems
// (packages/naive/src/records/views.ts) rule by rule against the product capability schema, and check-ventures failing
// a saved view that does not fit its record type on a copy of the software example.
//
//   node packages/naive/src/records/views-test.ts

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT, readSchema } from "./index.ts";
import type { SavedView } from "./types/records.d.ts";
import { validateValue } from "./validate.ts";
import { viewProblems } from "./views.ts";

let failures = 0;
const test = (name: string, fn: () => void) => {
  try {
    fn();
    console.log(`ok   ${name}`);
  } catch (e) {
    failures++;
    console.log(`FAIL ${name}\n     ${(e as Error).message.split("\n").join("\n     ")}`);
  }
};

const base: SavedView = { id: "caps", title: "Capabilities", record: "product-capability", scope: "personal", owner: "founder", layout: "table", fields: ["name", "status"] };
const valid = (v: object) => validateValue("saved-view.schema.json", v).status === 0;
const capability = readSchema("product-capability") as Parameters<typeof viewProblems>[1];
const problems = (v: Partial<SavedView>) => viewProblems({ ...base, ...v }, capability).map((p) => `${p.at} ${p.field}`);

test("the schema holds each layout to the fields it needs", () => {
  assert.ok(valid(base), validateValue("saved-view.schema.json", base).stdout);
  assert.ok(!valid({ ...base, layout: "board" }), "a board with no group_by passed");
  assert.ok(valid({ ...base, layout: "board", group_by: "status" }));
  assert.ok(!valid({ ...base, layout: "calendar" }), "a calendar with no date_field passed");
  assert.ok(!valid({ ...base, layout: "timeline", start_field: "since" }), "a timeline with no end_field passed");
  assert.ok(!valid({ ...base, scope: "function" }), "a function's view with no function passed");
  assert.ok(!valid({ ...base, function: "products" }), "a personal view naming a function passed");
  assert.ok(!valid({ ...base, filters: [{ field: "status", op: "eq" }] }), "an eq filter with no value passed");
  assert.ok(valid({ ...base, filters: [{ field: "summary", op: "empty" }] }));
  assert.ok(!valid({ ...base, fields: [] }), "a view with no fields passed");
});

test("a view that fits its record type has no problems", () => {
  assert.deepEqual(problems({ layout: "board", group_by: "status", filters: [{ field: "since", op: "gte", value: "2026-01-01" }, { field: "name", op: "contains", value: "re" }], sort: [{ field: "name", desc: true }] }), []);
});

test("every field shown is a field of the record type", () => {
  assert.deepEqual(problems({ fields: ["name", "colour"] }), ["fields[1] colour"]);
});

test("every filter names a field, with an op that suits its type", () => {
  assert.deepEqual(problems({ filters: [{ field: "colour", op: "eq", value: "x" }] }), ["filters[0].field colour"]);
  assert.deepEqual(problems({ filters: [{ field: "status", op: "gt", value: "live" }] }), ["filters[0].op status"], "gt on a select passed");
  assert.deepEqual(problems({ filters: [{ field: "rice", op: "eq", value: "x" }] }), ["filters[0].op rice"], "eq on an object passed");
  assert.deepEqual(problems({ filters: [{ field: "since", op: "contains", value: "2026" }] }), ["filters[0].op since"], "contains on a date passed");
});

test("every sort key is a field of the record type", () => {
  assert.deepEqual(problems({ sort: [{ field: "name" }, { field: "rank" }] }), ["sort[1].field rank"]);
});

test("a board groups by a select field", () => {
  assert.deepEqual(problems({ layout: "board", group_by: "name" }), ["group_by name"]);
  assert.deepEqual(problems({ layout: "board", group_by: "lane" }), ["group_by lane"]);
});

test("a calendar and a timeline read date or datetime fields", () => {
  assert.deepEqual(problems({ layout: "calendar", date_field: "since" }), []);
  assert.deepEqual(problems({ layout: "calendar", date_field: "status" }), ["date_field status"]);
  assert.deepEqual(problems({ layout: "timeline", start_field: "since", end_field: "summary" }), ["end_field summary"]);
  assert.deepEqual(problems({ layout: "timeline", start_field: "until", end_field: "since" }), ["start_field until"]);
});

test("each problem names the field and why", () => {
  const [p] = viewProblems({ ...base, layout: "board", group_by: "name" }, capability);
  assert.equal(p.field, "name");
  assert.match(p.message, /group_by needs a select field, and name is text/);
});

/** Runs check-ventures on a copy of the software example after `edit` changes its saved view. */
function checkCopy(edit: (view: SavedView) => SavedView): { status: number | null; out: string } {
  const ws = mkdtempSync(join(tmpdir(), "naive-views-"));
  cpSync(join(ROOT, "packages/naive/src/records/examples/software"), ws, { recursive: true });
  const f = join(ws, "ventures/relay/views/capabilities-by-status.json");
  writeFileSync(f, `${JSON.stringify(edit(JSON.parse(readFileSync(f, "utf8")) as SavedView), null, 2)}\n`);
  const p = spawnSync("node", [join(ROOT, "packages/naive/src/checks/check-ventures.ts"), ws], { encoding: "utf8" });
  return { status: p.status, out: p.stdout + p.stderr };
}

test("check-ventures passes the example view and fails one that does not fit", () => {
  assert.equal(checkCopy((v) => v).status, 0);
  const bad = checkCopy((v) => ({ ...v, group_by: "name", fields: [...v.fields, "colour"] }));
  assert.equal(bad.status, 1);
  assert.match(bad.out, /relay\/views\/capabilities-by-status: fields\[4\]: colour is no field of product-capability/);
  assert.match(bad.out, /relay\/views\/capabilities-by-status: group_by: group_by needs a select field, and name is text/);
  const unknown = checkCopy((v) => ({ ...v, record: "no-such-type" }));
  assert.match(unknown.out, /record no-such-type is no record type whose records form a list collection/);
  const fn = checkCopy((v) => ({ ...v, function: "sales" }));
  assert.match(fn.out, /function sales is not an id in packages\/naive\/src\/functions\/departments.json/);
});

if (failures) {
  console.log(`\n${failures} failed`);
  process.exit(1);
}
console.log("\nall passed");
