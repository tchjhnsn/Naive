// Where Naive runs: on a founder's laptop (the default) or on a host (NAIVE_RUNTIME=hosted). This is the one
// place that reads NAIVE_RUNTIME.
//
// A hosted run reaches nothing outside the tenant. It spawns no command an environment variable names, runs no
// shell, reads no harness transcripts and runs no git. The host registers a function at start for each thing it
// does provide, and every feature that needs one it did not register refuses with a HostedRefusal that names
// the feature and why. On a laptop none of this is consulted: hooks are ignored and every path runs as before.
//
// Hooks:
//   judge     stands in for NAIVE_JUDGE_CMD: (args, input) => { status, stdout, stderr }, or a promise of it
//   site      stands in for NAIVE_SITE_CMD, the same shape
//   trace     stands in for NAIVE_TRACE_CMD, the same shape
//   sandbox   runs a handoff's bash done-criterion: (command, { cwd, env }) => { status, stdout, stderr }, or a promise of it;
//             env holds NAIVE_VENTURE, the business folder the criterion checks
//   git       a git working copy: (args, opts) => { status, stdout, stderr }, answered at once (the same shape as spawnSync)
//   sql       the host's SQL client for durable work on durable.engine postgres: () => an effect/sql SqlClient, or a promise of
//             it. The host owns the pool and its driver (@effect/sql-pg), so Naive depends on no database driver (EE-161).
//   agent     what runs an agent here. Either shape, or one object that is both:
//             { loop: true, budget? } says Naive's own reasoning loop runs a workflow's generate steps
//             (packages/naive/src/engine/agents/loop.ts), which is how a hosted or headless run with no
//             NAIVE_AGENT_CMD runs one; and
//             creates, stops and deletes one worker's sandbox: { create(spec), stop(sandboxId), delete(sandboxId) },
//             each a result or a promise of one. No environment variable. A laptop with no hook keeps NAIVE_AGENT_CMD.
//             OpenShell is one implementation of this hook, registered by a host or used by the bridge on a laptop.
//             spec carries the worker id, the policy and boundary, and provider names, and never a secret value.
//             A create that fails after its sandbox exists deletes that sandbox before it throws, because the bridge
//             logs only a create that returned, and the next sync creates again.
// Imports nothing in the repository.

import { spawnSync, type SpawnSyncOptions } from "node:child_process";
import type { SqlClient } from "effect/sql/SqlClient";
import type { Act, SignedAct } from "./signing.ts";

/** Whether this process runs hosted: NAIVE_RUNTIME=hosted. */
export const isHosted = (): boolean => process.env.NAIVE_RUNTIME === "hosted";

export type CommandResult = { status: number | null; stdout: string; stderr: string; error?: Error };
export type CommandHook = (args: string[], input?: string) => CommandResult | Promise<CommandResult>;
export type SandboxHook = (command: string, opts: { cwd: string, env?: Record<string, string> }) => CommandResult | Promise<CommandResult>;
export type GitHook = (args: string[], opts?: SpawnSyncOptions) => CommandResult;
export type SqlHook = () => SqlClient | Promise<SqlClient>;

/** What `create` is given. The policy and boundary are the objects `policyFor` returned. Names only, never a secret. */
export type AgentSandboxSpec = {
  readonly worker: string;
  readonly generation: number;
  readonly policy: unknown;
  readonly boundary: unknown;
  /** The canonical YAML of `policy`, so an implementation does not render it a second way. */
  readonly policy_yaml: string;
  readonly boundary_yaml: string;
  readonly providers: readonly { readonly name: string; readonly credential: string }[];
};
export type AgentCreateResult = { readonly sandbox_id: string };
export type AgentDone = { readonly ok: true };
/** One shape of the `agent` hook: a worker's sandbox. Each method returns a result or a promise of one. */
export type AgentSandboxHook = {
  create(spec: AgentSandboxSpec): AgentCreateResult | Promise<AgentCreateResult>;
  stop(sandboxId: string): AgentDone | Promise<AgentDone>;
  delete(sandboxId: string): AgentDone | Promise<AgentDone>;
};
/**
 * The other shape: a host saying that Naive's own reasoning loop runs the agent's steps
 * (packages/naive/src/engine/agents/loop.ts). It carries no method, because the loop is an Effect in this process
 * that the runner runs itself, in the venture's own services and span; the hook is how a host says a run with no
 * NAIVE_AGENT_CMD uses the loop, and `budget` caps the model calls one step may make.
 */
export type AgentLoopHook = { readonly loop: true; readonly budget?: number };
/** The `agent` host hook: a worker's sandbox, the reasoning loop, or one object that is both. */
export type AgentHook = AgentSandboxHook | AgentLoopHook | (AgentSandboxHook & AgentLoopHook);

/** The sandbox half of a registered agent hook, or undefined when the host registered the loop alone. */
export const sandboxHook = (hook: AgentHook | undefined): AgentSandboxHook | undefined =>
  (hook !== undefined && typeof Reflect.get(hook, "create") === "function" ? hook as AgentSandboxHook : undefined);
/** Whether the registered agent hook says the reasoning loop runs the agent's steps. */
export const loopHook = (hook: AgentHook | undefined): AgentLoopHook | undefined =>
  (hook !== undefined && Reflect.get(hook, "loop") === true ? hook as AgentLoopHook : undefined);

/**
 * The `signer` hook (docs/design/SIGNED_IDENTITY_2026-12-08.md): signs one act with one of the keys named, which the
 * business has for the act's holder, and returns null when the host holds none of them. The private key stays with the
 * host. A laptop with no hook signs from the key store outside the business (packages/naive/src/platform/key-store.ts).
 */
export type SignerHook = (act: Act, keys: readonly string[]) => SignedAct | null | Promise<SignedAct | null>;
export type Hooks = { judge: CommandHook; site: CommandHook; trace: CommandHook; sandbox: SandboxHook; git: GitHook; sql: SqlHook; agent: AgentHook; signer: SignerHook };
export type HookName = keyof Hooks;

/** The hooks a host can register, and the environment variable each stands in for (null when none does). */
export const HOOKS = Object.freeze({ judge: "NAIVE_JUDGE_CMD", site: "NAIVE_SITE_CMD", trace: "NAIVE_TRACE_CMD", sandbox: null, git: null, sql: null, agent: null, signer: null });

const registered: { [K in HookName]: Hooks[K] | undefined } = { judge: undefined, site: undefined, trace: undefined, sandbox: undefined, git: undefined, sql: undefined, agent: undefined, signer: undefined };

function isAgentHook(fn: unknown): fn is AgentHook {
  if (typeof fn !== "object" || fn === null) return false;
  const sandbox = typeof Reflect.get(fn, "create") === "function"
    && typeof Reflect.get(fn, "stop") === "function"
    && typeof Reflect.get(fn, "delete") === "function";
  return sandbox || Reflect.get(fn, "loop") === true;
}

/** Registers a host hook. A hosted host calls this at start, the way it registers connectors. */
export function registerHook<K extends HookName>(name: K, fn: Hooks[K]): void {
  if (!(name in HOOKS)) throw new Error(`no host hook ${name}: the hooks are ${Object.keys(HOOKS).join(", ")}`);
  if (name === "agent") {
    if (!isAgentHook(fn)) throw new Error("the agent hook is { create, stop, delete }, { loop: true }, or one object that is both");
    registered.agent = fn;
    return;
  }
  if (typeof fn !== "function") throw new Error(`the ${name} hook is a function`);
  registered[name] = fn;
}

/** Removes every registered hook (tests). */
export function clearHooks(): void {
  registered.judge = registered.site = registered.trace = undefined;
  registered.sandbox = undefined;
  registered.git = undefined;
  registered.sql = undefined;
  registered.agent = undefined;
  registered.signer = undefined;
}

/** The hook the host registered, when hosted. Undefined on a laptop, so laptop code never sees one. */
export const hostHook = <K extends HookName>(name: K): Hooks[K] | undefined => (isHosted() ? registered[name] : undefined);

/**
 * The signer a host registered, hosted or not: unlike the other hooks it stands in for no environment variable, so a
 * desktop app or a test may register one on a laptop too, and it wins over the laptop's key store.
 */
export const signerHook = (): SignerHook | undefined => registered.signer;

/** An environment command (NAIVE_JUDGE_CMD and the like): its value on a laptop, ignored when hosted. */
export const envCommand = (name: string): string | undefined => (isHosted() ? undefined : process.env[name]);

/** A feature refused in hosted mode. Its message names the feature and why. */
export class HostedRefusal extends Error {
  readonly code: "NAIVE_HOSTED_REFUSED";
  readonly feature: string;
  constructor(feature: string, why: string) {
    super(`${feature} is refused in hosted mode (NAIVE_RUNTIME=hosted): ${why}`);
    this.name = "HostedRefusal";
    this.code = "NAIVE_HOSTED_REFUSED";
    this.feature = feature;
  }
}

/**
 * The refusal for a feature whose hook the host did not register. `why` is what the feature would reach for
 * without the hook.
 */
export function missingHook(feature: string, hook: HookName, why?: string): HostedRefusal {
  const env = HOOKS[hook];
  const reason = why ?? (env ? `${env} is ignored` : `it would reach outside the tenant`);
  return new HostedRefusal(feature, `${reason}, and the host registered no ${hook} hook (registerHook("${hook}", fn) in packages/naive/src/core/runtime.ts)`);
}

/**
 * Runs git for a feature. On a laptop this is spawnSync("git", args, opts). Hosted, it goes to the host's git
 * working copy, or, with none registered, answers the way a missing git does (status null, with `error` set
 * to the refusal), so a caller's no-git path runs and a caller that needs git can say why.
 */
export function git(feature: string, args: string[], opts: SpawnSyncOptions = {}): CommandResult {
  // spawnSync returns Buffers without an encoding; every caller that reads stdout or stderr passes one.
  if (!isHosted()) return spawnSync("git", args, opts) as unknown as CommandResult;
  const hook = registered.git;
  if (hook) return hook(args, opts);
  const error = missingHook(feature, "git", "it runs git");
  return { status: null, stdout: "", stderr: error.message, error };
}

/** The refusal a git result carries, if it was refused. */
export const refusedBy = (r: CommandResult): HostedRefusal | null => (r.error instanceof HostedRefusal ? r.error : null);
