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
//   policyFor({ worker, roleWrites, venture, api, model? })
//     { ok, policy, boundary, providers } or { ok: false, error }
//
// policy is what this worker may do. boundary is the most any worker of that role may do
// in this business, the same shape with the role's write globs in place of the worker's.
// providers name the Naive API credential and, when the input names one, the model
// endpoint. Names and hosts only. A secret value is never here.
//
// The bridge that creates a sandbox is agents/openshell-bridge.ts. Proposals are decisions
// there. MCP rules and connection providers in the policy are not built.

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
const MODEL_PROVIDER = "model";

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
  /** Set when the worker's model endpoint is known. Names a provider. Adds no network rule. */
  model?: { host: string; port: number };
};

type Allow = { method: "GET" | "PUT"; path: string };

export type Policy = {
  version: 1;
  filesystem_policy: {
    include_workdir: false;
    read_only: readonly string[];
    read_write: readonly string[];
  };
  process: { run_as_user: "sandbox"; run_as_group: "sandbox" };
  network_policies: {
    "naive-api": {
      endpoints: [{
        host: string;
        port: number;
        protocol: "rest";
        enforcement: "enforce";
        credential_binding: { provider: typeof API_PROVIDER };
        rules: { allow: Allow }[];
      }];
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
  | { ok: true; error?: undefined; policy: Policy; boundary: Policy; providers: Provider[] }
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

function shell(venture: string, writes: readonly string[], api: { host: string; port: number }): Policy {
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
 * The sandbox policy, the role boundary and the provider names for one worker.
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
  const providers = [provider(API_PROVIDER, api.host, api.port, "worker-token")];
  if (input.model) providers.push(provider(MODEL_PROVIDER, input.model.host, input.model.port, "model-key"));
  return {
    ok: true,
    policy: shell(venture, writes, api),
    boundary: shell(venture, roleWrites, api),
    providers,
  };
}

const quote = (s: string): string => JSON.stringify(s);

/** The policy as YAML a prover can read. Key order is fixed, so two calls match byte for byte. */
export function policyYaml(policy: Policy): string {
  const ep = policy.network_policies["naive-api"].endpoints[0];
  const rules = ep.rules.map((r, i) => {
    const note = i === 0
      ? "          # Roles do not list the routes they read yet (gap 5 in docs/design/AGENT_STACK_2026-12-01.md section 7), so GET covers the whole business.\n"
      : "";
    return `${note}          - allow:\n              method: ${quote(r.allow.method)}\n              path: ${quote(r.allow.path)}`;
  });
  const binaries = policy.network_policies["naive-api"].binaries.map((b) => `      - path: ${quote(b.path)}`);
  const readOnly = policy.filesystem_policy.read_only.map((p) => `    - ${quote(p)}`);
  const readWrite = policy.filesystem_policy.read_write.map((p) => `    - ${quote(p)}`);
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
    "  naive-api:",
    "    endpoints:",
    "      - host: " + quote(ep.host),
    "        port: " + String(ep.port),
    "        protocol: " + quote(ep.protocol),
    "        enforcement: " + quote(ep.enforcement),
    "        credential_binding:",
    "          provider: " + quote(ep.credential_binding.provider),
    "        rules:",
    ...rules,
    "    binaries:",
    ...binaries,
    "",
  ].join("\n");
}
