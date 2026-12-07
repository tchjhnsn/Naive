#!/usr/bin/env node
// Tests task routing rule 1 on the judge (packages/naive/src/engine/classify-task.ts, EE-257) with a stand-in judge:
// the three questions of the file become the site's decisions, the labels are read at the question file's line, a lone
// uncertain function widens to its lead, a possible one-way door always goes to a person, the task's words are redacted
// before they are sent, and with no judge or no consent nothing is labelled and the caller names the functions, as
// before. Through mentura_route_task and naive agent route. Nothing is written into the repository.

import { spawnSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Result } from "effect";
import { classifyDecisions, LINE, readClassification, routeClassified, routeTextEffect, taskState } from "../../engine/classify-task.ts";
import { questionOf } from "../../core/judge-decision.ts";
import { runPromise } from "../../core/effect/run.ts";
import { routeContext } from "../../engine/agents/lead-spec.ts";
import { JudgeWithheld } from "../../engine/caching.ts";
import type { JudgeAnswer } from "../../core/judge-protocol.ts";

const repo = new URL("../../../../..", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: unknown, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };

const ws = mkdtempSync(join(tmpdir(), "classify-task-test-"));
delete process.env.MENTURA_ACTOR_ID;
process.env.MENTURA_WORKSPACE = ws;
const init = spawnSync("node", [join(repo, "packages/naive/src/interfaces/cli/mentura.ts"), "init", join(ws, "ventures/rt"), "--id", "rt", "--layers", "purpose"], { encoding: "utf8", env: process.env });
expect("a venture to test in", init.status === 0, init.stderr);
const dir = join(ws, "ventures/rt");
const consent = (on: boolean) => writeFileSync(join(dir, "naive.config.json"), JSON.stringify(on ? { judge: { send: true, set_by: { person: "Ana", at: "2026-11-28T00:00:00Z" } } } : {}));

// The stand-in judge answers each question from answers.json and keeps every request.
const answers = join(ws, "answers.json"), seen = join(ws, "seen.jsonl");
const judgeScript = join(ws, "judge.ts");
writeFileSync(judgeScript, `import { appendFileSync, readFileSync } from "node:fs";
let s = ""; for await (const c of process.stdin) s += c;
appendFileSync(${JSON.stringify(seen)}, s.replace(/\\n/g, " ") + "\\n");
const req = JSON.parse(s), a = JSON.parse(readFileSync(${JSON.stringify(answers)}, "utf8"));
console.log(JSON.stringify({ model: "jev-test", answers: Object.fromEntries(Object.keys(req.questions).filter((k) => k in a).map((k) => [k, a[k]])) }));
`);
const choice = (ps: Record<string, number>) => { const [top, p] = Object.entries(ps).sort(([, a], [, b]) => b - a)[0]; return { type: "choice", choice: top, probabilities: ps, confidence: p }; };
const judgeAs = (fn: Record<string, number>, cls: Record<string, number>, door: number) => writeFileSync(answers, JSON.stringify({ function: choice(fn), class: choice(cls), "one-way-door": { type: "noul", noul: door } }));
const asked = (): string[] => existsSync(seen) ? readFileSync(seen, "utf8").trim().split("\n").filter(Boolean) : [];
process.env.NAIVE_JUDGE_CMD = `node ${judgeScript}`;
consent(true);

// The decisions: a Choice over the 13 functions and none, a Choice over the delegation's classes and none, one Noul.
const ctx = routeContext(dir);
// The mapping is a Result, so a question no decision can carry is a value and not a throw (EE-252).
const definition = classifyDecisions(ctx);
if (Result.isFailure(definition)) { console.log(`FAIL  the file's questions map to decisions  ${definition.failure.message}`); process.exit(1); }
const decisions = definition.success.decisions;
const fnOptions = Object.keys(decisions.function.criteria);
const classOptions = Object.keys(decisions.class.criteria);
expect("the function question is a classify decision over the 13 functions and none", decisions.function._tag === "Classify" && fnOptions.length === 14 && fnOptions.includes("finance") && fnOptions.includes("none"), fnOptions);
expect("the class question is a classify decision over every delegation class, the one-way doors and never-redelegated classes included, and none", decisions.class._tag === "Classify" && ["legal-or-terms", "spend-money", "defer-or-route", "none"].every((c) => classOptions.includes(c)), classOptions);
expect("the one-way-door question is a probability decision", decisions["one-way-door"]._tag === "Probability", decisions["one-way-door"]);
expect("each decision is the question the judge is sent", questionOf(decisions.function).type === "choice" && questionOf(decisions["one-way-door"]).type === "noul");
expect("the task's words are redacted before they are sent", !JSON.stringify(taskState("pay the invoice with key sk-ant-abcdefghijklmnopqrstuv")).includes("sk-ant-abcdefghijklmnopqrstuv"));

// Reading answers is code, at the line.
const read = (a: Record<string, unknown>) => readClassification(a as Record<string, JudgeAnswer>);
const sure = read({ function: choice({ finance: 0.9, none: 0.1 }), class: choice({ none: 0.95, "spend-money": 0.05 }), "one-way-door": { type: "noul", noul: 0.05 } });
expect("a sure label is one function and no class", sure.task.functions.join() === "finance" && sure.task.classes?.length === 0 && !sure.uncertain, sure);
expect("one function goes to its agent (rule 3)", routeClassified(sure, dir).role === "finance-agent");
const band = read({ function: choice({ finance: 0.55, none: 0.35, strategy: 0.1 }), class: choice({ none: 0.9 }), "one-way-door": { type: "noul", noul: 0.1 } });
const widened = routeClassified(band, dir);
expect("a lone function below the yes line widens to the lead whose portfolio holds it", band.uncertain && widened.to === "lead" && widened.role === "finance-lead" && widened.widened === true, widened);
const two = read({ function: choice({ finance: 0.5, "risk-and-compliance": 0.4, none: 0.1 }), class: choice({ none: 0.9 }), "one-way-door": { type: "noul", noul: 0.1 } });
expect("two functions at or above the no line are both labels, and route by rules 4 and 5", two.task.functions.length === 2 && routeClassified(two, dir).role === "finance-lead", routeClassified(two, dir));
const door = read({ function: choice({ finance: 0.9, none: 0.1 }), class: choice({ none: 0.9 }), "one-way-door": { type: "noul", noul: LINE.no + 0.01 } });
expect("a one-way door just above the no line goes to a person (rule 2)", routeClassified(door, dir).to === "person" && routeClassified(door, dir).rule === 2);
const legal = read({ function: choice({ finance: 0.9, none: 0.1 }), class: choice({ none: 0.6, "legal-or-terms": 0.35, "spend-money": 0.05 }), "one-way-door": { type: "noul", noul: 0.1 } });
expect("a one-way door class at or above the no line goes to a person", routeClassified(legal, dir).to === "person" && legal.task.classes?.includes("legal-or-terms"), routeClassified(legal, dir));
const none = read({ function: choice({ none: 0.9, finance: 0.1 }), class: choice({ none: 0.9 }), "one-way-door": { type: "noul", noul: 0.1 } });
expect("a task that belongs to no function goes to a person (rule 1)", routeClassified(none, dir).to === "person" && routeClassified(none, dir).rule === 1);
const silent = read({ function: choice({ finance: 0.9, none: 0.1 }), class: choice({ none: 0.9 }) });
expect("a one-way door question left unanswered goes to a person", routeClassified(silent, dir).to === "person");

// Through the seam.
judgeAs({ finance: 0.92, none: 0.08 }, { none: 0.9, "spend-money": 0.1 }, 0.04);
const r1 = await runPromise(routeTextEffect("reconcile last month's card spend", dir));
expect("routeTextEffect asks the judge and routes by code", r1.role === "finance-agent" && r1.classified.model === "jev-test" && asked().length === 1, r1);

// No consent and no judge: nothing is labelled, and the caller names the functions.
consent(false);
const nc = await runPromise(routeTextEffect("reconcile something new", dir)).then(() => null, (e: unknown) => e);
expect("with no consent nothing is sent and JudgeWithheld says so", nc instanceof JudgeWithheld && nc.reason === "not-consented" && asked().length === 1, String(nc));
consent(true);
delete process.env.NAIVE_JUDGE_CMD;
const nj = await runPromise(routeTextEffect("reconcile something else", dir)).then(() => null, (e: unknown) => e);
expect("with no judge JudgeWithheld says so", nj instanceof JudgeWithheld && nj.reason === "no-judge", String(nj));

// mentura_route_task and naive agent route.
const { handle } = await import("../mcp/server.ts");
const mcp = async (args: Record<string, unknown>) => {
  const a = await handle({ jsonrpc: "2.0", id: 1, method: "tools/call", params: { name: "mentura_route_task", arguments: args } }) as { result: { isError: boolean; content: { text: string }[] } };
  return { isError: a.result.isError, text: a.result.content[0].text };
};
const noJudge = await mcp({ task: "pay a supplier", venture: "rt" });
expect("mentura_route_task with a task and no judge asks for functions, as before", noJudge.isError && /Give functions/.test(noJudge.text) && /NAIVE_JUDGE_CMD/.test(noJudge.text), noJudge.text);
const given = await mcp({ functions: ["finance"], venture: "rt" });
expect("mentura_route_task with functions routes without a judge", !given.isError && JSON.parse(given.text).role === "finance-agent", given.text);
process.env.NAIVE_JUDGE_CMD = `node ${judgeScript}`;
judgeAs({ finance: 0.5, none: 0.4, strategy: 0.1 }, { none: 0.9 }, 0.1);
const viaMcp = await mcp({ task: "look over the bank statements", venture: "rt" });
const vm = JSON.parse(viaMcp.text);
expect("mentura_route_task labels a plain task through the judge", !viaMcp.isError && vm.role === "finance-lead" && vm.classified?.labels?.functions?.finance === 0.5, viaMcp.text);

const cli = (...a: string[]) => spawnSync("node", [join(repo, "packages/naive/src/engine/agents/run.ts"), "route", ...a], { encoding: "utf8", env: { ...process.env } });
judgeAs({ finance: 0.4, none: 0.1, strategy: 0.1 }, { none: 0.9 }, 0.8);
const c1 = cli("delete every customer record", "--venture", dir, "--json");
expect("naive agent route sends a possible one-way door to a person", c1.status === 0 && JSON.parse(c1.stdout).to === "person" && JSON.parse(c1.stdout).rule === 2, c1.stdout + c1.stderr);
const c2 = spawnSync("node", [join(repo, "packages/naive/src/engine/agents/run.ts"), "route", "pay a bill", "--venture", dir], { encoding: "utf8", env: { ...process.env, NAIVE_JUDGE_CMD: "" } });
expect("naive agent route with no judge says so and asks for --functions", c2.status === 1 && /--functions/.test(c2.stderr), c2.stderr);
const c3 = spawnSync("node", [join(repo, "packages/naive/src/engine/agents/run.ts"), "route", "pay a bill", "--venture", dir, "--functions", "finance", "--json"], { encoding: "utf8", env: { ...process.env, NAIVE_JUDGE_CMD: "" } });
expect("naive agent route with --functions needs no judge", c3.status === 0 && JSON.parse(c3.stdout).role === "finance-agent", c3.stdout + c3.stderr);

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exit(failed ? 1 : 0);
