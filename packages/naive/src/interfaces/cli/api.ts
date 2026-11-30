#!/usr/bin/env node
// `naive api`: the HTTP API as a harness starts it. The API itself is part of the record store and imports no
// harness, so it locks no route on its own; this command registers the beta gate's lock first, as the CLI and the
// MCP server do, so a beta tester gets the same refusals over HTTP.
//
//   naive api [--port 4330]

import { lockRoutes } from "../../router/router.ts";
import { listen } from "../api/server.ts";
import { refusal as betaRefusal } from "../beta-gate.ts";

lockRoutes(betaRefusal);
const i = process.argv.indexOf("--port");
listen(i >= 0 ? Number(process.argv[i + 1]) : 4330);
