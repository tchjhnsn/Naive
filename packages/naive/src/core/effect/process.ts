// Starting a process, as an Effect service (EE-125). Naive code that runs a command asks for NaiveProcess
// instead of importing node:child_process, so a test can provide a stand-in that records what was asked and
// answers from a script, and a hosted run is refused in one place instead of in every caller.
//
// The work is Effect's own: a command is `effect/process`'s ChildProcess, and the Node layer is
// `@effect/platform-node-shared`'s NodeChildProcessSpawner, both pinned at the version `effect` is pinned at
// (repos/effect holds the source of both). This module is the Naive-facing face of them: one `run` that takes
// a program, its arguments and the few options Naive's callers use, and answers with the exit status and the
// output, the shape spawnSync gave, so a caller reads `status`, `stdout` and `stderr` as it did before.
//
// Hosted mode refuses here (../runtime.ts): a hosted run reaches nothing outside the tenant, so NaiveProcessLive
// fails every run with a Refused whose rule is "hosted" and whose message names the feature. A feature the host
// does provide has a hook of its own (judge, site, trace, sandbox, git, agent): its caller asks the hook first
// and reaches this service only on a laptop. Until now each caller refused on its own; the layer does it now.
//
//   const p = yield* NaiveProcess;
//   const r = yield* p.run({ feature: "the judge", command: "my-judge", args: [], input: request });
//   r.status, r.stdout, r.stderr
//
// `run` fails with CannotRun when the process could not be started at all (no such program, a bad argument),
// carrying the PlatformError as its cause, and with Refused when the run is hosted. A process that started and
// exited non-zero is a success with that status, as it is with spawnSync; a process a signal killed has status
// null. There is no maxBuffer: the output is read as a stream, so a long answer is not truncated.
import { Context, Effect, Layer, Stream } from "effect";
import type { PlatformError } from "effect/PlatformError";
import { ChildProcess, ChildProcessSpawner } from "effect/process";
import * as NodeChildProcessSpawner from "@effect/platform-node-shared/NodeChildProcessSpawner";
import * as NodeFileSystem from "@effect/platform-node-shared/NodeFileSystem";
import * as NodePath from "@effect/platform-node-shared/NodePath";
import { CannotRun, Refused } from "./errors.ts";
import { HostRuntime } from "./host-runtime.ts";

/** How one of a child's standard streams is wired: a pipe Naive reads, the parent's own, or nothing. */
export type Stdio = "pipe" | "inherit" | "ignore";

/** One process to run. */
export type ProcessRun = {
  /** What the run is for, named in a hosted refusal and in a CannotRun. */
  readonly feature: string;
  /** The program, or the whole script when `shell` is set. */
  readonly command: string;
  readonly args?: readonly string[];
  readonly cwd?: string;
  /** Variables for the child. They are added to this process's own unless `replaceEnv` is true. */
  readonly env?: Readonly<Record<string, string | undefined>>;
  /** True to give the child only `env`, so it does not inherit this process's environment. */
  readonly replaceEnv?: boolean;
  /** Text written to the child's standard input, which is then closed. */
  readonly input?: string;
  /** The child's standard input when no `input` is given. Defaults to "ignore", so a child that reads it sees the end. */
  readonly stdin?: Stdio;
  /** Defaults to "pipe", so the result carries what the child printed. "inherit" sends it to this process's own. */
  readonly stdout?: Stdio;
  readonly stderr?: Stdio;
  /** Run the command as a script in a shell: true for the platform's own, or the path of one. No `args` with it. */
  readonly shell?: boolean | string;
};

/** What a run came to. `status` is null when a signal killed the child, as spawnSync reports it. */
export type ProcessResult = { readonly status: number | null; readonly stdout: string; readonly stderr: string };

export type NaiveProcessShape = {
  readonly run: (spec: ProcessRun) => Effect.Effect<ProcessResult, CannotRun | Refused>;
};

/** The process service. Yield it inside Effect.gen: `const p = yield* NaiveProcess`. */
export const NaiveProcess = Context.Service<"naive/NaiveProcess", NaiveProcessShape>("naive/NaiveProcess");

/** The refusal a hosted run gets: Naive runs no outside process there, and the host's own hooks are per feature. */
export const hostedRefusal = (feature: string): Refused =>
  new Refused({
    rule: "hosted",
    message: `${feature} is refused in hosted mode (NAIVE_RUNTIME=hosted): it would start a process outside the tenant`,
    hint: "the host registers a hook for each thing it does provide (registerHook in packages/naive/src/core/runtime.ts)",
  });

const text = new TextEncoder();

/** The ChildProcess command one spec describes. Built inside the Effect, because `make` throws on bad shell text. */
const commandOf = (spec: ProcessRun): Effect.Effect<ChildProcess.Command, CannotRun> =>
  Effect.try({
    try: () => ChildProcess.make(spec.command, [...(spec.args ?? [])], {
      ...(spec.cwd === undefined ? {} : { cwd: spec.cwd }),
      ...(spec.env === undefined ? {} : { env: { ...spec.env }, extendEnv: spec.replaceEnv !== true }),
      ...(spec.shell === undefined ? {} : { shell: spec.shell }),
      stdin: spec.input === undefined ? spec.stdin ?? "ignore" : Stream.make(text.encode(spec.input)),
      stdout: spec.stdout ?? "pipe",
      stderr: spec.stderr ?? "pipe",
    }),
    catch: (cause) => new CannotRun({ message: `${spec.feature}: ${spec.command} is not a command that can be run${cause instanceof Error ? `: ${cause.message}` : ""}`, cause }),
  });

const cannotStart = (spec: ProcessRun) => (e: PlatformError): CannotRun =>
  new CannotRun({ message: `${spec.feature}: ${spec.command} did not start: ${e.reason.message}`, cause: e });

/** Runs one process on Node's spawner and reads it the way spawnSync did. */
const spawnedRun = Effect.fnUntraced(function* (spec: ProcessRun) {
  const command = yield* commandOf(spec);
  return yield* Effect.scoped(Effect.gen(function* () {
    const handle = yield* Effect.mapError(command, cannotStart(spec));
    // The streams are read while the child runs: a full pipe blocks a child that nobody is reading.
    const [status, stdout, stderr] = yield* Effect.all([
      Effect.orElseSucceed(handle.exitCode, (): number | null => null),
      Effect.orElseSucceed(Stream.mkString(Stream.decodeText(handle.stdout)), () => ""),
      Effect.orElseSucceed(Stream.mkString(Stream.decodeText(handle.stderr)), () => ""),
    ], { concurrency: "unbounded" });
    return { status, stdout, stderr };
  }));
});

/** Node's spawner, with the file system and path services it reads a working directory through. */
const NodeSpawner = Layer.provide(NodeChildProcessSpawner.layer, Layer.merge(NodeFileSystem.layer, NodePath.layer));

/**
 * The default layer: a hosted run is refused, and a laptop run goes to Node's spawner. It is built over whichever
 * HostRuntime is provided, so `Hosted()` in a test refuses without starting anything.
 */
export const NaiveProcessLive: Layer.Layer<"naive/NaiveProcess", never, "naive/HostRuntime"> = Layer.effect(
  NaiveProcess,
  Effect.gen(function* () {
    const host = yield* HostRuntime;
    // The spawner is built once, when the layer is, and every run is provided from it.
    const spawner = yield* Effect.provide(Effect.context<ChildProcessSpawner.ChildProcessSpawner>(), NodeSpawner);
    return {
      run: Effect.fnUntraced(function* (spec: ProcessRun) {
        if (yield* host.hosted) return yield* Effect.fail(hostedRefusal(spec.feature));
        return yield* Effect.provide(spawnedRun(spec), spawner);
      }),
    };
  }),
);

/** What a stand-in answers with: a result, or the message of the CannotRun a process that did not start gives. */
export type Scripted = ProcessResult | { readonly cannotRun: string };
/** A stand-in's script: what each run answers. The default is an exit 0 that printed nothing. */
export type ProcessScript = (spec: ProcessRun) => Scripted;

const ok: Scripted = { status: 0, stdout: "", stderr: "" };

/** A process service that starts nothing: it records every run in `calls` and answers from `script`. */
export const fakeProcess = (script: ProcessScript = () => ok): NaiveProcessShape & { calls: ProcessRun[] } => {
  const calls: ProcessRun[] = [];
  return {
    calls,
    run: (spec) => Effect.suspend(() => {
      calls.push(spec);
      const said = script(spec);
      return "cannotRun" in said
        ? Effect.fail(new CannotRun({ message: `${spec.feature}: ${spec.command} did not start: ${said.cannotRun}` }))
        : Effect.succeed(said);
    }),
  };
};

/** The stand-in as a layer. A test that reads what was asked builds `fakeProcess` itself and provides it. */
export const ProcessFake = (script?: ProcessScript): Layer.Layer<"naive/NaiveProcess"> => Layer.succeed(NaiveProcess, fakeProcess(script));

/** Runs one process through whichever NaiveProcess is provided. */
export const runProcess = Effect.fnUntraced(function* (spec: ProcessRun): Effect.fn.Return<ProcessResult, CannotRun | Refused, "naive/NaiveProcess"> {
  return yield* (yield* NaiveProcess).run(spec);
});
