// The judge answer log, <venture>/.naive/judge-answers.jsonl (EE-252): one line per judgment request the judgment cache
// answered (packages/naive/src/engine/caching.ts), cached or not, against packages/naive/src/records/judge-answer.schema.json.
// The cache is the only writer. A new line is chained, by the run log's rule, and takes its sequence number from the
// venture's one timeline (packages/naive/src/platform/graph/timeline.ts). A line written before the chain has neither
// prev nor hash, and is read as before the chain. A retry of the same body returns the line already written.
//
//   appendAnswer(dir, line)    an Effect that appends one line and returns the text written

import { createHash } from "node:crypto";
import { Effect } from "effect";
import type { JudgeAnswer } from "../records/types/records.d.ts";
import { appendLine } from "../platform/graph/timeline.ts";

export const LOG = ".naive/judge-answers.jsonl";

const bodyKey = (line: JudgeAnswer): string => createHash("sha256").update(JSON.stringify(line)).digest("hex");

/** Appends one line on the timeline and returns the text written, chain fields included. */
export const appendAnswer = Effect.fnUntraced(function* (dir: string, line: JudgeAnswer) {
  const written = yield* appendLine(dir, "judge", line, [], bodyKey(line));
  return written.text;
});
