// The canary on an eval file (EE-198). One fixed string per file, compared by equality.
// A missing canary, or any other string, fails. This decides no term.
//
//   node packages/naive/src/checks/check-canary.ts [root]

import { Effect } from "effect";
import { join } from "node:path";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";

/** The fixed canary for each eval file, repo-relative. BIG-bench style: one string, equality only. */
export const CANARIES: Readonly<Record<string, string>> = {
  "packages/naive/evals/discovery-subscription.json": "f4c8a1e2-7b36-4d90-8e15-2a6c9b0d3f71",
};

/** The error when the file's canary is not the fixed string, or the file has none registered. */
export function canaryError(rel: string, value: unknown): string | null {
  const expected = CANARIES[rel];
  if (expected === undefined) return `${rel}: no fixed canary for this eval file`;
  if (value === undefined) return `${rel}: canary is missing`;
  if (value !== expected) return `${rel}: canary does not match the fixed string`;
  return null;
}

/** The canary errors in every registered eval file under root. It reads through VentureFs (EE-125). */
export const checkCanaries = Effect.fn("checkCanaries")(function* (root: string): Effect.fn.Return<string[], never, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const errors: string[] = [];
  for (const rel of Object.keys(CANARIES)) {
    const file = join(root, rel);
    if (!(yield* fs.exists(file))) { errors.push(`${rel}: canary file is missing`); continue; }
    // A file that is not JSON reads as no canary at all, which canaryError reports as missing.
    const parsed = yield* readJson(file).pipe(Effect.orElseSucceed((): unknown => null));
    const value = typeof parsed === "object" && parsed !== null && "canary" in parsed ? parsed.canary : undefined;
    const error = canaryError(rel, value);
    if (error) errors.push(error);
  }
  return errors;
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = process.argv[2] ? process.argv[2].replace(/\/$/, "") : new URL("../../../..", import.meta.url).pathname.replace(/\/$/, "");
  await runMain(Effect.map(checkCanaries(root), (errors) => {
    for (const error of errors) console.log(`FAIL ${error}`);
    if (errors.length) { process.exitCode = 1; return; }
    console.log("ok");
  }));
}
