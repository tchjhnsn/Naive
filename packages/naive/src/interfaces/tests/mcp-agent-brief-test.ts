// The agent tools over MCP (EE-124): the server started over stdio lists mentura_agent_brief and mentura_route_task;
// the brief for finance-agent carries its agent.md text, workflows, decision matrix and MENTURA_ACTOR_ID with no
// machine path and the tools it declares with what answers them (EE-311); a lead's brief carries its spec; an
// unknown role is an error naming the roles; and a task across
// finance and risk and compliance routes to finance-lead. The example software workspace stands in for a venture.
import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import { join } from "node:path";

const repo = new URL("../../../../../", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = "") => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };

const env: Record<string, string | undefined> = { ...process.env, MENTURA_WORKSPACE: join(repo, "packages/naive/src/records/examples/software") };
delete env.MENTURA_ACTOR_ID;
const child = spawn("node", [join(repo, "packages/naive/src/interfaces/mcp/server.ts")], { env, stdio: ["pipe", "pipe", "inherit"] });
const waiting = new Map<number, (m: Record<string, unknown>) => void>();
createInterface({ input: child.stdout }).on("line", (line) => {
  const m = JSON.parse(line) as Record<string, unknown>;
  const done = typeof m.id === "number" ? waiting.get(m.id) : undefined;
  if (done) { waiting.delete(m.id as number); done(m); }
});
let n = 0;
const send = (method: string, params: unknown = {}): Promise<Record<string, unknown>> => new Promise((resolve) => {
  const id = ++n;
  waiting.set(id, resolve);
  child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
});
interface ToolAnswer { isError: boolean, text: string }
const tool = async (name: string, args: unknown): Promise<ToolAnswer> => {
  const r = (await send("tools/call", { name, arguments: args })).result as { isError: boolean, content: { text: string }[] };
  return { isError: r.isError, text: r.content[0].text };
};

try {
  await send("initialize", { clientInfo: { name: "test" } });
  const tools = ((await send("tools/list")).result as { tools: { name: string }[] }).tools.map((t) => t.name);
  expect("tools/list has mentura_agent_brief and mentura_route_task", tools.includes("mentura_agent_brief") && tools.includes("mentura_route_task"), tools);

  const fa = await tool("mentura_agent_brief", { role: "finance-agent" });
  const b = JSON.parse(fa.text) as { kind: string, env: Record<string, string>, instructions: { path: string, text: string }, workflows: { id: string, path: string, content: { steps?: unknown[] } }[], decisions: { path: string, content: unknown }, rights: { source: string, from: string, rights: { class: string, level: string, approver: string | null }[] }, how: string, spec: { module: string, writes: string[] } };
  expect("finance-agent: a function agent brief", !fa.isError && b.kind === "function-agent", fa.text.slice(0, 300));
  expect("finance-agent: the full text of its agent.md", b.instructions?.path === "packages/naive/src/functions/finance/agent.md" && b.instructions.text.length > 100, b.instructions?.path);
  expect("finance-agent: its workflows with their steps, intake among them", b.workflows.some((w) => w.id === "intake" && Array.isArray(w.content.steps)), b.workflows.map((w) => w.id));
  expect("finance-agent: its decision matrix contents", b.decisions?.path === "packages/naive/src/functions/finance/decisions.json" && !!b.decisions.content, b.decisions?.path);
  // The decision rights in force (EE-309): with no business, the framework's default from its matrix.
  expect("finance-agent: the decision rights in force, and where they come from",
    b.rights?.source === "function" && b.rights.from === "packages/naive/src/functions/finance/decisions.json"
    && b.rights.rights.some((r) => r.class === "spend-money" && r.level === "escalate")
    && b.rights.rights.some((r) => r.class === "set-priorities" && r.level === "recommend-approve" && r.approver === "finance-lead"), JSON.stringify(b.rights).slice(0, 300));
  expect("finance-agent: how says to read its rights, not the matrix's level", /your decision rights say escalate/.test(b.how), b.how?.slice(0, 200));
  // The tools the role declares (EE-311): finance-agent has none of its own yet, so it takes its function's clusters.
  const ft = JSON.parse(fa.text) as { tools: { source: string, from: string, business: boolean, configured: string[] | null, gaps: string[], entries: { need: string, cluster: string | null, tool_kind: string | null, usable: string[], filled: boolean }[] } };
  expect("finance-agent: the tools it needs, and where they were read from",
    ft.tools?.source === "function" && ft.tools.from === "packages/naive/src/functions/finance/function.json"
    && ft.tools.entries.map((e) => `${e.need}:${e.cluster ?? e.tool_kind}`).join() === "required:money-and-books,required:signatures-and-privileged-records",
    JSON.stringify(ft.tools).slice(0, 300));
  expect("finance-agent: with no business nothing answers a tool and nothing is a gap",
    ft.tools.business === false && ft.tools.configured === null && ft.tools.gaps.length === 0
    && ft.tools.entries.every((e) => e.usable.length === 0 && e.filled === false), JSON.stringify(ft.tools.gaps));
  expect("finance-agent: how names the tools it needs and says a business is where the connections are read",
    /The tools you need are money-and-books, signatures-and-privileged-records \(tools\)/.test(b.how), b.how?.slice(-260));
  expect("finance-agent: acts under MENTURA_ACTOR_ID=finance-agent", b.env.MENTURA_ACTOR_ID === "finance-agent", b.env);
  expect("finance-agent: no absolute machine path anywhere in the brief", !fa.text.includes(repo) && b.spec.module === "packages/naive/src/functions/finance", b.spec.module);

  const staffed = JSON.parse((await tool("mentura_agent_brief", { role: "finance-agent", venture: "relay" })).text) as { staffed?: boolean, team_plan_entry: { id: string }, scope: { level: string, name: string } };
  expect("with a venture: staffed says the team plan has no finance agent, and the entry to add names it", staffed.staffed === false && staffed.team_plan_entry.id === "finance-agent", staffed);

  // In a business the connections are read, and relay has none, so each required tool is a gap a person can close.
  const inRelay = JSON.parse((await tool("mentura_agent_brief", { role: "finance-agent", venture: "relay" })).text) as { tools: { business: boolean, gaps: string[] }, how: string };
  expect("with a venture: each required tool with no connected connection is a gap, named with what to do",
    inRelay.tools?.business === true && inRelay.tools.gaps.length === 2
    && inRelay.tools.gaps.every((g) => /^finance-agent requires capability cluster /.test(g) && /has no connection of it$/.test(g)),
    JSON.stringify(inRelay.tools?.gaps));
  expect("with a venture: how says it may reach no outside tool and to ask a person rather than reach one another way",
    /You may reach no outside tool in this business \(tools\)\./.test(inRelay.how) && /ask a person to connect one rather than reaching a tool another way/.test(inRelay.how),
    inRelay.how?.slice(-320));

  // The scope level the agent acts at (EE-264): project in a venture, local with none (global is in naive-agent-test.ts).
  expect("with a venture: the brief declares the project level, the venture", staffed.scope?.level === "project" && staffed.scope.name === "venture", staffed.scope);
  const loose = JSON.parse(fa.text) as { scope?: { level: string, name: string, means: string } };
  expect("with no venture: the brief declares the local level, with what it means", loose.scope?.level === "local" && loose.scope.name === "local" && /never loosen/.test(loose.scope.means), loose.scope);

  const lead = await tool("mentura_agent_brief", { role: "finance-lead" });
  const lb = JSON.parse(lead.text) as { kind: string, spec: { portfolio: string[] }, env: Record<string, string> };
  expect("finance-lead: the lead spec with its portfolio", !lead.isError && lb.kind === "lead" && lb.spec.portfolio.includes("finance") && lb.env.MENTURA_ACTOR_ID === "finance-lead" && !lead.text.includes(repo), lb);

  const bad = await tool("mentura_agent_brief", { role: "chef" });
  expect("an unknown role is an error naming the valid roles", bad.isError && /no agent chef/.test(bad.text) && /finance-agent/.test(bad.text) && /finance-lead/.test(bad.text), bad.text);
  const noVenture = await tool("mentura_agent_brief", { role: "finance-agent", venture: "nobody" });
  expect("an unknown venture is an error", noVenture.isError, noVenture.text);

  const rt = await tool("mentura_route_task", { functions: ["finance", "risk-and-compliance"] });
  const ra = JSON.parse(rt.text) as { to: string, role: string, tool: string, staffed: boolean, why: string };
  expect("finance and risk and compliance route to finance-lead", !rt.isError && ra.to === "lead" && ra.role === "finance-lead" && ra.tool === "lead_finance-lead" && ra.staffed === true && !!ra.why, ra);
  const door = JSON.parse((await tool("mentura_route_task", { functions: ["finance"], classes: ["legal-or-terms"] })).text) as { to: string, tool: string | null };
  const one = JSON.parse((await tool("mentura_route_task", { functions: ["finance"] })).text) as { to: string, role: string };
  expect("one function goes to its agent", one.to === "function-agent" && one.role === "finance-agent", one);
  expect("a task needing a one-way door goes to a person, with no tool", door.to === "person" && door.tool === null, door);
  const empty = await tool("mentura_route_task", { functions: [] });
  expect("no functions is an error", empty.isError, empty.text);
} finally {
  child.stdin.end();
  child.kill();
}

if (failed) { console.log(`${failed} failed`); process.exit(1); }
console.log("all passed");
