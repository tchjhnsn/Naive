// MCP Streamable HTTP on `naive api` (spec revision 2025-06-18): POST /mcp answers initialize and tools/list, a worker
// token's mentura_write lands with provenance naming that worker and the token id, a mismatched agent_id and a bad
// bearer are 401, --require-token with no token is 401, and stdio initialize is unchanged.
//
//   node packages/naive/src/interfaces/tests/mcp-http-test.ts

import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import { createInterface } from "node:readline";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runSync } from "../../core/effect/run.ts";
import { deploy, issueWorkerToken, move } from "../../engine/agents/workers.ts";
import { WORKER_MCP_TOOLS } from "../../engine/runtime-policy.ts";
import { TOOLS } from "../mcp/server.ts";

const repo = new URL("../../../../../", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 700)}`}`); if (!ok) failed++; };
const ws = mkdtempSync(join(tmpdir(), "mcp-http-test-"));
const env: NodeJS.ProcessEnv = { ...process.env, MENTURA_WORKSPACE: ws };
for (const k of ["MENTURA_READS_AS_OF", "MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_MODEL", "MENTURA_HARNESS"]) { delete process.env[k]; delete env[k]; }
process.env.MENTURA_WORKSPACE = ws;
const PERSON = "Ana";

// The naive-mcp network rule (engine/runtime-policy.ts) allows tools/call only on WORKER_MCP_TOOLS: each must be a
// tool this server lists, so a renamed tool cannot leave the rule naming nothing.
const listed = new Set(TOOLS.map((t) => t.name));
expect("every tool the naive-mcp rule lets a worker call is a tool this server lists",
  WORKER_MCP_TOOLS.every((name) => listed.has(name)), WORKER_MCP_TOOLS.filter((name) => !listed.has(name)));
const ACCEPT = "application/json, text/event-stream";
const children: ChildProcess[] = [];

const stop = (child: ChildProcess | undefined): void => {
  if (!child?.pid) return;
  try { process.kill(-child.pid, "SIGTERM"); } catch { try { child.kill(); } catch { /* already gone */ } }
};

function startApi(port: number, args: string[] = []): ChildProcess {
  const child = spawn(process.execPath, [join(repo, "packages/naive/src/interfaces/cli/naive.ts"), "api", "--port", String(port), ...args], {
    cwd: repo, env, stdio: ["ignore", "pipe", "pipe"], detached: true,
  });
  children.push(child);
  return child;
}

/** A free port. A taken one is EADDRINUSE and the next draw is tried, so two shards never share one. */
async function listenApi(args: string[] = []): Promise<{ child: ChildProcess; port: number }> {
  let last: unknown;
  for (let n = 0; n < 5; n++) {
    const port = 20000 + Math.floor(Math.random() * 20000);
    const child = startApi(port, args);
    try {
      await ready(child, port);
      return { child, port };
    } catch (e) {
      stop(child);
      last = e;
      if (!String(e instanceof Error ? e.message : e).includes("EADDRINUSE")) throw e;
    }
  }
  throw last;
}

async function ready(child: ChildProcess, port: number): Promise<void> {
  let log = "";
  let exited: number | null = null;
  child.stdout?.on("data", (b: Buffer) => { log += String(b); });
  child.stderr?.on("data", (b: Buffer) => { log += String(b); });
  child.on("exit", (code) => { exited = code ?? 1; });
  const deadline = Date.now() + 30000;
  while (Date.now() < deadline) {
    if (exited !== null) throw new Error(`naive api exited ${exited}\n${log}`);
    try {
      const r = await fetch(`http://127.0.0.1:${port}/mcp`, { method: "GET", signal: AbortSignal.timeout(1000) });
      await r.arrayBuffer();
      return;
    } catch { /* not listening yet */ }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`naive api did not start\n${log}`);
}

const rpc = (id: number, method: string, params: unknown = {}) => ({ jsonrpc: "2.0", id, method, params });

async function post(port: number, body: unknown, headers: Record<string, string> = {}): Promise<{ status: number; type: string | null; body: Record<string, unknown> }> {
  const r = await fetch(`http://127.0.0.1:${port}/mcp`, {
    method: "POST",
    headers: { accept: ACCEPT, "content-type": "application/json", ...headers },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(20000),
  });
  const text = await r.text();
  let parsed: Record<string, unknown> = {};
  try { parsed = text ? JSON.parse(text) as Record<string, unknown> : {}; } catch { parsed = { text: text.slice(0, 400) }; }
  return { status: r.status, type: r.headers.get("content-type"), body: parsed };
}

try {
  const made = spawnSync(process.execPath, [join(repo, "packages/naive/src/engine/init-venture.ts"), join(ws, "ventures/lab"), "lab", "--type", "software-startup"], { encoding: "utf8", env });
  if (made.status !== 0) throw new Error(made.stderr || made.stdout);
  const dir = join(ws, "ventures/lab");
  mkdirSync(join(dir, "people"), { recursive: true });
  writeFileSync(join(dir, "people/people.json"), JSON.stringify({ venture: "lab", mode: "solo", people: [{ id: "ana", name: PERSON, role: "founder" }] }, null, 2));
  const proposed = runSync(deploy(dir, { role: "strategy-agent", by: "strategy-agent", sponsor: PERSON, task: "Record what each competitor charges.", writes: ["purpose/competitor/*"] }));
  const live = runSync(move(dir, proposed.id, { event: "activate", by: PERSON }));
  const issued = issueWorkerToken(dir, live.id, PERSON);

  const { child: api, port } = await listenApi();

  const init = await post(port, rpc(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } }));
  const initResult = init.body.result as { protocolVersion?: string; serverInfo?: { name?: string } } | undefined;
  expect("POST initialize is 200, protocol 2025-06-18, server mentura",
    init.status === 200 && init.type === "application/json" && initResult?.protocolVersion === "2025-06-18" && initResult.serverInfo?.name === "mentura",
    { status: init.status, type: init.type, protocolVersion: initResult?.protocolVersion, name: initResult?.serverInfo?.name });

  const listed = await post(port, rpc(2, "tools/list"), { "mcp-protocol-version": "2025-06-18" });
  const names = ((listed.body.result as { tools?: { name: string }[] } | undefined)?.tools ?? []).map((t) => t.name);
  expect("POST tools/list is 200 and includes mentura_write", listed.status === 200 && names.includes("mentura_write"), { status: listed.status, names: names.slice(0, 8) });

  const record = { id: "acme", name: "Acme", sources: [] };
  const wrote = await post(port, rpc(3, "tools/call", { name: "mentura_write", arguments: { venture: "lab", route: "purpose/competitor/acme", record } }), {
    authorization: `Bearer ${issued.token}`, "mcp-protocol-version": "2025-06-18",
  });
  const wroteResult = wrote.body.result as { isError?: boolean; content?: { text?: string }[] } | undefined;
  expect("mentura_write with the worker token is not an error", wrote.status === 200 && wroteResult?.isError === false,
    { status: wrote.status, isError: wroteResult?.isError, error: wrote.body.error, text: wroteResult?.content?.[0]?.text?.slice(0, 500) });

  const lines = readFileSync(join(dir, "provenance.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as { route?: string; agent?: { id?: string; token?: string; via?: string } });
  const line = lines.reverse().find((l) => l.route === "purpose/competitor/acme");
  expect("provenance names the worker, the token id, and mcp",
    line?.agent?.id === live.id && line?.agent?.token === issued.id && line?.agent?.via === "mcp" && line?.agent?.token !== issued.token,
    { id: line?.agent?.id, worker: live.id, via: line?.agent?.via, tokenIsId: line?.agent?.token === issued.id });

  const mismatch = await post(port, rpc(4, "tools/call", { name: "mentura_write", arguments: { venture: "lab", route: "purpose/competitor/beta", record: { id: "beta", name: "Beta", sources: [] }, agent_id: "finance-agent" } }), {
    authorization: `Bearer ${issued.token}`, "mcp-protocol-version": "2025-06-18",
  });
  expect("an agent_id other than the token's worker is 401",
    mismatch.status === 401 && typeof mismatch.body.error === "string" && mismatch.body.error.includes(`the token acts as ${live.id}, not finance-agent`),
    { status: mismatch.status, error: mismatch.body.error });

  const bad = await post(port, rpc(5, "tools/call", { name: "mentura_write", arguments: { venture: "lab", route: "purpose/competitor/nope", record: { id: "nope", name: "Nope", sources: [] } } }), {
    authorization: "Bearer nwt_nope", "mcp-protocol-version": "2025-06-18",
  });
  expect("a bearer that is no worker token is 401", bad.status === 401, { status: bad.status, error: bad.body.error });

  const authed = await post(port, rpc(6, "initialize", { clientInfo: { name: "test", version: "0" } }), { authorization: `Bearer ${issued.token}` });
  const authedResult = authed.body.result as { protocolVersion?: string } | undefined;
  expect("initialize with a worker token and no venture is 200", authed.status === 200 && authedResult?.protocolVersion === "2025-06-18", { status: authed.status, error: authed.body.error });

  const get = await fetch(`http://127.0.0.1:${port}/mcp`, { method: "GET" });
  expect("GET /mcp is 405 and allows only POST", get.status === 405 && get.headers.get("allow") === "POST" && (await get.text()) === "", { status: get.status, allow: get.headers.get("allow") });
  const del = await fetch(`http://127.0.0.1:${port}/mcp`, { method: "DELETE" });
  expect("DELETE /mcp is 405", del.status === 405 && del.headers.get("allow") === "POST", { status: del.status, allow: del.headers.get("allow") });
  await del.arrayBuffer();
  const note = await fetch(`http://127.0.0.1:${port}/mcp`, {
    method: "POST",
    headers: { accept: ACCEPT, "content-type": "application/json", "mcp-protocol-version": "2025-06-18" },
    body: JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" }),
  });
  expect("a notification is 202 with no body", note.status === 202 && (await note.text()) === "", { status: note.status });
  const bare = await post(port, rpc(7, "tools/list"));
  expect("tools/list without MCP-Protocol-Version is 400", bare.status === 400, { status: bare.status, error: bare.body.error });
  const foreign = await fetch(`http://127.0.0.1:${port}/mcp`, {
    method: "POST",
    headers: { accept: ACCEPT, "content-type": "application/json", origin: "https://evil.example" },
    body: JSON.stringify(rpc(8, "initialize", {})),
  });
  const foreignBody = await foreign.json() as { error?: string };
  expect("a non-local Origin is 403 and names the origin", foreign.status === 403 && typeof foreignBody.error === "string" && foreignBody.error.includes("https://evil.example"), foreignBody);
  const noAccept = await fetch(`http://127.0.0.1:${port}/mcp`, {
    method: "POST",
    headers: { "content-type": "application/json", "mcp-protocol-version": "2025-06-18" },
    body: JSON.stringify(rpc(9, "ping")),
  });
  expect("POST without both Accept types is 406", noAccept.status === 406, { status: noAccept.status });
  await noAccept.arrayBuffer();

  stop(api);
  const { child: required, port: locked } = await listenApi(["--require-token"]);
  const open = await post(locked, rpc(1, "initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "test", version: "0" } }));
  expect("--require-token with no Authorization is 401", open.status === 401, { status: open.status, error: open.body.error });
  const getLocked = await fetch(`http://127.0.0.1:${locked}/mcp`, { method: "GET" });
  expect("GET with --require-token and no token is 401", getLocked.status === 401, { status: getLocked.status });
  await getLocked.arrayBuffer();
  stop(required);

  const stdio = spawn(process.execPath, [join(repo, "packages/naive/src/interfaces/mcp/server.ts")], { env, stdio: ["pipe", "pipe", "pipe"] });
  children.push(stdio);
  const stdioAnswer = await new Promise<Record<string, unknown>>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error("stdio initialize did not answer")), 20000);
    createInterface({ input: stdio.stdout! }).on("line", (line) => {
      clearTimeout(timer);
      try { resolve(JSON.parse(line) as Record<string, unknown>); } catch (e) { reject(e); }
    });
    stdio.stdin?.write(JSON.stringify(rpc(1, "initialize", { clientInfo: { name: "test", version: "0" } })) + "\n");
  });
  const stdioResult = stdioAnswer.result as { protocolVersion?: string } | undefined;
  expect("stdio initialize still answers protocol 2025-06-18", stdioResult?.protocolVersion === "2025-06-18", { protocolVersion: stdioResult?.protocolVersion, error: stdioAnswer.error });
  stdio.kill();
} catch (e) {
  expect("the test ran", false, e instanceof Error ? e.stack ?? e.message : String(e));
} finally {
  for (const child of children) stop(child);
  rmSync(ws, { recursive: true, force: true });
}
if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passed");
