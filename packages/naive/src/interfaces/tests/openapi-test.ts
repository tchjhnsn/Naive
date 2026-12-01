// Tests the OpenAPI contract (packages/naive/src/interfaces/api/openapi.ts): it is OpenAPI 3.1 on JSON Schema
// 2020-12, every record schema is a component, every route the server serves has its verbs, every $ref resolves
// inside the document, every path parameter is declared, operation ids are unique, the server answers
// GET /openapi.json with the same document, and `naive openapi` prints it.
//
//   node packages/naive/src/interfaces/tests/openapi-test.ts

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { listSchemas, ROOT } from "../../records/index.ts";
import { routes } from "../../router/router.ts";
import { componentName, DIALECT, openapiDocument, openapiPath, rewriteRefs } from "../api/openapi.ts";
import { route } from "../api/server.ts";

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Obj = { [k: string]: Json };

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

const doc = openapiDocument() as Obj & { paths: Obj; components: { schemas: Obj } };

function refs(node: Json, out: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((x) => refs(x, out));
  else if (node && typeof node === "object")
    for (const [k, v] of Object.entries(node)) {
      if (k === "$ref" && typeof v === "string") out.push(v);
      else refs(v, out);
    }
  return out;
}

function resolvePointer(ref: string): Json | undefined {
  assert.ok(ref.startsWith("#/"), `${ref} is not a pointer inside the document`);
  let n: Json | undefined = doc as Json;
  for (const raw of ref.slice(2).split("/")) {
    const key = raw.replace(/~1/g, "/").replace(/~0/g, "~");
    if (n === null || typeof n !== "object") return undefined;
    n = Array.isArray(n) ? n[Number(key)] : (n as Obj)[key];
  }
  return n;
}

await test("the document is OpenAPI 3.1 on JSON Schema 2020-12", () => {
  assert.equal(doc.openapi, "3.1.0");
  assert.equal(doc.jsonSchemaDialect, DIALECT);
  assert.ok((doc.info as Obj).version, "info.version is set");
});

await test("every record schema is a component, without $id or $schema", () => {
  for (const file of listSchemas()) {
    const c = doc.components.schemas[componentName(file)] as Obj | undefined;
    assert.ok(c, `${file} is missing from components`);
    assert.equal(c.$id, undefined, `${file} keeps $id`);
    assert.equal(c.$schema, undefined, `${file} keeps $schema`);
  }
});

await test("every $ref resolves inside the document", () => {
  const all = refs(doc as Json);
  assert.ok(all.length > 0, "the document has references");
  const broken = [...new Set(all)].filter((r) => resolvePointer(r) === undefined);
  assert.deepEqual(broken, []);
});

await test("references are rewritten: local, another file, another file with a pointer", () => {
  const out = rewriteRefs({ a: { $ref: "#/$defs/id" }, b: { $ref: "contributor.schema.json" }, c: [{ $ref: "anatomy-cell.schema.json#/$defs/enumCell" }] }, "product");
  assert.deepEqual(out, {
    a: { $ref: "#/components/schemas/product/$defs/id" },
    b: { $ref: "#/components/schemas/contributor" },
    c: [{ $ref: "#/components/schemas/anatomy-cell/$defs/enumCell" }],
  });
});

await test("route segments become path parameters", () => {
  assert.deepEqual(openapiPath("assets/leases/[id]"), { path: "assets/leases/{id}", params: ["id"] });
  assert.deepEqual(openapiPath("recipes/[...pattern]"), { path: "recipes/{pattern}", params: ["pattern"] });
  assert.deepEqual(openapiPath("system/overview"), { path: "system/overview", params: [] });
});

await test("every route the server serves has its verbs", () => {
  const verbs: [string, string, string][] = [["read", "", "get"], ["write", "", "put"], ["view", "/view", "get"], ["layout", "/layout", "get"], ["check", "/check", "post"], ["run", "/run", "post"]];
  for (const r of routes() as { route: string; actions?: string[]; collection?: string; record?: string }[]) {
    const base = `/ventures/{venture}/${openapiPath(r.route).path}`;
    if (r.collection === "list" && (r.actions ?? []).includes("read")) assert.ok((doc.paths[`${base}/rows`] as Obj | undefined)?.get, `${r.route} has no rows endpoint`);
    if (r.record === "saved-view" && r.collection === "list") assert.ok((doc.paths[`${base}/draft`] as Obj | undefined)?.post, `${r.route}, the saved views, has no draft endpoint`);
    if (r.record === "saved-view" && r.collection === "item") assert.ok((doc.paths[`${base}/rows`] as Obj | undefined)?.get, `${r.route}, a saved view, has no rows endpoint`);
    for (const [action, suffix, verb] of verbs) {
      if (!(r.actions ?? []).includes(action)) continue;
      const item = doc.paths[`${base}${suffix}`] as Obj | undefined;
      assert.ok(item && item[verb], `${r.route} ${action} has no ${verb.toUpperCase()} ${base}${suffix}`);
    }
  }
});

await test("every path parameter is declared, and operation ids are unique", () => {
  const ids = new Set<string>();
  for (const [path, item] of Object.entries(doc.paths) as [string, Obj][]) {
    const want = [...path.matchAll(/\{([^}]+)\}/g)].map((m) => m[1]).sort();
    const declared = ((item.parameters as Obj[] | undefined) ?? []).filter((p) => p.in === "path").map((p) => p.name as string).sort();
    assert.deepEqual(declared, want, `${path} declares ${declared.join(",")} for ${want.join(",")}`);
    for (const verb of ["get", "put", "post"]) {
      const op = item[verb] as Obj | undefined;
      if (!op) continue;
      const id = op.operationId as string;
      assert.ok(id, `${verb} ${path} has no operationId`);
      assert.ok(!ids.has(id), `operationId ${id} is used twice`);
      ids.add(id);
    }
  }
});

await test("a write takes the record's schema as its body", () => {
  const r = (routes() as { route: string; schema?: string | null; actions?: string[] }[]).find((x) => x.schema && (x.actions ?? []).includes("write"));
  assert.ok(r, "some route is writable");
  const put = (doc.paths[`/ventures/{venture}/${openapiPath(r!.route).path}`] as Obj).put as Obj;
  const body = ((put.requestBody as Obj).content as Obj)["application/json"] as Obj;
  assert.deepEqual(body.schema, { $ref: `#/components/schemas/${componentName(r!.schema!)}` });
});

await test("the server answers GET /openapi.json with the same document", async () => {
  const [code, body] = await route("GET", "/openapi.json");
  assert.equal(code, 200);
  assert.deepEqual(body, openapiDocument());
});

await test("naive openapi prints the document", () => {
  const p = spawnSync("node", [join(ROOT, "packages/naive/src/interfaces/cli/naive.ts"), "openapi"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  assert.equal(p.status, 0, p.stderr);
  assert.deepEqual(JSON.parse(p.stdout), JSON.parse(JSON.stringify(openapiDocument())));
});

if (failures) {
  console.log(`\n${failures} failed`);
  process.exit(1);
}
console.log("\nall passed");
