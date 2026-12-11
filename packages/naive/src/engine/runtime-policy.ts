// OpenShell sandbox policy for one digital worker (docs/design/AGENT_STACK_2026-12-01.md
// section 6.4, build step 2). Pure: no files, no clock, no network. The command that reads
// a venture and prints this is naive sandbox openshell in harness-sandbox.ts.
//
// The field names are OpenShell 0.1.11's sandbox policy schema
// (https://docs.nvidia.com/openshell/v0.1.11/how-it-works/policies/schema): version,
// filesystem_policy, process, network_policies. A network rule is one named entry whose
// endpoints list host, port, protocol, enforcement and rules, and whose binaries list
// the executables that may open those endpoints. A REST allow wraps method and path in
// `allow`. access and rules cannot be combined, so the method and path limits are rules,
// and enforcement is enforce so a request with no allow is blocked rather than logged.
//
//   policyFor({ worker, roleWrites, venture, api, mcp?, model?, connections?, functions?, tooling? })
//     { ok, policy, boundary, providers, tools } or { ok: false, error }
//
// policy is what this worker may do. boundary is the most any worker of that role may do
// in this business, the same shape with the role's write globs in place of the worker's.
// providers name the Naive API credential and, when the input names one, the model
// endpoint. Names and hosts only. A secret value is never here.
//
// The tools are the venture's connections (EE-310, build plan item K7): with `connections`
// and `functions`, providerProfiles in runtime-providers.ts gives the profiles of the
// connections those functions own and that are in state connected, and each one becomes one
// named network rule beside naive-api. A function agent's list is its own function and a
// lead's is every function of its portfolio (toolFunctionsOf in agents/reach.ts). Nothing else reaches the policy: a declared, failing
// or revoked connection is named nowhere, which is the checked model's UsedOnlyWhenConnected.
// The rule carries the connection's hosts and the REST methods its access grants, on path
// `/**`, because Naive does not hold the tool's own paths. credential_binding names the
// connection's id: the host binds that name to the credential it keeps, and Naive never
// holds the credential or its variable name, so a connection adds no provider entry. An
// mcp endpoint becomes an OpenShell `protocol: mcp` endpoint in the same named rule: a
// read-only grant allows the MCP methods that read (MCP_READ_METHODS) and a write grant adds
// tools/call on any tool, because Naive holds no tool names of an outside server and cannot
// tell which of its tools read. A profile's action rule names no path, so it becomes no
// allow; it stays in `tools` for the brief. The connections are the role's, not the
// worker's writes, so policy and boundary name the same tools. A role that is neither a
// function agent nor a lead names no function, so it reaches no tool.
//
// `mcp` is Naive's own MCP server over Streamable HTTP (interfaces/mcp/http.ts), served by
// `naive api` at /mcp. It becomes the network rule naive-mcp: protocol mcp on path /mcp, the
// worker token as its credential, and tools/call only on WORKER_MCP_TOOLS, the tools that
// act through the router as the token's worker. OpenShell requires endpoints that can match
// the same request to agree on protocol, and naive-api's REST endpoint matches every path on
// its host and port, so the MCP server is a `naive api` on
// its own port, and policyFor refuses an mcp host and port equal to the api's, or any two
// endpoints of the policy that share a host and port with different protocols.
//
// `tooling` is the role's own permission (EE-311): the connection ids its active permission
// record names, which the caller reads with toolingOf in permissions.ts. A list narrows the
// tools to those ids, so a connection the function owns and the business has connected is
// named nowhere unless the role is configured for it, and the ceiling behind that list is
// the role's `tools` in its role.json, which the door holds the record to. Null or left out
// narrows nothing, which is a business that has configured no tooling for the role.
//
// The bridge that creates a sandbox is agents/openshell-bridge.ts. Proposals are decisions
// there.

import { providerProfiles, type ProfileConnection, type ProviderProfile, type RestMethod } from "./runtime-providers.ts";
import { routeGlob } from "../platform/access.ts";

/** Same test as `within` in agents/reach.ts. This file does not import that module:
 *  agents is layer D and this file is layer B. */
const within = (child: string, parent: string): boolean => routeGlob(parent).test(child.replace(/\*/g, "x"));

const READ_ONLY = ["/usr", "/lib", "/etc"] as const;
const SCRATCH = "/tmp/naive-scratch";
/** The Node interpreters a worker's harness runs as. A native Claude or Codex binary
 *  is the image the bridge chooses, and the bridge is not built. */
const BINARIES = ["/usr/bin/node", "/usr/local/bin/node"] as const;
const API_PROVIDER = "naive-api";
const MCP_RULE = "naive-mcp";
const MODEL_PROVIDER = "model";

/** The 2025 MCP protocol revisions OpenShell inspects, each of which carries every method named below. */
export const MCP_VERSIONS = ["2025-03-26", "2025-06-18", "2025-11-25"] as const;
/** The MCP methods a read-only grant allows: the handshake, the lists and the reads. tools/call is not one of them,
 *  because a tool may write and Naive cannot tell which of an outside server's tools read. */
export const MCP_READ_METHODS = [
  "initialize", "notifications/initialized", "ping", "tools/list", "resources/list", "resources/templates/list",
  "resources/read", "prompts/list", "prompts/get", "completion/complete",
] as const;
/** The tools of Naive's MCP server a worker may call: the ones that act through the router as the token's worker, so
 *  the gate, reach and provenance hold on each. Left out are the founder's setup and framing tools (a person's
 *  onboarding), mentura_run (command routes, some of which write indexes), mentura_ventures (the other ventures of
 *  the workspace) and the library tools (a reference library outside the business).
 *  packages/naive/src/interfaces/tests/mcp-http-test.ts holds each name to the server's tool list. */
export const WORKER_MCP_TOOLS = [
  "mentura_agent_brief", "mentura_check", "mentura_decisions", "mentura_layout", "mentura_propose_decision",
  "mentura_read", "mentura_route_task", "mentura_routes", "mentura_template", "mentura_view", "mentura_write",
] as const;

export type WorkerPolicy = {
  id: string;
  status: string;
  role: string;
  writes: readonly string[];
};

export type PolicyInput = {
  worker: WorkerPolicy;
  /** The role's write reach, the globs `roleReach` returns. */
  roleWrites: readonly string[];
  /** The venture key the API puts in `/ventures/<venture>/`. */
  venture: string;
  api: { host: string; port: number };
  /** Naive's MCP server over Streamable HTTP, a `naive api` on its own port. Adds the naive-mcp rule. */
  mcp?: { host: string; port: number };
  /** Set when the worker's model endpoint is known. Names a provider. Adds no network rule. */
  model?: { host: string; port: number };
  /** The business's connections. Only the connected ones this function owns reach the policy. */
  connections?: readonly ProfileConnection[];
  /** The functions whose connections this worker may reach (toolFunctionsOf). Empty or left out names no tool. */
  functions?: readonly string[];
  /** The connection ids the role's permission record names (EE-311). Null narrows nothing. */
  tooling?: readonly string[] | null;
};

type Allow = { method: RestMethod; path: string };
type McpAllow = { method: string; tool?: { any: readonly string[] } };

type RestEndpoint = {
  host: string;
  port: number;
  protocol: "rest";
  enforcement: "enforce";
  credential_binding: { provider: string };
  rules: { allow: Allow }[];
};

type McpEndpoint = {
  host: string;
  port: number;
  path?: string;
  protocol: "mcp";
  enforcement: "enforce";
  credential_binding: { provider: string };
  mcp: { versions: readonly string[]; allow_all_known_mcp_methods: false };
  rules: { allow: McpAllow }[];
};

type NetworkEndpoint = RestEndpoint | McpEndpoint;

export type NetworkPolicy = {
  endpoints: NetworkEndpoint[];
  binaries: { path: string }[];
};

export type Policy = {
  version: 1;
  filesystem_policy: {
    include_workdir: false;
    read_only: readonly string[];
    read_write: readonly string[];
  };
  process: { run_as_user: "sandbox"; run_as_group: "sandbox" };
  network_policies: { [name: string]: NetworkPolicy } & {
    "naive-api": {
      endpoints: [RestEndpoint & { credential_binding: { provider: typeof API_PROVIDER } }];
      binaries: { path: string }[];
    };
  };
};

export type Provider = {
  name: string;
  host: string;
  port: number;
  /** Credential name. The value stays in the gateway. */
  credential: string;
  auth_style: "bearer";
  header_name: "Authorization";
  scheme: "Bearer";
};

export type PolicyFor =
  | { ok: true; error?: undefined; policy: Policy; boundary: Policy; providers: Provider[]; tools: ProviderProfile[] }
  | { ok: false; error: string };

const VENTURE_ID = /^[a-z0-9-]+(?:\/[a-z0-9-]+)*$/;
const HOST = /^[a-zA-Z0-9](?:[a-zA-Z0-9.-]*[a-zA-Z0-9])?$/;

/** GET of the whole business, then the two API documents, then PUT on each write glob.
 *  Roles do not list the routes they read yet (gap 5 in
 *  docs/design/AGENT_STACK_2026-12-01.md section 7), so GET is the whole business. */
function rulesFor(venture: string, writes: readonly string[]): { allow: Allow }[] {
  const reads: Allow[] = [
    { method: "GET", path: `/ventures/${venture}` },
    { method: "GET", path: `/ventures/${venture}/**` },
    { method: "GET", path: "/routes" },
    { method: "GET", path: "/openapi.json" },
  ];
  const puts: Allow[] = [...writes].sort().map((glob) => ({ method: "PUT", path: `/ventures/${venture}/${glob}` }));
  return [...reads, ...puts].map((allow) => ({ allow }));
}

/** The MCP methods a grant of these REST methods allows: the reads, and tools/call with any write. Pure. */
export const mcpMethodsOf = (methods: readonly RestMethod[]): readonly string[] =>
  !methods.length ? [] : methods.some((m) => m !== "GET") ? [...MCP_READ_METHODS, "tools/call"] : MCP_READ_METHODS;

const mcpEndpoint = (host: string, port: number, provider: string, rules: McpAllow[], path?: string): McpEndpoint => ({
  host, port, ...(path ? { path } : {}), protocol: "mcp", enforcement: "enforce",
  credential_binding: { provider },
  mcp: { versions: MCP_VERSIONS, allow_all_known_mcp_methods: false },
  rules: rules.map((allow) => ({ allow })),
});

/** The REST methods a tool's profile grants, from its rest rule. A profile with none names no method. */
const methodsOf = (tool: ProviderProfile): readonly RestMethod[] => {
  for (const rule of tool.rules) if (rule.kind === "rest") return rule.methods;
  return [];
};

/** One named network rule per tool with a host and a method, keyed by the connection's id, in id order: an https or
 *  http host is a rest endpoint with the methods its access grants, and an mcp host is an mcp endpoint with the MCP
 *  methods those grant. A tool whose access grants no method is named nowhere. Pure. */
function toolPolicies(tools: readonly ProviderProfile[]): Record<string, NetworkPolicy> {
  const out: Record<string, NetworkPolicy> = {};
  for (const tool of [...tools].sort((a, b) => (a.connection < b.connection ? -1 : a.connection > b.connection ? 1 : 0))) {
    const methods = methodsOf(tool);
    if (!tool.hosts.length || !methods.length) continue;
    out[tool.connection] = {
      endpoints: tool.hosts.map((h): NetworkEndpoint => h.protocol === "mcp"
        ? mcpEndpoint(h.host, h.port, tool.connection, mcpMethodsOf(methods).map((method) => ({ method })))
        : {
          host: h.host,
          port: h.port,
          protocol: "rest",
          enforcement: "enforce",
          credential_binding: { provider: tool.connection },
          rules: methods.map((method) => ({ allow: { method, path: "/**" } })),
        }),
      binaries: BINARIES.map((path) => ({ path })),
    };
  }
  return out;
}

/** The naive-mcp rule: Naive's MCP server on path /mcp, the handshake and the lists, and tools/call only on the
 *  tools a worker may call, with the worker token as its credential. Pure. */
function naiveMcpPolicy(mcp: { host: string; port: number }): NetworkPolicy {
  const rules: McpAllow[] = [
    { method: "initialize" }, { method: "notifications/initialized" }, { method: "ping" }, { method: "tools/list" },
    { method: "tools/call", tool: { any: WORKER_MCP_TOOLS } },
  ];
  return { endpoints: [mcpEndpoint(mcp.host, mcp.port, API_PROVIDER, rules, "/mcp")], binaries: BINARIES.map((path) => ({ path })) };
}

/** Two endpoints of one policy on one host and port with different protocols, which OpenShell refuses, or null. Pure. */
export function protocolClash(policy: Policy): string | null {
  const seen = new Map<string, { protocol: string; rule: string }>();
  for (const [rule, net] of Object.entries(policy.network_policies)) {
    for (const ep of net.endpoints) {
      const key = `${ep.host.toLowerCase()}:${ep.port}`;
      const was = seen.get(key);
      if (was && was.protocol !== ep.protocol) return `${was.rule} and ${rule} both reach ${key}, as ${was.protocol} and ${ep.protocol}, and OpenShell requires endpoints that can match the same request to agree on protocol: serve them on different ports`;
      if (!was) seen.set(key, { protocol: ep.protocol, rule });
    }
  }
  return null;
}

function shell(venture: string, writes: readonly string[], api: { host: string; port: number }, tools: readonly ProviderProfile[] = [], mcp?: { host: string; port: number }): Policy {
  return {
    version: 1,
    filesystem_policy: { include_workdir: false, read_only: READ_ONLY, read_write: [SCRATCH] },
    process: { run_as_user: "sandbox", run_as_group: "sandbox" },
    network_policies: {
      "naive-api": {
        endpoints: [{
          host: api.host,
          port: api.port,
          protocol: "rest",
          enforcement: "enforce",
          credential_binding: { provider: API_PROVIDER },
          rules: rulesFor(venture, writes),
        }],
        binaries: BINARIES.map((path) => ({ path })),
      },
      ...(mcp ? { [MCP_RULE]: naiveMcpPolicy(mcp) } : {}),
      ...toolPolicies(tools),
    },
  };
}

function provider(name: string, host: string, port: number, credential: string): Provider {
  return { name, host, port, credential, auth_style: "bearer", header_name: "Authorization", scheme: "Bearer" };
}

function endpointHost(host: string, port: number, what: string): string | null {
  if (!HOST.test(host)) return `${what} host must be a hostname, not a URL or a path`;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return `${what} port must be from 1 to 65535`;
  return null;
}

/**
 * The sandbox policy, the role boundary, the provider names and the tools for one worker.
 * Refuses a worker that is not active, and one whose writes are not inside its
 * role's reach. Returns `{ ok: false, error }` the way harness-sandbox does,
 * rather than throwing.
 */
export function policyFor(input: PolicyInput): PolicyFor {
  const { worker, api } = input;
  const venture = input.venture;
  if (!VENTURE_ID.test(venture)) return { ok: false, error: `venture ${JSON.stringify(venture)} is not a venture id` };
  const apiError = endpointHost(api.host, api.port, "api");
  if (apiError) return { ok: false, error: apiError };
  if (input.mcp) {
    const mcpError = endpointHost(input.mcp.host, input.mcp.port, "mcp");
    if (mcpError) return { ok: false, error: mcpError };
  }
  if (input.model) {
    const modelError = endpointHost(input.model.host, input.model.port, "model");
    if (modelError) return { ok: false, error: modelError };
  }
  if (worker.status !== "active") {
    return { ok: false, error: `worker ${worker.id} is ${worker.status || "without a status"}, and only an active worker gets a sandbox policy: a person activates it with naive workers activate ${worker.id}` };
  }
  const writes = [...new Set(worker.writes)].sort();
  if (writes.length === 0 || writes.some((g) => g.length === 0)) {
    return { ok: false, error: `worker ${worker.id} has no write globs` };
  }
  const roleWrites = [...new Set(input.roleWrites)].sort();
  const wider = writes.filter((g) => !roleWrites.some((p) => within(g, p)));
  if (wider.length) {
    const reach = roleWrites.length ? roleWrites.join(", ") : "nothing";
    return { ok: false, error: `worker ${worker.id} writes ${wider.join(", ")}, which is outside its role ${worker.role}'s reach (${reach})` };
  }
  const tools: ProviderProfile[] = [];
  for (const fn of new Set(input.functions ?? [])) {
    for (const t of providerProfiles(input.connections ?? [], fn, { allowed: input.tooling ?? null })) {
      if (!tools.some((u) => u.connection === t.connection)) tools.push(t);
    }
  }
  const taken = tools.find((t) => t.connection === API_PROVIDER || t.connection === MODEL_PROVIDER || t.connection === MCP_RULE);
  if (taken) return { ok: false, error: `connection ${taken.connection} takes a name this policy already uses, so rename the connection` };
  for (const tool of tools) {
    for (const host of tool.hosts) {
      const hostError = endpointHost(host.host, host.port, `connection ${tool.connection}`);
      if (hostError) return { ok: false, error: hostError };
    }
  }
  const providers = [provider(API_PROVIDER, api.host, api.port, "worker-token")];
  if (input.model) providers.push(provider(MODEL_PROVIDER, input.model.host, input.model.port, "model-key"));
  const policy = shell(venture, writes, api, tools, input.mcp);
  const clash = protocolClash(policy);
  if (clash) return { ok: false, error: clash };
  return { ok: true, policy, boundary: shell(venture, roleWrites, api, tools, input.mcp), providers, tools };
}

const quote = (s: string): string => JSON.stringify(s);

/** One named network rule as YAML lines. The gap note sits on the first allow of naive-api alone, because
 *  it is about the business routes a role does not list; a tool's rule is the methods its access grants. */
function networkYaml(name: string, rule: NetworkPolicy): string[] {
  const out: string[] = [`  ${name}:`, "    endpoints:"];
  for (const ep of rule.endpoints) {
    const rules = ep.protocol === "mcp"
      ? ep.rules.map((r) => `          - allow:\n              method: ${quote(r.allow.method)}${r.allow.tool ? `\n              tool:\n                any: [${r.allow.tool.any.map(quote).join(", ")}]` : ""}`)
      : ep.rules.map((r, i) => {
        const note = i === 0 && name === API_PROVIDER
          ? "          # Roles do not list the routes they read yet (gap 5 in docs/design/AGENT_STACK_2026-12-01.md section 7), so GET covers the whole business.\n"
          : "";
        return `${note}          - allow:\n              method: ${quote(r.allow.method)}\n              path: ${quote(r.allow.path)}`;
      });
    out.push(
      "      - host: " + quote(ep.host),
      "        port: " + String(ep.port),
      ...(ep.protocol === "mcp" && ep.path ? ["        path: " + quote(ep.path)] : []),
      "        protocol: " + quote(ep.protocol),
      "        enforcement: " + quote(ep.enforcement),
      "        credential_binding:",
      "          provider: " + quote(ep.credential_binding.provider),
      ...(ep.protocol === "mcp" ? [
        "        mcp:",
        `          versions: [${ep.mcp.versions.map(quote).join(", ")}]`,
        "          allow_all_known_mcp_methods: false",
      ] : []),
      "        rules:",
      ...rules,
    );
  }
  out.push("    binaries:", ...rule.binaries.map((b) => `      - path: ${quote(b.path)}`));
  return out;
}

/** The policy as YAML a prover can read. Key order is the policy's own, naive-api first, then naive-mcp when the
 *  policy names Naive's MCP server, then each tool by its connection id, so two calls match byte for byte. */
export function policyYaml(policy: Policy): string {
  const readOnly = policy.filesystem_policy.read_only.map((p) => `    - ${quote(p)}`);
  const readWrite = policy.filesystem_policy.read_write.map((p) => `    - ${quote(p)}`);
  const network = Object.entries(policy.network_policies).flatMap(([name, rule]) => networkYaml(name, rule));
  return [
    "# OpenShell 0.1.11 sandbox policy. Nothing was written.",
    "version: 1",
    "filesystem_policy:",
    "  include_workdir: false",
    "  read_only:",
    ...readOnly,
    "  read_write:",
    ...readWrite,
    "process:",
    `  run_as_user: ${quote(policy.process.run_as_user)}`,
    `  run_as_group: ${quote(policy.process.run_as_group)}`,
    "network_policies:",
    ...network,
    "",
  ].join("\n");
}
