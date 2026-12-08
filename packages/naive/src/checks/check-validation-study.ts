// Checks the validation study's records across files: each interview's ICP profile exists and its consent
// was given; each feedback record names a capability and checkpoint in beta/capabilities.json; a fixed bug
// says what fixed it.
//
//   node packages/naive/src/checks/check-validation-study.ts <dir> [--json]
//
// <dir> is a venture or a folder of ventures. Exits 1 on a failure.
//
// Every record is read through VentureFs (EE-125), so a caller can run the check over MemoryFs, and the CLI runs
// that one Effect at the edge.

import { Effect } from "effect";
import { join } from "node:path";
import type { IoError, NotFound, ParseError } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { isVentureDirEffect } from "../core/venture-paths-effect.ts";
import { ventureFile } from "../core/venture-paths.ts";
import type { BetaCapabilities, Bug, ValidationFeedback, ValidationInterview } from "../records/types/records.d.ts";

type Read = IoError | NotFound | ParseError;

// The plugin beta's capability order (beta/capabilities.json), read as data: the gate itself is a harness's
// (packages/naive/src/interfaces/beta-gate.ts), and no check imports a harness.
const manifest = (): Effect.Effect<BetaCapabilities, Read, "naive/VentureFs"> =>
  readJson(new URL("../../../../beta/capabilities.json", import.meta.url).pathname) as Effect.Effect<BetaCapabilities, Read, "naive/VentureFs">;

/** Every JSON record in d, by file name, and no record at all when the folder is not there. */
const records = Effect.fnUntraced(function* (d: string): Effect.fn.Return<{ f: string, r: unknown }[], Read, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  if (!(yield* fs.exists(d))) return [];
  const out: { f: string, r: unknown }[] = [];
  for (const f of (yield* fs.list(d)).filter((n) => n.endsWith(".json"))) out.push({ f, r: yield* readJson(join(d, f)) });
  return out;
});

/** The same records read as T, which the caller names for the folder it asks for. */
const list = <T>(d: string): Effect.Effect<{ f: string, r: T }[], Read, "naive/VentureFs"> =>
  records(d) as Effect.Effect<{ f: string, r: T }[], Read, "naive/VentureFs">;

/** Every venture folder at or under d, nested ones included, skipping dot folders and node_modules. */
const venturesUnder = Effect.fnUntraced(function* (d: string): Effect.fn.Return<string[], never, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const out: string[] = (yield* isVentureDirEffect(d)) ? [d] : [];
  for (const name of yield* fs.list(d).pipe(Effect.orElseSucceed((): string[] => []))) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    if (yield* fs.isDirectory(join(d, name))) out.push(...(yield* venturesUnder(join(d, name))));
  }
  return out;
});

/** What is wrong with one venture's validation study records. */
export const check = Effect.fn("checkValidationStudy")(function* (dir: string): Effect.fn.Return<string[], Read, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const problems: string[] = [];
  const m = yield* manifest();
  for (const { f, r } of yield* list<ValidationInterview>(ventureFile(dir, "validation/interviews"))) {
    if (r.id !== f.replace(/\.json$/, "")) problems.push(`validation/interviews/${f}: id ${r.id} is not the file name`);
    if (!r.consent?.given) problems.push(`validation/interviews/${f}: no consent given; keep only the raw source until there is`);
    if (r.icp && !(yield* fs.exists(ventureFile(dir, `foundation/icp/${r.icp}.json`)))) problems.push(`validation/interviews/${f}: no ICP profile ${r.icp} (foundation/icp/${r.icp}.json)`);
    if (r.follow_up?.outcome_vs_prediction && !r.prediction) problems.push(`validation/interviews/${f}: a follow-up outcome without a prediction to compare it to`);
  }
  for (const { f, r } of yield* list<ValidationFeedback>(ventureFile(dir, "validation/feedback"))) {
    const cap = m.capabilities.find((c) => c.id === r.capability);
    if (!cap) problems.push(`validation/feedback/${f}: no beta capability ${r.capability}`);
    else if (cap.checkpoint.id !== r.checkpoint) problems.push(`validation/feedback/${f}: ${r.capability}'s checkpoint is ${cap.checkpoint.id}, not ${r.checkpoint}`);
  }
  for (const { f, r } of yield* list<Bug>(ventureFile(dir, "product/bugs")))
    if (r.status === "fixed" && !r.fixed_in) problems.push(`product/bugs/${f}: fixed, but fixed_in is missing`);
  return problems;
});

/** The ventures under root (root itself when it is one) and what is wrong with each one's records. */
export const checkUnder = Effect.fn("checkValidationStudyUnder")(function* (root: string): Effect.fn.Return<{ problems: string[], ventures: number }, Read, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const dirs = (yield* isVentureDirEffect(root)) ? [root] : yield* venturesUnder(root);
  const problems: string[] = [];
  for (const dir of dirs) problems.push(...(yield* check(dir)));
  return { problems, ventures: dirs.length };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = process.argv[2];
  if (!root) { console.error("usage: node packages/naive/src/checks/check-validation-study.ts <dir> [--json]"); process.exit(2); }
  await runMain(Effect.map(checkUnder(root), ({ problems, ventures }) => {
    if (process.argv.includes("--json")) console.log(JSON.stringify({ ok: !problems.length, problems }, null, 2));
    else console.log(problems.length ? problems.map((p) => `FAIL  ${p}`).join("\n") : `validation study records: ${ventures} venture(s) checked`);
    if (problems.length) process.exitCode = 1;
  }));
}
