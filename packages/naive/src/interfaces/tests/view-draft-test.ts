// Tests drafting a saved view from a person's words: the pure prompt (packages/naive/src/engine/view-draft.ts) holds the
// record type's columns, the saved-view schema and the request and no record, and POST /ventures/<venture>/views/draft
// (packages/naive/src/interfaces/api/server.ts), on a copy of the example software workspace, with no harness answers
// with the prompt, with a stand-in harness answers with the drafted view and its problems, and writes nothing.
//
//   node packages/naive/src/interfaces/tests/view-draft-test.ts

import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ROOT, readSchema } from "../../records/index.ts";
import { draftPrompt, promptColumns } from "../../engine/view-draft.ts";

type Body = { ok: boolean; error?: string; result?: { view: Record<string, unknown> | null; prompt?: string; problems?: ({ at: string; field: string } | string)[] } };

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

test("the prompt holds the columns, the saved-view schema and the request, and no record", () => {
  const prompt = draftPrompt({ record: "product-capability", request: "a board of capabilities by status", layout: "board" },
    promptColumns(readSchema("product-capability") as never), readSchema("saved-view") as never);
  assert.match(prompt, /a board of capabilities by status/);
  assert.match(prompt, /"key": "status"/);
  assert.match(prompt, /"options": \[\s*"live",\s*"building",\s*"retired"\s*\]/);
  assert.match(prompt, /"\$id": "saved-view.schema.json"/);
  assert.match(prompt, /Use the layout board/);
  assert.doesNotMatch(prompt, /Changelog from commits|releasing-agent/, "a record's value reached the prompt");
});

const ws = mkdtempSync(join(tmpdir(), "naive-view-draft-"));
cpSync(join(ROOT, "packages/naive/src/records/examples/software"), ws, { recursive: true });
const views = join(ws, "ventures/relay/views");
const before = readdirSync(views).sort();
// The stand-in harness answers with the view in its HARNESS_VIEW environment, wrapped in prose as a model would.
const harness = join(ws, "harness.mjs");
writeFileSync(harness, `process.stdin.resume(); process.stdin.on("end", () => console.log("Here is the view:\\n\`\`\`json\\n" + process.env.HARNESS_VIEW + "\\n\`\`\`"));\n`);

const ask = (body: unknown, env: Record<string, string>): [number, Body] => {
  const script = `
    import { route } from ${JSON.stringify(join(ROOT, "packages/naive/src/interfaces/api/server.ts"))};
    console.log(JSON.stringify(await route("POST", "/ventures/relay/views/draft", ${JSON.stringify(body)}, { "x-mentura-actor": "founder" })));`;
  const e: Record<string, string | undefined> = { ...process.env, MENTURA_WORKSPACE: ws, ...env };
  if (!("NAIVE_AGENT_CMD" in env)) delete e.NAIVE_AGENT_CMD;
  const p = spawnSync("node", ["--input-type=module", "-e", script], { cwd: ws, env: e, encoding: "utf8" });
  assert.equal(p.status, 0, p.stderr);
  return JSON.parse(p.stdout.trim().split("\n").at(-1)!) as [number, Body];
};
const request = { record: "product-capability", request: "Show the CLI's capabilities on a board by status", layout: "board" };
const good = { id: "caps-board", title: "Capabilities by status", scope: "personal", owner: "someone", layout: "board", fields: ["name", "owner"], group_by: "status", sort: [{ field: "name" }] };

test("with no harness the endpoint answers with the prompt and no view", () => {
  const [code, body] = ask(request, {});
  assert.equal(code, 200);
  assert.equal(body.result!.view, null);
  assert.match(body.result!.prompt!, /Show the CLI's capabilities on a board by status/);
});

test("a stand-in harness's view comes back checked, stamped as an agent's draft, with no problems", () => {
  const [code, body] = ask(request, { NAIVE_AGENT_CMD: `node ${harness}`, HARNESS_VIEW: JSON.stringify(good) });
  assert.equal(code, 200, JSON.stringify(body));
  assert.deepEqual(body.result!.problems, []);
  const view = body.result!.view!;
  assert.equal(view.record, "product-capability");
  assert.equal(view.owner, "founder", "the acting caller owns the draft");
  assert.deepEqual(view.drafted_by, { kind: "agent", prompt: request.request });
});

test("a reply that names a field the record type lacks comes back with that problem", () => {
  const [code, body] = ask(request, { NAIVE_AGENT_CMD: `node ${harness}`, HARNESS_VIEW: JSON.stringify({ ...good, fields: ["name", "colour"] }) });
  assert.equal(code, 200);
  const problems = body.result!.problems as { at: string; field: string }[];
  assert.deepEqual(problems.map((p) => [p.at, p.field]), [["fields[1]", "colour"]]);
});

test("a reply that fails the saved-view schema comes back with the schema's lines", () => {
  const [, body] = ask(request, { NAIVE_AGENT_CMD: `node ${harness}`, HARNESS_VIEW: JSON.stringify({ ...good, group_by: undefined }) });
  assert.ok(body.result!.problems!.some((p) => typeof p === "string" && p.includes("group_by")), JSON.stringify(body.result!.problems));
});

test("a reply with no JSON is a 502, and a request it cannot serve is refused", () => {
  assert.equal(ask(request, { NAIVE_AGENT_CMD: `node ${harness}`, HARNESS_VIEW: "no view today" })[0], 502);
  assert.equal(ask({ ...request, record: "no-such-type" }, {})[0], 422);
  assert.equal(ask({ record: "product-capability" }, {})[0], 422);
  assert.equal(ask({ ...request, layout: "spiral" }, {})[0], 422);
});

test("drafting writes nothing", () => {
  assert.deepEqual(readdirSync(views).sort(), before);
  assert.ok(!existsSync(join(views, "caps-board.json")));
});

if (failures) {
  console.log(`\n${failures} failed`);
  process.exit(1);
}
console.log("\nall passed");
