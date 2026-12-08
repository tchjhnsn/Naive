#!/usr/bin/env node
// `naive api`: the HTTP API as a harness starts it. The API itself is part of the record store and imports no
// harness, so it locks no route on its own; this command registers the route locks first, as the CLI and the MCP
// server do, so a beta tester and a venture standing before a checkpoint get the same refusals over HTTP.
// The command also serves MCP Streamable HTTP at /mcp, and a workflow run's events as Server-Sent Events at
// /ventures/<venture>/runs/<run>/events. Both handlers are registered here because the API must not import the MCP
// server or the engine. Loading that server registers the same two route locks again, and the first refusal wins.
//
//   naive api [--port 4330] [--require-token]

import { lockRoutes } from "../../router/router.ts";
import { listen, registerMcp, registerStream } from "../api/server.ts";
import { mcpHttp } from "../mcp/http.ts";
import { runEventsSse } from "../run-events-sse.ts";
import { runPromise } from "../../core/effect/run.ts";
import { refusal as betaRefusal } from "../beta-gate.ts";
import { refusal as capabilityRefusal } from "../../engine/capabilities.ts";

lockRoutes(betaRefusal, capabilityRefusal);
registerMcp(mcpHttp);
registerStream((input) => runPromise(runEventsSse(input)));
const i = process.argv.indexOf("--port");
listen(i >= 0 ? Number(process.argv[i + 1]) : 4330, { requireToken: process.argv.includes("--require-token") });
