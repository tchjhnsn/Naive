// The docs job's design check. Paths, commands and the gate live in ci-paths.ts. This reads the
// repository and prints the findings.
//
//   node scripts/docs-suite.ts design -- <changed file>...

import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import { CannotRun, type IoError, type NotFound } from "../packages/naive/src/core/effect/errors.ts";
import { VentureFs } from "../packages/naive/src/core/effect/fs.ts";
import { err, out } from "../packages/naive/src/core/effect/print.ts";
import { runMain } from "../packages/naive/src/core/effect/run.ts";
import { citedPaths, commandNames, designReport, isDesignDoc } from "./ci-paths.ts";

const root = fileURLToPath(new URL("..", import.meta.url));

const design = Effect.fnUntraced(function* (files: readonly string[]): Effect.fn.Return<void, IoError | NotFound | CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const wanted = files.filter(isDesignDoc);
  if (wanted.length === 0) {
    yield* out("no changed design doc");
    return;
  }
  const names = yield* fs.list(join(root, "docs/decisions"));
  const decisions = new Set(names.filter((name) => /^EE-\d+\.json$/.test(name)).map((name) => name.slice(0, -5)));
  const naive = yield* fs.readText(join(root, "packages/naive/src/interfaces/cli/naive.ts"));
  const mentura = yield* fs.readText(join(root, "packages/naive/src/interfaces/cli/mentura.ts"));
  const commands = new Set([...commandNames(naive), ...commandNames(mentura)]);
  const docs = [];
  for (const file of wanted) {
    const text = yield* fs.readText(join(root, file));
    docs.push({ file, text });
  }
  const cited = new Set(docs.flatMap((doc) => citedPaths(doc.text)));
  const present = new Set<string>();
  for (const path of cited) if (yield* fs.exists(join(root, path))) present.add(path);
  const report = designReport(docs, (path) => present.has(path), decisions, commands);
  for (const warning of report.warnings) yield* out(`::warning file=${warning.file},line=${warning.line}::${warning.why}`);
  for (const error of report.errors) yield* err(`${error.file}:${error.line}: ${error.claim}: ${error.why}`);
  if (report.errors.length > 0) return yield* new CannotRun({ message: `${report.errors.length} design claims do not match the code` });
  yield* out(`${wanted.length} design docs match the code`);
});

if (import.meta.url === `file://${process.argv[1]}` && process.argv[2] === "design") {
  const dash = process.argv.indexOf("--");
  const files = dash >= 0 ? process.argv.slice(dash + 1) : [];
  await runMain(design(files));
}
