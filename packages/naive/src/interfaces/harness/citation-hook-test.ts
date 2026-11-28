// Tests for the citation hook (packages/naive/src/interfaces/harness/citation-hook.ts, EE-260): it reads the agent's last
// answer from a transcript, prints the claims that are not supported, blocks only with --block and never twice in a
// row, says when the support check was not asked, passes an answer that cites nothing, and the Claude Code adapter
// names it. A stand-in judge plays the judge.
//   node packages/naive/src/interfaces/harness/citation-hook-test.ts

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lastAnswer, review } from "./citation-hook.ts";

let fails = 0;
const ok = (name: string, cond: boolean, detail?: unknown) => { console.log(`${cond ? "pass" : "FAIL"}  ${name}`); if (!cond) { fails++; if (detail !== undefined) console.log(JSON.stringify(detail, null, 2)); } };
const repo = new URL("../../../../../", import.meta.url).pathname;

const v = mkdtempSync(join(tmpdir(), "citation-hook-"));
writeFileSync(join(v, "venture.json"), JSON.stringify({ id: "acme" }));
mkdirSync(join(v, "foundation"), { recursive: true });
writeFileSync(join(v, "foundation/problem.json"), JSON.stringify({ statement: "Owners keep a second paper list for the weekend rush." }));
const answer = [
  "The weekend rush drives a second list.",
  "> a second paper list",
  "Source: `foundation/problem`#statement",
  "",
  "Owners never plan for weekends.",
  "> for the weekend rush",
  "Source: `foundation/problem`#statement",
  "",
  "Prices are per seat.",
  "> per seat",
  "Source: `foundation/problem`#statement",
].join("\n");
const transcript = join(v, "transcript.jsonl");
writeFileSync(transcript, [
  JSON.stringify({ type: "user", message: { role: "user", content: "What do the records say?" } }),
  JSON.stringify({ type: "assistant", message: { role: "assistant", content: [{ type: "text", text: "Looking." }] } }),
  JSON.stringify({ type: "assistant", message: { role: "assistant", content: [{ type: "tool_use", name: "read" }, { type: "text", text: answer }] } }),
].join("\n"));
ok("the last assistant message with text is the answer", lastAnswer(readFileSync(transcript, "utf8")) === answer);

const judgeScript = join(v, "judge.mjs");
writeFileSync(judgeScript, `let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
console.log(JSON.stringify({ answers: Object.fromEntries(Object.keys(req.questions).map((k) => [k, { type: "choice", choice: /never/.test(req.state.claims[k.split(":")[1]].sentence) ? "contradicts" : "supports", confidence: 0.92 }])) }));
`);
const judge = { cmd: ["node", judgeScript], send: true };
const r = await review({ transcript_path: transcript, cwd: v }, { judge });
ok("it prints the contradicted claim and the fabricated quote, and passes the supported one", r.code === 0 && r.lines.length === 2
  && r.lines.some((l) => /contradicted: "Owners never plan/.test(l)) && r.lines.some((l) => /fabricated: "Prices are per seat/.test(l)), r.lines);
const blocked = await review({ last_assistant_message: answer, cwd: v }, { judge, block: true });
ok("with --block a claim that is not supported stops the agent (exit 2)", blocked.code === 2);
ok("never twice in a row: after a hook already stopped it, it reports and lets it finish", (await review({ last_assistant_message: answer, cwd: v, stop_hook_active: true }, { judge, block: true })).code === 0);
ok("an answer that cites nothing passes silently", JSON.stringify(await review({ last_assistant_message: "Done.", cwd: v }, { judge, block: true })) === JSON.stringify({ code: 0, lines: [] }));

const v2 = mkdtempSync(join(tmpdir(), "citation-hook-"));
writeFileSync(join(v2, "venture.json"), JSON.stringify({ id: "acme" }));
mkdirSync(join(v2, "foundation"), { recursive: true });
writeFileSync(join(v2, "foundation/problem.json"), JSON.stringify({ statement: "Owners keep a second paper list for the weekend rush." }));
const cli = spawnSync("node", [join(repo, "packages/naive/src/interfaces/harness/citation-hook.ts"), "--venture", v2, "--block"],
  { input: JSON.stringify({ last_assistant_message: answer }), encoding: "utf8", env: { ...process.env, NAIVE_JUDGE_CMD: "" } });
ok("run as a hook with no judge, only the code check runs: the fabricated quote blocks and the output says the support check was not asked",
  cli.status === 2 && /fabricated/.test(cli.stderr) && /only the code check ran; the support check was not asked/.test(cli.stderr) && !/contradicted/.test(cli.stderr), cli);

const adapter = JSON.parse(readFileSync(join(repo, "packages/naive/src/interfaces/adapters/claude-code.json"), "utf8")) as { hooks?: { event: string; script: string }[] };
ok("the Claude Code adapter names the hook on Stop, and its script exists", adapter.hooks?.some((h) => h.event === "Stop" && h.script === "packages/naive/src/interfaces/harness/citation-hook.ts" && existsSync(join(repo, h.script))) === true, adapter.hooks);

if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log("citation hook: all pass");
