// naive agent: Naive's agents from the terminal (EE-162). It lists the roles, prints a role's brief, and runs a role on
// a task through the harness the person names in NAIVE_AGENT_CMD (such as `claude -p`), with the prompt on stdin and
// MENTURA_ACTOR_ID set to the role, so every write the agent makes through naive meets the gate as that role's.
// Without NAIVE_AGENT_CMD, or with --print, it prints the prompt for the person to paste into any agent.
// No model and no network here: the harness is the host's choice, and in hosted mode the variable is ignored.
//
//   naive agent [list] [--venture <dir>]                      every role, and with a venture whether it is staffed
//   naive agent brief <role> [--venture <dir>] [--json]       how to act as the role
//   naive agent run <role> "<task>" [--venture <dir>] [--workflow <function>/<workflow>] [--print] [--send]
//   naive agent spawn <function>-agent --task "<text>" [--skills a,b] [--ttl "2 hours"] [--writes a,b] [--sponsor <person>] [--print]
//   naive agent route "<task>" [--venture <dir>] [--functions a,b] [--classes a,b] [--measure <id>] [--send] [--json]
//
// route says who takes a task (EE-257): with --functions it is Naive's routing rule as mentura_route_task gives it;
// without, the venture's judge labels the task first (packages/naive/src/engine/classify-task.ts), when a person gave
// judge consent or passes --send, and a possible one-way door always goes to a person. With no judge, it says so and
// asks for --functions. It starts nothing: run the role it names with naive agent run.
//
// spawn is a function agent dividing its own work (EE-213, a temporary digital worker since EE-235): it deploys a
// temporary worker of that agent in the venture (operations/workers/<id>.json, packages/naive/src/engine/agents/workers.ts)
// with reach equal to or narrower than the agent's own and an expiry. Only a person activates a worker: a spawn a
// person makes is activated at once, run exactly as run does and ended when that run returns, after which the router
// refuses its writes; a spawn the agent makes waits, proposed, until a person runs naive workers activate. A worker
// never spawns another, and only the agent itself or a person may spawn one.
//
// run asks the judge which skills the task needs first (EE-263, packages/naive/src/engine/agents/skill-suggest.ts), so
// the brief carries only those, when a person gave judge consent or passes --send; with no judge or no confident pick it
// keeps every skill and says why.
//
// With --workflow, the run is refused when that workflow's prerequisites are not met (EE-217,
// packages/naive/src/engine/prerequisites.ts). An agent never overrides a lock: only a person opens one.

import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import { CannotRun } from "../../core/effect/errors.ts";
import { runPromise, runSync } from "../../core/effect/run.ts";
import { envCommand } from "../../core/runtime.ts";
import { prerequisitesOf } from "../prerequisites.ts";
import type { AgentBrief } from "./brief.ts";
import { agentBrief, agentRoles } from "./brief.ts";
import { suggestSkills, withSuggestedSkills } from "./skill-suggest.ts";
import { functionOfAgent } from "./reach.ts";
import { defaultSponsor, deploy, move, readWorkers } from "./workers.ts";

const fence = (label: string, body: string): string => `### ${label}\n\n\`\`\`json\n${body}\n\`\`\``;
const pretty = (v: unknown): string => JSON.stringify(v, null, 2);

/** The prompt that staffs a role on one task: the scope level it acts at (EE-264), the brief's instructions, workflows, decision matrix and reach, then the task. */
export function agentPrompt(brief: AgentBrief, task: string, venture: string | null): string {
  const writes = (brief.spec.writes as readonly string[] | undefined) ?? [];
  return [
    `You are ${brief.role}, one of Naive's ${brief.kind === "lead" ? "lead agents" : brief.kind === "worker" ? "digital workers" : "function agents"}${venture ? `, working in the venture at ${venture}` : ""}.`,
    `## Scope\n\nYou act at the ${brief.scope.level} scope level${brief.scope.name === brief.scope.level ? "" : `, the ${brief.scope.name}`}. ${brief.scope.means}`,
    brief.how,
    `## Task\n\n${task}`,
    `## How to read and write records\n\nRun naive from the venture folder with MENTURA_ACTOR_ID=${brief.role} set, which this run already sets: \`naive <route> read\`, \`naive <route> write --input <file>\`, \`naive decisions\`. A write outside your reach is refused, and a write the gate holds waits as a draft for a person. Raise a decision instead of guessing on anything the decision matrix escalates.`,
    // The levers that keep skipped work and extra skills inside the system (EE-213), named only where they apply.
    brief.kind === "function-agent"
      ? `## When you finish, and when you cannot\n\nYour word that a step is done is not evidence (EE-227). Run a workflow with \`naive workflow run <function>/<workflow>\`, which runs you one step at a time and reads each step's evidence from the provenance log itself. When you run one by hand, write every step's output as records under the session \`run:<run id>/<step id>\` (set MENTURA_SESSION) and record the run with \`naive due record <function>/<workflow> --run <run id> --started <iso> --results <file.json>\`, one result per step: done, not-needed (a step to consider, with why), nothing-to-record (a step that only feeds decisions, with why) or skipped (with why). \`naive runs verify <run id>\` shows what is proven, and a step that is not stays on \`naive skipped\`. When you check another agent's work, check its run package with \`naive runs verify\`, never its say-so. For a task inside your reach that needs skills you do not have, propose one temporary worker of your own: \`naive agent spawn ${brief.role} --task "<the one task>" [--skills a,b] [--ttl "2 hours"]\`. A person activates it before it runs, its reach is never wider than yours, it ends with its ttl, and anything beyond its task comes back to you.`
      : "",
    `## What you may write\n\n${writes.length ? writes.map((w) => `- ${w}`).join("\n") : "Nothing outside decisions."}`,
    // A worker's team and its own memory (EE-277): what it works on, and what it learned before.
    brief.team ? `## Your team: ${brief.team.name} (${brief.team.id}, ${brief.team.topology})\n\n${brief.team.mission}\n\nIt owns: ${Object.entries(brief.team.owns).map(([k, v]) => `${k.replace("_", " ")} ${(v ?? []).join(", ")}`).join("; ")}.${brief.team.interactions.length ? ` It works with ${brief.team.interactions.map((x) => `${x.team} (${x.mode})`).join(", ")}.` : ""}` : "",
    brief.kind === "worker" ? `## Your memory (operations/worker-memory/${brief.role})\n\n${brief.memory?.entries.length ? brief.memory.entries.map((e) => `- ${e.at.slice(0, 10)}: ${e.text} (source: ${e.source})`).join("\n") : "Empty so far."}` : "",
    brief.instructions ? `## Instructions (${brief.instructions.path})\n\n${brief.instructions.text.trim()}` : "",
    brief.skill ? `## Skill (${brief.skill.path})\n\n${brief.skill.text.trim()}` : "",
    ...(brief.skills ?? []).map((s) => `## Skill (${s.path})\n\n${s.text.trim()}`),
    brief.assignments?.length ? `## Activity assignments\n\nFollow each rule. A person decided the ones marked assigned for this venture. The ones marked default follow from the activity's kind until the venture assigns them.\n\n${brief.assignments.map((a) => `- ${a.id} (${a.source}): ${a.statement} ${a.rule}`).join("\n")}` : "",
    brief.workflows?.length ? `## Workflows\n\n${brief.workflows.map((w) => fence(w.id, pretty(w.content))).join("\n\n")}` : "",
    brief.decisions ? `## Decision matrix\n\n${fence(brief.decisions.path, pretty(brief.decisions.content))}` : "",
  ].filter(Boolean).join("\n\n") + "\n";
}

/** The nearest venture.json in the current folder or its parents, as the other naive commands find it. */
function findVenture(from: string = process.cwd()): string | null {
  for (let d = resolve(from); ; d = dirname(d)) {
    if (existsSync(join(d, "venture.json"))) return d;
    if (dirname(d) === d) return null;
  }
}

const flag = (args: string[], name: string): string | null => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] ?? null : null; };
const list = (args: string[], name: string): string[] | undefined => flag(args, name)?.split(",").map((s) => s.trim()).filter(Boolean);
/** Every flag that takes a value, so the positional arguments can be told from them. */
const VALUED = ["--venture", "--workflow", "--task", "--skills", "--ttl", "--writes", "--by", "--sponsor", "--functions", "--classes", "--measure"];

function venture(args: string[]): string | null {
  const v = flag(args, "--venture");
  if (!v) return findVenture();
  const d = resolve(v);
  if (!existsSync(join(d, "venture.json"))) throw new Error(`no venture.json in ${d}`);
  return d;
}

function brief(role: string | undefined, dir: string | null): AgentBrief {
  if (!role) throw new Error("name a role: naive agent list shows them");
  const b = agentBrief(role, dir);
  if (b instanceof Error) throw b;
  return b;
}

/** Runs the CLI; returns the exit code. */
export function main(argv: string[]): number {
  const [cmd = "list", ...rest] = argv;
  const positional = rest.filter((a, i) => !a.startsWith("--") && !(i > 0 && VALUED.includes(rest[i - 1])));
  const dir = venture(rest);
  if (cmd === "list") {
    for (const role of agentRoles()) {
      const b = brief(role, dir);
      console.log(`${role.padEnd(26)} ${b.kind}${dir ? (b.staffed ? "  staffed" : "  not staffed") : ""}`);
    }
    // A worker is a deployment in one venture, not in Naive's data, so it is listed only when a venture is given.
    if (dir) for (const w of runSync(readWorkers(dir)).filter((x) => x.status !== "ended")) console.log(`${w.id.padEnd(26)} worker  ${w.status} as ${w.role}${w.expires ? ` until ${w.expires}` : ""}`);
    return 0;
  }
  if (cmd === "brief") {
    const b = brief(positional[0], dir);
    console.log(rest.includes("--json") ? pretty(b) : agentPrompt(b, taskOf(b), dir));
    return 0;
  }
  if (cmd === "spawn") {
    // A function agent deploying one temporary worker of itself (EE-213, EE-235), then running it like any other role
    // once a person has activated it.
    if (!dir) throw new Error("naive agent spawn needs a venture: run it inside one or pass --venture <dir>");
    const parent = positional[0];
    if (!parent) throw new Error('name the agent: naive agent spawn <function>-agent --task "<text>"');
    if (!functionOfAgent(parent)) throw new Error(`${parent} is not a function agent, and only a function agent spawns a worker of itself; a lead or a person deploys any role with naive workers deploy`);
    const by = flag(rest, "--by") ?? process.env.MENTURA_ACTOR_ID ?? "person";
    const rec = runSync(deploy(dir, { role: parent, by, sponsor: flag(rest, "--sponsor") ?? defaultSponsor(dir), mode: "temporary", task: flag(rest, "--task") ?? "", skills: list(rest, "--skills"), ttl: flag(rest, "--ttl") ?? undefined, writes: list(rest, "--writes") }));
    if (rec.status !== "active") {
      console.error(`proposed ${rec.id}, a temporary worker of ${parent}, until ${rec.expires}. It writes ${rec.writes.join(", ")} once a person activates it: naive workers activate ${rec.id} --by <person>, then naive agent run ${rec.id} "<task>".`);
      return 0;
    }
    console.error(`spawned ${rec.id}, a temporary worker of ${parent}, until ${rec.expires}. It writes ${rec.writes.join(", ")}.`);
    const code = start(brief(rec.id, dir), rec.task ?? "", dir, rest);
    // Its run has ended, so its reach is gone whatever the exit code says. --print started nothing, so it stays active.
    if (!rest.includes("--print") && envCommand("NAIVE_AGENT_CMD")) runSync(move(dir, rec.id, { event: "end", by: rec.id, how: "finished" }));
    return code;
  }
  console.error('usage: naive agent [list] | brief <role> [--json] | run <role> "<task>" [--workflow <function>/<workflow>] [--print] [--send] | spawn <function>-agent --task "<text>" [--skills a,b] [--ttl "2 hours"] [--writes a,b] | route "<task>" [--functions a,b] [--classes a,b] [--measure <id>] [--send] [--json]   (each takes --venture <dir>)');
  return 2;
}

/**
 * naive agent run: one role on one task. Prerequisites (EE-217) hold: a blocked workflow is not run, by the loop or by
 * hand, and only a person opens the lock. The judge suggests the skills the task needs first (EE-263,
 * packages/naive/src/engine/agents/skill-suggest.ts), so the brief carries only those; with no judge, no consent or no
 * confident pick it keeps every skill and says why on stderr. Returns the exit code.
 */
export async function runCli(rest: string[]): Promise<number> {
  const positional = rest.filter((a, i) => !a.startsWith("--") && !(i > 0 && VALUED.includes(rest[i - 1])));
  const dir = venture(rest);
  const [role, ...words] = positional;
  const task = words.join(" ").trim();
  if (!task) throw new Error('give a task: naive agent run <role> "<task>"');
  const workflow = flag(rest, "--workflow");
  if (workflow && dir) {
    const p = prerequisitesOf(dir, workflow);
    if (!p.met) throw new Error(`${workflow} is blocked, so it was not run: ${p.missing.map((m) => m.why).join("; ")}. Run naive blocked to see what unblocks it first.`);
  }
  const b = brief(role, dir);
  const s = await suggestSkills(dir, role ?? null, task, rest.includes("--send") ? { send: true } : {});
  console.error(s.kind === "suggested" ? `skills suggested by the judge: ${s.skills.join(", ")} (from ${s.group}, at ${s.p.toFixed(2)})` : `every skill kept: ${s.why}`);
  return start(withSuggestedSkills(b, s), task, dir, rest);
}

/**
 * naive agent route: who takes a task, labelled by the judge when no functions are given. An Effect, because the judge
 * site it asks is one (EE-252), and this module's own command line runs it. It gives the exit code.
 */
export const routeCli = Effect.fnUntraced(function* (rest: string[]) {
  const positional = rest.filter((a, i) => !a.startsWith("--") && !(i > 0 && VALUED.includes(rest[i - 1])));
  const dir = venture(rest);
  const task = positional.join(" ").trim();
  const measure = flag(rest, "--measure");
  const functions = list(rest, "--functions");
  const { routeFor } = yield* Effect.promise(() => import("./lead-spec.ts"));
  let answer: Record<string, unknown> & { to: string; role: string | null; why: string };
  if (functions?.length) answer = routeFor({ functions, measure, classes: list(rest, "--classes") ?? [] }, dir);
  else {
    if (!task) return yield* new CannotRun({ message: 'give a task: naive agent route "<task>", or name its functions with --functions a,b' });
    const { routeTextEffect } = yield* Effect.promise(() => import("../classify-task.ts"));
    const { JudgeWithheld } = yield* Effect.promise(() => import("../caching.ts"));
    answer = yield* routeTextEffect(task, dir, { measure, ...(rest.includes("--send") ? { send: true } : {}) }).pipe(
      Effect.catch((e) => Effect.fail(e instanceof JudgeWithheld
        ? new CannotRun({ message: `the task was not labelled: ${e.message}. Name its functions with --functions a,b, as without a judge` })
        : e)),
    );
  }
  if (rest.includes("--json")) console.log(pretty(answer));
  else console.log(`${answer.to === "person" ? "a person" : answer.role}: ${answer.why}${answer.to === "person" ? "" : `\nnaive agent run ${answer.role} "${task || "<task>"}"`}`);
  return 0;
});

/** The task a brief already carries: a temporary worker's is its deployment record's. */
const taskOf = (b: AgentBrief): string => (typeof b.spec.task === "string" ? b.spec.task : "(none yet: a task is given with naive agent run)");

/** Runs one role on one task through NAIVE_AGENT_CMD, or prints the prompt when there is none. Returns the exit code. */
function start(b: AgentBrief, task: string, dir: string | null, rest: string[]): number {
  const prompt = agentPrompt(b, task, dir);
  const harness = envCommand("NAIVE_AGENT_CMD");
  if (!harness || rest.includes("--print")) {
    process.stdout.write(prompt);
    if (!harness) console.error(`\nNo NAIVE_AGENT_CMD is set, so this is the prompt. Paste it into any agent with MENTURA_ACTOR_ID=${b.role} set, or set NAIVE_AGENT_CMD (for example "claude -p") and run again.`);
    return 0;
  }
  const [bin, ...binArgs] = harness.trim().split(/\s+/);
  const p = spawnSync(bin, binArgs, { input: prompt, stdio: ["pipe", "inherit", "inherit"], cwd: dir ?? process.cwd(), env: { ...process.env, MENTURA_ACTOR_ID: b.role } });
  if (p.error) throw new Error(`NAIVE_AGENT_CMD did not start: ${p.error.message}`);
  return p.status ?? 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  // exitCode, not process.exit: exiting at once cuts a long brief written to a pipe (--json passes 146 KB).
  const argv = process.argv.slice(2);
  // route is an Effect, so this command line is the one place it is run (EE-125).
  try { process.exitCode = argv[0] === "route" ? await runPromise(routeCli(argv.slice(1))) : argv[0] === "run" ? await runCli(argv.slice(1)) : main(argv); } catch (e) { console.error((e as Error).message); process.exitCode = 1; }
}
