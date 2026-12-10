// Checks the decision files in docs/decisions/. It does not write docs/decisions/decisions.json.
//
//   node scripts/decisions.ts --check     exit 1 when the combined file is back, or a decision file is wrong
//   node scripts/decisions.ts --root <dir>  read another copy of the repository (scripts/decisions-test.ts)
//
// Each decision is docs/decisions/<id>.json. log.json holds the envelope. Readers compose the log with
// formatDecisionLog in packages/naive/src/engine/decision-log.ts, which is the bytes the combined file used to
// hold. A file whose id is not its name, an id two files share, and a file that is not a JSON object are each
// refused with its path. The composed log is checked against decision.schema.json.

import { Effect } from "effect";
import { join } from "node:path";
import { CannotRun, Refused, type NaiveError } from "../packages/naive/src/core/effect/errors.ts";
import { VentureFs } from "../packages/naive/src/core/effect/fs.ts";
import { runMain } from "../packages/naive/src/core/effect/run.ts";
import { COMBINED_LOG, DECISION_DIR, readDecisionLog } from "../packages/naive/src/engine/decision-log.ts";
import { validateValue } from "../packages/naive/src/records/validate.ts";

const args = process.argv.slice(2);
const at = args.indexOf("--root");
const root = at >= 0 ? args[at + 1] : new URL("..", import.meta.url).pathname;

const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
  const fs = yield* VentureFs;
  if (yield* fs.exists(join(root, COMBINED_LOG))) {
    return yield* new Refused({
      rule: "combined-ledger",
      message: `${COMBINED_LOG} is back. Readers compose ${DECISION_DIR}/<id>.json. Delete the combined file.`,
    });
  }
  const log = yield* readDecisionLog(root);
  const value: unknown = JSON.parse(log.bytes);
  const checked = validateValue("decision.schema.json", value);
  if (checked.status !== 0) return yield* new CannotRun({ message: (checked.stdout + checked.stderr).trim() });
  console.log(`${DECISION_DIR}/ composes ${log.entries.length} decisions`);
});

if (import.meta.url === `file://${process.argv[1]}`) await runMain(program);
