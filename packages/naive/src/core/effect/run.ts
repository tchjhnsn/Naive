// Running Naive's Effects from code that is not Effect yet, and from a CLI (EE-125).
//   - runSync / runPromise give the old plain-value and Promise shapes, so a module moved to Effect keeps its
//     existing exports and callers do not change in the same PR;
//   - runIn is for a Promise pipeline an Effect started: it runs that pipeline's Effects in the caller's own
//     services, span and interruption, so nothing in the middle becomes a second entry point;
//   - exitCode maps a failure to Naive's CLI convention: 2 when a check cannot run, else 1;
//   - runMain runs a CLI's Effect, prints a failure in one line and sets process.exitCode;
//   - runVenture runs one command's Effect on a runtime built for the business it names, and disposes it after, so
//     the command's spans go to that business's trace files (EE-121) and a host's services can reach it. A command
//     that knows which business it is working in uses this one.
// The first three run through one venture runtime for the process (EE-161), with the default layer (NodeFs). Older
// callers pass absolute paths, so it serves the working directory (".") and is never disposed.
import { Cause, type Context, Effect, Exit, Tracer } from "effect";
import type { NaiveError } from "./errors.ts";
import { ventureRuntime, type VentureOverrides, type VentureRuntime, type VentureServices } from "./runtime.ts";

// Effect's own in-memory tracer: these callers pass absolute paths, so "." is no venture to write spans to.
// Built on first run, not at import: modules the venture layer imports (core/provenance.ts) import this one, so
// building it while they load would read the layer before it exists.
let built: VentureRuntime | undefined;
const runtime = (): VentureRuntime => built ??= ventureRuntime(".", { tracer: Tracer.nativeTracer });

/** Throws the tagged error itself (not a wrapper), so old try/catch callers see `_tag` and the message. */
const unwrap = <A, E>(exit: Exit.Exit<A, E>): A => {
  if (Exit.isSuccess(exit)) return exit.value;
  const failure = Cause.findErrorOption(exit.cause);
  throw failure._tag === "Some" ? failure.value : Cause.squash(exit.cause);
};

export const runSync = <A, E>(effect: Effect.Effect<A, E, VentureServices>): A => unwrap(runtime().runSyncExit(effect));

export const runPromise = async <A, E>(effect: Effect.Effect<A, E, VentureServices>): Promise<A> => unwrap(await runtime().runPromiseExit(effect));

/**
 * A runner for the Effects a Promise pipeline still runs in the middle, bound to the services of the Effect that
 * started it (Effect.context) and to its interruption (the AbortSignal of Effect.promise). It is not a second entry
 * point: with the caller's own services, span and signal, each Effect it runs is the caller's work and not a new
 * root. An entry point that is not Effect yet passes runPromise instead, which runs on the process runtime.
 * It returns the exit's promise chain rather than awaiting it, so the foundation gains no async function of its own
 * (`check-effect-foundation.ts`); unwrap still throws the tagged error, which rejects the promise the same way.
 */
export const runIn = <R>(context: Context.Context<R>, signal?: AbortSignal) =>
  <A, E>(effect: Effect.Effect<A, E, R>): Promise<A> => Effect.runPromiseExitWith(context)(effect, { signal }).then(unwrap);

export const exitCode = (error: NaiveError): 1 | 2 => (error._tag === "CannotRun" ? 2 : 1);

export const describe = (error: NaiveError): string => {
  switch (error._tag) {
    case "IoError": return `cannot ${error.op} ${error.path}`;
    case "ParseError": return `${error.path} is not valid JSON`;
    case "NotFound": return `${error.what} not found${error.path ? `: ${error.path}` : ""}`;
    case "SchemaInvalid": return `${error.schema}: ${error.errors.join("; ")}`;
    case "Refused": return `refused (${error.rule}): ${error.message}${error.hint ? ` ${error.hint}` : ""}`;
    case "CannotRun": return `cannot run: ${error.message}`;
    case "DeployFailed": return `deploy failed (${error.channel}): ${error.message}`;
    case "VersionConflict": return error.message;
  }
};

/** One CLI run on the runtime it is given: the value, or undefined once the failure is printed and the exit code set. */
const main = <A>(rt: VentureRuntime, effect: Effect.Effect<A, NaiveError, VentureServices>): Promise<A | undefined> =>
  rt.runPromiseExit(effect).then((exit) => {
    if (Exit.isSuccess(exit)) return exit.value;
    const failure = Cause.findErrorOption(exit.cause);
    if (failure._tag === "Some") { console.error(describe(failure.value)); process.exitCode = exitCode(failure.value); }
    else { console.error(Cause.pretty(exit.cause)); process.exitCode = 2; }
    return undefined;
  });

export const runMain = <A>(effect: Effect.Effect<A, NaiveError, VentureServices>, on?: VentureRuntime): Promise<A | undefined> => main(on ?? runtime(), effect);

/**
 * Runs one command's Effect on a runtime built for the business at `dir`, and disposes it when the command is done.
 * It is `runMain` on that business's own services, so its Effect spans go to its trace files (EE-121) instead of the
 * process runtime's native tracer, and a host's layers reach it through `overrides`.
 */
export const runVenture = <A>(dir: string, effect: Effect.Effect<A, NaiveError, VentureServices>, overrides?: VentureOverrides): Promise<A | undefined> => {
  const rt = ventureRuntime(dir, overrides);
  return runMain(effect, rt).finally(() => rt.dispose());
};
