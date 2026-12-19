// Regenerates marker-delimited inventory blocks in tracked Markdown files (EE-472), the --fix mode of the
// generated-block check. It lives outside packages/daedalus/src/checks so the check itself stays read-only and the
// direct-writes list (packages/naive/src/platform/direct-writes.json, which may only shrink) gains no entry.
//
//   node packages/daedalus/scripts/generate-blocks.ts [--root <dir>]
//
// Writes only files whose marker-bounded spans changed and that have no structural marker error; prose outside the
// markers is never edited. Exit 1 when a structural marker error is found.

import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { Effect } from "effect";
import { CannotRun } from "../../naive/src/core/effect/errors.ts";
import { VentureFs } from "../../naive/src/core/effect/fs.ts";
import { describe, runMain } from "../../naive/src/core/effect/run.ts";
import { checkGeneratedBlocks, formatBlockFindings } from "../src/checks/check-generated-blocks.ts";

const isMain = process.argv[1] !== undefined && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const argv = process.argv.slice(2);
  const rootIdx = argv.indexOf("--root");
  const root = rootIdx >= 0 && argv[rootIdx + 1] ? argv[rootIdx + 1]! : new URL("../../..", import.meta.url).pathname;

  void runMain(
    Effect.gen(function* () {
      const fs = yield* VentureFs;
      const result = yield* checkGeneratedBlocks(root, { fix: true });
      for (const r of result.rewrites) {
        yield* fs.writeText(join(root, r.file), r.content).pipe(
          Effect.mapError((e) => new CannotRun({ message: `write ${r.file}: ${describe(e)}`, cause: e })),
        );
      }
      if (result.findings.length > 0) {
        process.stdout.write(`${formatBlockFindings(result.findings)}\nFAIL  ${result.findings.length} generated-block finding(s)\n`);
        process.exitCode = 1;
      } else if (result.filesUpdated.length > 0) {
        process.stdout.write(`fixed ${result.filesUpdated.length} file(s): ${result.filesUpdated.join(", ")}\n`);
      } else {
        process.stdout.write(`pass  ${result.blocksChecked} generated block(s) across ${result.filesScanned} Markdown files fresh\n`);
      }
    }),
  );
}
