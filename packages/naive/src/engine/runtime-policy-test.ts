// policyFor (packages/naive/src/engine/runtime-policy.ts): an active worker becomes an OpenShell
// 0.1.11 sandbox policy, a PUT outside its writes is absent, every allow in the policy is an allow
// in the role boundary, a worker that is not active or that writes outside its role is refused,
// and two runs print the same bytes. When openshell-prover is on PATH it checks the pair.
// The policy's tools are the connections the worker's function owns and that are connected (EE-310):
// a declared, failing or revoked connection, and one another function owns, is named nowhere; and
// only the ones the role's permission record names in tooling.connections, where it names any (EE-311).
//
//   node packages/naive/src/engine/runtime-policy-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ventureFile } from "../core/venture-paths.ts";
import { policyFor, policyYaml, WORKER_MCP_TOOLS } from "./runtime-policy.ts";
import type { Policy, PolicyFor, PolicyInput } from "./runtime-policy.ts";
import type { ProfileConnection } from "./runtime-providers.ts";

const here = new URL(".", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 800)}`}`);
  if (!ok) failed++;
};

const input: PolicyInput = {
  worker: { id: "finance-worker-books", status: "active", role: "finance-agent", writes: ["finance/budget/*", "decisions/*"] },
  roleWrites: ["operations/handoff/*", "decisions/*", "finance/budget/*", "finance/spend/*"],
  venture: "acme",
  api: { host: "api.naive.test", port: 443 },
};

const refusal = (r: PolicyFor): string => (r.ok ? "" : r.error);

const allows = (policy: Policy): { method: string; path: string }[] =>
  policy.network_policies["naive-api"].endpoints[0].rules.map((r) => r.allow);

const paths = (policy: Policy, method: string): string[] => allows(policy).filter((a) => a.method === method).map((a) => a.path);

const first = policyFor(input);
if (!first.ok) throw new Error(first.error);
const second = policyFor(input);
if (!second.ok) throw new Error(second.error);

const policy = first.policy;
const boundary = first.boundary;
const endpoint = policy.network_policies["naive-api"].endpoints[0];
const put = paths(policy, "PUT");
const get = paths(policy, "GET");

expect("an active worker allows GET of the business, GET /routes, GET /openapi.json and PUT on its write globs",
  JSON.stringify(get) === JSON.stringify(["/ventures/acme", "/ventures/acme/**", "/routes", "/openapi.json"])
  && JSON.stringify(put) === JSON.stringify(["/ventures/acme/decisions/*", "/ventures/acme/finance/budget/*"])
  && endpoint.host === "api.naive.test" && endpoint.port === 443 && endpoint.protocol === "rest" && endpoint.enforcement === "enforce"
  && endpoint.credential_binding.provider === "naive-api"
  && policy.filesystem_policy.include_workdir === false
  && JSON.stringify(policy.filesystem_policy.read_only) === JSON.stringify(["/usr", "/lib", "/etc"])
  && JSON.stringify(policy.filesystem_policy.read_write) === JSON.stringify(["/tmp/naive-scratch"])
  && policy.process.run_as_user === "sandbox" && policy.process.run_as_group === "sandbox"
  && policy.version === 1
  && Object.keys(policy.network_policies).join() === "naive-api",
  { get, put, keys: Object.keys(policy) });

expect("the filesystem names no business folder",
  [...policy.filesystem_policy.read_only, ...policy.filesystem_policy.read_write].every((p) => !p.includes("acme") && !p.includes("venture")),
  policy.filesystem_policy);

expect("a PUT outside worker.writes is absent, and the role's extra write is on the boundary",
  !put.includes("/ventures/acme/finance/spend/*") && !put.includes("/ventures/acme/operations/handoff/*")
  && paths(boundary, "PUT").includes("/ventures/acme/finance/spend/*")
  && paths(boundary, "PUT").includes("/ventures/acme/operations/handoff/*"),
  { policy: put, boundary: paths(boundary, "PUT") });

expect("every allow in the policy is an allow in the boundary",
  allows(policy).every((a) => allows(boundary).some((b) => b.method === a.method && b.path === a.path))
  && JSON.stringify(policy.filesystem_policy) === JSON.stringify(boundary.filesystem_policy)
  && JSON.stringify(policy.process) === JSON.stringify(boundary.process)
  && endpoint.host === boundary.network_policies["naive-api"].endpoints[0].host,
  allows(policy));

expect("providers name the worker token on the API host and carry no secret",
  first.providers.length === 1
  && first.providers[0].name === "naive-api"
  && first.providers[0].host === "api.naive.test"
  && first.providers[0].port === 443
  && first.providers[0].credential === "worker-token"
  && first.providers[0].auth_style === "bearer"
  && first.providers[0].header_name === "Authorization"
  && first.providers[0].scheme === "Bearer"
  && !("value" in first.providers[0])
  && !JSON.stringify(first.providers).includes("secret")
  && !JSON.stringify(first).match(/Bearer [A-Za-z0-9]/),
  first.providers);

const withModel = policyFor({ ...input, model: { host: "api.model.test", port: 443 } });
expect("a named model endpoint adds a provider and no second network rule",
  withModel.ok
  && withModel.providers.length === 2
  && withModel.providers[1].name === "model"
  && withModel.providers[1].host === "api.model.test"
  && withModel.providers[1].credential === "model-key"
  && Object.keys(withModel.policy.network_policies).join() === "naive-api"
  && withModel.policy.network_policies["naive-api"].endpoints.length === 1,
  withModel.ok && withModel.providers);

// The tools: the worker's role is finance-agent, so its function is finance, which the money-and-books
// cluster names. messaging-delivery does not name finance, so a connection in it belongs to no tool here.
const bank = (over: Partial<ProfileConnection> = {}): ProfileConnection => ({
  id: "bank",
  cluster: "money-and-books",
  system: "the business bank",
  status: "connected",
  access: { reads: [{ what: "statements", scope: "accounts:read" }], writes: [] },
  actions: [{ id: "pay-invoice", kind: "payment", approval: "spend-money" }],
  endpoints: [{ host: "api.bank.test", port: 443, protocol: "https" }],
  ...over,
});
const connections: ProfileConnection[] = [
  bank(),
  bank({ id: "ledger", status: "failing", endpoints: [{ host: "api.ledger.test", port: 443, protocol: "https" }] }),
  bank({ id: "old-bank", status: "revoked", endpoints: [{ host: "api.old.test", port: 443, protocol: "https" }] }),
  bank({ id: "draft-bank", status: "declared", endpoints: [{ host: "api.draft.test", port: 443, protocol: "https" }] }),
  bank({ id: "mailer", cluster: "messaging-delivery", endpoints: [{ host: "api.mailer.test", port: 443, protocol: "https" }] }),
];
const tooled = policyFor({ ...input, connections, functions: ["finance"] });
const toolNames = tooled.ok ? Object.keys(tooled.policy.network_policies) : [];
expect("the policy names only the connected connections the worker's function owns",
  tooled.ok
  && toolNames.join() === "naive-api,bank"
  && tooled.tools.map((t) => t.connection).join() === "bank"
  && tooled.policy.network_policies.bank.endpoints[0].host === "api.bank.test"
  && tooled.policy.network_policies.bank.endpoints[0].credential_binding.provider === "bank"
  && tooled.policy.network_policies.bank.endpoints[0].enforcement === "enforce"
  && JSON.stringify(tooled.policy.network_policies.bank.endpoints[0].rules) === JSON.stringify([{ allow: { method: "GET", path: "/**" } }]),
  toolNames);

expect("a declared, failing or revoked connection, and another function's, is named nowhere",
  tooled.ok && ["api.ledger.test", "api.old.test", "api.draft.test", "api.mailer.test", "ledger", "old-bank", "draft-bank", "mailer"]
    .every((name) => !JSON.stringify(tooled.policy).includes(name) && !JSON.stringify(tooled.boundary).includes(name)),
  tooled.ok && toolNames);

expect("a tool carries no scope, no secret and no credential name, and adds no provider",
  tooled.ok
  && !JSON.stringify(tooled.policy).includes("accounts:read")
  && !JSON.stringify(tooled.policy).includes("spend-money")
  && tooled.providers.length === 1
  && tooled.providers[0].name === "naive-api",
  tooled.ok && tooled.policy.network_policies.bank);

expect("the boundary names the same tools, so every tool allow in the policy is an allow in the boundary",
  tooled.ok && JSON.stringify(tooled.policy.network_policies.bank) === JSON.stringify(tooled.boundary.network_policies.bank),
  tooled.ok && tooled.boundary.network_policies.bank);

const writing = policyFor({
  ...input,
  functions: ["finance"],
  connections: [bank({ access: { reads: [], writes: [{ what: "pay a bill", scope: "payments:write" }] } })],
});
expect("a write grant is the read-write methods on the tool",
  writing.ok
  && writing.policy.network_policies.bank.endpoints[0].rules.map((r) => r.allow.method).join() === "GET,POST,PUT,PATCH,DELETE",
  writing.ok && writing.policy.network_policies.bank.endpoints[0].rules);

// An mcp endpoint of a connection is an OpenShell mcp endpoint in the same named rule: the reads for a read-only
// grant, and tools/call on any tool once the access grants a write.
const mcpBank = (writes: boolean) => policyFor({
  ...input, functions: ["finance"],
  connections: [bank({
    endpoints: [{ host: "api.bank.test", port: 443, protocol: "https" }, { host: "mcp.bank.test", port: 443, protocol: "mcp" }],
    ...(writes ? { access: { reads: [], writes: [{ what: "pay a bill", scope: "payments:write" }] } } : {}),
  })],
});
const mcpRead = mcpBank(false);
const mcpWrite = mcpBank(true);
const mcpMethods = (r: PolicyFor): string[] => (r.ok ? r.policy.network_policies.bank.endpoints[1].rules.map((x) => x.allow.method) : []);
expect("an mcp endpoint is an mcp rule: the reads on a read-only grant, and tools/call added with a write",
  mcpRead.ok && mcpWrite.ok
  && mcpRead.policy.network_policies.bank.endpoints[1].protocol === "mcp"
  && mcpRead.policy.network_policies.bank.endpoints[1].credential_binding.provider === "bank"
  && mcpMethods(mcpRead).includes("initialize") && mcpMethods(mcpRead).includes("resources/read") && !mcpMethods(mcpRead).includes("tools/call")
  && mcpMethods(mcpWrite).includes("tools/call")
  && JSON.stringify(mcpRead.boundary.network_policies.bank) === JSON.stringify(mcpRead.policy.network_policies.bank)
  && policyYaml(mcpRead.policy).includes("        protocol: \"mcp\"\n        enforcement: \"enforce\"\n        credential_binding:\n          provider: \"bank\"\n        mcp:\n          versions: [\"2025-03-26\", \"2025-06-18\", \"2025-11-25\"]"),
  mcpRead.ok && mcpRead.policy.network_policies.bank);

expect("an mcp endpoint on the host and port of a rest endpoint is refused, because OpenShell requires them to agree on protocol",
  (() => {
    const clash = policyFor({ ...input, functions: ["finance"], connections: [bank({ endpoints: [{ host: "api.bank.test", port: 443, protocol: "https" }, { host: "api.bank.test", port: 443, protocol: "mcp" }] })] });
    return !clash.ok && clash.error.includes("api.bank.test:443") && clash.error.includes("different ports");
  })());

// Naive's own MCP server, a naive api on its own port: the naive-mcp rule on /mcp with the worker token and only
// the tools a worker may call.
const withMcp = policyFor({ ...input, mcp: { host: "mcp.naive.test", port: 8443 } });
const mcpRule = withMcp.ok ? withMcp.policy.network_policies["naive-mcp"] : null;
const mcpEp = mcpRule?.endpoints[0];
expect("the mcp input adds naive-mcp: path /mcp, the worker token, and tools/call only on the worker's tools",
  withMcp.ok && mcpEp?.protocol === "mcp" && mcpEp.path === "/mcp" && mcpEp.credential_binding.provider === "naive-api"
  && Object.keys(withMcp.policy.network_policies).join() === "naive-api,naive-mcp"
  && JSON.stringify(withMcp.boundary.network_policies["naive-mcp"]) === JSON.stringify(mcpRule)
  && mcpEp.rules.some((r) => r.allow.method === "tools/call" && JSON.stringify(r.allow.tool?.any) === JSON.stringify(WORKER_MCP_TOOLS))
  && !JSON.stringify(mcpRule).includes("mentura_setup") && !JSON.stringify(mcpRule).includes("mentura_run")
  && withMcp.providers.length === 1
  && policyYaml(withMcp.policy).includes("        path: \"/mcp\"\n        protocol: \"mcp\""),
  withMcp.ok && mcpRule);

expect("an mcp host and port equal to the api's is refused, and an mcp host that is not a hostname is refused",
  (() => {
    const same = policyFor({ ...input, mcp: { host: "api.naive.test", port: 443 } });
    const url = policyFor({ ...input, mcp: { host: "https://mcp.naive.test", port: 443 } });
    return !same.ok && same.error.includes("naive-mcp") && !url.ok && url.error.includes("mcp host");
  })());

// A lead's tools are every function of its portfolio: the union, each connection once.
const portfolio = policyFor({
  ...input, functions: ["finance", "marketing-and-sales", "finance"],
  connections: [bank(), bank({ id: "mailer", cluster: "messaging-delivery", endpoints: [{ host: "api.mailer.test", port: 443, protocol: "https" }] })],
});
expect("several functions name the connections each owns, each once",
  portfolio.ok && portfolio.tools.map((t) => t.connection).sort().join() === "bank,mailer"
  && Object.keys(portfolio.policy.network_policies).join() === "naive-api,bank,mailer",
  portfolio.ok && portfolio.tools.map((t) => t.connection));

expect("no function names no tool, and a connection that takes the API's own name is refused",
  (() => {
    const none = policyFor({ ...input, connections, functions: [] });
    const taken = policyFor({ ...input, functions: ["finance"], connections: [bank({ id: "naive-api" })] });
    return none.ok && Object.keys(none.policy.network_policies).join() === "naive-api" && none.tools.length === 0
      && !taken.ok && taken.error.includes("naive-api") && taken.error.includes("rename");
  })());

// The role's own permission (EE-311): the connection ids its permission record names narrow the tools again.
const twoBanks: ProfileConnection[] = [bank(), bank({ id: "card", endpoints: [{ host: "api.card.test", port: 443, protocol: "https" }] })];
const configured = policyFor({ ...input, connections: twoBanks, functions: ["finance"], tooling: ["bank"] });
expect("the policy names only the connections the role's permission record names",
  configured.ok
  && Object.keys(configured.policy.network_policies).join() === "naive-api,bank"
  && configured.tools.map((t) => t.connection).join() === "bank"
  && !JSON.stringify(configured.policy).includes("api.card.test")
  && !JSON.stringify(configured.boundary).includes("api.card.test"),
  configured.ok && Object.keys(configured.policy.network_policies));

expect("an empty list is a role configured to reach no tool, and null or no tooling narrows nothing",
  (() => {
    const no = policyFor({ ...input, connections: twoBanks, functions: ["finance"], tooling: [] });
    const open = policyFor({ ...input, connections: twoBanks, functions: ["finance"], tooling: null });
    const left = policyFor({ ...input, connections: twoBanks, functions: ["finance"] });
    return no.ok && no.tools.length === 0 && Object.keys(no.policy.network_policies).join() === "naive-api"
      && open.ok && open.tools.map((t) => t.connection).join() === "bank,card"
      && left.ok && left.tools.map((t) => t.connection).join() === "bank,card";
  })());

expect("a connection the role names but that is not connected is still named nowhere",
  (() => {
    const down = policyFor({ ...input, connections, functions: ["finance"], tooling: ["bank", "ledger", "mailer"] });
    return down.ok && down.tools.map((t) => t.connection).join() === "bank"
      && !JSON.stringify(down.policy).includes("api.ledger.test") && !JSON.stringify(down.policy).includes("api.mailer.test");
  })());

const again = policyFor({ ...input, connections, functions: ["finance"] });
const toolYaml = tooled.ok ? policyYaml(tooled.policy) : "";
expect("the tool is YAML under its own name, after naive-api, with no gap note of its own, over two runs",
  toolYaml.includes("  bank:\n    endpoints:\n      - host: \"api.bank.test\"")
  && toolYaml.indexOf("  naive-api:") < toolYaml.indexOf("  bank:")
  && toolYaml.split("gap 5").length === 2
  && again.ok && toolYaml === policyYaml(again.policy),
  toolYaml.slice(-400));

const yaml = policyYaml(policy);
expect("the YAML names the gap and is byte-identical over two runs",
  yaml === policyYaml(second.policy)
  && JSON.stringify(first.policy) === JSON.stringify(second.policy)
  && JSON.stringify(first.boundary) === JSON.stringify(second.boundary)
  && yaml.includes("gap 5")
  && yaml.includes("version: 1")
  && yaml.includes('method: "PUT"')
  && yaml.includes('"/ventures/acme/decisions/*"')
  && !yaml.includes("finance/spend"),
  yaml.slice(0, 200));

for (const status of ["proposed", "suspended", "ended"] as const) {
  const refused = policyFor({ ...input, worker: { ...input.worker, status } });
  const why = refusal(refused);
  expect(`${status} worker is refused`, !refused.ok && why.includes(status) && why.includes("naive workers activate"), refused);
}

const wider = policyFor({ ...input, worker: { ...input.worker, writes: ["decisions/*", "finance/**"] } });
const widerWhy = refusal(wider);
expect("a worker wider than its role is refused and no policy is returned",
  !wider.ok && widerWhy.includes("finance/**") && widerWhy.includes("outside"),
  wider);

const tmp = mkdtempSync(join(tmpdir(), "runtime-policy-"));
try {
  const prover = spawnSync("openshell-prover", ["check", "--help"], { encoding: "utf8" });
  if (prover.error && (prover.error as NodeJS.ErrnoException).code === "ENOENT") {
    console.log("openshell-prover is not on PATH, so the prover case was skipped");
  } else {
    const policyFile = join(tmp, "policy.yaml");
    const boundaryFile = join(tmp, "boundary.yaml");
    writeFileSync(policyFile, policyYaml(policy));
    writeFileSync(boundaryFile, policyYaml(boundary));
    const check = spawnSync("openshell-prover", ["check", policyFile, "--boundary", boundaryFile], { encoding: "utf8" });
    expect("openshell-prover accepts the policy inside its boundary", check.status === 0, { status: check.status, stdout: check.stdout, stderr: check.stderr, error: check.error });
  }

  const dir = join(tmp, "acme");
  mkdirSync(dir, { recursive: true });
  writeFileSync(ventureFile(dir, "venture.json"), JSON.stringify({ id: "acme", name: "Acme" }));
  mkdirSync(ventureFile(dir, "operations/workers"), { recursive: true });
  const workerPath = ventureFile(dir, "operations/workers/finance-worker-books.json");
  writeFileSync(workerPath, JSON.stringify({
    id: "finance-worker-books", role: "finance-agent", status: "active", writes: ["decisions/*"],
  }));
  const run = (args: string[]) => spawnSync(process.execPath, [join(here, "harness-sandbox.ts"), dir, ...args], { encoding: "utf8" });
  const printed = run(["openshell", "--worker", "finance-worker-books", "--api", "api.naive.test:443"]);
  expect("naive sandbox openshell prints the policy YAML and writes nothing",
    printed.status === 0 && printed.stdout.startsWith("# OpenShell") && printed.stdout.includes('method: "PUT"') && printed.stdout.includes('"/ventures/acme/decisions/*"') && !printed.stdout.includes("finance/spend"),
    printed.stderr || printed.stdout.slice(0, 400));
  const bound = run(["openshell", "--worker", "finance-worker-books", "--api", "api.naive.test:443", "--boundary"]);
  expect("the boundary YAML includes a role write the worker does not have",
    bound.status === 0 && bound.stdout.includes('"/ventures/acme/operations/handoff/*"') && !printed.stdout.includes("operations/handoff"),
    bound.stdout.slice(0, 400));
  const json = run(["openshell", "--worker", "finance-worker-books", "--api", "api.naive.test:443", "--json"]);
  const parsed = json.status === 0 ? JSON.parse(json.stdout) as { providers: { credential: string }[] } : null;
  expect("the JSON names the worker token and no secret",
    !!parsed && parsed.providers[0].credential === "worker-token" && !json.stdout.includes("secret"),
    json.stderr || json.stdout.slice(0, 300));
  // The command reads the business's connections, so the worker of a finance agent reaches the connected
  // money-and-books connection and nothing else.
  mkdirSync(ventureFile(dir, "it/connections"), { recursive: true });
  for (const c of connections) writeFileSync(ventureFile(dir, `it/connections/${c.id}.json`), JSON.stringify(c, null, 2));
  const tools = run(["openshell", "--worker", "finance-worker-books", "--api", "api.naive.test:443", "--json"]);
  const read = tools.status === 0 ? JSON.parse(tools.stdout) as { tools: { connection: string }[]; policy: Policy } : null;
  expect("the command names only its function's connected tools",
    !!read
    && read.tools.map((t) => t.connection).join() === "bank"
    && Object.keys(read.policy.network_policies).join() === "naive-api,bank"
    && !tools.stdout.includes("api.mailer.test") && !tools.stdout.includes("api.ledger.test")
    && !tools.stdout.includes("accounts:read"),
    tools.stderr || tools.stdout.slice(0, 400));

  // The role's own permission record (EE-311) narrows those tools again, and the command reads it.
  const card = bank({ id: "card", endpoints: [{ host: "api.card.test", port: 443, protocol: "https" }] });
  writeFileSync(ventureFile(dir, "it/connections/card.json"), JSON.stringify(card, null, 2));
  const open = run(["openshell", "--worker", "finance-worker-books", "--api", "api.naive.test:443", "--json"]);
  const bothTools = open.status === 0 ? JSON.parse(open.stdout) as { tools: { connection: string }[] } : null;
  expect("with no permission record the command names every connected connection the function owns",
    !!bothTools && bothTools.tools.map((t) => t.connection).join() === "bank,card", open.stderr || open.stdout.slice(0, 300));
  mkdirSync(ventureFile(dir, "it/permissions"), { recursive: true });
  const permission = ventureFile(dir, "it/permissions/finance-agent.json");
  const configuredRecord = {
    id: "finance-agent", role: "finance-agent", status: "active", activated_by: "Maya", activated_at: "2026-12-07",
    writes: ["decisions/*"], tooling: { connections: ["bank"] },
  };
  writeFileSync(permission, JSON.stringify(configuredRecord, null, 2));
  const narrowed = run(["openshell", "--worker", "finance-worker-books", "--api", "api.naive.test:443", "--json"]);
  const onlyBank = narrowed.status === 0 ? JSON.parse(narrowed.stdout) as { tools: { connection: string }[]; policy: Policy } : null;
  expect("the command names only the connections the role's permission record names",
    !!onlyBank
    && onlyBank.tools.map((t) => t.connection).join() === "bank"
    && Object.keys(onlyBank.policy.network_policies).join() === "naive-api,bank"
    && !narrowed.stdout.includes("api.card.test"),
    narrowed.stderr || narrowed.stdout.slice(0, 400));
  writeFileSync(permission, JSON.stringify({ ...configuredRecord, tooling: { connections: [] } }, null, 2));
  const noTools = run(["openshell", "--worker", "finance-worker-books", "--api", "api.naive.test:443", "--json"]);
  const reachesNone = noTools.status === 0 ? JSON.parse(noTools.stdout) as { tools: { connection: string }[] } : null;
  expect("a role configured to reach no tool reaches none, even where the business has connected one",
    !!reachesNone && reachesNone.tools.length === 0 && !noTools.stdout.includes("api.bank.test"),
    noTools.stderr || noTools.stdout.slice(0, 300));
  rmSync(permission);

  writeFileSync(workerPath, JSON.stringify({ id: "finance-worker-books", role: "finance-agent", status: "proposed", writes: ["decisions/*"] }));
  const proposed = run(["openshell", "--worker", "finance-worker-books", "--api", "api.naive.test:443"]);
  expect("the command refuses a proposed worker", proposed.status === 1 && proposed.stderr.includes("proposed"), proposed.stderr);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passed");
