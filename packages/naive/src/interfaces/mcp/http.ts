// MCP Streamable HTTP (spec revision 2025-06-18) for the server in ./server.ts.
// `naive api` registers `mcpHttp` on the API, which stays free of this module: the API is layer A and this file is layer C.
//
// One endpoint, POST /mcp. A call is one JSON-RPC message. The answer is one JSON object, or an SSE stream when the
// tool emitted a notification before the response. Each SSE event is `event: message`, then `data: <json>`, then a
// blank line, which is the shape clients of this revision parse. The stream is not closed before that response.
//
// GET does not open an SSE stream, so it is 405, and DELETE does not end a session, so it is 405. No session id is
// issued or stored, and `Mcp-Session-Id` is not sent. Resumability and `Last-Event-ID` are not built. The HTTP+SSE
// transport of protocol revision 2024-11-05 is not built. The revision lets a server leave all three out: this
// server sends no message of its own outside a call, so a GET stream would carry nothing and there is nothing to
// resume, and every request carries its worker token, so a session would add state and no check.
// The `mcp` network rule for this endpoint is naive-mcp in engine/runtime-policy.ts, for a `naive api` on its own
// port, because OpenShell requires endpoints that can match the same request to agree on protocol, and the REST
// API's endpoint matches every path on its host and port.
//
// A bearer token is resolved by `acting()` (packages/naive/src/interfaces/api/server.ts). The worker it names is the
// actor `handle` uses, and the token on the provenance line is the token id, never the bearer secret.

import type { IncomingHttpHeaders } from "node:http";
import { acting, type ApiOptions } from "../api/server.ts";
import { handle, type HandleCtx, type Message } from "./server.ts";
import { lookup, parseBearer, TOKEN_PATTERN, tokenWorker } from "../../platform/worker-tokens.ts";
import { ventureDir, ventures } from "../../router/router.ts";

/** One HTTP request, still raw, so a parse error stays this module's and not the REST API's. */
export type McpHttpInput = { method: string | undefined; url: string | undefined; raw: string; headers: IncomingHttpHeaders; opts: ApiOptions };
/** The status, headers and optional body `listen` writes back. No body means an empty response. */
export type McpHttpResult = { status: number; headers: Record<string, string>; body?: string };

const PROTOCOL = "2025-06-18";
// An empty token store has nothing that expires, so this only has to be a readable time for `lookup`.
const PATTERN_NOW = "2025-06-18T00:00:00.000Z";

type RpcObject = {
  id?: number | string | null;
  method?: string;
  params?: Message["params"];
  result?: unknown;
  error?: unknown;
};
type Body = { kind: "object"; msg: RpcObject } | { kind: "empty" } | { kind: "bad-json" } | { kind: "not-object" };

const json = (status: number, body: unknown, headers: Record<string, string> = {}): McpHttpResult => ({
  status, headers: { "content-type": "application/json", ...headers }, body: JSON.stringify(body),
});
// The base type check does not narrow a union on `ok`, so a refusal's sentence is read off the object.
const textError = (value: object, fallback: string): string => {
  const error = (value as { error?: unknown }).error;
  return typeof error === "string" ? error : fallback;
};
const rpcError = (code: number, message: string): McpHttpResult =>
  json(400, { jsonrpc: "2.0", id: null, error: { code, message } });

/** The body as one JSON object, or why it is not. Batches are arrays, and this revision does not speak them. */
function readBody(raw: string): Body {
  if (!raw.trim()) return { kind: "empty" };
  try {
    const value: unknown = JSON.parse(raw);
    if (!value || typeof value !== "object" || Array.isArray(value)) return { kind: "not-object" };
    return { kind: "object", msg: value as RpcObject };
  } catch {
    return { kind: "bad-json" };
  }
}

function headerText(value: string | string[] | undefined): string {
  return (Array.isArray(value) ? value.join(",") : value ?? "");
}

/** Both media types, in either order, parameters ignored. This revision's client has to list both. */
function acceptsBoth(headers: IncomingHttpHeaders): boolean {
  const types = headerText(headers.accept).toLowerCase().split(",").map((part) => part.split(";")[0].trim());
  return types.includes("application/json") && types.includes("text/event-stream");
}

/** A browser Origin must be this machine. A harness sends no Origin, and that is allowed. */
function refusedOrigin(headers: IncomingHttpHeaders): string | null {
  const origin = headerText(headers.origin);
  if (!origin) return null;
  let host = "";
  try { host = new URL(origin).hostname; } catch { host = ""; }
  if (host === "localhost" || host === "127.0.0.1" || host === "::1") return null;
  return `origin ${origin} is not allowed`;
}

/** The venture a message names, if it names one. initialize and the lists name none. */
function namedVenture(msg: RpcObject | null): string | undefined {
  if (msg?.method === "tools/call") {
    const venture = msg.params?.arguments?.venture;
    return typeof venture === "string" && venture ? venture : undefined;
  }
  if (msg?.method === "resources/read") {
    const uri = msg.params?.uri;
    const m = typeof uri === "string" ? /^mentura:\/\/([^/]+)/.exec(uri) : null;
    return m?.[1];
  }
  return undefined;
}

/**
 * The venture directory `acting` should read. A named venture that exists is that directory, so a bad token fails
 * there. Otherwise the token is checked against each venture, and a string that is not a worker token fails with
 * `lookup` on an empty store so the refusal does not need a venture.
 */
function directoryFor(token: string, msg: RpcObject | null): { dir: string } | { error: string } {
  const named = namedVenture(msg);
  if (named) {
    const dir = ventureDir(named);
    if (dir) return { dir };
  }
  if (!TOKEN_PATTERN.test(token)) return { error: textError(lookup({ tokens: [] }, token, PATTERN_NOW), "the bearer token is not a worker token") };
  let error = "the bearer token was not issued in this venture";
  for (const venture of ventures()) {
    const found = tokenWorker(venture.dir, token);
    if (found.ok) return { dir: venture.dir };
    error = textError(found, error);
  }
  return { error };
}

/** Auth before the method. No Authorization and no --require-token skips it, and handle then has no actor. */
function authenticate(input: McpHttpInput, msg: RpcObject | null): { ok: true; ctx: HandleCtx } | { ok: false; error: string } {
  const { headers, opts } = input;
  if (headers.authorization === undefined) {
    if (!opts.requireToken) return { ok: true, ctx: {} };
    const who = acting("", headers, opts);
    return { ok: false, error: textError(who, "this API requires a worker token: send Authorization: Bearer <token>") };
  }
  const secret = parseBearer(headers.authorization);
  if (!secret) return { ok: false, error: textError(acting("", headers, opts), "the Authorization header is not Bearer <token>") };
  const found = directoryFor(secret, msg);
  if ("error" in found) return { ok: false, error: found.error };
  const who = acting(found.dir, headers, opts);
  if (!who.ok) return { ok: false, error: textError(who, "the bearer token names no worker") };
  if (!who.actor || !who.token) return { ok: false, error: "the bearer token names no worker" };
  const claimed = msg?.method === "tools/call" ? msg.params?.arguments?.agent_id : undefined;
  if (typeof claimed === "string" && claimed !== "" && claimed !== who.actor) return { ok: false, error: `the token acts as ${who.actor}, not ${claimed}` };
  return { ok: true, ctx: { actor: { id: who.actor, token: who.token } } };
}

function isClientResponse(msg: RpcObject): boolean {
  return msg.method === undefined && (Object.prototype.hasOwnProperty.call(msg, "result") || Object.prototype.hasOwnProperty.call(msg, "error"));
}

/** One SSE event per message. The blank line is what ends the event. */
const sse = (messages: unknown[]): string => messages.map((m) => `event: message\ndata: ${JSON.stringify(m)}\n\n`).join("");

/** Answers one MCP HTTP request. Auth first, then the method, then the POST rules in order. */
export async function mcpHttp(input: McpHttpInput): Promise<McpHttpResult> {
  const body = readBody(input.raw);
  const msg = body.kind === "object" ? body.msg : null;
  const auth = authenticate(input, msg);
  if (!auth.ok) return json(401, { ok: false, error: textError(auth, "refused") });
  if ((input.method ?? "").toUpperCase() !== "POST") return { status: 405, headers: { allow: "POST" } };
  const origin = refusedOrigin(input.headers);
  if (origin) return json(403, { ok: false, error: origin });
  if (!acceptsBoth(input.headers)) return json(406, { ok: false, error: "Accept must list application/json and text/event-stream" });
  if (body.kind === "empty") return rpcError(-32600, "the body is empty");
  if (body.kind === "bad-json") return rpcError(-32700, "parse error");
  if (body.kind === "not-object") return rpcError(-32600, "the body must be one JSON object");
  // A missing header would mean 2025-03-26, which this server does not speak, so that is a refusal too.
  const version = headerText(input.headers["mcp-protocol-version"]);
  if (body.msg.method !== "initialize" && version !== PROTOCOL) return json(400, { ok: false, error: "MCP-Protocol-Version must be 2025-06-18" });
  // This server sends no request, so a client's response has nothing to reject. A notification is handle's null.
  if (isClientResponse(body.msg)) return { status: 202, headers: {} };
  const notes: unknown[] = [];
  const answer = await handle(body.msg, (n) => { notes.push(n); }, auth.ctx);
  if (answer === null) return { status: 202, headers: {} };
  if (notes.length === 0) return json(200, answer);
  return { status: 200, headers: { "content-type": "text/event-stream", "cache-control": "no-cache" }, body: sse([...notes, answer]) };
}
