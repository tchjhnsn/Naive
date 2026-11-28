// Tests skill suggestion for an agent's brief (EE-263) with a stand-in judge: a SKILL.md description read from its
// frontmatter, the picks read against the line, one request for a role with one skill group and two for a lead, the
// brief narrowed to the suggested skills with their text (the MCP brief too), the full list kept with why when there is no judge, no
// consent or no confident pick, and naive agent run saying which it did.
//
//   node packages/naive/src/engine/agents/skill-suggest-test.ts

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { agentBrief, type AgentBrief } from "./brief.ts";
import { pickedGroup, pickedSkills, skillDescription, skillGroups, suggestSkills, withSuggestedSkills } from "./skill-suggest.ts";

const repo = new URL("../../../../../", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
process.env.NAIVE_CACHE = "off";
for (const k of ["MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_SESSION", "NAIVE_AGENT_CMD", "NAIVE_JUDGE_CMD", "NAIVE_RUNTIME"]) Reflect.deleteProperty(process.env, k);
const ch = (choice: string, confidence: number, probabilities?: Record<string, number>) => ({ type: "choice" as const, choice, confidence, ...(probabilities ? { probabilities } : {}) });
const nl = (noul: number) => ({ type: "noul" as const, noul });

// ---- Pure.
expect("a folded description is read onto one line", skillDescription("---\nname: x\ndescription: >\n  Research the\n  competitors.\nother: y\n---\nbody") === "Research the competitors.");
expect("a one-line description is read as it is", skillDescription("---\ndescription: Tell a bug from a request\n---\n") === "Tell a bug from a request");
expect("a pick above the yes line with the companion below the no line is taken, with up to two more at or above the no line",
  JSON.stringify(pickedSkills({ skill: ch("a", 0.8, { a: 0.6, b: 0.35, c: 0.31, d: 0.1, none: 0.02 }), "skill-none": nl(0.1) })) === JSON.stringify({ skills: ["a", "b", "c"], p: 0.8 }));
expect("a pick below the line, or a companion above the no line, keeps every skill",
  "why" in pickedSkills({ skill: ch("a", 0.6), "skill-none": nl(0.1) }) && "why" in pickedSkills({ skill: ch("a", 0.9), "skill-none": nl(0.5) }) && "why" in pickedGroup({ group: ch("none", 0.9), "group-none": nl(0.9) }));
const strategy = skillGroups("strategy-agent");
expect("a function agent has one skill group, its own function's", strategy.length === 1 && strategy[0].id === "strategy" && strategy[0].skills.some((s) => s.name === "competitor-research" && /competitors/.test(s.description)));
expect("a lead's groups are its portfolio's", skillGroups("growth-lead").map((g) => g.id).join() === "marketing-and-sales,customer-service");

// ---- Through the seam.
const ws = mkdtempSync(join(tmpdir(), "skill-suggest-"));
const dir = join(ws, "v");
const asked = join(ws, "asked.jsonl"), answers = join(ws, "answers.json"), judgeScript = join(ws, "judge.mjs");
writeFileSync(judgeScript, `import { appendFileSync, readFileSync } from "node:fs";
let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
appendFileSync(${JSON.stringify(asked)}, JSON.stringify(req) + "\\n");
const a = JSON.parse(readFileSync(${JSON.stringify(answers)}, "utf8"));
console.log(JSON.stringify({ model: "jev-stand-in-1", answers: Object.fromEntries(Object.keys(req.questions).filter((k) => k in a).map((k) => [k, a[k]])) }));
`);
const requests = () => (existsSync(asked) ? readFileSync(asked, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []) as { state: { task: string }; questions: Record<string, { criteria?: Record<string, unknown> }> }[];
const say = (a: unknown) => writeFileSync(answers, JSON.stringify(a));
const TASK = "Find out who our competitors are and what the customer would do without us.";
try {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "v", name: "V", type: "software-startup", parent: null, owner: "self", status: "active", layers: {}, phase: "discovery", departments: ["strategy", "marketing-and-sales", "customer-service"] }));
  writeFileSync(join(dir, "naive.config.json"), JSON.stringify({ judge: { send: true, set_by: { person: "Ana", at: "2026-11-28T00:00:00Z" } } }));

  const none = await suggestSkills(dir, "strategy-agent", TASK);
  expect("with no judge every skill is kept, and the answer says there is no judge", none.kind === "all" && /there is no judge/.test(none.why), none);

  process.env.NAIVE_JUDGE_CMD = `${process.execPath} ${judgeScript}`;
  say({ skill: ch("competitor-research", 0.9, { "competitor-research": 0.9, none: 0.01 }), "skill-none": nl(0.05) });
  const one = await suggestSkills(dir, "strategy-agent", TASK);
  expect("a function agent: one request, a Choice over its function's skills with none, and the task as the state",
    one.kind === "suggested" && one.skills.join() === "competitor-research" && requests().length === 1 && requests()[0].state.task === TASK && Object.keys(requests()[0].questions).sort().join() === "skill,skill-none" && "none" in (requests()[0].questions.skill.criteria ?? {}), { one, q: requests()[0]?.questions });

  say({ group: ch("customer-service", 0.85), "group-none": nl(0.1), skill: ch("support-triage", 0.8), "skill-none": nl(0.1) });
  const two = await suggestSkills(dir, "growth-lead", "A customer says the export button does nothing.");
  const [g, s] = requests().slice(-2);
  expect("a lead: first a Choice over its portfolio's groups, then one over the picked group's skills",
    two.kind === "suggested" && two.group === "customer-service" && Object.keys(g.questions.group.criteria ?? {}).sort().join() === "customer-service,marketing-and-sales,none" && "support-triage" in (s.questions.skill.criteria ?? {}) && two.lines.length === 2, { two, g: g?.questions, s: Object.keys(s?.questions.skill.criteria ?? {}) });

  const b = agentBrief("strategy-agent", dir) as AgentBrief;
  const all = (b.spec.skills as { name: string }[]).length;
  const narrowed = withSuggestedSkills(b, one);
  expect("the brief carries only the suggested skill, with its SKILL.md text, out of every skill of the function",
    all > 3 && (narrowed.spec.skills as { name: string }[]).map((k) => k.name).join() === "competitor-research" && (narrowed.skills ?? []).some((f) => /competitor-research\/SKILL\.md$/.test(f.path) && /competitors/.test(f.text)), narrowed.spec.skills);
  const kept = withSuggestedSkills(b, none);
  expect("with the full list kept the brief keeps every skill and says why", (kept.spec.skills as unknown[]).length === all && /no judge/.test(JSON.stringify(kept.spec.skill_suggestion)));

  say({ skill: ch("competitor-research", 0.5), "skill-none": nl(0.4) });
  const unsure = await suggestSkills(dir, "strategy-agent", "Something vague.");
  expect("an unsure pick keeps every skill, saying the judge picked none with confidence", unsure.kind === "all" && /picked no skill with confidence/.test(unsure.why), unsure);

  say({ skill: ch("competitor-research", 0.9), "skill-none": nl(0.05) });
  // The MCP server runs as its own process, as a client starts it, so this test imports nothing from the interfaces.
  const call = JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "mentura_agent_brief", arguments: { role: "strategy-agent", venture: "v", task: TASK } } });
  const mcp = spawnSync(process.execPath, [join(repo, "packages/naive/src/interfaces/mcp/server.ts")], { input: `${call}\n`, encoding: "utf8", env: { ...process.env, MENTURA_WORKSPACE: ws } });
  const reply = mcp.stdout.split("\n").filter(Boolean).map((l) => JSON.parse(l) as { id?: number; result?: { content: { text: string }[] } }).find((m) => m.id === 1);
  const viaMcp = JSON.parse(reply?.result?.content[0].text ?? "{}") as AgentBrief;
  expect("the MCP brief with a task carries only the suggested skill and says so",
    (viaMcp.spec?.skills as { name: string }[] | undefined)?.map((k) => k.name).join() === "competitor-research" && (viaMcp.spec.skill_suggestion as { kept?: string }).kept === "suggested", mcp.stdout.slice(0, 300) + mcp.stderr.slice(0, 300));

  const cli = spawnSync(process.execPath, [join(repo, "packages/naive/src/engine/agents/run.ts"), "run", "strategy-agent", TASK, "--venture", dir, "--print"], { encoding: "utf8", env: process.env });
  expect("naive agent run says which skills the judge suggested, and the prompt carries that skill's text",
    /skills suggested by the judge: competitor-research \(from strategy, at 0\.90\)/.test(cli.stderr) && /## Skill \(packages\/naive\/src\/functions\/strategy\/skills\/competitor-research\/SKILL\.md\)/.test(cli.stdout), cli.stderr + cli.stdout.slice(0, 300));
} finally {
  rmSync(ws, { recursive: true, force: true });
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("skill-suggest: all passed");
