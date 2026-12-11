#!/usr/bin/env node
// The HTTP API's contract as an OpenAPI 3.1 document, generated from the route table and the record
// schemas so it cannot drift from what the server answers (docs/design/WORKSPACE_KNOWLEDGE_REPOSITORIES_2026-11-30.md, step 1).
// OpenAPI 3.1 uses JSON Schema 2020-12, the dialect every record schema is written in, so each record
// schema becomes a component as it is, with its references rewritten to point inside the document.
//
//   node packages/naive/src/interfaces/api/openapi.ts > openapi.json
//   naive openapi > openapi.json
//
// It covers what `server.ts` serves and nothing more: the fixed endpoints, and per route the verbs its
// actions allow (read GET, write PUT, view and layout GET, check and run POST), a list collection's rows, a saved
// view's rows, and drafting a saved view.

import { readFileSync } from "node:fs";
import { join } from "node:path";
import { listSchemas, readSchema, ROOT } from "../../records/index.ts";
import { routes } from "../../router/router.ts";
import { SAVED_VIEW } from "../../records/views.ts";

type Json = null | boolean | number | string | Json[] | { [k: string]: Json };
type Obj = { [k: string]: Json };

interface RouteEntry {
  kind: string;
  route: string;
  record?: string;
  schema?: string | null;
  note?: string;
  actions?: string[];
  collection?: string;
  decision_class?: string | null;
}

export const DIALECT = "https://json-schema.org/draft/2020-12/schema";
const COMPONENT = "#/components/schemas/";

/** The component name for a schema file: `lease.schema.json` is `lease`. */
export function componentName(file: string): string {
  return file.replace(/^.*\//, "").replace(/\.schema\.json$/, "");
}

/** Rewrites every `$ref` in one schema so it resolves inside the OpenAPI document. */
export function rewriteRefs(node: Json, self: string): Json {
  if (Array.isArray(node)) return node.map((x) => rewriteRefs(x, self));
  if (!node || typeof node !== "object") return node;
  const out: Obj = {};
  for (const [k, v] of Object.entries(node)) {
    if (k === "$ref" && typeof v === "string") out[k] = refTarget(v, self);
    else out[k] = rewriteRefs(v, self);
  }
  return out;
}

function refTarget(ref: string, self: string): string {
  if (ref.startsWith("#")) return `${COMPONENT}${self}${ref.slice(1)}`;
  const [file, pointer = ""] = ref.split("#");
  return `${COMPONENT}${componentName(file)}${pointer}`;
}

/** Every record schema as a component, without `$id` and `$schema`, which the document's dialect replaces. */
export function schemaComponents(): Obj {
  const out: Obj = {};
  for (const file of listSchemas() as string[]) {
    const name = componentName(file);
    const rest = { ...(readSchema(name) as Obj) };
    delete rest.$id;
    delete rest.$schema;
    out[name] = rewriteRefs(rest, name);
  }
  return out;
}

/** `assets/leases/[id]` becomes `assets/leases/{id}`; a catch-all `[...pattern]` becomes `{pattern}`. */
export function openapiPath(route: string): { path: string; params: string[] } {
  const params: string[] = [];
  const path = route
    .split("/")
    .map((seg) => {
      const m = /^\[(?:\.\.\.)?([^\]]+)\]$/.exec(seg);
      if (!m) return seg;
      let name = m[1];
      while (params.includes(name)) name = `${name}_${params.length}`;
      params.push(name);
      return `{${name}}`;
    })
    .join("/");
  return { path, params };
}

const ventureParam: Obj = {
  name: "venture",
  in: "path",
  required: true,
  description: "A venture id. A nested venture is named by its folder path, so the server also accepts slashes here (studio/print).",
  schema: { type: "string" },
};

const answer = (result: Json = {}): Obj => ({
  description: "The router's answer: ok, and the result or the reason it failed.",
  content: { "application/json": { schema: { allOf: [{ $ref: `${COMPONENT}Answer` }, { type: "object", properties: { result } }] } } },
});

const failures: Obj = {
  "401": { description: "The worker token is missing where required, malformed, revoked, expired or for a worker no longer active, or x-mentura-actor names someone other than its worker.", content: { "application/json": { schema: { $ref: `${COMPONENT}Answer` } } } },
  "403": { description: "The actor may not do this.", content: { "application/json": { schema: { $ref: `${COMPONENT}Answer` } } } },
  "404": { description: "No such route or venture.", content: { "application/json": { schema: { $ref: `${COMPONENT}Answer` } } } },
  "405": { description: "The route has no such action.", content: { "application/json": { schema: { $ref: `${COMPONENT}Answer` } } } },
  "422": { description: "Refused: the schema, the gate or a check said no, with the reason in error.", content: { "application/json": { schema: { $ref: `${COMPONENT}Answer` } } } },
};

const provenanceHeaders: Json[] = [
  ["x-mentura-actor", "The role acting, checked against the team plan's routes. With a worker token it may only name the token's worker."],
  ["x-mentura-derived-from", "Comma-separated records this write was derived from."],
  ["x-mentura-decision", "The decision this write carries out."],
  ["x-mentura-model", "The model that produced the write."],
  ["x-mentura-confidence", "A confidence score computed before the write, for the gate's confidence rules."],
  ["x-naive-signature", "base64 of the canonical JSON of a signed act (`signApiCall`). A person act is the holder named in that act."],
].map(([name, description]) => ({ name, in: "header", required: false, description, schema: { type: "string" } }));

const rowParams: Json[] = [
  { name: "filter", in: "query", required: false, description: "field:op:value, repeatable. op is eq, ne, contains, in (values split by |), gt, gte, lt, lte, empty or present.", schema: { type: "array", items: { type: "string" } }, style: "form", explode: true },
  { name: "sort", in: "query", required: false, description: "Comma-separated fields, a leading - for descending.", schema: { type: "string" } },
  { name: "q", in: "query", required: false, description: "Text that any field contains.", schema: { type: "string" } },
  { name: "page", in: "query", required: false, schema: { type: "integer", minimum: 1, default: 1 } },
  { name: "per_page", in: "query", required: false, schema: { type: "integer", minimum: 1, maximum: 500, default: 50 } },
];

/** The OpenAPI 3.1 document for the HTTP API. Pure apart from reading the route table and schemas. */
export function openapiDocument(): Obj {
  const pkg = JSON.parse(readFileSync(join(ROOT, "package.json"), "utf8")) as { version?: string };
  const schemas = schemaComponents();
  schemas.Column = {
    type: "object",
    required: ["key", "title", "type", "required", "nullable"],
    properties: {
      key: { type: "string" },
      title: { type: "string" },
      type: { enum: ["text", "number", "boolean", "date", "datetime", "select", "tags", "object", "list"] },
      required: { type: "boolean" },
      nullable: { type: "boolean" },
      options: { type: "array" },
      description: { type: "string" },
    },
  };
  schemas.RowPage = {
    type: "object",
    required: ["rows", "total", "page", "per_page"],
    properties: { rows: { type: "array", items: { type: "object" } }, total: { type: "integer" }, page: { type: "integer" }, per_page: { type: "integer" } },
  };
  schemas.ViewProblem = {
    type: "object",
    required: ["at", "field", "message"],
    properties: { at: { type: "string", description: "Where in the view, such as fields[2] or group_by" }, field: { type: "string" }, message: { type: "string" } },
    description: "One way a saved view does not fit its record type (viewProblems in packages/naive/src/records/views.ts). A view that fails its schema gives each problem as a line instead.",
  };
  schemas.RunEvent = {
    type: "object",
    required: ["cursor", "at", "journal", "event"],
    properties: {
      cursor: { type: "integer", minimum: 1, description: "Its 1-based place in this run's own list. Resume with it as after or Last-Event-ID." },
      seq: { type: ["integer", "null"], description: "Its place on the venture's one timeline, or null on a line written before the counter." },
      at: { type: "string" },
      journal: { enum: ["provenance", "runs"] },
      event: { enum: ["wrote", "start", "step-done", "await-person", "step-fail", "finish", "abandon"] },
      step: { type: ["string", "null"] },
      state: { type: ["string", "null"], description: "The run's state on the machine after this event, or null for a wrote, which moves nothing." },
      by: { type: ["string", "null"] },
      route: { type: ["string", "null"] },
      activity: { type: ["string", "null"] },
      line: { type: ["string", "null"], description: "The hash of the journal line this event was read from." },
      why: { type: ["string", "null"] },
    },
    description: "One event of one workflow run (packages/naive/src/engine/run-events.ts): a line a step wrote, or one of the workflow-run kind's own events.",
  };
  schemas.Answer = {
    type: "object",
    required: ["ok"],
    properties: { ok: { type: "boolean" }, error: { type: "string" }, result: {} },
    additionalProperties: true,
    description: "Every endpoint answers with this envelope. Extra fields carry provenance, freshness and drafts.",
  };

  const companyParam: Json = { name: "company", in: "path", required: true, schema: { type: "string", pattern: "^[a-z0-9-]+$" } };
  const paths: Obj = {
    "/openapi.json": { get: { operationId: "openapi", summary: "This document.", responses: { "200": { description: "The OpenAPI document.", content: { "application/json": { schema: { type: "object" } } } } } } },
    "/routes": { get: { operationId: "listRoutes", summary: "The route table.", responses: { "200": { description: "Every route.", content: { "application/json": { schema: { type: "array", items: { type: "object" } } } } } } } },
    "/groups": { get: { operationId: "listGroups", summary: "Route groups by phase.", responses: { "200": { description: "The groups.", content: { "application/json": { schema: { type: "object" } } } } } } },
    "/ventures": {
      get: {
        operationId: "listVentures",
        summary: "Ventures in the workspace.",
        responses: { "200": { description: "Each venture's id, name and phase.", content: { "application/json": { schema: { type: "array", items: { type: "object", properties: { id: { type: "string" }, name: { type: "string" }, phase: { type: "string" } } } } } } } },
      },
    },
    "/templates/{route}": {
      parameters: [{ name: "route", in: "path", required: true, description: "A route, slashes included.", schema: { type: "string" } }],
      get: { operationId: "readTemplate", summary: "A record's template.", responses: { "200": answer({ type: "string" }), ...failures } },
    },
    "/types/{recordType}/schema": {
      parameters: [{ name: "recordType", in: "path", required: true, schema: { type: "string", pattern: "^[a-z0-9-]+$" } }],
      get: {
        operationId: "readTypeSchema",
        summary: "A record type's JSON Schema and the table columns it gives.",
        responses: { "200": answer({ type: "object", properties: { record: { type: "string" }, schema: { type: "object" }, columns: { type: "array", items: { $ref: `${COMPONENT}Column` } } } }), ...failures },
      },
    },
    // The reference library (library.ts): read-only, served only when NAIVE_LIBRARY_DIR names an index.
    "/library/companies": { get: { operationId: "libraryCompanies", tags: ["library"], summary: "Every company in the reference library.", responses: { "200": answer({ type: "array", items: { type: "object" } }), ...failures } } },
    "/library/companies/{company}": { parameters: [companyParam], get: { operationId: "libraryDataRoom", tags: ["library"], summary: "A company's data room: overview, the 13 functions with their documents, and gaps.", responses: { "200": answer({ type: "object" }), ...failures } } },
    "/library/companies/{company}/documents/{document}": { parameters: [companyParam, { name: "document", in: "path", required: true, schema: { type: "string" } }], get: { operationId: "libraryDocument", tags: ["library"], summary: "One document of a data room, its blocks with citations.", responses: { "200": answer({ type: "object" }), ...failures } } },
    "/library/companies/{company}/texts/{document}": { parameters: [companyParam, { name: "document", in: "path", required: true, schema: { type: "string" } }], get: { operationId: "libraryText", tags: ["library"], summary: "A stored filing's text, for a citation to open at its quote.", responses: { "200": answer({ type: "object", properties: { document: { type: "object" }, text: { type: "string" } } }), ...failures } } },
    "/library/companies/{company}/measures": { parameters: [companyParam, { name: "concept", in: "query", required: true, schema: { type: "string" } }], get: { operationId: "libraryMeasures", tags: ["library"], summary: "Every reported value of one XBRL concept.", responses: { "200": answer({ type: "array", items: { type: "object" } }), ...failures } } },
    "/library/search": { parameters: ["q", "kind", "company", "limit"].map((name): Json => ({ name, in: "query", required: name === "q", schema: name === "kind" ? { enum: ["company", "person", "fact", "measure", "document"] } : name === "limit" ? { type: "integer", maximum: 200 } : { type: "string" } })), get: { operationId: "librarySearch", tags: ["library"], summary: "Full-text search over companies, people, statements, measure names and filing texts.", responses: { "200": answer({ type: "array", items: { type: "object" } }), ...failures } } },
    "/library/people": { get: { operationId: "libraryPeople", tags: ["library"], summary: "People in public roles, across companies.", responses: { "200": answer({ type: "array", items: { type: "object" } }), ...failures } } },
    "/library/people/{person}": { parameters: [{ name: "person", in: "path", required: true, schema: { type: "string", pattern: "^[a-z0-9-]+$" } }], get: { operationId: "libraryPerson", tags: ["library"], summary: "One person and every public role they hold.", responses: { "200": answer({ type: "object" }), ...failures } } },
    "/ventures/{venture}": { parameters: [ventureParam], get: { operationId: "ventureOverview", summary: "The venture overview (system/overview).", responses: { "200": answer(), ...failures } } },
    // The run event stream (interfaces/run-events-sse.ts), served only in a process where a harness registered it:
    // `naive api` does. It is not a route of the route table, so it is written here.
    "/ventures/{venture}/runs/{run}/events": {
      parameters: [
        ventureParam,
        { name: "run", in: "path", required: true, description: "A run id, as the run log holds it.", schema: { type: "string" } },
        { name: "after", in: "query", required: false, description: "Send only the events past this cursor. Last-Event-ID does the same, and after wins.", schema: { type: "integer", minimum: 0 } },
        { name: "follow", in: "query", required: false, description: "Keep reading until the run ends. Off by default, which reads the journals once.", schema: { type: "boolean" } },
        { name: "for", in: "query", required: false, description: "Milliseconds to follow at most, after which the stream ends with the run still open.", schema: { type: "integer", minimum: 0 } },
      ],
      get: {
        operationId: "runEvents",
        tags: ["system"],
        summary: "A workflow run's events as Server-Sent Events",
        description: "Every event of one run in the order the venture's one timeline holds them: each line a step wrote under its session as a wrote event, then, once the run line lands, the workflow-run kind's own events with the state each left. Each frame's id is the event's cursor, so a client that drops the connection resumes with Last-Event-ID or after, and the frame's event is the event's own name. A final naive frame carries the run's state, whether it ended and the last cursor. It writes nothing.",
        responses: {
          "200": { description: "The event stream. One frame per event, and a naive frame at the end.", content: { "text/event-stream": { schema: { $ref: `${COMPONENT}RunEvent` } } } },
          "404": { description: "No such venture.", content: { "application/json": { schema: { $ref: `${COMPONENT}Answer` } } } },
          "405": { description: "This endpoint takes GET.", content: { "application/json": { schema: { $ref: `${COMPONENT}Answer` } } } },
          "422": { description: "The venture's journals could not be read.", content: { "application/json": { schema: { $ref: `${COMPONENT}Answer` } } } },
        },
      },
    },
  };

  const seen = new Set<string>();
  for (const r of routes() as RouteEntry[]) {
    const { path, params } = openapiPath(r.route);
    const base = `/ventures/{venture}/${path}`;
    const parameters: Json[] = [ventureParam, ...params.map((name) => ({ name, in: "path", required: true, schema: { type: "string" } }))];
    const schemaRef: Json = r.schema ? { $ref: `${COMPONENT}${componentName(r.schema)}` } : {};
    const result: Json = r.collection === "list" ? { type: "object", additionalProperties: schemaRef } : schemaRef;
    const actions = new Set(r.actions ?? []);
    const tag = r.route.split("/")[0];
    const opId = (verb: string) => `${verb}_${r.route.replace(/\[\.{0,3}([^\]]+)\]/g, "$1").replace(/[^a-zA-Z0-9]+/g, "_")}`;
    const summary = r.note ?? r.record ?? r.route;

    if (!seen.has(base)) {
      const item: Obj = { parameters };
      if (actions.has("read")) item.get = { operationId: opId("read"), tags: [tag], summary: `Read ${r.record ?? r.route}`, description: summary, responses: { "200": answer(result), ...failures } };
      if (actions.has("write"))
        item.put = {
          operationId: opId("write"),
          tags: [tag],
          summary: `Write ${r.record ?? r.route}`,
          description: `${summary}${r.decision_class ? ` Gated as ${r.decision_class}: an agent's write may be held as a draft for a person.` : ""}`,
          parameters: provenanceHeaders,
          requestBody: { required: true, content: { "application/json": { schema: schemaRef } } },
          responses: { "200": answer({ type: "object", properties: { written: { type: "string" }, draft: { type: "boolean" }, provenance: { type: "string" } } }), ...failures },
        };
      if (item.get || item.put) paths[base] = item;
      if (r.collection === "list" && actions.has("read"))
        paths[`${base}/rows`] = {
          parameters,
          get: {
            operationId: opId("rows"),
            tags: [tag],
            summary: `${r.record ?? r.route} as table rows`,
            description: "The collection as rows, each with its id: filtered, searched, sorted and paged.",
            parameters: rowParams,
            responses: { "200": answer({ $ref: `${COMPONENT}RowPage` }), ...failures },
          },
        };
      if (r.record === SAVED_VIEW && r.collection === "list")
        paths[`${base}/draft`] = {
          parameters,
          post: {
            operationId: opId("draft"),
            tags: [tag],
            summary: "Draft a saved view from a person's words",
            description: "The record type's columns (key, title, type, options, description), the saved-view schema and the request go to the person's harness (NAIVE_AGENT_CMD), never a record. The answer comes back stamped drafted_by an agent with the request as its prompt and checked against the saved-view schema and viewProblems; problems is empty when it passes. With no harness, view is null and prompt holds the prompt to run elsewhere. It writes nothing: saving is a PUT to the view's route.",
            requestBody: {
              required: true,
              content: { "application/json": { schema: { type: "object", required: ["record", "request"], properties: { record: { type: "string" }, request: { type: "string", minLength: 1 }, layout: { $ref: `${COMPONENT}saved-view/properties/layout` } } } } },
            },
            responses: {
              "200": answer({ type: "object", properties: { view: { anyOf: [{ $ref: `${COMPONENT}saved-view` }, { type: "null" }] }, prompt: { type: "string" }, problems: { type: "array", items: { anyOf: [{ $ref: `${COMPONENT}ViewProblem` }, { type: "string" }] } } } }),
              ...failures,
              "502": { description: "The harness did not start, failed, or answered no JSON object.", content: { "application/json": { schema: { $ref: `${COMPONENT}Answer` } } } },
            },
          },
        };
      if (r.record === SAVED_VIEW && r.collection === "item" && actions.has("read"))
        paths[`${base}/rows`] = {
          parameters,
          get: {
            operationId: opId("rows"),
            tags: [tag],
            summary: "A saved view's rows",
            description: "The rows of the collection the saved view views: the view is checked against its record type's columns first and refused with 422 and its problems when it does not fit, then the collection is filtered by the view's filters and any filter the query adds, sorted by the view's sort unless the query gives one, searched and paged. Each row keeps its id, the view's fields and the field its layout reads.",
            parameters: rowParams,
            responses: {
              "200": answer({ $ref: `${COMPONENT}RowPage` }),
              ...failures,
              "422": {
                description: "The saved view does not pass its schema or does not fit its record type, with each problem.",
                content: { "application/json": { schema: { allOf: [{ $ref: `${COMPONENT}Answer` }, { type: "object", properties: { problems: { type: "array", items: { anyOf: [{ $ref: `${COMPONENT}ViewProblem` }, { type: "string" }] } } } }] } } },
              },
            },
          },
        };
      for (const [action, verb] of [["view", "get"], ["layout", "get"], ["check", "post"], ["run", "post"]] as const) {
        if (!actions.has(action)) continue;
        const op: Obj = { operationId: opId(action), tags: [tag], summary: `${action[0].toUpperCase()}${action.slice(1)} ${r.record ?? r.route}`, description: summary, responses: { "200": answer(), ...failures } };
        if (action === "run") op.requestBody = { required: false, content: { "application/json": { schema: { type: "object", properties: { value: {} } } } } };
        paths[`${base}/${action}`] = { parameters, [verb]: op };
      }
      seen.add(base);
    }
  }

  return {
    openapi: "3.1.0",
    jsonSchemaDialect: DIALECT,
    info: {
      title: "Naive HTTP API",
      version: pkg.version ?? "0.0.0",
      description: "The router over HTTP. Local only: it binds to 127.0.0.1, and a request with no signature is an agent, so gated records are written as drafts for a person to accept. A signature for a person is a person act. A digital worker sends its worker token as a bearer token and the API acts as that worker; without one, x-mentura-actor is taken as it stands unless the API was started with --require-token. Generated from the route table and record schemas by `naive openapi`.",
    },
    servers: [{ url: "http://127.0.0.1:4330" }],
    paths,
    // A worker token is optional unless the API was started with --require-token, so the empty requirement stays.
    security: [{}, { workerToken: [] }],
    components: { schemas, securitySchemes: { workerToken: { type: "http", scheme: "bearer", description: "A worker token (nwt_...) a person issued to one active digital worker with `naive workers token`." } } },
  };
}

// It prints the document and writes no file, so the caller chooses where it goes.
if (import.meta.url === `file://${process.argv[1]}`) process.stdout.write(`${JSON.stringify(openapiDocument(), null, 2)}\n`);
