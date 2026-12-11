#!/usr/bin/env node
// The HTTP API over the router (EE-030). Local by default: it binds to 127.0.0.1, so it is for one builder's machine,
// not the internet. A request with no signature is an agent, so gated records are written as drafts for a person to
// accept. A signature for a person, in x-naive-signature, is a person act. A digital worker proves who it is with a
// worker token (packages/naive/src/platform/worker-tokens.ts) sent as
// `Authorization: Bearer <token>`: the API acts as the worker the token was issued to, a token that no longer answers
// is a 401, and an x-mentura-actor naming anyone else is a 401. With no token the caller's x-mentura-actor is taken
// as it stands, unless the API was started with --require-token, which makes every venture endpoint ask for one. It is the record store's (layer A), so it
// registers no harness's route lock: the plugin beta's gate (packages/naive/src/interfaces/beta-gate.ts) holds on the
// CLI and the MCP server, and on this API only in a process where one of them registered it.
//
//   node packages/naive/src/interfaces/api/server.ts [--port 4330] [--require-token]
//
//   GET  /openapi.json                              this API's contract, OpenAPI 3.1 (openapi.ts)
//   GET  /routes, /groups                           the route table; route groups by phase
//   GET  /types/<record type>/schema                the record type's JSON Schema and the table columns it gives (packages/naive/src/records/tables.ts)
//   GET  /library/...                               the reference library's read-only queries, from NAIVE_LIBRARY_DIR (library.ts)
//   GET  /ventures                                  ventures in the workspace
//   GET  /templates/<route>                         a record's template
//   GET  /ventures/<venture>                        the venture overview (system/overview)
//   GET  /ventures/<venture>/<route>                read a record (a collection item: <route>/<id>)
//   GET  /ventures/<venture>/<route>/rows           a collection as rows: ?filter=field:op:value (repeatable), sort=a,-b,
//        q, page, per_page (packages/naive/src/records/tables.ts)
//   GET  /ventures/<venture>/views/<id>/rows        a saved view's rows: the view checked against its record type (422 with
//        the problems when it does not fit), then its collection's rows with the view's filters and sort, each row
//        keeping the id, the view's fields and its layout's fields; page, per_page, q and further filters from the query
//   POST /ventures/<venture>/views/draft             draft a saved view from a person's words (JSON body { record, request,
//        layout? }): the record type's columns, the saved-view schema and the request go to NAIVE_AGENT_CMD (never a
//        record), and the answer comes back with its problems; with no harness, the prompt. It writes nothing
//   GET  /ventures/<venture>/<route>/view           the route as a Markdown page
//   GET  /ventures/<venture>/<route>/layout         the layout an agent gets before acting
//   PUT  /ventures/<venture>/<route>                write a record (JSON body); provenance from the
//        headers x-mentura-derived-from (comma-separated), x-mentura-decision, x-mentura-model;
//        x-naive-signature is a signed act (base64 of its canonical JSON) and a person holder is a person act;
//        the role acting from x-mentura-actor (checked against the team plan's routes); a confidence
//        score computed before the write from x-mentura-confidence; If-Match names the version the
//        caller read (a read's source.version), and a decision record that changed since is refused
//   POST /ventures/<venture>/<route>/check          run its checks
//   POST /ventures/<venture>/<route>/run            run a command route (optional JSON body {value})
//   GET  /ventures/<venture>/runs/<run>/events      a workflow run's events as Server-Sent Events, when a harness
//        registered the handler (packages/naive/src/interfaces/run-events-sse.ts): ?after=<cursor> or Last-Event-ID
//        resumes, ?follow=1 keeps reading until the run ends. It writes nothing
//   POST /mcp, GET /mcp                             MCP Streamable HTTP (2025-06-18), when a harness registered a handler
//
// <venture> is an id or, for a nested venture, its folder path (studio/print).

import { createServer, type IncomingHttpHeaders, type ServerResponse } from "node:http";
import { runPromise } from "../../core/effect/run.ts";
import { parseSigned } from "../../core/signing.ts";
import { parseBearer, tokenWorker } from "../../platform/worker-tokens.ts";
import { call, groups, resolve, routes, ventureDir, ventures } from "../../router/router.ts";
import { readDataModel, readSchema } from "../../records/index.ts";
import { componentName, openapiDocument } from "./openapi.ts";
import { libraryRoute } from "./library.ts";
import { columnsOf, parseRowQuery, queryRows, type RowQuery } from "../../records/tables.ts";
import { validateValue } from "../../records/validate.ts";
import { listRouteOf, rowFields, SAVED_VIEW, viewProblems } from "../../records/views.ts";
import { askHarness, checkDraft, draftPrompt, type HarnessAnswer, parseDraft, promptColumns, type DraftRequest } from "../../engine/view-draft.ts";
import type { SavedView } from "../../records/types/records.d.ts";

const status = (r: { ok: boolean, error?: string }): number => r.ok ? 200 : /^no (route|venture)/.test(r.error ?? "") ? 404 : /has no action/.test(r.error ?? "") ? 405 : / may not /.test(r.error ?? "") ? 403 : 422;
const VERBS: Record<string, string> = { check: "POST", run: "POST", view: "GET", layout: "GET", rows: "GET" };

/** A record type's schema and its table columns, or why there is none. */
export function typeSchema(recordType: string): [number, unknown] {
  const rec = (readDataModel().records as { id: string; schema?: string | null }[]).find((x) => x.id === recordType);
  if (!rec) return [404, { ok: false, error: `no record type ${recordType}` }];
  if (!rec.schema) return [404, { ok: false, error: `record type ${recordType} has no JSON schema` }];
  const schema = readSchema(componentName(rec.schema)) as Record<string, unknown>;
  return [200, { ok: true, result: { record: recordType, schema, columns: columnsOf(schema as never) } }];
}

type Read = { ok: boolean; result?: unknown; error?: string };
const asRecords = (r: Read): Record<string, never> => r.result && typeof r.result === "object" && !Array.isArray(r.result) ? (r.result as Record<string, never>) : {};

/**
 * A saved view's rows: the view is read and checked against its schema and its record type's columns, then its
 * record type's list collection is read and queried with the view's filters (and any the query adds), the view's sort
 * unless the query gives one, and the query's search and paging. Each row keeps its id and the fields the view names.
 */
async function viewRows(venture: string, viewRoute: string, query: RowQuery, actor: string | undefined): Promise<[number, unknown]> {
  const read = (route: string) => call({ venture, route, action: "read", actor: "agent", actor_id: actor, via: "api" }) as Promise<Read>;
  const v = await read(viewRoute);
  if (!v.ok) return [status(v), v];
  if (v.result === null || v.result === undefined) return [404, { ok: false, error: `no saved view at ${viewRoute}` }];
  const shape = validateValue("saved-view.schema.json", v.result);
  if (shape.status !== 0) return [422, { ok: false, error: `${viewRoute} does not pass saved-view.schema.json`, problems: shape.stdout.trim().split("\n") }];
  const view = v.result as SavedView;
  const [code, type] = typeSchema(view.record) as [number, { result?: { schema: Parameters<typeof viewProblems>[1] } }];
  const list = listRouteOf(view.record, routes());
  if (code !== 200 || !type.result || !list) return [422, { ok: false, error: `${viewRoute} views ${view.record}, which is no record type whose records form a list collection`, problems: [{ at: "record", field: view.record, message: `${view.record} has no list collection` }] }];
  const problems = viewProblems(view, type.result.schema);
  if (problems.length) return [422, { ok: false, error: `${viewRoute} does not fit ${view.record}`, problems }];
  const records = await read(list);
  if (!records.ok) return [status(records), records];
  const page = queryRows(asRecords(records), {
    ...query,
    filters: [...(view.filters ?? []).map((f) => ({ field: f.field, op: f.op, value: f.value ?? "" })), ...query.filters],
    sort: query.sort.length ? query.sort : (view.sort ?? []).map((s) => ({ field: s.field, desc: s.desc ?? false })),
  });
  const keep = rowFields(view);
  return [200, { ok: true, result: { ...page, rows: page.rows.map((row) => Object.fromEntries(keep.filter((k) => k in row).map((k) => [k, row[k]]))) } }];
}

/**
 * A saved view drafted from a person's words: the model gets the record type's columns, the saved-view schema and the
 * request, and its answer comes back checked, with its problems. It writes nothing; saving is a PUT to views/<id>.
 *
 * The plan is everything before the one call out: the body read, the record type found and the prompt built, or the
 * answer to send when the request cannot be served. `route` asks the harness through the process service, because
 * that is an Effect and this is where the edge runs one, and hands the answer back to `draftAnswer`.
 */
type DraftPlan = { prompt: string; cwd: string; ask: DraftRequest; schema: Parameters<typeof viewProblems>[1] };
function draftPlan(venture: string, body: unknown): [number, unknown] | DraftPlan {
  const b = (body && typeof body === "object" && !Array.isArray(body) ? body : {}) as { record?: unknown; request?: unknown; layout?: unknown };
  const layouts = ((readSchema("saved-view") as { properties: { layout: { enum: string[] } } }).properties.layout.enum);
  if (typeof b.record !== "string" || typeof b.request !== "string" || !b.request.trim()) return [422, { ok: false, error: "the body is { record, request, layout? }: a record type id and the person's words" }];
  if (b.layout !== undefined && !layouts.includes(b.layout as string)) return [422, { ok: false, error: `layout is one of ${layouts.join(", ")}` }];
  const ask: DraftRequest = { record: b.record, request: b.request.trim(), ...(b.layout ? { layout: b.layout as DraftRequest["layout"] } : {}) };
  const type = (readDataModel().records as { id: string; confidential?: boolean }[]).find((r) => r.id === ask.record);
  const [code, found] = typeSchema(ask.record) as [number, { result?: { schema: Parameters<typeof viewProblems>[1] & { properties?: { private?: { const?: unknown } } } } }];
  const schema = found.result?.schema;
  if (code !== 200 || !schema || !listRouteOf(ask.record, routes())) return [422, { ok: false, error: `${ask.record} is no record type whose records form a list collection` }];
  // A record type that is private as a whole stays off the model, its columns included.
  if (type?.confidential || schema.properties?.private?.const === true) return [422, { ok: false, error: `${ask.record} is private, so nothing of it goes to a model` }];
  const prompt = draftPrompt(ask, promptColumns(schema), readSchema("saved-view") as Parameters<typeof draftPrompt>[2]);
  return { prompt, cwd: ventureDir(venture) ?? process.cwd(), ask, schema };
}

/** The harness's answer to a plan, checked: no harness hands the prompt back, and a failure is a 502. */
function draftAnswer(plan: DraftPlan, answer: HarnessAnswer, actor: string | undefined): [number, unknown] {
  if ("error" in answer) return [502, { ok: false, error: answer.error }];
  if (answer.text === null) return [200, { ok: true, result: { view: null, prompt: plan.prompt } }];
  const parsed = parseDraft(answer.text);
  if ("error" in parsed) return [502, { ok: false, error: parsed.error }];
  return [200, { ok: true, result: checkDraft(parsed.value, plan.ask, plan.schema, actor) }];
}

export type ApiOptions = { requireToken?: boolean };
type Acting = { ok: true; actor?: string; token?: string } | { ok: false; error: string };

/** The MCP handler a harness registers. This file does not import the MCP server, so the type is structural. */
export type McpHttpHandler = (_input: {
  method: string | undefined;
  url: string | undefined;
  raw: string;
  headers: IncomingHttpHeaders;
  opts: ApiOptions;
}) => Promise<{ status: number; headers: Record<string, string>; body?: string }>;

let mcpHandler: McpHttpHandler | undefined;

/** Registers who answers `/mcp`. The CLI does this before `listen`. A process that never registers has no `/mcp`. */
export function registerMcp(handler: McpHttpHandler): void {
  mcpHandler = handler;
}

/**
 * A handler a harness registers for a path this API answers by writing to the response itself, which is how
 * Server-Sent Events are served: the frames go out as they are read, so there is no body to return. It answers true
 * when the path was its own and it has ended the response, and false when it was not, which leaves the request to
 * the JSON path below. This file does not import the handler's module, so the type is structural.
 */
export type StreamHandler = (_input: {
  method: string | undefined;
  url: string | undefined;
  path: string;
  headers: IncomingHttpHeaders;
  opts: ApiOptions;
  res: ServerResponse;
}) => Promise<boolean>;

const streamHandlers: StreamHandler[] = [];

/** Registers a handler that writes its own response. The CLI does this before `listen`, as it registers `/mcp`. */
export function registerStream(handler: StreamHandler): void {
  streamHandlers.push(handler);
}

/**
 * Who a request to a venture acts as. A bearer token names its worker, and the token's worker wins over any header;
 * a header that names someone else is refused rather than ignored, so a caller learns its claim was wrong. With no
 * token the header stands, unless tokens are required.
 */
export function acting(dir: string, headers: IncomingHttpHeaders, opts: ApiOptions = {}): Acting {
  const header = typeof headers["x-mentura-actor"] === "string" && headers["x-mentura-actor"] ? headers["x-mentura-actor"] : undefined;
  const auth = headers.authorization;
  if (auth === undefined) return opts.requireToken ? { ok: false, error: "this API requires a worker token: send Authorization: Bearer <token>" } : { ok: true, actor: header };
  const token = parseBearer(auth);
  if (!token) return { ok: false, error: "the Authorization header is not Bearer <token>" };
  const found = tokenWorker(dir, token);
  if ("error" in found) return { ok: false, error: found.error };
  if (header && header !== found.worker) return { ok: false, error: `the token acts as ${found.worker}, not ${header}` };
  return { ok: true, actor: found.worker, token: found.id };
}

/** The x-naive-signature header: base64 of a signed act's JSON. A header that does not decode stays a string. */
export function decodeSignature(header: string): unknown {
  try { return JSON.parse(Buffer.from(header, "base64").toString("utf8")) as unknown; } catch { return header; }
}

/**
 * Who a signed header acts as. The router still judges the signature. A header that does not parse stays an agent
 * act, so a bad header is never a person act. A worker token does not sign a person act.
 */
type SignatureChoice =
  | { readonly ok: true; readonly kind: "person"; readonly id: string; readonly signature: unknown }
  | { readonly ok: true; readonly kind: "agent"; readonly id: string | undefined; readonly signature: unknown }
  | { readonly ok: false; readonly error: string };

function actorFromSignature(decoded: unknown, actor: string | undefined, token: string | undefined, named: string | undefined): SignatureChoice {
  const parsed = parseSigned(decoded);
  if (!parsed.ok) return { ok: true, kind: "agent", id: actor, signature: decoded };
  const holder = parsed.signed.act.holder;
  if (holder.kind === "person") {
    if (token) return { ok: false, error: `the token acts as ${actor ?? "its worker"}, and a worker token does not sign a person act` };
    if (named !== undefined && named !== holder.id) return { ok: false, error: `x-mentura-actor names ${named} and the signed act names ${holder.id}` };
    return { ok: true, kind: "person", id: holder.id, signature: decoded };
  }
  if (actor === undefined || actor !== holder.id) return { ok: false, error: `the signed act names worker ${holder.id} and this request acts as ${actor ?? "nobody"}` };
  return { ok: true, kind: "agent", id: actor, signature: decoded };
}

/** Answers one request: [status code, JSON body]. */
export async function route(method: string | undefined, url: string | undefined, body?: unknown, headers: IncomingHttpHeaders = {}, opts: ApiOptions = {}): Promise<[number, unknown]> {
  const parsed = new URL(url ?? "", "http://x");
  const path = decodeURIComponent(parsed.pathname).replace(/\/+$/, "");
  if (method === "GET" && path === "/openapi.json") return [200, openapiDocument()];
  if (method === "GET" && path === "/routes") return [200, routes()];
  const library = method === "GET" ? await runPromise(libraryRoute(path, parsed.searchParams)) : null;
  if (library) return library;
  if (method === "GET" && path === "/ventures") return [200, ventures().map(({ id, name, phase }) => ({ id, name, phase }))];
  let m = path.match(/^\/templates\/(.+)$/);
  if (method === "GET" && m) { const r = await call({ route: m[1], action: "template" }); return [status(r), r]; }
  if (method === "GET" && path === "/groups") return [200, groups()];
  m = path.match(/^\/types\/([a-z0-9-]+)\/schema$/);
  if (method === "GET" && m) return typeSchema(m[1]);
  m = path.match(/^\/ventures\/(.+)$/);
  if (!m) return [404, { ok: false, error: `no endpoint ${method} ${path}` }];
  // [...venture]: the longest leading run of segments that names a venture; the rest is the route.
  const parts = m[1].split("/");
  let venture: string | undefined, rest: string[] = [];
  for (let i = parts.length; i >= 1; i--) if (ventureDir(parts.slice(0, i).join("/"))) { venture = parts.slice(0, i).join("/"); rest = parts.slice(i); break; }
  if (!venture) return [404, { ok: false, error: `no venture in ${path}` }];
  const who = acting(ventureDir(venture) as string, headers, opts);
  if (!who.ok) return [401, who];
  const actor = who.actor;
  if (method === "POST" && rest.join("/") === `${listRouteOf(SAVED_VIEW, routes())}/draft`) {
    const plan = draftPlan(venture, body);
    return Array.isArray(plan) ? plan : draftAnswer(plan, await runPromise(askHarness(plan.prompt, plan.cwd)), actor);
  }
  if (!rest.length) { if (method !== "GET") return [405, { ok: false, error: `${method} is not allowed on ${path}` }]; const r = await call({ venture, route: "system/overview", action: "run", via: "api" }); return [status(r), r]; }
  const verb = VERBS[rest.at(-1) ?? ""] && resolve(rest.slice(0, -1).join("/")).r ? rest.pop() : null;
  const rt = rest.join("/");
  const action = verb ?? (method === "GET" ? "read" : method === "PUT" ? "write" : null);
  if (!action || (verb && VERBS[verb] !== method)) return [405, { ok: false, error: `${method} is not allowed on ${path}` }];
  if (verb === "rows") {
    // A collection as rows for a table: the read, then filtered, searched, sorted and paged in packages/naive/src/records/tables.ts.
    // A saved view's item route serves the rows of the collection it views.
    const target = resolve(rt).r as { collection?: string; record?: string } | null;
    const query = parseRowQuery(parsed.searchParams);
    if (target?.record === SAVED_VIEW && target.collection === "item") return "error" in query ? [422, { ok: false, error: query.error }] : viewRows(venture, rt, query, actor);
    if (target?.collection !== "list") return [405, { ok: false, error: `${rt} is not a collection` }];
    if ("error" in query) return [422, { ok: false, error: query.error }];
    const r = await call({ venture, route: rt, action: "read", actor: "agent", actor_id: actor, via: "api" }) as { ok: boolean; result?: unknown; error?: string };
    if (!r.ok) return [status(r), r];
    const records = r.result && typeof r.result === "object" && !Array.isArray(r.result) ? (r.result as Record<string, never>) : {};
    return [200, { ok: true, result: queryRows(records, query) }];
  }
  const h = (k: string): string | undefined => { const v = headers[k]; return typeof v === "string" && v ? v : undefined; };
  // Compare on write: If-Match names the version of the record the caller read (a read's source.version, quoted or
  // not); a PUT of a decision record that moved since is refused and writes nothing.
  const ifMatch = h("if-match")?.replace(/^W\//, "").replace(/^"(.*)"$/, "$1");
  // Identity hook (packages/naive/src/router/identity.ts): x-naive-signature is a signed act as base64 JSON. A person
  // holder is a person act. A header that does not parse is passed on as it is, and the router refuses it.
  const sigHeader = h("x-naive-signature");
  const choice = sigHeader === undefined ? undefined : actorFromSignature(decodeSignature(sigHeader), actor, who.token, h("x-mentura-actor"));
  if (choice?.ok === false) return [401, { ok: false, error: choice.error }];
  const callActor = choice?.ok === true && choice.kind === "person" ? "person" : "agent";
  const callId = choice?.ok === true ? choice.id : actor;
  const r = await call({ venture, route: rt, action, input: body, actor: callActor, actor_id: callId, via: "api", ...(ifMatch ? { base: ifMatch } : {}), ...(choice?.ok === true ? { signature: choice.signature } : {}),
    // Gate group hook (X-4): x-mentura-confidence carries a score computed before the write, for the gate's confidence rules.
    provenance: { derived_from: h("x-mentura-derived-from")?.split(",").map((x) => x.trim()).filter(Boolean), decision: h("x-mentura-decision"), confidence: h("x-mentura-confidence"),
      agent: Object.fromEntries(Object.entries({ ...(callActor === "person" ? { id: callId } : {}), model: h("x-mentura-model"), harness: h("user-agent"), token: who.token }).filter(([, v]) => v)) } });
  return [status(r), r];
}

/** Serves route() over HTTP on 127.0.0.1. A harness that wants route locks (the beta gate) registers them before calling this. */
export function listen(port = 4330, opts: ApiOptions = {}) {
  return createServer((req, res) => {
    let raw = "";
    req.on("data", (c: Buffer) => { raw += c; if (raw.length > 1e6) req.destroy(); });
    req.on("end", async () => {
      const path = decodeURIComponent(new URL(req.url ?? "", "http://x").pathname).replace(/\/+$/, "");
      // Before JSON.parse, so a bad MCP body is the handler's 400 and not the REST answer "body is not JSON".
      if (mcpHandler && path === "/mcp") {
        const out = await mcpHandler({ method: req.method, url: req.url, raw, headers: req.headers, opts });
        res.writeHead(out.status, out.headers);
        res.end(out.body ?? "");
        return;
      }
      // Before JSON.parse too: a stream handler writes its own frames, so there is no body to read or to return.
      for (const handler of streamHandlers) {
        if (await handler({ method: req.method, url: req.url, path, headers: req.headers, opts, res })) return;
      }
      let body: unknown;
      try { body = raw ? JSON.parse(raw) : undefined; } catch { res.writeHead(400, { "content-type": "application/json" }); res.end(JSON.stringify({ ok: false, error: "body is not JSON" })); return; }
      const [code, out] = await route(req.method, req.url, body, req.headers, opts);
      res.writeHead(code, { "content-type": "application/json" });
      res.end(JSON.stringify(out, null, 2));
    });
  }).listen(port, "127.0.0.1", () => console.log(`mentura API on http://127.0.0.1:${port}`));
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const i = process.argv.indexOf("--port");
  listen(i >= 0 ? Number(process.argv[i + 1]) : 4330, { requireToken: process.argv.includes("--require-token") });
}
