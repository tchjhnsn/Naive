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

import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const path = process.argv[2] ?? fileURLToPath(new URL("../../../../docs/decisions", import.meta.url));

type Row = { id?: unknown };
type Log = { decisions?: Row[] };

const read = (file: string): Row => {
  try {
    return JSON.parse(readFileSync(file, "utf8")) as Row;
  } catch {
    console.error(`cannot read ${file}`);
    process.exit(2);
  }
};

const isFolder = (() => { try { return statSync(path).isDirectory(); } catch { return false; } })();

if (isFolder) {
  const files = readdirSync(path).filter((f) => f.endsWith(".json") && f !== "log.json" && f !== "decisions.json").sort();
  const where = new Map<string, string[]>();
  const misnamed: string[] = [];
  for (const f of files) {
    const row = read(join(path, f));
    const name = f.slice(0, -".json".length);
    if (typeof row?.id === "string") where.set(row.id, [...(where.get(row.id) ?? []), join(path, f)]);
    if (row?.id !== name) misnamed.push(`${join(path, f)}: its id is ${JSON.stringify(row?.id)}, not ${name}; a decision file is named <id>.json`);
  }
  const dups = [...where.entries()].filter(([, found]) => found.length > 1).map(([id, found]) => `${id} (${found.join(", ")})`);
  if (dups.length > 0) console.error(`duplicate decision id: ${dups.join("; ")}`);
  for (const m of misnamed) console.error(m);
  if (dups.length > 0 || misnamed.length > 0) process.exit(1);
  console.log(`ok (${files.length} decision files)`);
} else {
  const raw: unknown = read(path);
  const decisions = raw !== null && typeof raw === "object" && "decisions" in raw
    ? (raw as Log).decisions
    : undefined;
  if (!Array.isArray(decisions)) {
    console.error(`${path} has no decisions array`);
    process.exit(2);
  }

  const seen = new Map<string, number>();
  for (const row of decisions) {
    if (typeof row?.id !== "string") continue;
    seen.set(row.id, (seen.get(row.id) ?? 0) + 1);
  }
  const dups = [...seen.entries()].filter(([, n]) => n > 1).map(([id, n]) => `${id} (${n})`);
  if (dups.length > 0) {
    console.error(`duplicate decision id: ${dups.join(", ")}`);
    process.exit(1);
  }
  console.log("ok");
}
