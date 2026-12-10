// Proves scripts/split-ledgers.ts on fixture folders: a branch's combined ledger becomes one file per item, the
// composed entries equal the branch ledger, a base entry the branch removed is deleted, and a decisions.json
// whose entries already have files is removed with its bytes matching the composer.
//
//   node scripts/split-ledgers-test.ts

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { entryId, ledgerBytes, type Entry } from "../packages/naive/src/checks/check-not-built.ts";
import { formatDecisionLog } from "../packages/naive/src/engine/decision-log.ts";

const repo = new URL("..", import.meta.url).pathname;
const SCRIPT = join(repo, "scripts/split-ledgers.ts");
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 500)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "split-ledgers-"));

const kept: Entry = { file: "a/README.md", anchor: "aaaaaaaaaaaaaaaa", owner: "V1", text: "The lock is not built." };
const added: Entry = { file: "b/README.md", anchor: "bbbbbbbbbbbbbbbb", owner: "F-sync", text: "The timer is not built." };
const removed: Entry = { file: "c/README.md", anchor: "cccccccccccccccc", owner: "V1", text: "The old gap is not built." };
const base = { says: "why", items: [kept, removed] };
const branch = { says: "why", items: [kept, added] };

const root = join(tmp, "repo");
mkdirSync(join(root, "docs/debt"), { recursive: true });
mkdirSync(join(root, "docs/decisions"), { recursive: true });
const basePath = join(tmp, "base.json");
writeFileSync(basePath, ledgerBytes(base));
writeFileSync(join(root, "docs/debt/not-built.json"), ledgerBytes(branch));
const decision = { id: "TT-001", date: "2026-11-01", decision: "One", status: "in-force" };
writeFileSync(join(root, "docs/decisions/log.json"), `${JSON.stringify({ log: "Fixture log", prefix: "TT" }, null, 2)}\n`);
writeFileSync(join(root, "docs/decisions/TT-001.json"), `${JSON.stringify(decision, null, 2)}\n`);
const combined = formatDecisionLog({ log: "Fixture log", prefix: "TT" }, [decision]);
writeFileSync(join(root, "docs/decisions/decisions.json"), combined);

const ran = spawnSync(process.execPath, [SCRIPT, "--root", root, "--base-file", basePath], { encoding: "utf8" });
const out = ran.stdout + ran.stderr;
t("the script exits 0", ran.status === 0, out);
t("the combined not-built file is gone", !existsSync(join(root, "docs/debt/not-built.json")));
t("the added item is a file and the removed one is not", existsSync(join(root, "docs/debt/not-built", `${entryId(added)}.json`)) && existsSync(join(root, "docs/debt/not-built", `${entryId(kept)}.json`)) && !existsSync(join(root, "docs/debt/not-built", `${entryId(removed)}.json`)));
t("the composed bytes matched the branch ledger", /composed bytes match the old file/.test(out), out);
t("the decision file stays and the combined log is gone", existsSync(join(root, "docs/decisions/TT-001.json")) && !existsSync(join(root, "docs/decisions/decisions.json")));
t("the composed decision bytes matched", /composed bytes match the old file/.test(out.split("decisions:")[1] ?? ""), out);
t("the added item's bytes are the entry", readFileSync(join(root, "docs/debt/not-built", `${entryId(added)}.json`), "utf8").includes(added.text));

// A rebase onto a main that already split. Main added one item and removed one the branch still carries unchanged.
const mainOnly: Entry = { file: "d/README.md", anchor: "dddddddddddddddd", owner: "V3", text: "The cache is not built." };
const dropped: Entry = { file: "e/README.md", anchor: "eeeeeeeeeeeeeeee", owner: "V1", text: "The retired gap is not built." };
const rebase = join(tmp, "rebase");
mkdirSync(join(rebase, "docs/debt/not-built"), { recursive: true });
const baseRebase = { says: "why", items: [kept, removed, dropped] };
const branchRebase = { says: "why", items: [kept, added, dropped] };
writeFileSync(join(tmp, "base-rebase.json"), ledgerBytes(baseRebase));
writeFileSync(join(rebase, "docs/debt/not-built.json"), ledgerBytes(branchRebase));
writeFileSync(join(rebase, "docs/debt/not-built", `${entryId(kept)}.json`), JSON.stringify(kept, null, 2) + "\n");
writeFileSync(join(rebase, "docs/debt/not-built", `${entryId(mainOnly)}.json`), JSON.stringify(mainOnly, null, 2) + "\n");
const again = spawnSync(process.execPath, [SCRIPT, "--root", rebase, "--base-file", join(tmp, "base-rebase.json")], { encoding: "utf8" });
const againOut = again.stdout + again.stderr;
t("a rebase with a main-only item exits 0", again.status === 0, againOut);
t("the combined file is deleted when main already has item files", !existsSync(join(rebase, "docs/debt/not-built.json")));
t("an item main added stays", existsSync(join(rebase, "docs/debt/not-built", `${entryId(mainOnly)}.json`)));
t("an entry main removed is not seeded back", !existsSync(join(rebase, "docs/debt/not-built", `${entryId(dropped)}.json`)));
t("the branch's added entry is written and the branch's removal stays gone", existsSync(join(rebase, "docs/debt/not-built", `${entryId(added)}.json`)) && !existsSync(join(rebase, "docs/debt/not-built", `${entryId(removed)}.json`)));

rmSync(tmp, { recursive: true, force: true });
console.log(failed ? `\n${failed} failing` : "\nall passed");
process.exit(failed ? 1 : 0);
