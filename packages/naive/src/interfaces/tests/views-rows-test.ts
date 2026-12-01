// Tests the saved view rows endpoint, GET /ventures/<venture>/views/<id>/rows (packages/naive/src/interfaces/api/server.ts),
// against a copy of the example software workspace: the relay venture's board of product capabilities comes back with
// the view's filter and sort, each row keeping the id, the view's fields and its group_by field; the query pages,
// searches, adds a filter and overrides the sort; a view that fails its schema or does not fit its record type is
// refused with 422 and its problems; a missing view is a 404.
//
//   node packages/naive/src/interfaces/tests/views-rows-test.ts

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT } from "../../records/index.ts";

type Body = { ok: boolean; error?: string; problems?: ({ at: string; field: string; message: string } | string)[]; result?: { rows: Record<string, unknown>[]; total: number; page: number; per_page: number } };

const ws = mkdtempSync(join(tmpdir(), "naive-view-rows-"));
cpSync(join(ROOT, "packages/naive/src/records/examples/software"), ws, { recursive: true });
const views = join(ws, "ventures/relay/views");
const base = { title: "Capabilities", record: "product-capability", scope: "personal", owner: "founder" };
const put = (id: string, view: object) => writeFileSync(join(views, `${id}.json`), `${JSON.stringify({ id, ...view }, null, 2)}\n`);
put("misfit", { ...base, layout: "board", fields: ["name", "colour"], group_by: "name" });
put("unknown-type", { ...base, record: "no-such-type", layout: "table", fields: ["name"] });
put("no-group", { ...base, layout: "board", fields: ["name"] });

const board = "/ventures/relay/views/capabilities-by-status/rows";
const urls = [board, `${board}?filter=status:eq:live`, `${board}?sort=-name`, `${board}?per_page=1`, `${board}?q=commits`, `${board}?per_page=0`,
  "/ventures/relay/views/misfit/rows", "/ventures/relay/views/unknown-type/rows", "/ventures/relay/views/no-group/rows", "/ventures/relay/views/nowhere/rows"];
const script = `
  import { route } from ${JSON.stringify(join(ROOT, "packages/naive/src/interfaces/api/server.ts"))};
  const out = {};
  for (const u of ${JSON.stringify(urls)}) out[u] = await route("GET", u);
  console.log(JSON.stringify(out));`;
const p = spawnSync("node", ["--input-type=module", "-e", script], { cwd: ws, env: { ...process.env, MENTURA_WORKSPACE: ws }, encoding: "utf8" });
assert.equal(p.status, 0, p.stderr);
const out = JSON.parse(p.stdout.trim().split("\n").at(-1)!) as Record<string, [number, Body]>;
const ids = (u: string) => out[u][1].result!.rows.map((r) => r.id);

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

test("a saved view's rows come back filtered and sorted as the view says, with only its fields", () => {
  const [code, body] = out[board];
  assert.equal(code, 200, JSON.stringify(body));
  assert.deepEqual(ids(board), ["changelog", "releasing"], "sorted by name: Changelog from commits, then Releasing");
  assert.equal(body.result!.total, 2);
  assert.deepEqual(Object.keys(body.result!.rows[0]).sort(), ["id", "kind", "name", "owner", "status", "summary"], "a row keeps the id, the view's fields and its group_by field, and no other field (product, parent)");
  assert.equal(body.result!.rows[1].status, "live");
});

test("the query adds a filter, overrides the sort, searches and pages", () => {
  assert.deepEqual(ids(`${board}?filter=status:eq:live`), ["releasing"]);
  assert.deepEqual(ids(`${board}?sort=-name`), ["releasing", "changelog"]);
  assert.deepEqual(ids(`${board}?per_page=1`), ["changelog"]);
  assert.equal(out[`${board}?per_page=1`][1].result!.total, 2);
  assert.deepEqual(ids(`${board}?q=commits`), ["changelog"]);
  assert.equal(out[`${board}?per_page=0`][0], 422);
});

test("a view that does not fit its record type is refused with 422 and each problem names its field", () => {
  const [code, body] = out["/ventures/relay/views/misfit/rows"];
  assert.equal(code, 422);
  assert.equal(body.ok, false);
  const problems = body.problems as { at: string; field: string }[];
  assert.deepEqual(problems.map((x) => [x.at, x.field]), [["fields[1]", "colour"], ["group_by", "name"]]);
});

test("a view of a record type with no list collection is refused with 422", () => {
  const [code, body] = out["/ventures/relay/views/unknown-type/rows"];
  assert.equal(code, 422);
  assert.match(body.error!, /no-such-type/);
});

test("a view that fails its schema is refused with 422 and the schema's lines", () => {
  const [code, body] = out["/ventures/relay/views/no-group/rows"];
  assert.equal(code, 422);
  assert.match(body.error!, /saved-view.schema.json/);
  assert.ok(body.problems!.some((x) => typeof x === "string" && x.includes("group_by")), JSON.stringify(body.problems));
});

test("a view that does not exist is a 404", () => {
  assert.equal(out["/ventures/relay/views/nowhere/rows"][0], 404);
});

if (failures) {
  console.log(`\n${failures} failed`);
  process.exit(1);
}
console.log("\nall passed");
