#!/usr/bin/env node
// Harness sandbox settings (docs/design/AGENT_STACK_2026-12-01.md section 12, tier 1). On a laptop an agent harness can
// write the business folder directly, past the router. This writes nothing: it prints the settings a person installs so
// the harness itself refuses those writes and the agent reaches records only through Naive's MCP server, where the gate,
// reach and provenance hold. Naive ships an interface to the harness's own sandbox and never a sandbox of its own.
//
//   naive sandbox <claude-code|codex> [--worker <id>] [--element <id>] [--json]
//   naive sandbox openshell --worker <id> --api <host:port> [--mcp <host:port>] [--boundary] [--json]
//   node packages/naive/src/engine/harness-sandbox.ts <venture dir> <claude-code|codex> [--worker <id>] [--element <id>] [--json]
//   node packages/naive/src/engine/harness-sandbox.ts <venture dir> openshell --worker <id> --api <host:port> [--mcp <host:port>] [--boundary] [--json]
//
// The protected places are the business folder's top-level folders and files that hold a record or a log the data
// model names (two levels down under src/ and k-base/, whose first level holds functions), with code folders (repo/,
// codebase/) left writable. The sandbox wraps Bash, so the naive CLI run from it cannot write records either: the agent
// writes through the MCP server, which the harness runs outside its sandbox.
//   claude-code: .claude/settings.json with an Edit deny rule per place (deny beats allow), the sandbox on for Bash with
//     denyWrite on the same places as absolute paths and no unsandboxed retry, and mcp__naive__* allowed; and .mcp.json
//     naming the naive server, `npx naive mcp`.
//   codex: config.toml with sandbox_mode read-only, because Codex documents no rule that denies a folder inside a
//     writable workspace, approval on request, and [mcp_servers.naive].
// With --worker the MCP server runs as that digital worker (MENTURA_ACTOR_ID, EE-235), so the router narrows each write
// to the worker's record; a worker that is not active is refused. Without it the server runs as whoever starts it.
// With --element (EE-302) every record place stays denied, as for the whole business, because an element's agent
// writes records only through the MCP server too; denying fewer places would let it write the others directly.
// The element's routes, and the places they cover, are printed beside the settings as the places its writes reach,
// and a place no existing folder covers yet is denied too, so the element's own routes are denied before they exist.
// Those routes come from the element graph (elementWork), and each route's files come from the route table, so this
// does not read the workflows again. The printed settings are a plain function of those places. A missing element is an error that names the id.
// --element and --worker together is refused: the worker path sets the actor and still protects every record place,
// so it does not compose with a route limit. openshell is the tier 2 policy (runtime-policy.ts): it prints the
// OpenShell sandbox policy for an active worker and writes nothing. `naive sandbox claude-code --install` writes the
// Claude Code files through installSandbox in packages/naive/src/interfaces/rules.ts, by the rules installer's marker.
// The policy names the business's connected connections this worker's functions own as its tools (EE-310), and with
// --mcp Naive's own MCP server as the naive-mcp rule. The bridge that creates a sandbox, and files proposals, is
// agents/openshell-bridge.ts.

import { Effect } from "effect";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { runSync } from "../core/effect/run.ts";
import { isVentureDir, logicalFiles, physical, ventureFile } from "../core/venture-paths.ts";
import { pathKind } from "../records/index.ts";
import { routes } from "../records/routes/routes.ts";
import { readWorker, roleReach, toolFunctionsOf, WORKERS } from "./agents/reach.ts";
import { toolingOf } from "./permissions.ts";
import { policyFor, policyYaml } from "./runtime-policy.ts";
import type { Policy, Provider } from "./runtime-policy.ts";
import type { ProfileConnection, ProviderProfile } from "./runtime-providers.ts";
import { elementWork, shippedGraph } from "./element-graph.ts";
import { profileConnections } from "./agents/openshell-bridge.ts";

export const HARNESSES = ["claude-code", "codex"] as const;
export type Harness = (typeof HARNESSES)[number];
const CODE = new Set(["repo", "codebase", "node_modules", ".git"]);
const NESTED = new Set(["src", "k-base"]);

/** The places to protect, from the physical paths of a business's record and log files. Pure. */
export function protectedPlaces(paths: readonly string[]): string[] {
  const out = new Set<string>();
  for (const p of paths) {
    const parts = p.split("/");
    if (CODE.has(parts[0] ?? "")) continue;
    const depth = NESTED.has(parts[0] ?? "") && parts.length > 2 ? 2 : 1;
    out.add(parts.length > depth ? `${parts.slice(0, depth).join("/")}/` : p);
  }
  return [...out].sort();
}

/** The folder or file one route pattern protects when the route table has no files for it. A wildcard or `[id]`
 *  denies the folder that holds it. A concrete route denies that path with `.json`, the extension a record file
 *  carries and the route leaves off. Pure. */
export function placeOfRoute(route: string): string {
  const mark = route.search(/\[|\*/);
  if (mark < 0) return route.endsWith(".json") || route.endsWith(".md") ? route : `${route}.json`;
  const slash = route.lastIndexOf("/", mark);
  return slash < 0 ? route.slice(0, mark) : route.slice(0, slash + 1);
}

/** The folder or file one route-table file pattern covers. A wildcard denies its folder. Pure. */
export function placeOfPattern(pattern: string): string {
  const star = pattern.indexOf("*");
  if (star < 0) return pattern;
  const slash = pattern.lastIndexOf("/", star);
  return slash < 0 ? pattern : pattern.slice(0, slash + 1);
}

/**
 * The places to deny for the routes an element's steps write (EE-302). The routes come from the element graph.
 * `filesOf` is the route table's files for one route, not a second reading of the workflows. A route the table
 * does not name falls back to the route itself. The places stay on the route: they are not folded up to the
 * top-level folder the way a whole business is, because that would protect every other record in the folder. Pure.
 */
export function placesOfRoutes(routeList: readonly string[], filesOf: (_route: string) => readonly string[]): string[] {
  const out = new Set<string>();
  for (const route of routeList) {
    const files = filesOf(route);
    if (files.length) for (const f of files) out.add(placeOfPattern(f));
    else out.add(placeOfRoute(route));
  }
  return [...out].filter((p) => !CODE.has(p.split("/")[0] ?? "")).sort();
}

const kindOf = (f: string): string | null => { try { return pathKind(f); } catch { return null; } };

/** The places to protect in a business folder. */
export function placesOf(dir: string): string[] {
  return protectedPlaces(logicalFiles(dir).filter((f) => { const k = kindOf(f); return k === "record" || k === "log"; }).map((f) => physical(dir, f)));
}

const mcpServer = (actor: string | null) => ({ command: "npx", args: ["naive", "mcp"], ...(actor ? { env: { MENTURA_ACTOR_ID: actor } } : {}) });

/** Claude Code's project settings and MCP file for a business folder at `abs`. Pure. */
export function claudeCode(abs: string, places: readonly string[], actor: string | null): { ".claude/settings.json": unknown; ".mcp.json": unknown } {
  return {
    ".claude/settings.json": {
      permissions: {
        allow: ["mcp__naive__*"],
        deny: places.map((p) => `Edit(/${p.endsWith("/") ? `${p}**` : p})`),
      },
      sandbox: {
        enabled: true,
        allowUnsandboxedCommands: false,
        filesystem: { denyWrite: places.map((p) => join(abs, p)) },
      },
    },
    ".mcp.json": { mcpServers: { naive: mcpServer(actor) } },
  };
}

const toml = (s: string): string => JSON.stringify(s);

/** Codex's config.toml for a business folder. Pure over the actor, and over `places` when an element named them:
 *  null keeps the whole-business file, and a list names the places that element's writes reach. Codex still cannot
 *  deny one folder, so the business folder stays read-only either way. */
export function codex(actor: string | null, places: readonly string[] | null = null): { "config.toml": string } {
  const s = mcpServer(actor);
  const limited = places === null ? [] : [
    "# The places below are the routes one element writes through the naive MCP server (EE-302).",
    "# Codex documents no rule that denies one folder inside a writable workspace, so the business folder stays read-only.",
    ...places.map((p) => `# place ${p}`),
    "",
  ];
  return {
    "config.toml": [
      ...limited,
      "# The business folder is read-only to the agent: Codex documents no rule that denies one folder inside a",
      "# writable workspace, so records are written only through the naive MCP server. Work on code in its own checkout.",
      `sandbox_mode = "read-only"`,
      `approval_policy = "on-request"`,
      "",
      "[mcp_servers.naive]",
      `command = ${toml(s.command)}`,
      `args = [${s.args.map(toml).join(", ")}]`,
      ...(actor ? [`env = { MENTURA_ACTOR_ID = ${toml(actor)} }`] : []),
      "",
    ].join("\n"),
  };
}

/** The settings for one harness over a business folder, as files by name. With `element`, the places are that
 *  element's routes (EE-302) and the graph is read through VentureFs. */
export function sandboxFor(dir: string, harness: string, { worker, element }: { worker?: string; element?: string } = {}): { ok: true; error?: undefined; harness: Harness; actor: string | null; element: string | null; routes: string[] | null; element_places: string[] | null; places: string[]; files: Record<string, unknown> } | { ok: false; error: string } {
  if (!(HARNESSES as readonly string[]).includes(harness)) return { ok: false, error: `no harness ${harness}: ${HARNESSES.join(", ")}` };
  if (!isVentureDir(dir)) return { ok: false, error: `${dir} has no venture.json` };
  if (worker && element) return { ok: false, error: "--element and --worker together is refused: the worker path sets the actor and still protects every record place, so it does not compose with --element" };
  let actor: string | null = null;
  if (worker) {
    const file = ventureFile(dir, `${WORKERS}/${worker}.json`);
    if (!existsSync(file)) return { ok: false, error: `no worker ${worker} (${WORKERS}/${worker}.json)` };
    const w = JSON.parse(readFileSync(file, "utf8")) as { status?: string };
    if (w.status !== "active") return { ok: false, error: `worker ${worker} is ${w.status ?? "without a status"}, and only an active worker writes: a person activates it with naive workers activate ${worker}` };
    actor = worker;
  }
  let places = placesOf(dir);
  let routesOut: string[] | null = null;
  let elementPlaces: string[] | null = null;
  if (element) {
    const work = elementWork(runSync(shippedGraph()), element);
    if (!work) return { ok: false, error: `no element ${element}` };
    const table = routes();
    const filesOf = (route: string): readonly string[] => {
      for (const r of table) if (r.kind === "record" && r.route === route) return r.files;
      return [];
    };
    elementPlaces = placesOfRoutes(work.routes, filesOf).map((p) => physical(dir, p)).sort();
    // A route the business has not written yet has no folder, so the whole-business places miss it: add it.
    const owned = elementPlaces.filter((p) => !places.some((q) => p === q || (q.endsWith("/") && p.startsWith(q))));
    places = [...places, ...owned].sort();
    routesOut = [...work.routes];
  }
  const abs = resolve(dir);
  const files = harness === "codex" ? codex(actor, elementPlaces) : claudeCode(abs, places, actor);
  return { ok: true, harness: harness as Harness, actor, element: element ?? null, routes: routesOut, element_places: elementPlaces, places, files };
}

const USAGE = [
  "usage: node packages/naive/src/engine/harness-sandbox.ts <venture dir> <claude-code|codex> [--worker <id>] [--element <id>] [--json]",
  "       node packages/naive/src/engine/harness-sandbox.ts <venture dir> openshell --worker <id> --api <host:port> [--mcp <host:port>] [--boundary] [--json]",
].join("\n");

/** host:port as the --api or --mcp flag gives it. The host is not checked here; policyFor refuses one that is not a hostname. */
function parseApi(raw: string, flag = "--api"): { ok: true; error?: undefined; usage?: undefined; api: { host: string; port: number } } | { ok: false; error: string; usage: true } {
  const colon = raw.lastIndexOf(":");
  const host = colon < 0 ? "" : raw.slice(0, colon);
  const port = Number(colon < 0 ? "" : raw.slice(colon + 1));
  if (!host || host.startsWith("-") || !Number.isInteger(port)) return { ok: false, usage: true, error: `${flag} takes host:port, such as api.naive.test:443` };
  return { ok: true, api: { host, port } };
}

/** The OpenShell policy for one worker of this business. Reads the worker and its role's write reach, then
 *  policyFor over the connections and the tooling it is given, which the command line reads through
 *  profileConnections in agents/openshell-bridge.ts and toolingOf in permissions.ts. The tools in the policy are the
 *  connections the worker's functions own (its own function for a function agent, its portfolio for a lead), that are
 *  connected, and that the role's permission record names (EE-311); any other role reaches none, and a role the
 *  business has configured no tooling for (tooling null) is narrowed by nothing. With `mcp`, the policy also names
 *  Naive's MCP server at that host and port (the naive-mcp rule). Prints nothing. */
export function openshellFor(dir: string, { worker, api, mcp, element, connections = [], tooling = null }: { worker?: string; api?: string; mcp?: string; element?: string; connections?: readonly ProfileConnection[]; tooling?: readonly string[] | null }): { ok: true; error?: undefined; usage?: undefined; policy: Policy; boundary: Policy; providers: Provider[]; tools: ProviderProfile[]; policyYaml: string; boundaryYaml: string } | { ok: false; error: string; usage?: boolean } {
  if (element) return { ok: false, error: "--element and openshell do not compose: the policy is the worker's writes, and --element limits harness places" };
  if (!worker || !api) return { ok: false, usage: true, error: USAGE };
  if (!isVentureDir(dir)) return { ok: false, error: `${dir} has no venture.json` };
  const venture = JSON.parse(readFileSync(ventureFile(dir, "venture.json"), "utf8")) as { id?: unknown };
  if (typeof venture.id !== "string") return { ok: false, error: `${dir} venture.json has no id` };
  const file = ventureFile(dir, `${WORKERS}/${worker}.json`);
  if (!existsSync(file)) return { ok: false, error: `no worker ${worker} (${WORKERS}/${worker}.json)` };
  const w = JSON.parse(readFileSync(file, "utf8")) as { id?: string; status?: string; role?: string; writes?: unknown };
  const writes = w.writes;
  if (w.id && w.id !== worker) return { ok: false, error: `worker file ${worker} names id ${w.id}` };
  if (typeof w.role !== "string" || !Array.isArray(writes) || writes.some((g) => typeof g !== "string")) return { ok: false, error: `worker ${worker} needs a role and write globs` };
  const roleWrites = roleReach(w.role, dir);
  if (roleWrites === null) return { ok: false, error: `worker ${worker}'s role ${w.role} is not one an agent is deployed as` };
  const parsed = parseApi(api);
  if (!parsed.ok) return { ok: false, error: parsed.error, usage: true };
  const mcpParsed = mcp === undefined ? null : parseApi(mcp, "--mcp");
  if (mcpParsed && !mcpParsed.ok) return { ok: false, error: mcpParsed.error, usage: true };
  const mapped = policyFor({
    worker: { id: worker, status: w.status ?? "", role: w.role, writes: writes as string[] },
    roleWrites,
    venture: venture.id,
    api: parsed.api,
    ...(mcpParsed?.ok ? { mcp: mcpParsed.api } : {}),
    connections: [...connections],
    functions: toolFunctionsOf(w.role, dir),
    tooling,
  });
  if (!mapped.ok) return { ok: false, error: mapped.error };
  return { ok: true, policy: mapped.policy, boundary: mapped.boundary, providers: mapped.providers, tools: mapped.tools, policyYaml: policyYaml(mapped.policy), boundaryYaml: policyYaml(mapped.boundary) };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const argv = process.argv.slice(2);
  const flag = (n: string): string | undefined => { const i = argv.indexOf(n); return i < 0 ? undefined : argv[i + 1]; };
  const valued = new Set(["--worker", "--element", "--api", "--mcp"]);
  const [dir, harness] = argv.filter((a, i) => !a.startsWith("--") && !valued.has(argv[i - 1] ?? ""));
  if (!dir || !harness) { console.error(USAGE); process.exit(2); }
  const element = flag("--element");
  if (argv.includes("--element") && (!element || element.startsWith("--"))) { console.error(USAGE); process.exit(2); }
  if (harness === "openshell") {
    // The edge: the business's connections and the worker's role's tooling (EE-311), read in one run.
    const role = readWorker(dir, flag("--worker") ?? "")?.role;
    const read = runSync(Effect.all({ connections: profileConnections(dir), tooling: role ? toolingOf(dir, role) : Effect.succeed(null) }));
    const out = openshellFor(dir, { worker: flag("--worker"), api: flag("--api"), mcp: flag("--mcp"), element, connections: read.connections, tooling: read.tooling?.connections ?? null });
    if (!out.ok) { console.error(out.error); process.exit(out.usage ? 2 : 1); }
    if (argv.includes("--json")) { console.log(JSON.stringify({ policy: out.policy, boundary: out.boundary, providers: out.providers, tools: out.tools }, null, 2)); process.exit(0); }
    console.log(argv.includes("--boundary") ? out.boundaryYaml : out.policyYaml);
    process.exit(0);
  }
  const r = sandboxFor(dir, harness, { worker: flag("--worker"), element });
  if (!r.ok) { console.error(r.error); process.exit(1); }
  if (argv.includes("--json")) { console.log(JSON.stringify(r, null, 2)); process.exit(0); }
  if (r.element) console.log(`# element ${r.element}\n# routes it writes through the naive MCP server: ${r.routes?.join(", ") || "(none)"}\n# places those routes cover: ${r.element_places?.join(", ") || "(none)"}`);
  for (const [name, body] of Object.entries(r.files)) console.log(`# ${name}\n${typeof body === "string" ? body : `${JSON.stringify(body, null, 2)}\n`}`);
  console.log(`# ${r.places.length} places protected${r.element ? `, element ${r.element} writing ${r.element_places?.length ?? 0} of them through the MCP server` : ""}${r.actor ? `, the MCP server acting as ${r.actor}` : ""}. Nothing was written: install these files in ${dir} yourself.`);
}
