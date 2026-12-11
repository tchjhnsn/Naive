// Tests the run event stream over HTTP and over MCP (EE-227, build item 8 of
// docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md): `naive api` serves one workflow run's events as
// Server-Sent Events while a stand-in agent drives the run, and the MCP tool mentura_run_events gives the same
// events after a cursor, because MCP over HTTP has no Server-Sent Events here. Neither writes anything.
//
//   node packages/naive/src/interfaces/tests/run-events-api-test.ts

import { spawn } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openRunEffect } from "../../core/effect/durable.ts";
import { runPromise } from "../../core/effect/run.ts";
import { ROOT } from "../../records/index.ts";
import { finished, runWorkflow } from "../../engine/workflow-run.ts";
import { runEventsSse } from "../run-events-sse.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 700)}`}`); if (!ok) failed++; };

/** The frames of an SSE body, each with its id, its event name and its data. Pure. */
const frames = (text: string): { id: number | null; event: string; data: Record<string, unknown> }[] =>
  text.split("\n\n").filter((b) => b.includes("event:")).map((b) => {
    const field = (k: string): string | undefined => b.split("\n").find((l) => l.startsWith(`${k}: `))?.slice(k.length + 2);
    const id = field("id");
    return { id: id === undefined ? null : Number(id), event: field("event") ?? "", data: JSON.parse(field("data") ?? "{}") as Record<string, unknown> };
  });

const ws = mkdtempSync(join(tmpdir(), "run-events-api-"));
const dir = join(ws, "v");
const harness = join(ws, "harness.ts");
mkdirSync(dir, { recursive: true });
writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "v", name: "V", type: "software-startup", parent: null, owner: "self", status: "active", layers: {}, phase: "discovery", departments: ["strategy"] }));
writeFileSync(harness, `
import { writeFileSync } from "node:fs";
import { call } from ${JSON.stringify(join(ROOT, "packages/naive/src/router/router.ts"))};
const step = process.env.NAIVE_STEP;
const say = (r) => writeFileSync(process.env.NAIVE_STEP_RESULT, JSON.stringify(r));
if (step === "read-what-exists") {
  const r = await call({ workspace: ${JSON.stringify(ws)}, venture: "v", route: "foundation/pre-registration/first", action: "write", actor: "agent", actor_id: process.env.MENTURA_ACTOR_ID,
    input: { id: "first", status: "draft", thesis: { statement: "Solo founders pay for a weekly plan", falsified_if: "Fewer than two of ten pay" } } });
  if (!r.ok) { console.error(r.error); process.exit(3); }
  say({ status: "done" });
} else if (step === "summarize") say({ status: "nothing-to-record", why: "no decision was needed from this intake" });
else if (step === "summarize-check-citations") say({ status: "nothing-to-record", why: "every record the summary cites holds its sentence" });
else { console.error("the runner handed " + step + " to the agent"); process.exit(3); }
`);

const port = 43000 + Math.floor(Math.random() * 2000);
const env: NodeJS.ProcessEnv = { ...process.env, MENTURA_WORKSPACE: ws };
for (const k of ["MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_SESSION", "NAIVE_AGENT_CMD"]) delete env[k];
const child = spawn("node", [join(ROOT, "packages/naive/src/interfaces/cli/naive.ts"), "api", "--port", String(port)], { cwd: ws, env, stdio: ["ignore", "pipe", "pipe"], detached: true });
const at = (p: string): string => `http://127.0.0.1:${port}${p}`;

try {
  await new Promise<void>((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("naive api did not start in 30s")), 30000);
    child.stdout!.on("data", (b: Buffer) => { if (String(b).includes(`127.0.0.1:${port}`)) { clearTimeout(t); resolve(); } });
    child.on("exit", (c) => reject(new Error(`naive api exited ${c}`)));
  });

  // The stream is registered ahead of route(), so it has to ask who is acting itself. Without that, this request
  // opens an event stream.
  process.env.MENTURA_WORKSPACE = ws;
  const denied = { status: 0, type: "", body: "", writableEnded: false, destroyed: false,
    writeHead(code: number, headers: Record<string, string>) { denied.status = code; denied.type = headers["content-type"] ?? ""; },
    end(body?: string) { denied.body = body ?? ""; denied.writableEnded = true; },
    write() { return true; }, flushHeaders() {}, on() { return denied; }, once() { return denied; }, removeListener() {} };
  const refused = await runPromise(runEventsSse({ method: "GET", url: "/ventures/v/runs/any/events", path: "/ventures/v/runs/any/events", headers: {}, opts: { requireToken: true }, res: denied as never }));
  expect("naive api --require-token refuses the event stream when the request has no bearer token",
    refused && denied.status === 401 && denied.type.startsWith("application/json") && !denied.type.includes("event-stream") && JSON.parse(denied.body).ok === false,
    denied);

  // The run id is minted before the run, so the watcher knows which run to follow; the runner reads the same open run.
  const id = await runPromise(openRunEffect(dir, "workflows", "strategy/intake"));
  const live = await fetch(at(`/ventures/v/runs/${id}/events?follow=1&every=50&for=120000`));
  expect("the endpoint answers an event stream", live.status === 200 && (live.headers.get("content-type") ?? "").startsWith("text/event-stream"), { status: live.status, type: live.headers.get("content-type") });
  const reader = live.body!.getReader();
  // A watcher reads until the run settles and then goes. The server's own read stops with it (Stream.interruptWhen).
  const watching = (async (): Promise<string> => {
    let text = "";
    const decode = new TextDecoder();
    for (;;) {
      const { value, done } = await reader.read();
      if (done) return text;
      text += decode.decode(value, { stream: true });
      if (/event: (finish|step-fail|abandon)\n/.test(text)) { await reader.cancel(); return text; }
    }
  })();

  const ran = finished(await runWorkflow(dir, "strategy/intake", { harness: `${process.execPath} ${harness}`, log: () => {} }));
  const seen = frames(await watching);
  expect("the run the watcher followed is the run the runner recorded", ran.run.run === id, { watched: id, recorded: ran.run.run });
  expect("each record the step wrote through the router arrives as its own frame while the run is going",
    seen.filter((f) => f.event === "wrote").every((f) => f.data.step === "read-what-exists" && /^foundation\/pre-registration/.test(String(f.data.route))) && seen[0].event === "wrote",
    seen.filter((f) => f.event === "wrote"));
  expect("the kind's own events follow, each carrying the state it left",
    seen.filter((f) => f.event === "start").length === 1 && seen.some((f) => f.event === "step-done" && f.data.state === "running") && seen.at(-1)?.event === "finish" && seen.at(-1)?.data.state === "waiting",
    seen.map((f) => f.event));
  expect("every frame's id is its cursor, so a client resumes with Last-Event-ID", seen.every((f, i) => f.id === i + 1 && f.data.cursor === i + 1), seen.map((f) => f.id));

  const once = frames(await (await fetch(at(`/ventures/v/runs/${id}/events`))).text());
  expect("a read that does not follow sends every event and then one naive frame with the run's state",
    once.at(-1)?.event === "naive" && once.at(-1)?.data.state === "waiting" && once.at(-1)?.data.done === false && once.at(-1)?.data.workflow === "strategy/intake" && once.length === seen.length + 1,
    once.at(-1));
  const after = frames(await (await fetch(at(`/ventures/v/runs/${id}/events?after=2`))).text());
  expect("a read past a cursor sends only what came after it, and the naive frame still counts them all",
    after[0].id === 3 && after.length === once.length - 2 && after.at(-1)?.data.cursor === seen.length, { first: after[0]?.id, cursor: after.at(-1)?.data.cursor });
  const resumed = frames(await (await fetch(at(`/ventures/v/runs/${id}/events`), { headers: { "last-event-id": "2" } })).text());
  expect("Last-Event-ID resumes where after would", resumed.map((f) => f.id).join() === after.map((f) => f.id).join(), resumed.map((f) => f.id));

  const noVenture = await fetch(at(`/ventures/nope/runs/${id}/events`));
  expect("an unknown venture is a 404 in JSON, not a half-open stream", noVenture.status === 404 && (noVenture.headers.get("content-type") ?? "").startsWith("application/json"), noVenture.status);
  const put = await fetch(at(`/ventures/v/runs/${id}/events`), { method: "PUT" });
  expect("the endpoint takes GET alone", put.status === 405, put.status);
  const unknownRun = frames(await (await fetch(at("/ventures/v/runs/no-such-run/events"))).text());
  expect("a run the journals know nothing about reads as absent, with no events",
    unknownRun.length === 1 && unknownRun[0].event === "naive" && unknownRun[0].data.state === "absent" && unknownRun[0].data.cursor === 0, unknownRun);

  const mcp = async (args: Record<string, unknown>): Promise<Record<string, unknown>> => {
    const r = await fetch(at("/mcp"), {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json, text/event-stream", "mcp-protocol-version": "2025-06-18" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "mentura_run_events", arguments: args } }),
    });
    const text = await r.text();
    const body = JSON.parse(text) as { result?: { content?: { text?: string }[], isError?: boolean }, error?: unknown };
    if (!body.result) throw new Error(`the MCP tool answered ${text.slice(0, 300)}`);
    return JSON.parse(body.result.content?.[0]?.text ?? "{}") as Record<string, unknown>;
  };
  const page = await mcp({ venture: "v", run: id });
  expect("the MCP tool gives the same events, with the run's state and the last cursor",
    (page.events as unknown[]).length === seen.length && page.state === "waiting" && page.done === false && page.cursor === seen.length && page.workflow === "strategy/intake",
    { state: page.state, cursor: page.cursor });
  const next = await mcp({ venture: "v", run: id, after: 2 });
  expect("the MCP tool is cursor-based: after sends only the rest",
    (next.events as { cursor: number }[])[0].cursor === 3 && (next.events as unknown[]).length === seen.length - 2 && next.cursor === seen.length, next.cursor);

  const lines = frames(await (await fetch(at(`/ventures/v/runs/${id}/events`))).text());
  expect("the stream wrote nothing: reading it again gives the same events it gave before",
    lines.length === once.length && lines.map((f) => f.id).join() === once.map((f) => f.id).join(), lines.length);
} catch (e) {
  failed++;
  console.log(`FAIL  the run event stream over HTTP\n      ${(e as Error).stack ?? (e as Error).message}`);
} finally {
  try { process.kill(-child.pid!, "SIGTERM"); } catch { child.kill(); }
  rmSync(ws, { recursive: true, force: true });
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("run-events over HTTP and MCP: all passed");
