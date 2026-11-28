// The judge answer log, <venture>/.naive/judge-answers.jsonl (EE-252): one line per judgment request the judgment cache
// answered (packages/naive/src/engine/caching.ts), cached or not, against packages/naive/src/records/judge-answer.schema.json.
// The cache is the only writer, so the log has one writer, as the lint findings log does.
//
//   appendAnswer(file, line)    an Effect that appends one line

import { Effect } from "effect";
import { VentureFs } from "../core/effect/fs.ts";
import type { JudgeAnswer } from "../records/types/records.d.ts";

export const LOG = ".naive/judge-answers.jsonl";

/** Appends one line. */
export const appendAnswer = (file: string, line: JudgeAnswer) => Effect.gen(function* () {
  yield* (yield* VentureFs).append(file, JSON.stringify(line) + "\n");
});
