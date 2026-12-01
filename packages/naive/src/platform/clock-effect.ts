// Effect's Clock over the one clock (EE-281), so Effect code agrees with the rest of Naive about what time it is.
//
//   naiveClock         Effect's Clock service reading now()
//   withNaiveClock     provides naiveClock to an Effect
//
// It sits beside `clock.ts` instead of inside it because `clock.ts` is read by checks that run on a bare checkout,
// with no `npm install` behind them: the docs-required workflow runs
// `node packages/naive/src/checks/check-docs-claims.ts` on the repository alone, and that checker reads `nowIso()`.
// An `effect` import in `clock.ts` would make every such checker need node_modules. Business time still comes from
// one place: this module reads `nowMs()` and holds no clock of its own.

import { Clock, Effect } from "effect";
import { nowMs } from "./clock.ts";

// The system's Clock, whose sleep the naive clock borrows, so sleeping still waits in real time.
const system: Clock.Clock = Clock.Clock.defaultValue();

/** Effect's Clock, reading business time. Sleeping still waits in real time. */
export const naiveClock: Clock.Clock = {
  currentTimeMillisUnsafe: () => nowMs(),
  currentTimeMillis: Effect.sync(() => nowMs()),
  currentTimeNanosUnsafe: () => BigInt(nowMs()) * 1_000_000n,
  currentTimeNanos: Effect.sync(() => BigInt(nowMs()) * 1_000_000n),
  monotonicTimeNanosUnsafe: () => process.hrtime.bigint(),
  monotonicTimeNanos: Effect.sync(() => process.hrtime.bigint()),
  sleep: (duration) => system.sleep(duration),
};

/** Runs an Effect with naiveClock as its Clock. */
export const withNaiveClock = <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> => Effect.provideService(effect, Clock.Clock, naiveClock);
