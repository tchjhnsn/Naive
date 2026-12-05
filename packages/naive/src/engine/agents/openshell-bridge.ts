// The OpenShell bridge (docs/design/AGENT_STACK_2026-12-01.md sections 6.4, 6.5 and 6.6, build step 3).
// The bridge is the only new component. It reads a worker's status changes from provenance, maps each one
// with sandboxActions, and drives the agent host hook. OpenShell is one implementation of that hook.
// Naive names no vendor in the hook.
//
//   sandboxActions(before, after)     the action the worker kind's table implies, or null
//   syncSandboxes(dir, opts)          apply every pending action once; --dry-run writes nothing
//   sandboxOf(dir, id)                the sandbox id and generation recorded for one worker
//   openShellAgent(run)              the hook that calls the openshell CLI through `run`
//
// The sandbox id and its generation are lines in .naive/sandboxes.jsonl. They are never fields of the
// worker record. A rerun applies a provenance line once, because the log names that line.
// Create runs policyFor first. A worker wider than its role is refused and no command runs.
// When openshell-prover is on PATH, create runs `openshell-prover check <policy> --boundary <boundary>`
// before the hook. A refusal creates nothing.
// The naive-api provider's credential is the worker token a person already issued. This module never
// issues one. Suspend and end revoke tokens on the worker command, which is workers.ts.
// Hosted, with no agent hook registered, sync refuses with missingHook. A laptop uses openShellAgent,
// and NAIVE_AGENT_CMD is left as it is.
//
// Not built: proposals as decisions (step 4), MCP rules (step 5), connection providers (step 6).

import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Effect, Option } from "effect";
import { readBlobEffect } from "../../core/blobs.ts";
import { NotFound, Refused } from "../../core/effect/errors.ts";
import type { NaiveError } from "../../core/effect/errors.ts";
import { readJson, VentureFs } from "../../core/effect/fs.ts";
import { entriesEffect } from "../../core/provenance.ts";
import type { Entry } from "../../core/provenance.ts";
import { type AgentHook, type CommandResult, HostedRefusal, hostHook, isHosted, missingHook } from "../../core/runtime.ts";
import { ventureFile } from "../../core/venture-paths.ts";
import { nowIso } from "../../platform/clock.ts";
import { policyFor, policyYaml } from "../runtime-policy.ts";
import type { Provider } from "../runtime-policy.ts";
import { WORKERS, roleReach } from "./reach.ts";
import { STATUSES, eventBetween, worker } from "../kinds/worker.ts";
import type { Phase, WorkerStatus } from "../kinds/worker.ts";

/** Where a venture records sandbox ids. Not a record, and not a field of the worker. */
export const SANDBOX_LOG = ".naive/sandboxes.jsonl";

export type SandboxAction = "create" | "stop" | "delete";
export type SandboxState = "none" | "running" | "stopped" | "deleted";

export type SandboxView = {
  readonly worker: string;
  readonly sandbox_id: string | null;
  readonly generation: number;
  readonly state: SandboxState;
};

export type SandboxLogLine = {
  readonly at: string;
  readonly worker: string;
  readonly action: SandboxAction;
  readonly sandbox_id: string | null;
  readonly generation: number;
  readonly from: string;
  readonly to: string;
  /** The provenance line this action applied, so a rerun skips it. */
  readonly provenance: string;
};

export type CommandRunner = (args: readonly string[], input?: string) => CommandResult | Promise<CommandResult>;

export type SyncOptions = {
  readonly api: { readonly host: string; readonly port: number };
  readonly model?: { readonly host: string; readonly port: number };
  readonly dryRun?: boolean;
  /** The openshell CLI. Tests pass a stand-in. The laptop default spawns `openshell`. */
  readonly run?: CommandRunner;
  /** The prover. Tests pass a stand-in. The default runs openshell-prover when it is on PATH, and skips it when it is not. */
  readonly prover?: CommandRunner;
};

export type SyncItem = {
  readonly worker: string;
  readonly action: SandboxAction;
  readonly sandbox_id: string | null;
  readonly generation: number;
  readonly from: string;
  readonly to: string;
};

export type SyncReport = {
  readonly ok: boolean;
  readonly dry_run: boolean;
  readonly applied: readonly SyncItem[];
  readonly pending: readonly SyncItem[];
  readonly errors: readonly { readonly worker: string; readonly error: string }[];
};

const ACTIONS: readonly SandboxAction[] = ["create", "stop", "delete"];

/** States a grants-reach event moves a worker into. Create is that arrival. Read from the table. */
const REACHED: ReadonlySet<Phase> = new Set(worker.moves.flatMap((move) => {
  if (worker.events[move.on].refuse_rule !== "grants-reach" || move.to === "same") return [];
  return [move.to];
}));

/**
 * The sandbox action for one status change, read from the worker kind's table.
 * Arriving through a grants-reach event creates. Leaving that state for another open state stops.
 * Arriving at an absorbing state deletes. Anything else, including a pair the table has no row for, is nothing.
 * Whether a sandbox exists is the caller's: a delete with no sandbox id does not call the hook.
 */
export function sandboxActions(before: Phase, after: Phase): SandboxAction | null {
  if (before === after) return null;
  const event = eventBetween(before, after);
  if (!event) return null;
  if (worker.states[after].absorbing) return "delete";
  if (worker.events[event].refuse_rule === "grants-reach") return "create";
  if (REACHED.has(before) && worker.states[after].stage === "open") return "stop";
  return null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isStatus(value: unknown): value is WorkerStatus {
  return typeof value === "string" && STATUSES.some((status) => status === value);
}

function isAction(value: unknown): value is SandboxAction {
  return typeof value === "string" && ACTIONS.some((action) => action === value);
}

function blank(id: string): SandboxView {
  return { worker: id, sandbox_id: null, generation: 0, state: "none" };
}

/** `host:port` as the sync command takes it. policyFor refuses a host that is not a hostname. */
export function parseEndpoint(raw: string): { host: string; port: number } | null {
  const colon = raw.lastIndexOf(":");
  if (colon <= 0) return null;
  const host = raw.slice(0, colon);
  const port = Number(raw.slice(colon + 1));
  if (!host || host.startsWith("-") || !Number.isInteger(port)) return null;
  return { host, port };
}

function lineKey(entry: Entry): string {
  const hash = Reflect.get(entry, "hash");
  if (typeof hash === "string" && hash.length > 0) return hash;
  const seq = Reflect.get(entry, "seq");
  if (typeof seq === "number") return `seq:${seq}:${entry.entity}`;
  return `${entry.sha256 ?? ""}:${entry.at ?? ""}:${entry.entity}`;
}

function statusOf(bytes: Buffer): WorkerStatus | null {
  let parsed: unknown;
  try { parsed = JSON.parse(bytes.toString("utf8")); } catch { return null; }
  if (!isRecord(parsed) || !isStatus(parsed.status)) return null;
  return parsed.status;
}

type Transition = {
  readonly key: string;
  readonly worker: string;
  readonly before: Phase;
  readonly after: WorkerStatus;
  readonly person: boolean;
};

function transitionsOf(entries: readonly Entry[], blob: (_sha: string) => Buffer | null): { transitions: Transition[]; missing: string[] } {
  const last = new Map<string, Phase>();
  const transitions: Transition[] = [];
  const missing: string[] = [];
  const prefix = `${WORKERS}/`;
  for (const entry of entries) {
    if (!entry.entity.startsWith(prefix) || !entry.entity.endsWith(".json")) continue;
    const id = entry.entity.slice(prefix.length, -".json".length);
    if (!entry.sha256) { missing.push(id); continue; }
    const bytes = blob(entry.sha256);
    if (!bytes) { missing.push(id); continue; }
    const status = statusOf(bytes);
    if (!status) { missing.push(id); continue; }
    const before = last.get(id) ?? "absent";
    last.set(id, status);
    if (before === status) continue;
    transitions.push({ key: lineKey(entry), worker: id, before, after: status, person: entry.agent?.kind === "person" });
  }
  return { transitions, missing };
}

function parseLine(value: unknown): SandboxLogLine | null {
  if (!isRecord(value) || typeof value.worker !== "string" || !isAction(value.action)) return null;
  if (typeof value.provenance !== "string" || typeof value.generation !== "number") return null;
  const rawId = value.sandbox_id;
  let sandboxId: string | null;
  if (typeof rawId === "string") sandboxId = rawId;
  else if (rawId === null) sandboxId = null;
  else return null;
  return {
    at: typeof value.at === "string" ? value.at : "",
    worker: value.worker,
    action: value.action,
    sandbox_id: sandboxId,
    generation: value.generation,
    from: typeof value.from === "string" ? value.from : "",
    to: typeof value.to === "string" ? value.to : "",
    provenance: value.provenance,
  };
}

function fold(view: SandboxView, line: SandboxLogLine): SandboxView {
  if (line.action === "create" && line.sandbox_id) {
    return { worker: view.worker, sandbox_id: line.sandbox_id, generation: line.generation, state: "running" };
  }
  if (line.action === "stop") {
    return { worker: view.worker, sandbox_id: line.sandbox_id ?? view.sandbox_id, generation: line.generation || view.generation, state: "stopped" };
  }
  if (line.action === "delete" && line.sandbox_id) {
    return { worker: view.worker, sandbox_id: null, generation: line.generation || view.generation, state: "deleted" };
  }
  return view;
}

function viewsOf(lines: readonly SandboxLogLine[]): Map<string, SandboxView> {
  const views = new Map<string, SandboxView>();
  for (const line of lines) {
    const current = views.get(line.worker) ?? blank(line.worker);
    views.set(line.worker, fold(current, line));
  }
  return views;
}

type WorkerFile = { readonly id: string; readonly status: WorkerStatus; readonly role: string; readonly writes: readonly string[] };

function parseWorker(value: unknown): WorkerFile | null {
  if (!isRecord(value) || typeof value.id !== "string" || typeof value.role !== "string" || !isStatus(value.status)) return null;
  if (!Array.isArray(value.writes) || value.writes.some((glob) => typeof glob !== "string")) return null;
  const writes: string[] = [];
  for (const glob of value.writes) if (typeof glob === "string") writes.push(glob);
  return { id: value.id, status: value.status, role: value.role, writes };
}

/** One direct write. Temp policy files for the prover and the openshell CLI. */
function writeTemp(path: string, text: string): void {
  writeFileSync(path, text);
}

function commandError(result: CommandResult, what: string): string | null {
  if (result.status === 0 && !result.error) return null;
  const detail = (result.stderr || result.stdout || (result.error ? result.error.message : "")).trim();
  return detail ? `${what}: ${detail}` : what;
}

function spawnOpenShell(args: readonly string[], input?: string): CommandResult {
  const result = spawnSync("openshell", [...args], { input, encoding: "utf8", maxBuffer: 1 << 22 });
  return { status: result.status, stdout: result.stdout ?? "", stderr: result.stderr ?? "", ...(result.error ? { error: result.error } : {}) };
}

function enoent(error: Error | undefined): boolean {
  return !!error && "code" in error && error.code === "ENOENT";
}

/** null when the policy is inside the boundary or the prover is not installed. A string when it is refused. */
async function prove(policy: string, boundary: string, injected: CommandRunner | undefined): Promise<string | null> {
  const dir = mkdtempSync(join(tmpdir(), "naive-sandbox-policy-"));
  const policyPath = join(dir, "policy.yaml");
  const boundaryPath = join(dir, "boundary.yaml");
  try {
    writeTemp(policyPath, policy);
    writeTemp(boundaryPath, boundary);
    let result: CommandResult | "skip";
    if (injected) result = await injected(["check", policyPath, "--boundary", boundaryPath]);
    else {
      const probe = spawnSync("openshell-prover", ["check", "--help"], { encoding: "utf8" });
      if (enoent(probe.error)) result = "skip";
      else {
        const ran = spawnSync("openshell-prover", ["check", policyPath, "--boundary", boundaryPath], { encoding: "utf8" });
        result = { status: ran.status, stdout: ran.stdout ?? "", stderr: ran.stderr ?? "", ...(ran.error ? { error: ran.error } : {}) };
      }
    }
    if (result === "skip") return null;
    return commandError(result, "openshell-prover check --boundary refused the policy");
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

/**
 * The OpenShell implementation of the agent hook. `run` is the openshell CLI.
 * create writes the policy, then `sandbox create`, `policy apply` and `provider attach`.
 * The credential argument is the provider's name (`worker-token`), never the token.
 */
export function openShellAgent(run: CommandRunner): AgentHook {
  return {
    async create(spec) {
      const dir = mkdtempSync(join(tmpdir(), "naive-sandbox-"));
      const path = join(dir, "policy.yaml");
      try {
        writeTemp(path, spec.policy_yaml);
        const created = await run(["sandbox", "create", "--worker", spec.worker, "--generation", String(spec.generation), "--policy", path]);
        const failed = commandError(created, "openshell sandbox create failed");
        if (failed) throw new Error(failed);
        const id = created.stdout.trim().split(/\s+/)[0] ?? "";
        if (!id) throw new Error("openshell sandbox create printed no sandbox id");
        const applied = await run(["policy", "apply", id, "--policy", path]);
        const applyFailed = commandError(applied, "openshell policy apply failed");
        if (applyFailed) throw new Error(applyFailed);
        for (const provider of spec.providers) {
          const attached = await run(["provider", "attach", id, "--name", provider.name, "--credential", provider.credential]);
          const attachFailed = commandError(attached, `openshell provider attach ${provider.name} failed`);
          if (attachFailed) throw new Error(attachFailed);
        }
        return { sandbox_id: id };
      } finally {
        rmSync(dir, { recursive: true, force: true });
      }
    },
    async stop(sandboxId) {
      const result = await run(["sandbox", "stop", sandboxId]);
      const failed = commandError(result, "openshell sandbox stop failed");
      if (failed) throw new Error(failed);
      return { ok: true };
    },
    async delete(sandboxId) {
      const result = await run(["sandbox", "delete", sandboxId]);
      const failed = commandError(result, "openshell sandbox delete failed");
      if (failed) throw new Error(failed);
      return { ok: true };
    },
  };
}

function providerNames(providers: readonly Provider[]): { name: string; credential: string }[] {
  return providers.map((provider) => ({ name: provider.name, credential: provider.credential }));
}

async function callHook(hook: AgentHook, action: SandboxAction, spec: Parameters<AgentHook["create"]>[0] | null, sandboxId: string | null): Promise<{ sandbox_id: string | null; error: string | null }> {
  try {
    if (action === "create") {
      if (!spec) return { sandbox_id: null, error: "create had no policy" };
      const created = await hook.create(spec);
      if (!created.sandbox_id) return { sandbox_id: null, error: "create returned no sandbox id" };
      return { sandbox_id: created.sandbox_id, error: null };
    }
    if (!sandboxId) return { sandbox_id: null, error: null };
    if (action === "stop") await hook.stop(sandboxId);
    else await hook.delete(sandboxId);
    return { sandbox_id: sandboxId, error: null };
  } catch (error) {
    return { sandbox_id: null, error: error instanceof Error ? error.message : String(error) };
  }
}

/** The one append to the sandbox log. */
const appendLog = (path: string, line: SandboxLogLine) => Effect.gen(function* () {
  const fs = yield* VentureFs;
  yield* fs.append(path, JSON.stringify(line) + "\n");
});

function item(transition: Transition, action: SandboxAction, sandboxId: string | null, generation: number): SyncItem {
  return { worker: transition.worker, action, sandbox_id: sandboxId, generation, from: transition.before, to: transition.after };
}

/**
 * Applies every sandbox action the provenance log has not yet recorded.
 * Dry-run returns the actions and writes nothing. A worker whose create is refused blocks its later actions.
 * Hosted, with no agent hook, this fails with the missingHook refusal.
 */
export const syncSandboxes = (dir: string, opts: SyncOptions): Effect.Effect<SyncReport, NaiveError | HostedRefusal, "naive/VentureFs"> => Effect.gen(function* () {
  const found = isHosted() ? hostHook("agent") : openShellAgent(opts.run ?? spawnOpenShell);
  if (!found) return yield* Effect.fail(missingHook("syncing a worker sandbox", "agent", "it creates, stops and deletes a worker sandbox"));
  const hook: AgentHook = found;
  const fs = yield* VentureFs;
  const venturePath = ventureFile(dir, "venture.json");
  if (!(yield* fs.exists(venturePath))) return yield* new NotFound({ what: "venture.json", path: "venture.json" });
  const venture = yield* readJson(venturePath);
  if (!isRecord(venture) || typeof venture.id !== "string") return yield* new Refused({ rule: "sandbox", message: "venture.json has no id" });
  const entries = (yield* fs.exists(ventureFile(dir, "provenance.jsonl"))) ? yield* entriesEffect(dir) : [];
  const blobs = new Map<string, Buffer>();
  for (const entry of entries) {
    if (!entry.sha256 || blobs.has(entry.sha256)) continue;
    const loaded = yield* Effect.option(readBlobEffect(dir, entry.sha256));
    if (Option.isSome(loaded)) blobs.set(entry.sha256, loaded.value);
  }
  const { transitions, missing } = transitionsOf(entries, (sha) => blobs.get(sha) ?? null);
  const logPath = ventureFile(dir, SANDBOX_LOG);
  const text = (yield* fs.exists(logPath)) ? yield* fs.readText(logPath) : "";
  const lines: SandboxLogLine[] = [];
  for (const row of text.split("\n")) {
    if (!row.trim()) continue;
    let parsed: unknown;
    try { parsed = JSON.parse(row); } catch { return yield* new Refused({ rule: "sandbox", message: `${SANDBOX_LOG} has a line that is not JSON` }); }
    const line = parseLine(parsed);
    if (!line) return yield* new Refused({ rule: "sandbox", message: `${SANDBOX_LOG} has a line this bridge cannot read` });
    lines.push(line);
  }
  const appliedKeys = new Set(lines.map((line) => line.provenance));
  const views = viewsOf(lines);
  const applied: SyncItem[] = [];
  const pending: SyncItem[] = [];
  const errors: { worker: string; error: string }[] = [];
  const blocked = new Set<string>(missing);
  for (const id of missing) errors.push({ worker: id, error: `${id} has a provenance line whose record bytes are missing, so its sandbox was not changed` });
  const dry = opts.dryRun === true;
  for (const transition of transitions) {
    if (appliedKeys.has(transition.key) || blocked.has(transition.worker)) continue;
    const action = sandboxActions(transition.before, transition.after);
    if (!action) continue;
    const view = views.get(transition.worker) ?? blank(transition.worker);
    if (action === "delete" && !view.sandbox_id) {
      if (!dry) {
        const line: SandboxLogLine = { at: nowIso(), worker: transition.worker, action, sandbox_id: null, generation: view.generation, from: transition.before, to: transition.after, provenance: transition.key };
        yield* appendLog(logPath, line);
        lines.push(line);
      }
      appliedKeys.add(transition.key);
      continue;
    }
    if (action === "stop" && !view.sandbox_id) {
      blocked.add(transition.worker);
      errors.push({ worker: transition.worker, error: `${transition.worker} would stop a sandbox, and it has none` });
      continue;
    }
    let spec: Parameters<AgentHook["create"]>[0] | null = null;
    let generation = view.generation;
    if (action === "create") {
      generation = view.generation + 1;
      if (!transition.person) {
        blocked.add(transition.worker);
        errors.push({ worker: transition.worker, error: `only a person activates ${transition.worker}, so no sandbox is created` });
        continue;
      }
      const file = ventureFile(dir, `${WORKERS}/${transition.worker}.json`);
      if (!(yield* fs.exists(file))) {
        blocked.add(transition.worker);
        errors.push({ worker: transition.worker, error: `no worker ${transition.worker}` });
        continue;
      }
      // The file may already have moved on. The transition is the moment it became active, and writes do not change, so the policy is asked as active.
      const record = parseWorker(yield* readJson(file));
      if (!record) {
        blocked.add(transition.worker);
        errors.push({ worker: transition.worker, error: `${transition.worker} is not a worker record` });
        continue;
      }
      const roleWrites = roleReach(record.role, dir);
      if (!roleWrites) {
        blocked.add(transition.worker);
        errors.push({ worker: transition.worker, error: `${record.role} is not a role an agent is deployed as` });
        continue;
      }
      const mapped = policyFor({
        worker: { id: record.id, status: "active", role: record.role, writes: record.writes },
        roleWrites, venture: venture.id, api: opts.api, ...(opts.model ? { model: opts.model } : {}),
      });
      if (!mapped.ok) {
        blocked.add(transition.worker);
        errors.push({ worker: transition.worker, error: mapped.error });
        continue;
      }
      const yaml = policyYaml(mapped.policy);
      const boundaryYaml = policyYaml(mapped.boundary);
      const refused = yield* Effect.promise(() => prove(yaml, boundaryYaml, opts.prover));
      if (refused) {
        blocked.add(transition.worker);
        errors.push({ worker: transition.worker, error: refused });
        continue;
      }
      spec = {
        worker: record.id,
        generation,
        policy: mapped.policy,
        boundary: mapped.boundary,
        policy_yaml: yaml,
        boundary_yaml: boundaryYaml,
        providers: providerNames(mapped.providers),
      };
    }
    const planned = item(transition, action, action === "create" ? null : view.sandbox_id, generation);
    if (dry) {
      pending.push(planned);
      views.set(transition.worker, fold(view, {
        at: "", worker: transition.worker, action, sandbox_id: action === "create" ? "dry-run" : view.sandbox_id,
        generation, from: transition.before, to: transition.after, provenance: transition.key,
      }));
      appliedKeys.add(transition.key);
      continue;
    }
    const ran = yield* Effect.promise(() => callHook(hook, action, spec, view.sandbox_id));
    if (ran.error) {
      blocked.add(transition.worker);
      errors.push({ worker: transition.worker, error: ran.error });
      continue;
    }
    const sandboxId = action === "create" ? ran.sandbox_id : view.sandbox_id;
    const line: SandboxLogLine = {
      at: nowIso(), worker: transition.worker, action, sandbox_id: action === "delete" ? sandboxId : sandboxId,
      generation, from: transition.before, to: transition.after, provenance: transition.key,
    };
    yield* appendLog(logPath, line);
    views.set(transition.worker, fold(view, line));
    appliedKeys.add(transition.key);
    applied.push(item(transition, action, sandboxId, generation));
  }
  return { ok: errors.length === 0, dry_run: dry, applied, pending, errors };
});

/** The sandbox recorded for one worker. A worker with no line has none. */
export const sandboxOf = (dir: string, id: string): Effect.Effect<SandboxView, NaiveError, "naive/VentureFs"> => Effect.gen(function* () {
  const fs = yield* VentureFs;
  const file = ventureFile(dir, `${WORKERS}/${id}.json`);
  if (!(yield* fs.exists(file))) return yield* new NotFound({ what: `worker ${id}`, path: `${WORKERS}/${id}.json` });
  const logPath = ventureFile(dir, SANDBOX_LOG);
  if (!(yield* fs.exists(logPath))) return blank(id);
  const text = yield* fs.readText(logPath);
  let view = blank(id);
  for (const row of text.split("\n")) {
    if (!row.trim()) continue;
    let parsed: unknown;
    try { parsed = JSON.parse(row); } catch { return yield* new Refused({ rule: "sandbox", message: `${SANDBOX_LOG} has a line that is not JSON` }); }
    const line = parseLine(parsed);
    if (!line) return yield* new Refused({ rule: "sandbox", message: `${SANDBOX_LOG} has a line this bridge cannot read` });
    if (line.worker === id) view = fold(view, line);
  }
  return view;
});
