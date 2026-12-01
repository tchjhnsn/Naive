// Tests scripts/decisions.ts on fixture folders: the array it writes from one file per decision is sorted by id with
// the schema's key order, --check passes on what it wrote and fails on a stale file naming the regenerate command,
// and a file whose id is not its name, two files sharing an id and a file that is not a JSON object are each refused
// with the file's path.
//
//   node scripts/decisions-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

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
const written = (root: string) => readFileSync(join(root, FILE), "utf8");

// Two decisions, the later id written first and its keys out of the schema's order.
const entries = {
  "TT-002": { status: "in-force", decision: "The second decision", id: "TT-002", date: "2026-11-02", why: "because" },
  "TT-001": { id: "TT-001", date: "2026-11-01", decision: "The first decision", status: "in-force" },
};

const round = fixture(entries);
const wrote = gen(round);
t("the generator writes the file", wrote.status === 0 && /wrote .*decisions.json: 2 decisions/.test(wrote.out), wrote.out);
const log = JSON.parse(written(round)) as { log: string; prefix: string; decisions: Entry[] };
t("the envelope comes from log.json", log.log === "Fixture log" && log.prefix === "TT", log);
t("entries are sorted by id ascending", log.decisions.map((d) => d.id).join(" ") === "TT-001 TT-002", log.decisions.map((d) => d.id));
t("keys are in the schema's order, absent keys absent", Object.keys(log.decisions[1]).join(" ") === "id date decision why status", Object.keys(log.decisions[1]));
t("the file is 2-space JSON with one trailing newline", written(round).startsWith("{\n  \"log\"") && written(round).endsWith("\n}\n"), written(round).slice(-20));
t("--check passes on what it wrote", gen(round, "--check").status === 0, gen(round, "--check").out);

const stale = fixture(entries);
gen(stale);
writeFileSync(join(stale, DIR, "TT-003.json"), `${JSON.stringify({ id: "TT-003", date: "2026-11-03", decision: "A third", status: "proposed" }, null, 2)}\n`);
const check = gen(stale, "--check");
t("--check fails on a stale file and names the regenerate command", check.status === 1 && /decisions.json is stale: regenerate it with node scripts\/decisions.ts/.test(check.out), check.out);
t("--check writes nothing", !written(stale).includes("TT-003"), written(stale));
t("--check passes once regenerated", gen(stale).status === 0 && gen(stale, "--check").status === 0);

const misnamed = gen(fixture({ "TT-001": { id: "TT-001", date: "2026-11-01", decision: "One", status: "in-force" }, "TT-009": { id: "TT-002", date: "2026-11-02", decision: "Two", status: "in-force" } }));
t("a file whose id is not its name is refused with its path", misnamed.status === 1 && /docs\/decisions\/TT-009.json: its id is "TT-002", not TT-009/.test(misnamed.out), misnamed.out);
t("a misnamed file keeps its entry out of the array", !misnamed.out.includes("wrote"), misnamed.out);

const twice = fixture({ "TT-001": { id: "TT-001", date: "2026-11-01", decision: "One", status: "in-force" } });
writeFileSync(join(twice, DIR, "TT-002.json"), `${JSON.stringify({ id: "TT-001", date: "2026-11-02", decision: "Two", status: "in-force" }, null, 2)}\n`);
const dup = gen(twice, "--check");
t("a repeated id is refused with both files", dup.status === 1 && /duplicate decision id TT-001: docs\/decisions\/TT-001.json, docs\/decisions\/TT-002.json/.test(dup.out), dup.out);

const broken = fixture({ "TT-001": { id: "TT-001", date: "2026-11-01", decision: "One", status: "in-force" } });
writeFileSync(join(broken, DIR, "TT-002.json"), "[]\n");
const notObject = gen(broken);
t("a file that is not a JSON object is refused with its path", notObject.status === 1 && /docs\/decisions\/TT-002.json is not a JSON object/.test(notObject.out), notObject.out);

rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `\n${failed} failing` : "\nall passed");
process.exit(failed ? 1 : 0);
