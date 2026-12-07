// Decision ids are unique. decision.schema.json allows the same id on two entries, so a
// rebase can append a second copy of an id the log already holds. This check compares id
// strings. It decides no term.
//
//   node packages/naive/src/checks/check-decisions.ts [path]
//
// With no path it reads the docs/decisions/ folder, where the schema's own log is one decision per file
// (docs/decisions/<id>.json, generated into decisions.json by scripts/decisions.ts): it fails when two files share an
// id, and when a file's id is not its name, since the name is what keeps the ids apart. A folder given as the path is
// read the same way. With a file it reads that one log's decisions array, as a venture keeps its log in one file, and
// fails on an id the array repeats.
//
// It reads through VentureFs (EE-125): a file it cannot read, and a log with no decisions array, fail with CannotRun
// and exit 2, and the CLI runs that one Effect at the edge.

import { Effect } from "effect";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CannotRun } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";

type Row = { id?: unknown };
type Log = { decisions?: Row[] };

/** What one run found: the repeated ids, the files whose name is not their id, and how many entries were read. */
export type Found = { readonly dups: string[], readonly misnamed: string[], readonly files: number, readonly folder: boolean };

const read = (file: string) => readJson(file).pipe(Effect.mapError(() => new CannotRun({ message: `cannot read ${file}` })));

/** The repeated decision ids at a path: one decision per file in a folder, else one log's decisions array. */
export const checkDecisions = Effect.fn("checkDecisions")(function* (path: string): Effect.fn.Return<Found, CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  if (yield* fs.isDirectory(path)) {
    const files = (yield* fs.list(path).pipe(Effect.orElseSucceed((): string[] => []))).filter((f) => f.endsWith(".json") && f !== "log.json" && f !== "decisions.json");
    const where = new Map<string, string[]>();
    const misnamed: string[] = [];
    for (const f of files) {
      const row = (yield* read(join(path, f))) as Row;
      const name = f.slice(0, -".json".length);
      if (typeof row?.id === "string") where.set(row.id, [...(where.get(row.id) ?? []), join(path, f)]);
      if (row?.id !== name) misnamed.push(`${join(path, f)}: its id is ${JSON.stringify(row?.id)}, not ${name}; a decision file is named <id>.json`);
    }
    const dups = [...where.entries()].filter(([, found]) => found.length > 1).map(([id, found]) => `${id} (${found.join(", ")})`);
    return { dups, misnamed, files: files.length, folder: true };
  }
  const raw = yield* read(path);
  const decisions = raw !== null && typeof raw === "object" && "decisions" in raw ? (raw as Log).decisions : undefined;
  if (!Array.isArray(decisions)) return yield* new CannotRun({ message: `${path} has no decisions array` });
  const seen = new Map<string, number>();
  for (const row of decisions) {
    if (typeof row?.id !== "string") continue;
    seen.set(row.id, (seen.get(row.id) ?? 0) + 1);
  }
  return { dups: [...seen.entries()].filter(([, n]) => n > 1).map(([id, n]) => `${id} (${n})`), misnamed: [], files: decisions.length, folder: false };
});

const path = process.argv[2] ?? fileURLToPath(new URL("../../../../docs/decisions", import.meta.url));
await runMain(Effect.map(checkDecisions(path), ({ dups, misnamed, files, folder }) => {
  if (folder) {
    if (dups.length > 0) console.error(`duplicate decision id: ${dups.join("; ")}`);
    for (const m of misnamed) console.error(m);
    if (dups.length > 0 || misnamed.length > 0) { process.exitCode = 1; return; }
    console.log(`ok (${files} decision files)`);
    return;
  }
  if (dups.length > 0) { console.error(`duplicate decision id: ${dups.join(", ")}`); process.exitCode = 1; return; }
  console.log("ok");
}).pipe(Effect.catchTag("CannotRun", (e) => Effect.sync(() => { console.error(e.message); process.exitCode = 2; }))));
