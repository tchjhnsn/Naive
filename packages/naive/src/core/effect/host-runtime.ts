// Where Naive runs, as an Effect service (EE-125, phase 4 of docs/design/TYPESCRIPT_AND_EFFECT_RUNTIME_2026-11-22.md).
//
// HostRuntime says whether this run is hosted, which host hooks it has and which environment commands it reads.
// Its default layer, HostRuntimeLive, asks core/runtime.ts at each call, so NAIVE_RUNTIME and a host's
// registerHook keep working exactly as before, even for a hook registered after the runtime was built. Laptop and
// Hosted(hooks) are fixed layers for tests and for a host that builds its own runtime.
//
// It sits in a file of its own, below the judge (./host.ts) and the process service (./process.ts), because both
// of them ask it whether the run is hosted and the judge reaches a laptop's judge through the process service.
// ./host.ts re-exports everything here, so a caller that always read it there still does.
import { Context, Effect, Layer } from "effect";
import { envCommand, type HookName, type Hooks, hostHook, isHosted } from "../runtime.ts";

export type HostRuntimeShape = {
  readonly hosted: Effect.Effect<boolean>;
  /** The hook the host registered, when hosted; undefined on a laptop. */
  readonly hook: <K extends HookName>(name: K) => Effect.Effect<Hooks[K] | undefined>;
  /** An environment command's value on a laptop; undefined when hosted. */
  readonly envCommand: (name: string) => Effect.Effect<string | undefined>;
};

/** The host service. Yield it inside Effect.gen: `const host = yield* HostRuntime`. */
export const HostRuntime = Context.Service<"naive/HostRuntime", HostRuntimeShape>("naive/HostRuntime");

/** The default layer: NAIVE_RUNTIME and registerHook (core/runtime.ts), read at each call. */
export const HostRuntimeLive: Layer.Layer<"naive/HostRuntime"> = Layer.succeed(HostRuntime, {
  hosted: Effect.sync(isHosted),
  hook: (name) => Effect.sync(() => hostHook(name)),
  envCommand: (name) => Effect.sync(() => envCommand(name)),
});

/** A laptop run whatever NAIVE_RUNTIME says: no hooks, environment commands read. */
export const Laptop: Layer.Layer<"naive/HostRuntime"> = Layer.succeed(HostRuntime, {
  hosted: Effect.succeed(false),
  hook: () => Effect.succeed(undefined),
  envCommand: (name) => Effect.sync(() => process.env[name]),
});

/** A hosted run with these hooks: environment commands ignored, a hook not given is missing. */
export const Hosted = (hooks: Partial<Hooks> = {}): Layer.Layer<"naive/HostRuntime"> => Layer.succeed(HostRuntime, {
  hosted: Effect.succeed(true),
  // Partial<Hooks>[K] is Hooks[K] | undefined; without strictNullChecks tsc cannot see that, so say it once.
  hook: <K extends HookName>(name: K) => Effect.succeed(hooks[name] as Hooks[K] | undefined),
  envCommand: () => Effect.succeed(undefined),
});
