// Tests the run log's hash chain (packages/naive/src/platform/run-chain.ts): recordRun chains each line to the one before
// it, the chain holds, and a line rewritten, removed or put in between breaks it; lines written before the chain are
// counted and pass, and a line with no hash after the chain began is a break. Then the commands that read it:
// `naive runs chain`, check-runs failing on a break, and the routes system/runs and system/runs/chain.
import { spawnSync } from "node:child_process";
import { appendFileSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runSync } from "../core/effect/run.ts";
import { readRuns, recordRun, RUNS } from "./due.ts";
import { chainLine, chainText, chainTip, checkRunChain, type RunLine } from "../platform/run-chain.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = "") => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 800)}`}`); if (!ok) failed++; };

// The pure rules.
const a = { workflow: "strategy/intake", at: "2026-06-01T00:00:00.000Z", outcome: "done", by: "strategy-agent" };
const b = { workflow: "strategy/intake", at: "2026-06-08T00:00:00.000Z", outcome: "failed", by: "strategy-agent" };
const c = { workflow: "strategy/intake", at: "2026-06-15T00:00:00.000Z", outcome: "done", by: "strategy-agent" };
const chain = (lines: RunLine[]): RunLine[] => lines.reduce<RunLine[]>((out, l) => [...out, chainLine(chainTip(out), l)], []);
const three = chain([a, b, c]);
expect("an empty log's tip is genesis, and the first line takes it", chainTip([]) === "genesis" && three[0]?.prev === "genesis");
expect("each line's prev is the hash of the line before it", three[1]?.prev === three[0]?.hash && three[2]?.prev === three[1]?.hash);
const held = checkRunChain(three);
expect("an untouched chain holds, and its last is the tip", held.ok && held.chained === 3 && held.before_chain === 0 && held.last === three[2]?.hash, held);
expect("a line that brings its own prev and hash has them replaced", chainLine("genesis", { ...a, prev: "x", hash: "y" }).hash === three[0]?.hash);

const rewritten = three.map((l, i) => (i === 1 ? { ...l, outcome: "done" } : l));
const rv = checkRunChain(rewritten);
expect("a rewritten line breaks the chain at that line", !rv.ok && rv.breaks.length === 1 && rv.breaks[0]?.line === 2 && /changed after it was written/.test(rv.breaks[0]?.why ?? ""), rv.breaks);
const removed = checkRunChain([three[0] as RunLine, three[2] as RunLine]);
expect("a removed line breaks the chain at the line after it", !removed.ok && removed.breaks.some((x) => x.line === 2 && /prev is/.test(x.why)), removed.breaks);
const inserted = checkRunChain([three[0] as RunLine, chainLine(three[0]?.hash as string, { ...a, at: "2026-06-04T00:00:00.000Z" }), three[1] as RunLine, three[2] as RunLine]);
expect("a line put in between breaks the chain at the line after it", !inserted.ok && inserted.breaks.some((x) => x.line === 3), inserted.breaks);
const older = checkRunChain([a, b, ...chain([c])]);
expect("lines written before the chain are counted and pass", older.ok && older.before_chain === 2 && older.chained === 1, older);
const gap = checkRunChain([...three, a]);
expect("a line with no hash after the chain began is a break", !gap.ok && gap.breaks[0]?.line === 4, gap.breaks);
expect("the sentence says where it breaks", /breaks at line 2/.test(chainText(rv)) && /the chain holds/.test(chainText(held)) && chainText(checkRunChain([])) === "run log: no runs recorded");

// recordRun chains on disk.
const ws = mkdtempSync(join(tmpdir(), "naive-run-chain-"));
const dir = join(ws, "v");
mkdirSync(dir);
writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "v", name: "V", type: "software-startup", parent: null, owner: "self", status: "active", layers: {}, phase: "discovery", departments: ["strategy"] }));
const r1 = runSync(recordRun(dir, { workflow: "strategy/intake", at: "2026-06-14T00:00:00.000Z", outcome: "done", by: "strategy-agent" }));
const r2 = runSync(recordRun(dir, { workflow: "strategy/intake", at: "2026-06-15T00:00:00.000Z", outcome: "skipped", by: "founder" }));
const onDisk = runSync(readRuns(dir));
expect("recordRun chains each run to the one before it", r1.prev === "genesis" && r2.prev === r1.hash && onDisk.length === 2 && checkRunChain(onDisk).ok, onDisk);

const naive = (...args: string[]) => spawnSync("node", ["packages/naive/src/interfaces/cli/naive.ts", ...args], { encoding: "utf8" });
const route = (r: string) => spawnSync("node", ["packages/naive/src/interfaces/cli/mentura.ts", r, "run", "--venture", "v", "--json"], { encoding: "utf8", env: { ...process.env, MENTURA_WORKSPACE: ws } });
const chainCmd = naive("runs", "chain", "--venture", dir, "--json");
const cj = chainCmd.status === 0 ? JSON.parse(chainCmd.stdout) : null;
expect("naive runs chain reports the chain", cj?.ok === true && cj.chained === 2, chainCmd.stderr || chainCmd.stdout);
const checkRuns = () => spawnSync("node", ["packages/naive/src/checks/check-runs.ts", dir, "--json"], { encoding: "utf8" });
const okRun = checkRuns();
expect("check-runs passes on a chain that holds", JSON.parse(okRun.stdout).chain?.ok === true, okRun.stdout || okRun.stderr);
const viaRoute = route("system/runs/chain");
expect("the route system/runs/chain serves the chain", viaRoute.status === 0 && viaRoute.stdout.includes("\"chained\": 2"), viaRoute.stderr || viaRoute.stdout);
const listRoute = route("system/runs");
expect("the route system/runs serves the run log with each run's verdict", listRoute.status === 0 && listRoute.stdout.includes("strategy/intake"), listRoute.stderr || listRoute.stdout);

const file = join(dir, RUNS);
writeFileSync(file, readFileSync(file, "utf8").replace("\"skipped\"", "\"done\""));
const broken = checkRuns();
expect("check-runs fails when a run line was rewritten", broken.status === 1 && JSON.parse(broken.stdout).chain?.breaks[0]?.line === 2, broken.stdout);
const brokenCmd = naive("runs", "chain", "--venture", dir);
expect("naive runs chain names the break and still exits 0", brokenCmd.status === 0 && /breaks at line 2/.test(brokenCmd.stdout), brokenCmd.stdout || brokenCmd.stderr);
appendFileSync(file, `${JSON.stringify(a)}\n`);
expect("a line appended by hand after the chain is a break too", checkRunChain(runSync(readRuns(dir))).breaks.some((x) => x.line === 3));

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("run-chain-test: all passed");
