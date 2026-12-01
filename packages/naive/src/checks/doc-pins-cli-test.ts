#!/usr/bin/env node
// Cases for the write paths of packages/naive/src/checks/check-docs-claims.ts on pinned claims: --fix-pins records,
// repins and drops, --confirm takes a stale claim back, and neither writes without --by. Each runs on a folder of
// its own through --pin-root and --lock, so the repository's lock is never touched.
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { LockEntry } from "./doc-pins.ts";

const repo = new URL("../../../..", import.meta.url).pathname;
let failed = 0;
const check = (name: string, good: boolean, detail = "") => { if (!good) failed++; console.log(`${good ? "pass" : "FAIL"}  ${name}${good ? "" : `\n  ${detail}`}`); };

const root = mkdtempSync(join(tmpdir(), "doc-pins-cli-"));
mkdirSync(join(root, "src"));
const code = Array.from({ length: 10 }, (_, i) => `export const v${i + 1} = ${i + 1};`);
const doc = join(root, "README.md");
const lockFile = join(root, "doc-claims.lock.json");
writeFileSync(join(root, "src/a.ts"), code.join("\n"));
writeFileSync(doc, "# A\n\nThe third to fifth values count up ([a.ts](src/a.ts#L3-L5)).\n");
const run = (...args: string[]) => spawnSync("node", ["packages/naive/src/checks/check-docs-claims.ts", doc, "--pin-root", root, "--lock", lockFile, ...args], { cwd: repo, encoding: "utf8" });
const lock = (): LockEntry[] => JSON.parse(readFileSync(lockFile, "utf8"));

let r = run();
check("a new pin is unlocked and fails", r.status === 1 && /unlocked src\/a\.ts#L3-L5/.test(r.stdout), r.stdout);
r = run("--fix-pins");
check("--fix-pins without --by exits 2 and writes nothing", r.status === 2 && /needs --by/.test(r.stderr) && spawnSync("test", ["-e", lockFile]).status !== 0, r.stderr);
r = run("--fix-pins", "--by", "--confirm");
check("--by followed by another flag is no name", r.status === 2, r.stderr);
r = run("--fix-pins", "--by", "T");
check("--fix-pins --by records the pin with who confirmed it", r.status === 0 && /recorded README\.md:3/.test(r.stdout) && lock().length === 1 && lock()[0].confirmed.by === "T" && lock()[0].lines.join() === "3,5", r.stdout);
check("a recorded pin is fresh", run().status === 0);

writeFileSync(join(root, "src/a.ts"), ["// one", "// two", ...code].join("\n"));
r = run();
check("lines pushed down warn as moved and pass", r.status === 0 && /moved src\/a\.ts#L3-L5 is now at lines 5-7/.test(r.stdout), r.stdout);
r = run("--fix-pins", "--by", "T");
check("--fix-pins repins the link and the lock", r.status === 0 && readFileSync(doc, "utf8").includes("(src/a.ts#L5-L7)") && lock()[0].lines.join() === "5,7", r.stdout);

writeFileSync(join(root, "src/a.ts"), ["// one", "// two", ...code.map((l) => l.replace("v4 = 4", "v4 = 40"))].join("\n"));
r = run();
check("an edit inside the lines is stale and fails", r.status === 1 && /stale src\/a\.ts#L5-L7/.test(r.stdout), r.stdout);
check("--fix-pins does not confirm a stale claim", run("--fix-pins", "--by", "T").status === 1);
r = run("--confirm", "README.md:3");
check("--confirm without --by exits 2", r.status === 2, r.stderr);
const before = lock()[0].sha256;
r = run("--confirm", "README.md:3", "--by", "U");
check("--confirm --by takes the claim back with the new lines and who", r.status === 0 && lock()[0].confirmed.by === "U" && lock()[0].sha256 !== before && run().status === 0, r.stdout);

writeFileSync(doc, "# A\n\nThe third to sixth values count up ([a.ts](src/a.ts#L5-L8)).\n");
r = run("--fix-pins", "--by", "T");
check("a widened range is stale, and --fix-pins neither moves it back nor confirms it", r.status === 1 && /range is not the range that was confirmed/.test(r.stdout) && readFileSync(doc, "utf8").includes("#L5-L8") && lock()[0].lines.join() === "5,7", r.stdout);

writeFileSync(doc, "# A\n\nThe values count up.\n");
r = run();
check("a retracted claim warns and passes", r.status === 0 && /no longer pins src\/a\.ts#L5-L7/.test(r.stdout), r.stdout);
r = run("--fix-pins", "--by", "T");
check("--fix-pins drops a retracted claim's entry", r.status === 0 && /dropped README\.md/.test(r.stdout) && lock().length === 0, r.stdout);

console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
