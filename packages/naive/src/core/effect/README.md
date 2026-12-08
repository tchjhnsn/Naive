# core/effect

Up: [core](../README.md)

## What this is

How code that touches the store is written, so that every lifecycle and every write path fails the same way and reaches files through one service.

Naive's base for code written with [Effect](https://effect.website) (EE-125). It holds the tagged errors every Effect in Naive fails with, the file system, naive.config.json, where Naive runs, its judge and starting a process as services, the venture runtime that builds a venture's services once (EE-161), and the runners that let code that is not Effect yet call code that is. Effect is pinned to one exact version in the root `package.json`. The files are strict TypeScript; the package ships them compiled to `.mjs` (EE-159, EE-160), so an app that imports the old `.mjs` names keeps working.

```mermaid
flowchart LR
  OLD["existing .mjs callers"] -->|runSync / runPromise| PROC["the process's runtime:<br/>ventureRuntime('.')"]
  CLI["a CLI"] -->|runMain: exit 1, or 2 for CannotRun| PROC
  CMDV["a command that knows its business"] -->|"runVenture(dir, effect), disposed after"| RT["a venture's runtime"]
  HOST["a test or a host"] -->|"ventureRuntime(dir, { fs })"| RT
  PROC --> EFF["a module written as Effects"]
  RT --> EFF
  EFF -->|yield* VentureFs| FS{{VentureFs}}
  FS -->|NodeFs, the default| DISK[(node:fs)]
  FS -->|MemoryFs, in tests| MEM[(a Map)]
  EFF -->|"yield* NaiveConfig, read(dir)"| CFG{{NaiveConfig}}
  CFG -->|NaiveConfigFile, the default| FS
  CFG -->|NaiveConfigOf, fixed configs| FIX[(a record per folder)]
  EFF -->|askJudge| JUDGE{{Judge}}
  JUDGE --> HOST{{HostRuntime}}
  HOST -->|HostRuntimeLive: NAIVE_RUNTIME and registerHook| HOOKS[(the host's hooks)]
  JUDGE -->|laptop| CMD[(NAIVE_JUDGE_CMD)]
  EFF -->|runProcess| PROC{{NaiveProcess}}
  PROC --> HOST
  PROC -->|"NaiveProcessLive, on a laptop"| SPAWN[("effect/process + NodeChildProcessSpawner")]
  PROC -->|"NaiveProcessLive, hosted"| NOPE["Refused, rule hosted"]
  PROC -->|ProcessFake, in tests| SCRIPT[(a script, and the calls it recorded)]
  EFF -->|fails with| ERR["IoError, ParseError, NotFound,<br/>SchemaInvalid, Refused, CannotRun,<br/>VersionConflict"]
```

The venture runtime is a `ManagedRuntime` over `VentureLayer`. It builds the layer on its first run, keeps the services for every run after, and releases them on `dispose()`. A run after that dies with the defect `ManagedRuntime disposed`.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Unbuilt: ventureRuntime(dir, overrides)
  Unbuilt --> Built: first run builds VentureLayer(dir, overrides)
  Built --> Built: runSync, runPromise, runFork share the services
  Unbuilt --> Disposed: dispose()
  Built --> Disposed: dispose() releases the layer's resources
  Disposed --> Disposed: a run dies, a second dispose() does nothing
```

## Where things are

| Path | Holds |
|---|---|
| [`errors.ts`](./errors.ts) | The tagged errors, each with a readable `message`: `IoError`, `ParseError`, `NotFound`, `SchemaInvalid`, `Refused` (the gate, access or a writer rule), `CannotRun` (exit code 2) and `VersionConflict` (a compare-on-write whose base is stale, built with the connector contract's `(path, base, current)`), and their union `NaiveError`. Catch one with `Effect.catchTag`. `isNaiveError(e)` says whether a thrown value is one of them, so an edge that lifts a Promise back into an Effect makes a rejection that came from a Naive Effect a failure again and leaves anything else a defect. |
| [`fs.ts`](./fs.ts) | `VentureFs`, the file system as a service (`exists`, `readText`, `readBytes`, `writeText` of text or bytes, `append`, `createExclusive` for a lock file, `stat`, `link`, `list`, `isDirectory`, `rename`, `remove`); `NodeFs`, its layer over `node:fs`; `MemoryFs` and `memoryFs`, an in-memory one for tests; `readJson` and `writeJson`, which write JSON the way every record is written. |
| [`config.ts`](./config.ts) | `NaiveConfig`, the venture's `naive.config.json` as a service: `read(dir)` gives the file as written, `{}` when there is none, and fails with `ParseError` when it is not JSON. `NaiveConfigFile`, its default layer, reads through `VentureFs`; `NaiveConfigOf` gives fixed configs by folder for a test or a host; `configOf(dir)` reads through whichever is provided. The engine's `readConfig`, `rawConfig` and `configFor` (`../../engine/naive-config.ts`) read through it with their old shapes and messages. Overrides from `NAIVE_*` environment variables are not built. |
| [`host.ts`](./host.ts) | `HostRuntime`, where Naive runs (`hosted`, `hook(name)`, `envCommand(name)`): `HostRuntimeLive` asks `../runtime.ts` at each call, so `NAIVE_RUNTIME` and `registerHook` work as before, even for a hook registered after the runtime was built; `Laptop` and `Hosted(hooks)` are fixed layers. `Judge`, System 1's judge (`ask({ feature, input, cmd? })`, or `askJudge`): hosted, the host's judge hook or a `HostedRefusal`; on a laptop, the command in `NAIVE_JUDGE_CMD` or `cmd`, and null when there is none. `JudgeLive` asks through the provided `HostRuntime`; `JudgeFake` answers from a function. The judgment cache's `judge` (`../../engine/caching.ts`) asks through it, and it is the one judge seam (EE-252): every judge site in Naive asks here, from model steps and the venture type classifier to the observed runner's judge steps, the write check, the guardrail screen, task routing and the lints that read meaning. Each site's questions are data in `<site>.questions.json` beside the module that asks them (EE-253), and `node packages/naive/src/checks/check-judges.ts` checks them. Frames also checks for a judge itself before asking, and the harness adapters (`../../interfaces/harness/site.ts`, `../../interfaces/harness/run.ts`) still run the judge command themselves. |
| [`process.ts`](./process.ts) | `NaiveProcess`, starting a process as a service: `run({ feature, command, args?, cwd?, env?, replaceEnv?, input?, stdin?, stdout?, stderr?, shell? })`, or `runProcess`, answers `{ status, stdout, stderr }`, the shape `spawnSync` gave, so a caller reads it as it did before. A command is `effect/process`'s `ChildProcess` and the Node layer is `@effect/platform-node-shared`'s `NodeChildProcessSpawner`, the one platform package Naive installs, pinned at the version `effect` is pinned at. `NaiveProcessLive` refuses a hosted run with a `Refused` whose rule is `hosted` and whose message names the feature, so hosted mode is refused in one place instead of in every caller; a feature the host does provide has a hook of its own and asks that first. `fakeProcess` and `ProcessFake` start nothing: they record every run in `calls` and answer from a script. A process that could not be started is a `CannotRun`, a process that exited non-zero is a success with that status, and a process a signal killed has status null. There is no `maxBuffer`: the output is read as a stream. |
| [`tracer.ts`](./tracer.ts) | `naiveTracer(dir)`, NaiveTracer: an Effect `Tracer` whose spans (from `Effect.withSpan` and a named `Effect.fn`) are written to the venture's EE-121 trace files through `../instrumentation.ts` when they end, hash-chained like every other span, and only while the venture has traces on. A span's kind is its `naive.kind` attribute (`asKind(kind)`) when that is a span kind, else `call`; its session is the root's `naive.session` attribute (`inSession(id)`), else the session of the instrumentation span the run started inside or `MENTURA_SESSION`, else the trace id. An Effect run started inside `withSpan` nests under it. A failure is status `error` with its first line. A provenance line written inside an Effect span names it (`traceContextOf`, read by `../provenance.ts`) when the span is this tracer's for the same venture and that venture writes traces. |
| [`provenance.ts`](./provenance.ts) | `Provenance`, the provenance log as a service (EE-161, phase 7): `record(dir, input)` and `entries(dir)`. `ProvenanceLog` is the file log in `../provenance.ts` over the `VentureFs` it is given, so `MemoryFs` gives a memory log in a test. `recordProvenance(dir, input)` records through the one in scope. The plain `record` and `entries` keep working; the router's write path logs through the service (EE-125, see [the write path](../../router/README.md#the-write-path)), while the recipe route and the brand verbs still call the plain `record`. |
| [`runtime.ts`](./runtime.ts) | `VentureLayer(dir, overrides?)`, the layer of a venture's services, and `ventureRuntime(dir, overrides?)`, a `ManagedRuntime` built from it (EE-161). Its services are `VentureFs` (`NodeFs` unless `overrides.fs` gives another layer, such as `MemoryFs` in a test), `NaiveConfig` (`NaiveConfigFile` over that file system unless `overrides.config` gives another), `Provenance` (`ProvenanceLog` over that file system unless `overrides.provenance`), `HostRuntime` (`HostRuntimeLive` unless `overrides.host`), `Judge` (`JudgeLive` over that host unless `overrides.judge`), `NaiveProcess` (`NaiveProcessLive` over that host unless `overrides.process`, such as `ProcessFake` in a test) and Effect's `Tracer` (`naiveTracer(dir)` unless `overrides.tracer`). `VentureServices` names what a venture's Effects may ask for. Each runtime builds its own layer, so two ventures given their own layers share no service, and disposing one leaves the other running. `dir` names the venture; the tracer writes its spans under it. The process runtime in `run.ts` is built on its first run, not at import, because `../provenance.ts` imports `run.ts` and the layer imports `../provenance.ts`; it keeps Effect's in-memory tracer, because its callers pass absolute paths and `.` is no venture. |
| [`run.ts`](./run.ts) | `runSync` and `runPromise` run through one venture runtime for the process (`ventureRuntime(".")`, never disposed) and throw the tagged error itself, so a module moved to Effect keeps its exports; `runMain` runs a CLI's Effect, prints a failure in one line (`describe`) and sets the exit code (`exitCode`), through that process runtime or through one it is given; `runVenture(dir, effect, overrides?)` is `runMain` on a runtime built for the business at `dir`, released when the command ends, so the command's spans go to that business's trace files (EE-121) instead of the process runtime's in-memory tracer. A command that knows which business it works in uses `runVenture`: `naive render folders` and its `--read` ([`../../interfaces/folders.ts`](../../interfaces/README.md)), the rules install under it and on `naive upgrade --layout hidden` ([`../../interfaces/rules.ts`](../../interfaces/README.md)), and `naive obsidian --read`. | `runIn(context, signal?)` is for the Effects a Promise pipeline still runs in the middle: it runs each one in the services of the Effect that started the pipeline (`Effect.context`) and under its interruption (the `AbortSignal` of `Effect.promise`), so nothing in the middle becomes a second entry point. The router's `callEffect` is built from it. |

## How to write Naive code with Effect

- Use Effect for code that reads or writes files, can fail, runs work at once, or needs a service. Keep pure functions plain: scoring arithmetic, the term engine and signal ids gain nothing from it.
- Effects run at the entry points, not in the middle of a program. A module that offers an Effect offers it as the Effect, and the plain shape beside it is an edge adapter that goes once no caller outside Effect is left.
- Fail with a tagged error from `errors.ts`, never a thrown `Error`. Add a new tag there when none fits.
- Write a reusable function that returns an Effect as `Effect.fn("<its name>")(function* (...) { ... })`, or `Effect.fnUntraced` where a span is not worth the cost: this unit, `../../store`, `../../records`, `../../router` and `../../platform`, whose work is hot and whose spans would take the span a provenance line written inside names, and small helpers. Never a function that only wraps and returns `Effect.gen`, which is for Effect code written inline and for an Effect held as a value. A return type goes on the generator as `Effect.fn.Return<A, E, R>`, and extra behaviour is a further argument to `Effect.fn`, not a `.pipe` around it.
- Ask for `VentureFs` instead of importing `node:fs`, so a test can run on `MemoryFs`.
- Ask for `NaiveProcess` instead of importing `node:child_process`, so a test can run on `ProcessFake` and a hosted run is refused by the layer. A feature with a host hook of its own (the judge, the site reader, traces, a sandbox, git, the agent sandbox) asks its hook first and reaches the service only on a laptop.
- When moving an existing module, keep its exported names and shapes (wrap with `runSync` or `runPromise`) and leave its tests unchanged, one unit per pull request.
- Code that serves one venture for a while (a CLI run, a server, a test) builds `ventureRuntime(dir)` once, runs its Effects through it and calls `dispose()` when done. A test passes `{ fs: MemoryFs(...) }` instead of providing a layer to each run.
- Export the Effect behind each moved function too, named after it with the suffix `Effect` (`record` and `recordEffect`, `writeBlob` and `writeBlobEffect`), so code moved later composes the Effects and not the runners.
- Hold a lock, a temporary file or any other resource with `Effect.acquireRelease` inside `Effect.scoped`, so it is released however the work ends. `lockFile` in [`../provenance.ts`](../provenance.ts) is the pattern.

## Run and test

- `node packages/naive/src/core/effect/effect-test.ts` tests the errors, both file systems, the runners and the venture runtime: a runtime on `MemoryFs` reads and writes without touching the disk, a disposed runtime has released its layer and refuses to run, and two ventures' runtimes stay separate. `node test.ts` runs it.
- `node packages/naive/src/core/effect/config-test.ts` tests `NaiveConfig`: the file layer on `MemoryFs`, a missing and a broken file, fixed configs and the runtime's override; `node packages/naive/src/engine/naive-config-test.ts` tests the engine reading through it unchanged.
- `node packages/naive/src/checks/effect-tracer-test.ts` tests NaiveTracer: an `Effect.fn` run in a venture runtime writes chained spans that `check-traces.ts` accepts, nested under their Effect parent and under `withSpan`, a failure as status `error`, and nothing with traces off. It sits in `checks/` because it runs the checker, and core imports nothing after it.
- `node packages/naive/src/core/effect/process-test.ts` tests `NaiveProcess`: a process really runs and its status, output and error output come back, standard input reaches the child, the working directory, the environment and a shell are passed through, a long answer is not truncated, a program that does not exist is a `CannotRun` and not a throw, a signal gives status null, a hosted run is refused with nothing started, the stand-in records what was asked and answers from its script, and a venture runtime takes it as an override.
- `node packages/naive/src/core/effect/provenance-test.ts` tests `Provenance`: the log over a `MemoryFs` chains lines and stores each write's bytes, an override replaces it, and two ventures' runtimes keep their logs apart.
- `node packages/naive/src/core/effect/host-test.ts` tests `HostRuntime` and `Judge`: the fixed layers, a hosted refusal and a hook, a laptop command and none, the fake judge, the live layer reading `registerHook` after the runtime was built, and the runtime's overrides.
- `node packages/naive/src/core/provenance-effect-test.ts` tests the provenance and blob Effects on `MemoryFs`.

## How it connects

- Called by: the modules moved to Effect: the checks `check-functions.ts`, `check-connections.ts`, `check-seams.ts` and `check-detectors.ts` in [`checks/`](../../checks/README.md), the store connectors in [`store/connectors/`](../../store/connectors/README.md), and [`../provenance.ts`](../provenance.ts) and [`../blobs.ts`](../blobs.ts).
- Calls: `effect` and Node built-ins only.

`durable.ts` chooses the workflow engine for a venture's durable work from `durable.engine` in the venture's `naive.config.json`, found through `configFile` in [`../venture-paths.ts`](../venture-paths.ts) so a structured venture's `meta/naive.config.json` is read (EE-161, EE-214): `memory` (the default, no state across processes), `sqlite` (an Effect cluster engine over `.naive/durable.sqlite` for handoffs and `.naive/durable-<kind>.sqlite` for each other kind) or `postgres` (the same engine over the client the host's `sql` hook returns; refused without one, and always on a laptop). `engineLayer(dir, kind)` builds the layer and loads the workflow and cluster modules only when called; `runDurable(layer, effect)` runs on a runtime it disposes. `activityStep()` is the step bridge: given a workflow body's context it turns `step(name, async fn)` into an activity whose JSON result is stored, so async code written against a `Step` (with `plainStep` on the memory path) replays on resume. `openRun` and `closeRun` keep a run id in `.naive/durable-runs/` while a run is open, so a process that died resumes the same workflow and a later run starts a new one; the file also keeps the name the run is held by, because its own name is slugged and cannot be read back, and `openRuns(dir, kind)` lists every open run with that name, which is how `naive workflow resume <run>` finds a run by its id. `stepBegan(dir, kind, name, step, at)` keeps beside the open run the moment each step of it first began: the first moment written is the one every later call gets back, so a step keeps its start even where the engine kept nothing, which a run that waits for a person in another process needs (EE-227). `openRuns` and `stepBegan` are Effects over `VentureFs` ([`fs.ts`](./fs.ts)), so a workflow body reads and writes them without running an effect of its own; `openRun` and `closeRun` are still plain. `NAIVE_DURABLE_KILL=<step prefix>:<marker file>` is a test seam (`crashSeam` in [`../crash-seam.ts`](../crash-seam.ts)) that kills the process once after a matching step runs and before its result is stored.

`node-sqlite.ts` is an `effect/sql` client over Node's built-in `node:sqlite` (`NodeSqlite(filename)`, EE-161), so durable workflows store their state in a SQLite file with no npm dependency and no native module. It drops `node:sqlite`'s experimental warning when it loads, and binds booleans as 0 or 1, undefined as null and dates as ISO strings.

## Not built

- The router's write path is one Effect program, and `callEffect` lets an Effect caller yield into it. The engine and the rest of the checks are not written in Effect yet; each unit moves in its own pull request.
- The venture layer holds `VentureFs`, `NaiveConfig`, `Provenance`, `HostRuntime`, `Judge`, `NaiveProcess` and the tracer. `RecordValidator` (`../../records/record-validator.ts`) and `Connectors` (`../../store/connectors/service.ts`) are references with defaults in their own units, because those units import core and not the other way, so they need no layer. The other services in [the design](../../../../../docs/design/TYPESCRIPT_AND_EFFECT_RUNTIME_2026-11-22.md) (`Clock`, and `WorkflowEngine` as a venture service: durable handoffs build their own engine in `packages/naive/src/router/orchestration/durable-handoff.ts`) are not built, and the MCP server and the local API do not boot a venture runtime of their own yet (the code among them written as Effects runs through the process's runtime in `run.ts`, as every CLI command does but the ones that call `runVenture`).

## Time

Code here sits below `packages/naive/src/platform`, which imports `core`, `records` and `store`, so it cannot import the one clock (`packages/naive/src/platform/clock.ts`, EE-281) without a cycle between units. It reads the system clock directly, and `packages/naive/src/core` is one folder entry in the `ALLOW` list of [`check-clock.ts`](../../checks/check-clock.ts), carrying that reason for everything under it. Moving the clock below `core` would let these modules read business time too, and until then a run with `NAIVE_NOW` set writes real times here.
