// policyFor (packages/naive/src/engine/runtime-policy.ts): an active worker becomes an OpenShell
// 0.1.11 sandbox policy, a PUT outside its writes is absent, every allow in the policy is an allow
// in the role boundary, a worker that is not active or that writes outside its role is refused,
// and two runs print the same bytes. When openshell-prover is on PATH it checks the pair.
//
//   node packages/naive/src/engine/runtime-policy-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ventureFile } from "../core/venture-paths.ts";
import { policyFor, policyYaml } from "./runtime-policy.ts";
import type { Policy, PolicyFor, PolicyInput } from "./runtime-policy.ts";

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
  writeFileSync(workerPath, JSON.stringify({ id: "finance-worker-books", role: "finance-agent", status: "proposed", writes: ["decisions/*"] }));
  const proposed = run(["openshell", "--worker", "finance-worker-books", "--api", "api.naive.test:443"]);
  expect("the command refuses a proposed worker", proposed.status === 1 && proposed.stderr.includes("proposed"), proposed.stderr);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passed");
