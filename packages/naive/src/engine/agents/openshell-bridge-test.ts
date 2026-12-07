// The agent host hook and the OpenShell bridge (docs/design/AGENT_STACK_2026-12-01.md sections 6.5 and 6.6).
// A stand-in command runner: activate creates once, suspend stops, resume creates generation 2 and deletes generation 1,
// end deletes, a create that fails halfway deletes what it made,
// a rerun of sync does nothing, a worker wider than its role is refused before any command, and an agent
// cannot cause a create. The bridge never issues a worker token.
//
//   node packages/naive/src/engine/agents/openshell-bridge-test.ts

import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { HostedRefusal, clearHooks, envCommand, hostHook, registerHook } from "../../core/runtime.ts";
import type { CommandResult } from "../../core/runtime.ts";
import { runPromise, runSync } from "../../core/effect/run.ts";
import { ventureFile } from "../../core/venture-paths.ts";
import { deploy, move } from "./workers.ts";
import { openShellAgent, sandboxActions, sandboxOf, syncSandboxes } from "./openshell-bridge.ts";
import type { CommandRunner } from "./openshell-bridge.ts";

const repo = new URL("../../../../..", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 800)}`}`);
  if (!ok) failed++;
};

expect("proposed to active creates", sandboxActions("proposed", "active") === "create");
expect("active to suspended stops", sandboxActions("active", "suspended") === "stop");
expect("suspended to active creates", sandboxActions("suspended", "active") === "create");
expect("ending from active, suspended or proposed deletes", sandboxActions("active", "ended") === "delete" && sandboxActions("suspended", "ended") === "delete" && sandboxActions("proposed", "ended") === "delete");
expect("deploy and a jump the table has no row for do nothing", sandboxActions("absent", "proposed") === null && sandboxActions("active", "proposed") === null && sandboxActions("ended", "ended") === null);

process.env.NAIVE_AGENT_CMD = "echo kept";
expect("a laptop keeps NAIVE_AGENT_CMD", envCommand("NAIVE_AGENT_CMD") === "echo kept");
delete process.env.NAIVE_AGENT_CMD;

const api = { host: "api.naive.test", port: 443 };
type Call = { args: string[]; policy?: string };
const calls: Call[] = [];
const run: CommandRunner = (args) => {
  const policyAt = args.indexOf("--policy");
  const policy = policyAt >= 0 && args[policyAt + 1] ? readFileSync(args[policyAt + 1], "utf8") : undefined;
  calls.push({ args: [...args], policy });
  if (args[0] === "sandbox" && args[1] === "create") {
    const worker = args[args.indexOf("--worker") + 1];
    const generation = args[args.indexOf("--generation") + 1];
    return { status: 0, stdout: `sbx-${worker}-${generation}\n`, stderr: "" };
  }
  return { status: 0, stdout: "", stderr: "" };
};
const creates = (): Call[] => calls.filter((call) => call.args[0] === "sandbox" && call.args[1] === "create");
const refused = (): string => {
  try { runSync(syncSandboxes("/no/such/venture", { api, run })); return ""; }
  catch (error) { return error instanceof HostedRefusal ? error.message : `not a refusal: ${error instanceof Error ? error.message : String(error)}`; }
};

delete process.env.NAIVE_RUNTIME;
clearHooks();
registerHook("agent", openShellAgent(run));
expect("a laptop does not consult a registered agent hook", hostHook("agent") === undefined);
clearHooks();

process.env.NAIVE_RUNTIME = "hosted";
clearHooks();
const hosted = refused();
delete process.env.NAIVE_RUNTIME;
expect("hosted with no agent hook refuses and names the hook", /syncing a worker sandbox/.test(hosted) && hosted.includes('registerHook("agent"') && hosted.includes("NAIVE_RUNTIME=hosted"), hosted);
expect("that refusal runs no command", calls.length === 0, calls);

for (const key of ["MENTURA_READS_AS_OF", "MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_MODEL", "NAIVE_RUNTIME"]) delete process.env[key];
const ws = mkdtempSync(join(tmpdir(), "openshell-bridge-"));
const env: NodeJS.ProcessEnv = { ...process.env, MENTURA_WORKSPACE: ws };
const dir = join(ws, "ventures/lab");
const PERSON = "Ana";

try {
  const made = spawnSync(process.execPath, [join(repo, "packages/naive/src/engine/init-venture.ts"), dir, "lab", "--type", "software-startup"], { encoding: "utf8", env });
  if (made.status !== 0) throw new Error(made.stderr || made.stdout);
  const go = (over: { prover?: CommandRunner; dryRun?: boolean } = {}) => runPromise(syncSandboxes(dir, { api, run, ...over }));

  const proposed = runSync(deploy(dir, { role: "strategy-agent", by: "strategy-agent", sponsor: PERSON, task: "Record what each competitor charges.", writes: ["purpose/competitor/*"] }));
  let agentActivate: unknown = null;
  process.env.MENTURA_ACTOR_ID = "strategy-agent";
  try { runSync(move(dir, proposed.id, { event: "activate", by: "strategy-agent" })); }
  catch (error) { agentActivate = error; }
  delete process.env.MENTURA_ACTOR_ID;
  expect("an agent's activate is refused", agentActivate instanceof Error && /only a person activates/.test(agentActivate.message), String(agentActivate));
  const untouched = await go();
  expect("an agent cannot cause a create", untouched.ok && untouched.applied.length === 0 && creates().length === 0, untouched);

  runSync(move(dir, proposed.id, { event: "activate", by: PERSON }));
  const preview = await go({ dryRun: true });
  expect("a dry run names the create and writes nothing", preview.ok && preview.pending.length === 1 && preview.pending[0]?.action === "create" && preview.pending[0]?.generation === 1 && preview.applied.length === 0 && creates().length === 0 && !existsSync(ventureFile(dir, ".naive/sandboxes.jsonl")), preview);

  const created = await go();
  const first = creates();
  expect("activate creates once, generation 1", created.ok && first.length === 1 && first[0]?.args.includes("--generation") && first[0]?.args[first[0].args.indexOf("--generation") + 1] === "1" && created.applied[0]?.sandbox_id === `sbx-${proposed.id}-1`, { created, first });
  expect("create applies the policy and names the worker token, with no secret",
    calls.some((call) => call.args[0] === "policy" && call.args[1] === "apply")
    && calls.some((call) => call.args[0] === "provider" && call.args.includes("--credential") && call.args[call.args.indexOf("--credential") + 1] === "worker-token")
    && calls.every((call) => !call.args.join(" ").includes("nwt_") && !(call.policy ?? "").includes("nwt_") && !(call.policy ?? "").includes("secret")),
    calls.map((call) => call.args));
  const record = JSON.parse(readFileSync(ventureFile(dir, `operations/workers/${proposed.id}.json`), "utf8")) as { sandbox_id?: unknown; generation?: unknown };
  expect("the sandbox id is not stored on the worker record", record.sandbox_id === undefined && record.generation === undefined, record);

  const afterCreate = calls.length;
  runSync(move(dir, proposed.id, { event: "suspend", by: PERSON }));
  const stopped = await go();
  const stops = calls.slice(afterCreate).filter((call) => call.args[0] === "sandbox" && call.args[1] === "stop");
  expect("suspend stops that sandbox", stopped.ok && stops.length === 1 && stops[0]?.args[2] === `sbx-${proposed.id}-1`, { stopped, stops });

  const afterStop = calls.length;
  runSync(move(dir, proposed.id, { event: "resume", by: PERSON }));
  const resumed = await go();
  const second = creates().slice(1);
  expect("resume creates generation 2", resumed.ok && second.length === 1 && second[0]?.args[second[0].args.indexOf("--generation") + 1] === "2" && resumed.applied[0]?.sandbox_id === `sbx-${proposed.id}-2` && calls.length > afterStop, { resumed, second });

  // The worker model's shortest leak (docs/design/models/hosted-worker/): suspend stops generation 1, resume makes
  // generation 2, and nothing ever deleted generation 1. Resume now deletes the stopped sandbox it replaces.
  const oldDeletes = calls.slice(afterStop).filter((call) => call.args[0] === "sandbox" && call.args[1] === "delete");
  expect("resume deletes the stopped generation 1 sandbox it replaces", oldDeletes.length === 1 && oldDeletes[0]?.args[2] === `sbx-${proposed.id}-1`, oldDeletes.map((call) => call.args));

  const afterResume = calls.length;
  runSync(move(dir, proposed.id, { event: "end", by: PERSON }));
  const ended = await go();
  const deletes = calls.slice(afterResume).filter((call) => call.args[0] === "sandbox" && call.args[1] === "delete");
  expect("end deletes the generation 2 sandbox", ended.ok && deletes.length === 1 && deletes[0]?.args[2] === `sbx-${proposed.id}-2`, { ended, deletes });

  const settled = calls.length;
  const log = readFileSync(ventureFile(dir, ".naive/sandboxes.jsonl"), "utf8");
  const again = await go();
  expect("a rerun of sync does nothing", again.ok && again.applied.length === 0 && again.pending.length === 0 && calls.length === settled && readFileSync(ventureFile(dir, ".naive/sandboxes.jsonl"), "utf8") === log, again);
  const view = runSync(sandboxOf(dir, proposed.id));
  expect("show names no live sandbox and keeps the generation", view.state === "deleted" && view.sandbox_id === null && view.generation === 2, view);

  const shown = spawnSync(process.execPath, [join(repo, "packages/naive/src/interfaces/cli/naive.ts"), "workers", "sandbox", proposed.id, "--json", "--venture", dir], { encoding: "utf8", env });
  const parsed = shown.status === 0 ? JSON.parse(shown.stdout) as { generation?: number; state?: string; sandbox_id?: string | null } : null;
  expect("naive workers sandbox --json prints that view", !!parsed && parsed.generation === 2 && parsed.state === "deleted" && parsed.sandbox_id === null, shown.stdout + shown.stderr);

  const wide = runSync(deploy(dir, { role: "strategy-agent", by: "strategy-agent", sponsor: PERSON, task: "Keep the wider write off the sandbox.", writes: ["purpose/competitor/*"] }));
  runSync(move(dir, wide.id, { event: "activate", by: PERSON }));
  const wideFile = ventureFile(dir, `operations/workers/${wide.id}.json`);
  const wideRecord = JSON.parse(readFileSync(wideFile, "utf8")) as { writes: string[] };
  wideRecord.writes = ["customers/*"];
  writeFileSync(wideFile, JSON.stringify(wideRecord));
  let proverCalled = false;
  const beforeWide = calls.length;
  const refusedWide = await go({ prover: () => { proverCalled = true; return { status: 0, stdout: "", stderr: "" }; } });
  expect("a worker wider than its role is refused before any command", !refusedWide.ok && !proverCalled && calls.length === beforeWide && refusedWide.errors.some((error) => error.worker === wide.id && /outside/.test(error.error)), refusedWide);

  expect("the bridge issues no worker token", !existsSync(ventureFile(dir, ".naive/worker-tokens.json")));

  const proved = runSync(deploy(dir, { role: "strategy-agent", by: "strategy-agent", sponsor: PERSON, task: "Hold the prover.", writes: ["purpose/competitor/*"] }));
  runSync(move(dir, proved.id, { event: "activate", by: PERSON }));
  const beforeProver = calls.length;
  const proverNo = await go({ prover: () => ({ status: 1, stdout: "", stderr: "wider than the boundary" } satisfies CommandResult) });
  expect("a policy the prover refuses creates nothing", !proverNo.ok && calls.length === beforeProver && proverNo.errors.some((error) => error.worker === proved.id && /boundary/.test(error.error)), proverNo);
  const proverYes = await go({ prover: () => ({ status: 0, stdout: "", stderr: "" }) });
  const provedCreates = creates().filter((call) => call.args.includes(proved.id));
  expect("a prover pass then creates that worker once, at generation 1", proverYes.applied.some((row) => row.worker === proved.id && row.action === "create" && row.generation === 1) && provedCreates.length === 1 && calls.length > beforeProver, { proverYes, provedCreates });

  // The model's other leak: openshell made the sandbox, then policy apply failed. The hook threw, the bridge logged
  // nothing, and the next sync made a second sandbox while the first kept running. The hook now deletes what it made.
  const halfCalls: Call[] = [];
  let applyFails = true;
  let halfMade = 0;
  const halfRun: CommandRunner = (args) => {
    halfCalls.push({ args: [...args] });
    if (args[0] === "sandbox" && args[1] === "create") { halfMade++; return { status: 0, stdout: `half-${halfMade}\n`, stderr: "" }; }
    if (args[0] === "policy" && args[1] === "apply" && applyFails) { applyFails = false; return { status: 1, stdout: "", stderr: "apply failed" }; }
    return { status: 0, stdout: "", stderr: "" };
  };
  const half = runSync(deploy(dir, { role: "strategy-agent", by: "strategy-agent", sponsor: PERSON, task: "Survive a failed policy apply.", writes: ["purpose/competitor/*"] }));
  runSync(move(dir, half.id, { event: "activate", by: PERSON }));
  const failedOnce = await runPromise(syncSandboxes(dir, { api, run: halfRun }));
  const retried = await runPromise(syncSandboxes(dir, { api, run: halfRun }));
  const halfDeletes = halfCalls.filter((call) => call.args[0] === "sandbox" && call.args[1] === "delete").map((call) => call.args[2]);
  expect("a create that fails after openshell made the sandbox deletes that sandbox", !failedOnce.ok && halfDeletes.includes("half-1"), { failedOnce, halfDeletes });
  const alive = Array.from({ length: halfMade }, (_, i) => `half-${i + 1}`).filter((id) => !halfDeletes.includes(id));
  expect("the retry then leaves exactly one sandbox for that worker, the second", retried.applied.some((row) => row.worker === half.id && row.sandbox_id === "half-2") && alive.length === 1 && alive[0] === "half-2", { retried, alive, halfDeletes });

  process.env.NAIVE_RUNTIME = "hosted";
  const seen: string[] = [];
  registerHook("agent", {
    create(spec) { seen.push(`${spec.worker}:${spec.generation}`); return { sandbox_id: `hook-${spec.worker}` }; },
    stop() { return { ok: true as const }; },
    delete() { return { ok: true as const }; },
  });
  const hooked = runSync(deploy(dir, { role: "strategy-agent", by: "strategy-agent", sponsor: PERSON, task: "Use the host hook.", writes: ["purpose/competitor/*"] }));
  runSync(move(dir, hooked.id, { event: "activate", by: PERSON }));
  const beforeHook = calls.length;
  const hostedSync = await runPromise(syncSandboxes(dir, { api }));
  expect("hosted sync drives the registered agent hook and not the laptop runner", hostedSync.applied.some((row) => row.worker === hooked.id && row.sandbox_id === `hook-${hooked.id}`) && seen.includes(`${hooked.id}:1`) && calls.length === beforeHook, { hostedSync, seen });
  delete process.env.NAIVE_RUNTIME;
  clearHooks();

  const quiet = spawnSync(process.execPath, [join(repo, "packages/naive/src/interfaces/cli/naive.ts"), "workers", "sandbox", "sync", "--api", "api.naive.test:443", "--dry-run", "--json", "--venture", dir], { encoding: "utf8", env });
  const quietReport = quiet.stdout ? JSON.parse(quiet.stdout) as { pending?: unknown[]; applied?: unknown[]; errors?: { error: string }[] } : null;
  expect("naive workers sandbox sync --dry-run applies nothing, and the wider worker is still refused", quiet.status === 1 && quietReport?.pending?.length === 0 && quietReport?.applied?.length === 0 && !!quietReport?.errors?.some((error) => /outside/.test(error.error)), quiet.stdout + quiet.stderr);
}
catch (error) { expect("the test ran", false, error instanceof Error ? error.stack ?? error.message : String(error)); }
finally {
  delete process.env.NAIVE_RUNTIME;
  clearHooks();
  rmSync(ws, { recursive: true, force: true });
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("all passed");
