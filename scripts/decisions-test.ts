// Tests the decision log composer on fixture folders: the bytes it composes from one file per decision are sorted
// by id with the schema's key order, the check passes when no combined file is there and fails when one is, and a
// file whose id is not its name, two files sharing an id and a file that is not a JSON object are each refused
// with the file's path.
//
//   node scripts/decisions-test.ts

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { formatDecisionLog } from "../packages/naive/src/engine/decision-log.ts";

const repo = new URL("..", import.meta.url).pathname;
const GEN = join(repo, "scripts/decisions.ts");
const DIR = "docs/decisions";
const FILE = `${DIR}/decisions.json`;

let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "decisions-test-"));
let n = 0;

type Entry = { [key: string]: unknown };
/** A fixture repository: the envelope, and one file per entry named by the key, so a test can misname one. */
function fixture(files: { [name: string]: Entry }): string {
  const root = join(tmp, `r-${++n}`);
  mkdirSync(join(root, DIR), { recursive: true });
  writeFileSync(join(root, DIR, "log.json"), `${JSON.stringify({ log: "Fixture log", prefix: "TT" }, null, 2)}\n`);
  for (const [name, entry] of Object.entries(files)) writeFileSync(join(root, DIR, `${name}.json`), `${JSON.stringify(entry, null, 2)}\n`);
  return root;
}
const gen = (root: string, ...args: string[]) => { const r = spawnSync(process.execPath, [GEN, ...args, "--root", root], { encoding: "utf8" }); return { status: r.status, out: r.stdout + r.stderr }; };

// Two decisions, the later id written first and its keys out of the schema's order.
const entries = {
  "TT-002": { status: "in-force", decision: "The second decision", id: "TT-002", date: "2026-11-02", why: "because" },
  "TT-001": { id: "TT-001", date: "2026-11-01", decision: "The first decision", status: "in-force" },
};

const bytes = formatDecisionLog({ log: "Fixture log", prefix: "TT" }, Object.values(entries));
const log = JSON.parse(bytes) as { log: string; prefix: string; decisions: Entry[] };
t("the envelope comes from log.json", log.log === "Fixture log" && log.prefix === "TT", log);
t("entries are sorted by id ascending", log.decisions.map((d) => d.id).join(" ") === "TT-001 TT-002", log.decisions.map((d) => d.id));
t("keys are in the schema's order, absent keys absent", Object.keys(log.decisions[1]).join(" ") === "id date decision why status", Object.keys(log.decisions[1]));
t("the composed log is 2-space JSON with one trailing newline", bytes.startsWith("{\n  \"log\"") && bytes.endsWith("\n}\n"), bytes.slice(-20));
t("composing twice returns the same bytes", formatDecisionLog({ log: "Fixture log", prefix: "TT" }, log.decisions) === bytes);

const round = fixture(entries);
const wrote = gen(round, "--check");
t("the check composes the files and writes no combined file", wrote.status === 0 && /docs\/decisions\/ composes 2 decisions/.test(wrote.out) && !existsSync(join(round, FILE)), wrote.out);

const stale = fixture(entries);
writeFileSync(join(stale, FILE), `${bytes.slice(0, -1)} \n`);
const check = gen(stale, "--check");
t("--check fails when the combined file is back", check.status === 1 && /decisions\.json is back/.test(check.out), check.out);
t("--check writes nothing", readFileSync(join(stale, FILE), "utf8") === `${bytes.slice(0, -1)} \n`);

const misnamed = gen(fixture({ "TT-001": { id: "TT-001", date: "2026-11-01", decision: "One", status: "in-force" }, "TT-009": { id: "TT-002", date: "2026-11-02", decision: "Two", status: "in-force" } }));
t("a file whose id is not its name is refused with its path", misnamed.status !== 0 && /docs\/decisions\/TT-009.json: its id is "TT-002", not TT-009/.test(misnamed.out), misnamed.out);

const twice = fixture({ "TT-001": { id: "TT-001", date: "2026-11-01", decision: "One", status: "in-force" } });
writeFileSync(join(twice, DIR, "TT-002.json"), `${JSON.stringify({ id: "TT-001", date: "2026-11-02", decision: "Two", status: "in-force" }, null, 2)}\n`);
const dup = gen(twice, "--check");
t("a repeated id is refused with both files", dup.status !== 0 && /duplicate decision id TT-001: docs\/decisions\/TT-001.json, docs\/decisions\/TT-002.json/.test(dup.out), dup.out);

const broken = fixture({ "TT-001": { id: "TT-001", date: "2026-11-01", decision: "One", status: "in-force" } });
writeFileSync(join(broken, DIR, "TT-002.json"), "[]\n");
const notObject = gen(broken);
t("a file that is not a JSON object is refused with its path", notObject.status !== 0 && /docs\/decisions\/TT-002.json is not a JSON object/.test(notObject.out), notObject.out);

rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `\n${failed} failing` : "\nall passed");
process.exit(failed ? 1 : 0);
