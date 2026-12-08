// Whether a venture record is observed or a person is running it (EE-193).
// Absence passes as unknown. observed and run pass their conduct terms. Any other present value is illegal.
//
//   node packages/naive/src/checks/check-venture-mode.ts <venture dir>
//
// It reads venture.json through VentureFs (EE-125) and fails with CannotRun when there is none, and the CLI runs
// that one Effect at the edge.

import { Effect } from "effect";

import { CannotRun } from "../core/effect/errors.ts";
import { readJson } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { judgeConduct, type ConductJudgment } from "../terms/conduct.ts";
import { ventureFile } from "../core/venture-paths.ts";

/** The conduct judgment on one venture's record. */
export const checkVentureMode = Effect.fn("checkVentureMode")(function* (dir: string): Effect.fn.Return<ConductJudgment, CannotRun, "naive/VentureFs"> {
  const raw = yield* readJson(ventureFile(dir, "venture.json")).pipe(Effect.mapError(() => new CannotRun({ message: `no venture.json in ${dir}` })));
  return judgeConduct(raw);
});

const dir = process.argv[2];
if (!dir) { console.error("usage: node packages/naive/src/checks/check-venture-mode.ts <venture dir>"); process.exit(2); }

await runMain(Effect.map(checkVentureMode(dir), (judgment) => {
  if (judgment.verdict === "unknown") { console.log("unknown"); return; }
  if (judgment.verdict === "illegal") { console.error(`illegal ${JSON.stringify(judgment.value)}`); process.exitCode = 1; return; }
  if (!judgment.result.pass) { console.error(judgment.result.failed.join(", ") || judgment.verdict); process.exitCode = 1; return; }
  console.log(judgment.verdict);
}).pipe(Effect.catchTag("CannotRun", (e) => Effect.sync(() => { console.error(e.message); process.exitCode = 2; }))));
