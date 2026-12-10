// The decision-id check passes the schema log, as the folder of one file per decision and as one log's array,
// and fails a log whose first id is repeated, a folder where two files share an id, and a file misnamed for its id.
//
//   node packages/naive/src/checks/check-decisions-test.ts

import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../../..", import.meta.url));
const check = join(root, "packages/naive/src/checks/check-decisions.ts");

const run = (...args: string[]): { status: number | null; stderr: string } => {
  const child = spawnSync(process.execPath, [check, ...args], { encoding: "utf8" });
  return { status: child.status, stderr: child.stderr };
};
/** A folder of decision files, one per entry, named by the key so a test can misname one. */
const folder = (files: { [name: string]: { id: string } }): string => {
  const dir = mkdtempSync(join(tmpdir(), "decisions-folder-"));
  writeFileSync(join(dir, "log.json"), JSON.stringify({ log: "Fixture log", prefix: "TT" }));
  for (const [name, entry] of Object.entries(files)) writeFileSync(join(dir, `${name}.json`), JSON.stringify(entry));
  return dir;
};

let failed = 0;
const expect = (name: string, ok: boolean, detail = ""): void => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${detail}`}`);
  if (!ok) failed++;
};

const one = { log: "Fixture", prefix: "EE", decisions: [{ id: "EE-001" }, { id: "EE-002" }] };
const copy = join(mkdtempSync(join(tmpdir(), "decisions-")), "decisions.json");
writeFileSync(copy, JSON.stringify(one));
const clean = run(copy);
expect("a log file with unique ids passes", clean.status === 0, clean.stderr);
one.decisions.push(one.decisions[0]);
writeFileSync(copy, JSON.stringify(one));
const dup = run(copy);
expect("a duplicated id fails", dup.status === 1, String(dup.status));
expect("the failure names the id", dup.stderr.includes("EE-001"), dup.stderr);

// Folder mode: the schema's own log is one file per decision, and with no argument the check reads that folder.
const own = run();
expect("with no argument the docs/decisions/ folder passes", own.status === 0, own.stderr);
const named = run(join(root, "docs/decisions"));
expect("the folder named as the argument passes too", named.status === 0, named.stderr);

const shared = folder({ "TT-001": { id: "TT-001" }, "TT-002": { id: "TT-001" } });
const twice = run(shared);
expect("two files sharing an id fail", twice.status === 1, String(twice.status));
expect("that failure names the id and both files", twice.stderr.includes("TT-001") && twice.stderr.includes("TT-002.json"), twice.stderr);

const wrong = run(folder({ "TT-001": { id: "TT-001" }, "TT-009": { id: "TT-002" } }));
expect("a file whose id is not its name fails, naming the file", wrong.status === 1 && wrong.stderr.includes("TT-009.json"), wrong.stderr);

if (failed > 0) process.exit(1);
