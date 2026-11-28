// Tests design coverage's deep mode on the judge seam (EE-252): quick mode calls no judge; deep mode stops without
// --send or without a judge; with both it asks a stand-in judge through judge() in packages/naive/src/engine/caching.ts,
// pins no model, reports the model the judge names and its input tokens, and reuses the judgment cache on a rerun.
//
//   node packages/naive/src/functions/capabilities/skills/design-coverage/check-test.ts
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const check = join(dirname(fileURLToPath(import.meta.url)), "check.ts");
const ws = mkdtempSync(join(tmpdir(), "design-coverage-test-"));
const root = join(ws, "docs");
mkdirSync(root);
writeFileSync(join(root, "vision.md"), "# Vision\n\n## Goals\n\nShip a kettle that never boils over.\n\n## Non-goals\n\nTea.\n");
const asked = join(ws, "asked.log");
const judgeScript = join(ws, "judge.ts");
writeFileSync(judgeScript, `import { appendFileSync } from "node:fs";
let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
appendFileSync(${JSON.stringify(asked)}, Object.keys(req.questions).length + (req.model === undefined ? "" : " pinned") + "\\n");
console.log(JSON.stringify({ model: "jev-1.14.0", answers: Object.fromEntries(Object.keys(req.questions).map((k) => [k, { type: "noul", noul: 0.9 }])), usage: { input_tokens: 400 } }));
`);
const env = { ...process.env, NAIVE_JUDGE_CMD: `node ${judgeScript}`, NAIVE_RUNTIME: "" };
const run = (args: string[], e: NodeJS.ProcessEnv = env) => spawnSync("node", [check, "--root", root, "--layer", "domain", ...args], { cwd: ws, env: e, encoding: "utf8" });
const results: [string, boolean, string][] = [];
const expect = (name: string, ok: boolean, detail = "") => results.push([name, ok, detail]);
const askedLines = () => existsSync(asked) ? readFileSync(asked, "utf8").trim().split("\n").filter(Boolean) : [];

const quick = run(["--quick", "--out", join(ws, "q/latest-quick")]);
expect("quick mode finds a candidate and asks no judge", quick.status === 0 && JSON.parse(quick.stdout).summary.candidate >= 1 && askedLines().length === 0, quick.stderr);

const noSend = run(["--out", join(ws, "d/latest")]);
expect("deep mode without --send stops before sending and says to use --quick", noSend.status === 2 && /add --send, or use --quick/.test(noSend.stderr) && askedLines().length === 0, noSend.stderr);

const noJudge = run(["--send", "--out", join(ws, "d/latest")], { ...env, NAIVE_JUDGE_CMD: "" });
expect("deep mode with no judge stops and says to use --quick", noJudge.status === 2 && /needs a judge/.test(noJudge.stderr), noJudge.stderr);

const deep = run(["--send", "--out", join(ws, "d/latest")]);
const report = existsSync(join(ws, "d/latest.json")) ? JSON.parse(readFileSync(join(ws, "d/latest.json"), "utf8")) : {};
const dd01 = report.results?.find((r: { id: string }) => r.id === "DD-01");
expect("deep mode asks the judge seam with no pinned model and reports the model it names and the tokens", deep.status === 0 && report.model === "jev-1.14.0" && report.tokens > 0
  && dd01?.status === "exists" && askedLines().length > 0 && askedLines().every((l) => !l.includes("pinned")), deep.stderr + JSON.stringify(dd01));
const before = askedLines().length;
const again = run(["--send", "--out", join(ws, "d/latest")]);
expect("a rerun reuses the judgment cache and asks the judge nothing new", again.status === 0 && askedLines().length === before && JSON.parse(again.stdout).tokens === 0, again.stderr);

for (const [name, ok, detail] of results) console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok || !detail ? "" : `: ${detail}`}`);
if (results.some(([, ok]) => !ok)) process.exit(1);
