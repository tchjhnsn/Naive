// Naive's judge, as an Effect service (EE-125, phase 4 of docs/design/TYPESCRIPT_AND_EFFECT_RUNTIME_2026-11-22.md).
//
// Judge asks System 1 a question through whichever judge this run has: hosted, the host's judge hook, refused
// with a HostedRefusal when there is none; on a laptop, the command in NAIVE_JUDGE_CMD (or the one a caller
// passes), started through the process service (./process.ts). It answers null when a laptop run has no judge, so
// each caller keeps its own message. JudgeFake answers from a function, for tests.
//
// HostRuntime, which says where this run is, now sits in ./host-runtime.ts, below both this file and the process
// service; everything it exports is re-exported here, so a caller that always read it here still does.
import { Context, Effect, Layer } from "effect";
import { type CommandResult, HostedRefusal, missingHook } from "../runtime.ts";
import type { CannotRun, Refused } from "./errors.ts";
import { HostRuntime } from "./host-runtime.ts";
import { NaiveProcess } from "./process.ts";

export { Hosted, HostRuntime, HostRuntimeLive, type HostRuntimeShape, Laptop } from "./host-runtime.ts";

/** A judge command as argv: a JSON array, or words split on spaces. */
export function commandArgv(cmd: string | string[] | null | undefined): string[] | null {
  if (!cmd) return null;
  if (Array.isArray(cmd)) return cmd;
  const t = String(cmd).trim();
  return t.startsWith("[") ? JSON.parse(t) : t.split(/\s+/);
}

/** A judge's answer and who gave it (the hook, or the command's program). */
export type JudgeAnswer = { result: CommandResult; by: string };
export type JudgeAsk = {
  /** What the judgment is for, named in a hosted refusal. */
  feature: string;
  /** The request, sent on stdin or to the hook. */
  input: string;
  /** A command that replaces NAIVE_JUDGE_CMD on a laptop. Undefined reads the environment; null means none. */
  cmd?: string | string[] | null;
};

export type JudgeShape = {
  readonly ask: (request: JudgeAsk) => Effect.Effect<JudgeAnswer | null, HostedRefusal>;
};

/** The judge service. */
export const Judge = Context.Service<"naive/Judge", JudgeShape>("naive/Judge");

/** The default judge: the host's hook when hosted, else the command through the process service, over whichever
 *  HostRuntime and NaiveProcess are provided. */
export const JudgeLive: Layer.Layer<"naive/Judge", never, "naive/HostRuntime" | "naive/NaiveProcess"> = Layer.effect(Judge, Effect.gen(function* () {
  const host = yield* HostRuntime;
  const spawner = yield* NaiveProcess;
  return {
    ask: Effect.fnUntraced(function* ({ feature, input, cmd }) {
      if (yield* host.hosted) {
        const hook = yield* host.hook("judge");
        if (!hook) return yield* Effect.fail(missingHook(feature, "judge"));
        const result = yield* Effect.promise(async () => hook([], input));
        return { result, by: "the host's judge hook" };
      }
      const argv = commandArgv(cmd === undefined ? yield* host.envCommand("NAIVE_JUDGE_CMD") : cmd);
      if (!argv) return null;
      const [program, ...args] = argv;
      // A judge command that did not run is the answer spawnSync gave for one: no status and the error, which
      // every caller already reads as "no judgment", rather than a failure of the asking program. The process
      // service's other failure, a hosted refusal, cannot be reached here, because it asks the same HostRuntime
      // that sent this call down the laptop branch.
      const result: CommandResult = yield* Effect.catch(
        spawner.run({ feature, command: program, args, input }),
        (e: CannotRun | Refused) => Effect.succeed({ status: null, stdout: "", stderr: "", error: e }),
      );
      return { result, by: program };
    }),
  };
}));

/** A judge that answers from a function, for tests. */
export const JudgeFake = (answer: (input: string) => CommandResult): Layer.Layer<"naive/Judge"> =>
  Layer.succeed(Judge, { ask: ({ input }) => Effect.sync(() => ({ result: answer(input), by: "the fake judge" })) });

/** Asks through whichever judge is provided. */
export const askJudge = Effect.fnUntraced(function* (request: JudgeAsk): Effect.fn.Return<JudgeAnswer | null, HostedRefusal, "naive/Judge"> { return yield* (yield* Judge).ask(request); });

export { HostedRefusal };
