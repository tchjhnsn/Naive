// What a command prints, as Effects (EE-125). Two channels, which is what `console` already gave Naive and what
// the console codemod (scripts/effect-codemods/README.md) keeps:
//
//   output       what the person asked for, on stdout. `yield* out(line)` through Effect's Console service, so a
//                test can take the lines with TestConsole and a host can send them somewhere else.
//   diagnostics  a warning or a failure, on stderr. `yield* Effect.logWarning(...)` and `Effect.logError(...)`,
//                which go to the logger, and the logger Naive runs with is `naiveLogger` below: it prints the
//                message and nothing else, so a line that was `console.warn("x")` is still `x` on stderr.
//
// Effect's own default logger writes `timestamp=... level=WARN fiber=#1 message=x`, which would change every CLI's
// output the day a file moved to Effect. NaiveLogger is in the venture layer (core/effect/runtime.ts) so that never
// happens, and a host that wants structured logs replaces one layer instead of editing every command.
import { Cause, Console, Effect, Layer, Logger } from "effect";

/** One line of a command's answer, on stdout. The same bytes `console.log` wrote. */
export const out = (...message: ReadonlyArray<unknown>): Effect.Effect<void> => Console.log(...message);

/** One line of a command's answer, on stderr, for a command whose answer is a diagnostic rather than a log line. */
export const err = (...message: ReadonlyArray<unknown>): Effect.Effect<void> => Console.error(...message);

/** The text one log call prints: its message, with the cause after it when the call carried one. */
export const logLine = (message: unknown, cause: Cause.Cause<unknown>): string => {
  const text = Array.isArray(message) ? message.map((m) => (typeof m === "string" ? m : String(m))).join(" ") : String(message);
  return cause.reasons.length === 0 ? text : `${text}\n${Cause.pretty(cause)}`;
};

/** Naive's logger: the message alone, on stderr, which is where console.warn and console.error put it. */
export const naiveLogger: Logger.Logger<unknown, void> = Logger.withConsoleError(Logger.make(({ cause, message }) => logLine(message, cause)));

/** The layer that makes `naiveLogger` the only logger, so no log line gains a timestamp or a level. */
export const NaiveLogger: Layer.Layer<never> = Logger.layer([naiveLogger]);
