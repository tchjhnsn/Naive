// The venture runtime (EE-161). A venture's services come from one layer, VentureLayer, and are built once into a
// ManagedRuntime, ventureRuntime, that an entry point runs every Effect through: built on first use, shared by
// every run after, and released by `dispose()`, after which it refuses to run. The services so far are VentureFs
// (NodeFs by default, MemoryFs in tests), NaiveLogger (the message alone on stderr, core/effect/print.ts), NaiveConfig (naive.config.json read through VentureFs, or fixed
// configs in tests), Provenance (the provenance log through that VentureFs, so MemoryFs gives a memory log), HostRuntime (laptop or hosted, with the host's hooks), Judge (the host's judge hook or
// NAIVE_JUDGE_CMD, over that HostRuntime), NaiveProcess (Node's child-process spawner on a laptop, refused when
// hosted, over that HostRuntime), Model (where the reasoning loop asks a model: the OpenAI-compatible adapter
// over that NaiveConfig, ModelFake in tests) and Effect's Tracer, NaiveTracer for `dir` (core/effect/tracer.ts),
// which writes every Effect span to the venture's trace files when traces are on. The other services in docs/design/TYPESCRIPT_AND_EFFECT_RUNTIME_2026-11-22.md
// join the layer one phase at a time, and those that read the venture's files read under `dir`, so callers that
// pass it now do not change when they arrive.
import { Layer, ManagedRuntime, Tracer } from "effect";
import { NaiveConfigFile } from "./config.ts";
import { HostRuntimeLive, JudgeLive } from "./host.ts";
import { ModelOpenAi } from "./model.ts";
import { NaiveProcessLive } from "./process.ts";
import { NodeFs } from "./fs.ts";
import { NaiveLogger } from "./print.ts";
import { naiveTracer } from "./tracer.ts";
import { ProvenanceLog } from "./provenance.ts";

/** The services a venture's Effects may ask for. It grows as services join the layer. */
export type VentureServices = "naive/VentureFs" | "naive/NaiveConfig" | "naive/Provenance" | "naive/HostRuntime" | "naive/Judge" | "naive/NaiveProcess" | "naive/Model";

/** A layer per service that replaces the default one, for a test or a host. */
export type VentureOverrides = {
  readonly fs?: Layer.Layer<"naive/VentureFs">;
  readonly config?: Layer.Layer<"naive/NaiveConfig", never, "naive/VentureFs">;
  readonly provenance?: Layer.Layer<"naive/Provenance", never, "naive/VentureFs">;
  readonly host?: Layer.Layer<"naive/HostRuntime">;
  readonly judge?: Layer.Layer<"naive/Judge", never, "naive/HostRuntime" | "naive/NaiveProcess">;
  /** The process service: NaiveProcessLive over that host unless a test gives a stand-in (ProcessFake). */
  readonly process?: Layer.Layer<"naive/NaiveProcess", never, "naive/HostRuntime">;
  /** Where the reasoning loop asks a model: the OpenAI-compatible adapter by default (core/effect/model.ts). */
  readonly model?: Layer.Layer<"naive/Model", never, "naive/NaiveConfig">;
  /** The tracer Effect spans go to: NaiveTracer for `dir` by default, which writes them to its trace files. */
  readonly tracer?: Tracer.Tracer;
};

/** The layer of a venture's services: each override where one is given, else the default. NaiveConfig reads through
 *  the VentureFs chosen here, so a MemoryFs test sees its own naive.config.json, and Judge and NaiveProcess ask
 *  through the HostRuntime chosen here, and Judge reaches a laptop's judge command through that NaiveProcess. */
export const VentureLayer = (dir: string, overrides: VentureOverrides = {}): Layer.Layer<VentureServices> =>
  Layer.mergeAll(
    Layer.provideMerge(
      Layer.merge(Layer.provideMerge(overrides.model ?? ModelOpenAi(), overrides.config ?? NaiveConfigFile), overrides.provenance ?? ProvenanceLog),
      overrides.fs ?? NodeFs,
    ),
    Layer.provideMerge(overrides.judge ?? JudgeLive, Layer.provideMerge(overrides.process ?? NaiveProcessLive, overrides.host ?? HostRuntimeLive)),
    Layer.succeed(Tracer.Tracer, overrides.tracer ?? naiveTracer(dir)),
    // Naive's logger prints the message alone on stderr, the way console.warn and console.error did, so a module
    // that moves to Effect.logWarning does not change what a command prints (core/effect/print.ts).
    NaiveLogger,
  );

export type VentureRuntime = ManagedRuntime.ManagedRuntime<VentureServices, never>;

/** The runtime for one venture, built from its layer. Dispose it when the venture's work is done. */
export const ventureRuntime = (dir: string, overrides?: VentureOverrides): VentureRuntime => ManagedRuntime.make(VentureLayer(dir, overrides));
