// Tests judge steps in an observed run (EE-256) and the judge's review of proof of work (EE-261), with a stand-in judge
// and a stand-in agent harness on the strategy function's competitor review: the feed-decisions call read against its
// lines (match, none, unsure), the fallback to the agent with no judge or no consent, the rule when nothing can match, the
// write step acting on the call, a judge step's evidence being its answer log line, the review flag beside a verdict it
// never changes, the steps its module settles by rule, and that the gate asks no model while the agent writes through it.
//
//   node packages/naive/src/engine/step-judge-test.ts

import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runSync } from "../core/effect/run.ts";
import { workflowsOf } from "./due.ts";
import { propose } from "./decisions.ts";
import { reviewFlags, reviewRun, verifyStep, type ProofFacts, type Step, type StepCheck } from "./run-proof.ts";
import { feedCall, NONE } from "./step-judge.ts";
import { finished, runWorkflow } from "./workflow-run.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
// Each scenario asks about the same state, so the judgment cache is off: every scenario reaches the stand-in judge.
process.env.NAIVE_CACHE = "off";
for (const k of ["MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_SESSION", "NAIVE_AGENT_CMD", "NAIVE_JUDGE_CMD", "NAIVE_RUNTIME", "NAIVE_DURABLE_KILL"]) Reflect.deleteProperty(process.env, k);

// ---- The call, pure.
const line = { yes: 0.7, no: 0.3 };
const ch = (choice: string, confidence: number) => ({ type: "choice" as const, choice, confidence });
const nl = (noul: number) => ({ type: "noul" as const, noul });
expect("a decision picked above the yes line with the companion Noul below the no line is a match",
  feedCall({ decision: ch("pricing", 0.9), effect: ch("changes", 0.8), none: nl(0.1) }, line).call === "match");
expect("the companion Noul above the yes line with no decision picked above it is none",
  feedCall({ decision: ch(NONE, 0.8), effect: ch("unrelated", 0.9), none: nl(0.9) }, line).call === "none" && feedCall({ decision: ch("pricing", 0.5), none: nl(0.8) }, line).call === "none");
expect("a decision between the lines is unsure", feedCall({ decision: ch("pricing", 0.5), none: nl(0.5) }, line).call === "unsure");
expect("a confident pick the companion Noul does not back is unsure", feedCall({ decision: ch("pricing", 0.9), none: nl(0.5) }, line).call === "unsure");
expect("a confident pick the effect calls unrelated is not a match", feedCall({ decision: ch("pricing", 0.9), effect: ch("unrelated", 0.9), none: nl(0.1) }, line).call !== "match");
expect("an unanswered question is unsure, never a match", feedCall({ decision: ch("pricing", 0.99) }, line).call === "unsure");

// ---- A judge step's evidence is its answer log line.
const step = { id: "feed-decisions", do: "Match each finding.", engine: "judge", judge: { questions: "x", detector: "feed-decisions" }, writes: ["decisions/*"] } as unknown as Step;
const facts = (answers: string[]): ProofFacts => ({ byHash: new Map(), blob: () => false, brokenAt: null, answers: new Set(answers) });
const res = { step: "feed-decisions", status: "nothing-to-record" as const, why: "the judge found no open decision", judged: { site: "feed-decisions", line: "abc", call: "none" } };
const r0 = { run: "r", by: "strategy-agent", started: null, at: "2026-11-28T00:00:00.000Z" };
expect("a judge step whose answer line is in the log is reasoned", verifyStep(step, res, r0, facts(["abc"])).verdict === "reasoned");
expect("a judge step citing a line the log does not hold is unproven", verifyStep(step, res, r0, facts([])).verdict === "unproven");
expect("a judge step that writes no decision may still record nothing, citing its line",
  verifyStep({ ...step, writes: ["purpose/competitor/[id]"] } as Step, res, r0, facts(["abc"])).verdict === "reasoned");
const flag = (review: StepCheck["review"]) => reviewFlags([{ step: "s", verdict: "proven", required: true, evidence: [], problems: [], why: null, review }]);
expect("the review flags a no, an unsure and a thin yes, and not a full yes or a step not asked",
  flag({ answer: "no", p: 0.1, completeness: 0, line: null }).length === 1 && flag({ answer: "unsure", p: 0.5, completeness: 2, line: null }).length === 1
  && flag({ answer: "yes", p: 0.9, completeness: 1, line: null }).length === 1 && flag({ answer: "yes", p: 0.9, completeness: 4, line: null }).length === 0
  && flag({ answer: "not asked", why: "no consent" }).length === 0);

// ---- End to end.
const ws = mkdtempSync(join(tmpdir(), "step-judge-"));
const dir = join(ws, "v");
const asked = join(ws, "asked.jsonl"), answers = join(ws, "answers.json"), ran = join(ws, "ran.jsonl");
const judgeScript = join(ws, "judge.ts"), harness = join(ws, "harness.ts");
// The stand-in judge: logs each request, answers each question it is asked from the answers file.
writeFileSync(judgeScript, `import { appendFileSync, readFileSync } from "node:fs";
let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
appendFileSync(${JSON.stringify(asked)}, JSON.stringify(req) + "\\n");
const a = JSON.parse(readFileSync(${JSON.stringify(answers)}, "utf8"));
console.log(JSON.stringify({ model: "jev-stand-in-1", usage: { input_tokens: 42 }, answers: Object.fromEntries(Object.keys(req.questions).filter((k) => k in a).map((k) => [k, a[k]])) }));
`);
// The stand-in agent: logs each step it was handed with its task, writes one competitor in identify-alternatives.
writeFileSync(harness, `import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { call } from ${JSON.stringify(join(repo, "packages/naive/src/router/router.ts"))};
let prompt = ""; for await (const c of process.stdin) prompt += c;
const step = process.env.NAIVE_STEP;
appendFileSync(${JSON.stringify(ran)}, JSON.stringify({ run: process.env.NAIVE_RUN, step, prompt }) + "\\n");
const say = (r) => writeFileSync(process.env.NAIVE_STEP_RESULT, JSON.stringify(r));
if (step === "identify-alternatives") {
  const r = await call({ workspace: ${JSON.stringify(ws)}, venture: "v", route: "purpose/competitor/acme", action: "write", actor: "agent", actor_id: process.env.MENTURA_ACTOR_ID, input: { id: "acme", name: "Acme Robotics", stance: "Watch: sells the same arm to the same shops at half our price" } });
  if (!r.ok) { console.error(r.error); process.exit(3); }
  say({ status: "done" });
} else if (step === "feed-decisions" || step === "feed-decisions-write") say({ status: "nothing-to-record", why: "the stand-in agent found nothing to attach" });
else say({ status: "skipped", why: "the stand-in agent does only what this test needs" });
`);
const lines = (f: string) => (existsSync(f) ? readFileSync(f, "utf8").trim().split("\n").filter(Boolean).map((l) => JSON.parse(l)) : []);
const handed = (run: string) => lines(ran).filter((x) => x.run === run) as { step: string; prompt: string }[];
const requests = () => lines(asked) as { state: { findings: unknown[]; decisions: { id: string }[] }; questions: Record<string, { criteria?: Record<string, unknown> }> }[];
const CONSENT = { judge: { send: true, set_by: { person: "Ana", at: "2026-11-28T00:00:00Z" } } };
const config = (c: unknown) => writeFileSync(join(dir, "naive.config.json"), JSON.stringify(c));
const run = async () => {
  const out: string[] = [];
  const r = finished(await runWorkflow(dir, "strategy/competitor-review", { harness: `${process.execPath} ${harness}`, log: (l) => out.push(l) }));
  const by = new Map((r.run.results ?? []).map((x) => [x.step, x]));
  const v = new Map(r.check.steps.map((s) => [s.step, s]));
  return { r, by, v, out, handed: handed(r.run.run as string) };
};

try {
  mkdirSync(join(dir, "foundation/icp"), { recursive: true });
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "v", name: "V", type: "software-startup", parent: null, owner: "self", status: "active", layers: {}, phase: "discovery", departments: ["strategy"] }));
  writeFileSync(join(dir, "foundation/problem.json"), JSON.stringify({ venture: "v", statement: "Small machine shops cannot set up a robot arm without an integrator." }));
  writeFileSync(join(dir, "foundation/icp/shop-owners.json"), JSON.stringify({ id: "shop-owners", who: "Owners of small machine shops", primary: true }));
  const filed = propose(dir, { id: "pricing", question: "Do we price the arm below Acme's?", options: ["yes", "no"] }, { agentId: "strategy-agent", via: "cli" });
  if (!filed.ok) throw new Error(filed.error);

  // No judge: the judge step goes to the agent, which says why.
  config(CONSENT);
  writeFileSync(answers, "{}");
  const a = await run();
  expect("with no judge, the feed-decisions step falls back to the agent and says so",
    a.handed.some((h) => h.step === "feed-decisions") && a.by.get("feed-decisions")?.engine?.by === "agent" && /there is no judge/.test(a.by.get("feed-decisions")?.engine?.why ?? ""), a.by.get("feed-decisions"));
  expect("the module's code steps are settled by rule: no agent is handed them, and each is reasoned",
    ["name-the-decision", "check-sources"].every((id) => a.by.get(id)?.engine?.by === "rule" && a.by.get(id)?.status === "nothing-to-record" && !a.handed.some((h) => h.step === id) && a.v.get(id)?.verdict === "reasoned"), [a.by.get("name-the-decision"), a.by.get("check-sources")]);
  expect("a step to consider whose test does not hold is not needed by rule, and no agent is started for it",
    ["predict-next-move", "win-loss"].every((id) => a.by.get(id)?.status === "not-needed" && a.by.get(id)?.engine?.by === "rule" && !a.handed.some((h) => h.step === id)), [a.by.get("predict-next-move"), a.by.get("win-loss")]);

  // A judge but no consent: the same fallback, and nothing is sent.
  process.env.NAIVE_JUDGE_CMD = `${process.execPath} ${judgeScript}`;
  config({});
  const b = await run();
  expect("with no consent, the step falls back to the agent and nothing is sent to the judge",
    /no person has let/.test(b.by.get("feed-decisions")?.engine?.why ?? "") && requests().length === 0, b.by.get("feed-decisions"));

  // A match above the line.
  config(CONSENT);
  writeFileSync(answers, JSON.stringify({ decision: ch("pricing", 0.92), effect: ch("changes", 0.85), none: nl(0.05) }));
  const c = await run();
  const req = requests().at(-1);
  expect("a match: every question of the step goes to the judge in one request over one state, the findings and the open decisions",
    requests().length === 1 && Object.keys(req?.questions ?? {}).sort().join() === "decision,effect,none" && (req?.state.findings.length ?? 0) >= 1 && req?.state.decisions.some((d) => d.id === "pricing") === true && "none" in (req?.questions.decision.criteria ?? {}), req);
  expect("a match: the judge step is not handed to the agent, and records nothing to record citing its answer line",
    !c.handed.some((h) => h.step === "feed-decisions") && c.by.get("feed-decisions")?.status === "nothing-to-record" && c.by.get("feed-decisions")?.judged?.call === "match" && /answer line [0-9a-f]{12}/.test(c.by.get("feed-decisions")?.why ?? ""), c.by.get("feed-decisions"));
  expect("a match: the judge step's evidence is its answer log line, so it is reasoned", c.v.get("feed-decisions")?.verdict === "reasoned", c.v.get("feed-decisions"));
  const write = c.handed.find((h) => h.step === "feed-decisions-write");
  expect("a match: the write step runs as generate, told the decision it bears on, to raise the change and not to decide it",
    !!write && /matched this run's findings to the open decision pricing/.test(write.prompt) && /raise the change/.test(write.prompt) && /Do not decide/.test(write.prompt), write?.prompt.slice(-600));
  const log = lines(join(dir, ".naive/judge-answers.jsonl")) as { site: string }[];
  expect("the gate asked no model: the agent wrote through the router, and the only judge request is the step's own",
    requests().length === 1 && log.every((l) => l.site === "feed-decisions") && c.v.get("identify-alternatives")?.verdict === "proven", { log, v: c.v.get("identify-alternatives") });

  // None below the no line: nothing to record, and the write step starts no agent.
  writeFileSync(answers, JSON.stringify({ decision: ch(NONE, 0.88), effect: ch("unrelated", 0.9), none: nl(0.93) }));
  const d = await run();
  expect("none: the judge step and the write step record nothing to record, and no agent is started for either",
    !d.handed.some((h) => h.step.startsWith("feed-decisions")) && d.by.get("feed-decisions-write")?.status === "nothing-to-record" && d.by.get("feed-decisions-write")?.engine?.by === "rule" && d.v.get("feed-decisions-write")?.verdict === "reasoned", d.by.get("feed-decisions-write"));

  // Between the lines: the write step runs as generate, told the judge was unsure.
  writeFileSync(answers, JSON.stringify({ decision: ch("pricing", 0.55), effect: ch("confirms", 0.5), none: nl(0.45) }));
  const e = await run();
  const unsure = e.handed.find((h) => h.step === "feed-decisions-write");
  expect("unsure: the write step runs as generate, told the judge was unsure", e.by.get("feed-decisions")?.judged?.call === "unsure" && !!unsure && /was unsure/.test(unsure.prompt), e.by.get("feed-decisions"));

  // The judge's review of the matched run (EE-261).
  writeFileSync(answers, JSON.stringify({ does: nl(0.2), completeness: { type: "score", score: 1, confidence: 0.8 } }));
  const flow = runSync(workflowsOf(dir)).find((w) => `${w.function}/${w.id}` === "strategy/competitor-review");
  const reviewed = await reviewRun(dir, c.r.check, flow);
  const alt = reviewed.steps.find((s) => s.step === "identify-alternatives");
  expect("the review asks each step with evidence whether its records do what it says, and flags a no beside the verdict",
    alt?.review?.answer === "no" && alt.verdict === "proven" && reviewed.verdict === c.r.check.verdict && (reviewed.flags ?? []).some((f) => /^identify-alternatives: the judge says the records do not do what the step says/.test(f)), reviewed);
  const reviewReq = requests().at(-1);
  expect("the review asks both questions in one request, with criteria built from the step's sentence",
    Object.keys(reviewReq?.questions ?? {}).sort().join() === "completeness,does" && JSON.stringify(reviewReq?.questions.does).includes(flow?.steps?.find((s) => s.id === "identify-alternatives")?.do.slice(0, 30) ?? "##"), reviewReq?.questions);
  writeFileSync(answers, JSON.stringify({ does: nl(0.95), completeness: { type: "score", score: 4, confidence: 0.9 } }));
  const clean = await reviewRun(dir, c.r.check, flow);
  expect("a full yes raises no flag", clean.flags?.length === 0 && clean.steps.find((s) => s.step === "identify-alternatives")?.review?.answer === "yes", clean.flags);
  config({});
  const noConsent = await reviewRun(dir, c.r.check, flow);
  expect("with no consent the review is not asked, with why", noConsent.steps.find((s) => s.step === "identify-alternatives")?.review?.answer === "not asked" && noConsent.flags?.length === 0);
  config(CONSENT);
  writeFileSync(answers, JSON.stringify({ does: nl(0.2), completeness: { type: "score", score: 0, confidence: 0.8 } }));
  const cli = spawnSync(process.execPath, [join(repo, "packages/naive/src/engine/run-proof.ts"), dir, "verify", c.r.run.run as string], { encoding: "utf8", env: process.env });
  expect("naive runs verify prints each step's review and the flags, and the verdict stands",
    /review: no at 0\.20, completeness 0 of 4/.test(cli.stdout) && /flags from the judge's review \(the verdict above stands\)/.test(cli.stdout) && /identify-alternatives: proven/.test(cli.stdout), cli.stdout + cli.stderr);
  Reflect.deleteProperty(process.env, "NAIVE_JUDGE_CMD");
  const noJudge = await reviewRun(dir, c.r.check, flow);
  expect("with no judge the review is not asked, and says there is no judge", /there is no judge/.test(JSON.stringify(noJudge.steps.find((s) => s.step === "identify-alternatives")?.review)), noJudge.steps.find((s) => s.step === "identify-alternatives"));

  // No open decision: a rule, and no judge is asked.
  process.env.NAIVE_JUDGE_CMD = `${process.execPath} ${judgeScript}`;
  rmSync(join(dir, filed.result.file), { force: true });
  const before = requests().length;
  const f = await run();
  expect("with no open decision, code records nothing to record and no judge is asked",
    f.by.get("feed-decisions")?.engine?.by === "rule" && /no open decision/.test(f.by.get("feed-decisions")?.why ?? "") && requests().length === before && f.v.get("feed-decisions")?.verdict === "reasoned", f.by.get("feed-decisions"));
} finally {
  rmSync(ws, { recursive: true, force: true });
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("step-judge: all passed");
