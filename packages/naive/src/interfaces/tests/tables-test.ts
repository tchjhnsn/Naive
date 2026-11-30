// Tests records as tables (packages/naive/src/interfaces/api/tables.ts) and the API endpoints over them
// (GET /types/<record type>/schema and GET /ventures/<venture>/<collection>/rows): columns from a JSON Schema,
// the query parser, filters, search, sorting with empty values last, paging, and both endpoints against a copy
// of the example software workspace.
//
//   node packages/naive/src/interfaces/tests/tables-test.ts

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "../../records/index.ts";
import { columnsOf, columnType, parseRowQuery, queryRows, type RowQuery } from "../api/tables.ts";

let failures = 0;
const test = async (name: string, fn: () => void | Promise<void>) => {
  try {
    await fn();
    console.log(`ok   ${name}`);
  } catch (e) {
    failures++;
    console.log(`FAIL ${name}\n     ${(e as Error).message.split("\n").join("\n     ")}`);
  }
};

const q = (s: string): RowQuery => {
  const r = parseRowQuery(new URLSearchParams(s));
  if ("error" in r) throw new Error(r.error);
  return r;
};

await test("column types come from the schema", () => {
  assert.equal(columnType({ type: "string" }).type, "text");
  assert.equal(columnType({ type: "string", format: "date" }).type, "date");
  assert.equal(columnType({ type: "string", format: "date-time" }).type, "datetime");
  assert.deepEqual(columnType({ enum: ["live", "building", null] }), { type: "select", nullable: true, options: ["live", "building"] });
  assert.equal(columnType({ type: "integer" }).type, "number");
  assert.equal(columnType({ type: "boolean" }).type, "boolean");
  assert.equal(columnType({ type: "array", items: { type: "string" } }).type, "tags");
  assert.equal(columnType({ type: "array", items: { type: "object" } }).type, "list");
  assert.equal(columnType({ type: "object" }).type, "object");
  assert.equal(columnType({ $ref: "market.schema.json" }).type, "object", "a reference to another record schema is an object");
  assert.deepEqual(columnType({ type: ["string", "null"] }), { type: "text", nullable: true });
});

await test("columns put id first, keep the schema's order, and mark required fields", () => {
  const cols = columnsOf({
    required: ["name", "id"],
    properties: { name: { type: "string", title: "Name" }, status: { $ref: "#/$defs/status" }, id: { type: "string" }, since_date: { type: "string", format: "date" } },
    $defs: { status: { enum: ["a", "b"] } },
  });
  assert.deepEqual(cols.map((c) => c.key), ["id", "name", "status", "since_date"]);
  assert.equal(cols[0].required, true);
  assert.equal(cols[2].type, "select");
  assert.deepEqual(cols[2].options, ["a", "b"]);
  assert.equal(cols[3].title, "Since date");
});

await test("the query parser reads filters, sort, search and paging, and refuses what it can't read", () => {
  const r = q("filter=status:eq:live&filter=name:contains:re&sort=-since,name&q=CLI&page=2&per_page=10");
  assert.deepEqual(r.filters, [{ field: "status", op: "eq", value: "live" }, { field: "name", op: "contains", value: "re" }]);
  assert.deepEqual(r.sort, [{ field: "since", desc: true }, { field: "name", desc: false }]);
  assert.equal(r.q, "cli");
  assert.equal(r.page, 2);
  assert.equal(r.perPage, 10);
  for (const bad of ["filter=status:like:x", "filter=status", "page=0", "per_page=501", "page=1.5"]) assert.ok("error" in parseRowQuery(new URLSearchParams(bad)), `${bad} was accepted`);
});

const records = {
  b: { name: "Beta", status: "live", score: 3, tags: ["x"] },
  a: { name: "Alpha", status: "building", score: 10, tags: ["x", "y"] },
  c: { name: "Gamma", status: "live", tags: [] },
};

await test("rows carry their id, filter, search and sort with empty values last", () => {
  assert.deepEqual(queryRows(records, q("")).rows.map((r) => r.id), ["a", "b", "c"]);
  assert.deepEqual(queryRows(records, q("filter=status:eq:live")).rows.map((r) => r.id), ["b", "c"]);
  assert.deepEqual(queryRows(records, q("filter=tags:eq:y")).rows.map((r) => r.id), ["a"]);
  assert.deepEqual(queryRows(records, q("filter=tags:empty:")).rows.map((r) => r.id), ["c"]);
  assert.deepEqual(queryRows(records, q("filter=score:gt:4")).rows.map((r) => r.id), ["a"]);
  assert.deepEqual(queryRows(records, q("filter=status:in:live|retired")).rows.map((r) => r.id), ["b", "c"]);
  assert.deepEqual(queryRows(records, q("q=gam")).rows.map((r) => r.id), ["c"]);
  assert.deepEqual(queryRows(records, q("sort=score")).rows.map((r) => r.id), ["b", "a", "c"]);
  assert.deepEqual(queryRows(records, q("sort=-name")).rows.map((r) => r.id), ["c", "b", "a"]);
});

await test("paging returns one page and the total", () => {
  const p = queryRows(records, q("per_page=2&page=2"));
  assert.deepEqual(p.rows.map((r) => r.id), ["c"]);
  assert.equal(p.total, 3);
  assert.equal(p.page, 2);
  assert.equal(p.per_page, 2);
});

await test("the API serves a schema's columns and a collection's rows from a real venture", () => {
  const ws = mkdtempSync(join(tmpdir(), "naive-tables-"));
  cpSync(join(ROOT, "packages/naive/src/records/examples/software"), ws, { recursive: true });
  const script = `
    import { route } from ${JSON.stringify(join(ROOT, "packages/naive/src/interfaces/api/server.ts"))};
    const out = {};
    for (const u of ["/types/product-capability/schema", "/types/no-such-type/schema", "/ventures/relay/product/capabilities/rows?filter=status:eq:live", "/ventures/relay/product/capabilities/rows?per_page=0", "/ventures/relay/product/capabilities/releasing/rows"]) out[u] = await route("GET", u);
    console.log(JSON.stringify(out));`;
  const p = spawnSync("node", ["--input-type=module", "-e", script], { cwd: ws, env: { ...process.env, MENTURA_WORKSPACE: ws }, encoding: "utf8" });
  assert.equal(p.status, 0, p.stderr);
  const out = JSON.parse(p.stdout.trim().split("\n").at(-1)!) as Record<string, [number, { ok: boolean; result?: { columns?: { key: string; type: string }[]; rows?: { id: string }[]; total?: number } }]>;
  const [code, schema] = out["/types/product-capability/schema"];
  assert.equal(code, 200);
  const status = schema.result!.columns!.find((c) => c.key === "status");
  assert.equal(status?.type, "select");
  assert.equal(out["/types/no-such-type/schema"][0], 404);
  const [rc, rows] = out["/ventures/relay/product/capabilities/rows?filter=status:eq:live"];
  assert.equal(rc, 200);
  assert.deepEqual(rows.result!.rows!.map((r) => r.id), ["releasing"]);
  assert.equal(out["/ventures/relay/product/capabilities/rows?per_page=0"][0], 422);
  assert.equal(out["/ventures/relay/product/capabilities/releasing/rows"][0], 405);
});

if (failures) {
  console.log(`\n${failures} failed`);
  process.exit(1);
}
console.log("\nall passed");
