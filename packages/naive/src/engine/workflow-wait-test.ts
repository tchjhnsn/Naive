// Tests a person's step in the observed runner (EE-227, docs/design/models/workflow-run/WorkflowWait.tla): with
// --wait the run files one decision for the step, suspends on a DurableDeferred of the same key, and carries on from
// that step once a person has answered, running no finished step again.
//
// The pure rules first, then three ventures: one driven in process on the memory engine (the question, the refusals,
// one decision per run and step, the answer-first read, the wake through the deferred and the proof a person's own
// records give their step), one restarted across processes (decided while the process was down), and one on the
// sqlite engine, where a completed wait point outlives the process. Last, two runs of one workflow and subject at
// once (docs/design/models/workflow-run/WorkflowRun.tla, Concurrent.cfg and ConcurrentClaimed.cfg): the second
// process is refused with exit 5 while the first holds the run's claim, and a claim whose process died is taken.
//
//   node packages/naive/src/engine/workflow-wait-test.ts

import { spawn, spawnSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { claimFile, openRuns } from "../core/effect/durable.ts";
import type { NaiveError } from "../core/effect/errors.ts";
import { describe, runPromise, runSync } from "../core/effect/run.ts";
import { approve, propose } from "./decisions.ts";
import { workflowsOf, type DueWorkflow, type WorkflowRun } from "./due.ts";
import { inFlightChecks, sessionOf, type Step, type StepResult } from "./run-proof.ts";
import { skippedFor } from "./skipped.ts";
import type { Handoff } from "./step-judge.ts";
import { answerStatus, askPerson, personSteps, waitDecisionId, waitName, waitOptions, waitQuestion, type Answered, type Waiting } from "./workflow-wait.ts";
import { resumeWorkflow, runWorkflow, takenBy, waitsForPerson } from "./workflow-run.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
// The router is reached by path, as the other engine tests reach it, so engine does not import router.
const { call } = (await import(join(repo, "packages/naive/src/router/router.ts"))) as { call: (req: Record<string, unknown>) => Promise<{ ok: boolean }> };
const RUNNER = join(repo, "packages/naive/src/engine/workflow-run.ts");
const INTAKE = JSON.parse(readFileSync(join(repo, "packages/naive/src/functions/strategy/workflows/intake.json"), "utf8")) as { steps: Step[] };
/** The person's steps of the shipped strategy intake, in order, and the first one the run stops at. */
const PERSON = INTAKE.steps.filter((s) => s.engine === "person").map((s) => s.id);
const FIRST = PERSON[0];
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
/** A refused resume as a person reads it: the one line the CLI prints for that tagged error (core/effect/run.ts). */
const refusal = (e: unknown): string => (e instanceof Error && "_tag" in e ? describe(e as NaiveError) : String(e));
for (const k of ["MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_SESSION", "MENTURA_MODEL", "NAIVE_AGENT_CMD", "NAIVE_DURABLE_KILL"]) Reflect.deleteProperty(process.env, k);

// ---- The pure rules.
const flowOf = (steps: Step[]): DueWorkflow => ({ id: "intake", function: "strategy", title: "Intake", trigger: { kind: "request" }, steps } as DueWorkflow);
const step = (over: Partial<Step> = {}): Step => ({ id: "ask", do: "Ask the founder.", engine: "person", writes: ["foundation/goals/[id]"], ...over } as Step);
const id1 = waitDecisionId({ function: "strategy", id: "intake" }, "ask-telos", "9f1e");
expect("a step's decision id is derived from the workflow, the step and the run, so a run that waits again asks the same question",
  id1 === "step-strategy-intake-ask-telos-9f1e" && id1 === waitDecisionId({ function: "strategy", id: "intake" }, "ask-telos", "9f1e"), id1);
expect("a later run asks a new question", waitDecisionId({ function: "strategy", id: "intake" }, "ask-telos", "other") !== id1);
expect("the id is a decision id whatever the ids it is built from", waitDecisionId({ function: "strategy", id: "Weekly Review" }, "ask/limits", "R 1") === "step-strategy-weekly-review-ask-limits-r-1");
expect("the wait point is named for the step, so the pair (run, step) keys it", waitName("ask-telos") === "person/ask-telos");
expect("a required step is done or skipped; a step to consider may also be judged not needed",
  waitOptions(step()).join() === "done,skip" && waitOptions(step({ consider: { why: "early", when: "after revenue" } })).join() === "done,skip,not-needed");
expect("every step whose engine is person is a person's, and no other", personSteps(flowOf([step(), step({ id: "write", engine: "generate" })])).map((s) => s.id).join() === "ask");
const q = waitQuestion({ ...flowOf([step()]), goal: "A foundation a person stands behind" }, step(), "9f1e", "About the pricing test.");
expect("the question names the step and the run, says how to answer it and how to carry the run on, and says which session its records count under",
  /is yours: Ask the founder\./.test(q.question) && /Run 9f1e of strategy\/intake/.test(q.note) && /naive workflow resume 9f1e/.test(q.note) && /run:9f1e\/ask/.test(q.note) && /About the pricing test\./.test(q.note), q);
expect("the note offers not-needed only on a step to consider",
  !/not-needed/.test(q.note) && /not-needed when its when does not hold/.test(waitQuestion(flowOf([step()]), step({ consider: { why: "early", when: "later" } }), "9f1e").note));
const w: Waiting = { run: "9f1e", workflow: "strategy/intake", step: "ask", decision: id1, question: q.question, options: waitOptions(step()) };
const said = (answer: string): Answered => ({ answer, by: "Ada", at: "2026-12-07T10:00:00.000Z" });
expect("done carries the run on, skip leaves the step out, and each says who answered what, where and when",
  answerStatus(step(), w, said("done")).status === "done" && /Ada answered done on step-strategy-intake-ask-telos-9f1e at 2026-12-07/.test(answerStatus(step(), w, said("done")).why)
  && answerStatus(step(), w, said("skip")).status === "skipped", [answerStatus(step(), w, said("done")), answerStatus(step(), w, said("skip"))]);
expect("not-needed settles a step to consider against its own when, and is not an answer on a required step",
  answerStatus(step({ consider: { why: "early", when: "later" } }), w, said("not-needed")).status === "not-needed" && answerStatus(step(), w, said("not-needed")).status === "skipped");
expect("an answer that is none of the options leaves the step out, naming the options", answerStatus(step(), w, said("maybe")).status === "skipped" && /which is not one of done, skip/.test(answerStatus(step(), w, said("maybe")).why));
const screened: Handoff = { site: "screen", from: "screen", to: "ask", call: "none", p: 0.9, line: null, why: "nothing to consider", task: "", rest: true };
expect("a person's step waits only with waiting on, and a judge's none settles it instead of the person",
  waitsForPerson(step(), null, true) && !waitsForPerson(step(), null, false) && !waitsForPerson(step({ id: "write", engine: "generate" }), null, true)
  && !waitsForPerson(step(), screened, true));
expect("the call a step takes is the one made for it, or one still running, and no other",
  takenBy(screened, "ask")?.call === "none" && takenBy({ ...screened, rest: false }, "other") === null);

// ---- A venture, a stand-in harness and the strategy intake.
const ws = mkdtempSync(join(tmpdir(), "workflow-wait-"));
const harness = join(ws, "harness.ts");
/** Where the stand-in agent counts its runs, outside the venture it runs in. */
const count = (dir: string) => join(ws, `${dir.split("/").at(-1)}-count.json`);
// The stand-in agent: it writes a record for the step that reads what exists, and fails loudly on a person's step, which it must never be handed.
writeFileSync(harness, `
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { call } from ${JSON.stringify(join(repo, "packages/naive/src/router/router.ts"))};
const step = process.env.NAIVE_STEP;
const where = process.env.NAIVE_WAIT_COUNT;
const seen = existsSync(where) ? JSON.parse(readFileSync(where, "utf8")) : {};
seen[step] = (seen[step] ?? 0) + 1;
writeFileSync(where, JSON.stringify(seen));
// A slow first step keeps the run's process alive, so a second process can try the same run while it holds it.
if (step === "read-what-exists" && process.env.NAIVE_WAIT_SLOW) Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, Number(process.env.NAIVE_WAIT_SLOW));
const say = (r) => writeFileSync(process.env.NAIVE_STEP_RESULT, JSON.stringify(r));
if (step === "read-what-exists") {
  const r = await call({ workspace: process.env.NAIVE_WAIT_WS, venture: "v", route: "foundation/pre-registration/looked", action: "write", actor: "agent", actor_id: process.env.MENTURA_ACTOR_ID, input: { id: "looked", status: "draft", thesis: { statement: "Solo founders pay for a weekly plan", falsified_if: "Fewer than two of ten pay" } } });
  if (!r.ok) { console.error(r.error); process.exit(3); }
  say({ status: "done" });
} else if (step === "summarize") say({ status: "done" });
else { console.error("the runner handed " + step + " to the agent"); process.exit(3); }
`);
const cmd = `${process.execPath} ${harness}`;

/** A venture of this workspace with one function, one person and no history. */
function venture(name: string, config: Record<string, unknown> = {}): string {
  const dir = join(ws, name);
  mkdirSync(join(dir, "people"), { recursive: true });
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "v", name: "V", type: "software-startup", parent: null, owner: "self", status: "active", layers: {}, phase: "discovery", departments: ["strategy"] }));
  writeFileSync(join(dir, "people", "people.json"), JSON.stringify({ venture: "v", mode: "solo", updated: "2026-12-07", people: [{ id: "ada", name: "Ada", role: "founder", hats: ["strategy"] }] }));
  if (Object.keys(config).length) writeFileSync(join(dir, "naive.config.json"), JSON.stringify(config));
  return dir;
}
const ran = (dir: string): Record<string, number> => (existsSync(count(dir)) ? JSON.parse(readFileSync(count(dir), "utf8")) as Record<string, number> : {});
const drive = (dir: string, args: string[]) => spawnSync(process.execPath, [RUNNER, dir, ...args, "--json"], { encoding: "utf8", env: { ...process.env, NAIVE_AGENT_CMD: cmd, NAIVE_WAIT_COUNT: count(dir), NAIVE_WAIT_WS: dir } });
/** The JSON a run printed, after the lines it logged as it went. */
const jsonOf = <T>(out: string): T => JSON.parse(out.slice(Math.max(out.indexOf("{"), 0))) as T;
/** The person answers one step's decision, as a person of the venture. */
const answer = (dir: string, decision: string, a: string) => approve(dir, decision, { by: "Ada", answer: a });
/** What a person writes for their own step, under the session the runner set for it. */
async function asPerson(dir: string, session: string, route: string, input: unknown): Promise<boolean> {
  process.env.MENTURA_SESSION = session;
  try { return (await call({ workspace: ws, venture: dir.split("/").at(-1) as string, route, action: "write", actor: "person", input })).ok; }
  finally { Reflect.deleteProperty(process.env, "MENTURA_SESSION"); }
}

try {
  // ---- In process, on the memory engine: the question, the refusals, and the two ways an answer reaches the run.
  const dir = venture("v");
  process.env.NAIVE_WAIT_COUNT = count(dir);
  process.env.NAIVE_WAIT_WS = dir;
  let lines: string[] = [];
  const first = await runWorkflow(dir, "strategy/intake", { harness: cmd, wait: true, log: (l) => lines.push(l) });
  const asked = first.waiting as Waiting;
  expect("a run with waiting on stops at the first person's step and says which step and which decision waits on them",
    Boolean(asked) && asked?.step === FIRST && asked?.workflow === "strategy/intake" && lines.some((l) => l.startsWith(`${FIRST}: waiting on a person`)), { waiting: first.waiting, lines });
  expect("nothing after that step ran: the steps before it are done and the steps after it are untouched",
    ran(dir)["read-what-exists"] === 1 && !ran(dir)["summarize"] && !ran(dir)[FIRST], ran(dir));
  const open = runSync(openRuns(dir, "workflows"));
  expect("the run stays open under the name it is held by, so a later process picks up the same run",
    open.length === 1 && open[0].id === asked.run && open[0].name === "strategy/intake", open);
  const flight = runSync(inFlightChecks(dir));
  expect("naive runs shows the waiting run, read from the open run, as waiting on that step rather than as a run that never started",
    flight.length === 1 && flight[0]?.run === asked.run && flight[0]?.workflow === "strategy/intake" && flight[0]?.state.s === "waiting"
    && flight[0]?.state.waiting.join() === FIRST && flight[0]?.verdict === "not-finished" && flight[0]?.by === "strategy-agent", flight);
  expect("it claims no step, and says what it waits on and why it has no line",
    flight[0]?.steps.length === 0 && new RegExp(`waits on ${FIRST} \\(answer step-`).test(flight[0]?.problems.join() ?? "")
    && /records no line until every step has a result/.test(flight[0]?.problems.join() ?? ""), flight[0]?.problems);
  const filed = JSON.parse(readFileSync(join(dir, "decisions", `${asked.decision}.decision.json`), "utf8")) as { status: string; options: string[]; question: string; provenance?: { drafted_by?: { kind: string; id?: string } } };
  expect("the decision is filed through the decision door as the runner's role, open, with the step's options and question",
    filed.status === "open" && filed.options.join() === "done,skip" && /is yours/.test(filed.question) && filed.provenance?.drafted_by?.id === "strategy-agent", { status: filed.status, options: filed.options, drafted_by: filed.provenance?.drafted_by });

  // An agent can never answer it, and never carries a waiting run on by itself.
  const refusals = [approve(dir, asked.decision, { by: "strategy-agent", answer: "done" }), approve(dir, asked.decision, { by: "strategy-lead", answer: "done" }), approve(dir, asked.decision, { by: "Bob", answer: "done" })];
  expect("only a person of this venture answers a person's step: an agent role, a lead and a stranger are all refused",
    refusals.every((r) => !r.ok && /only a person approves a decision/.test(r.error ?? "")), refusals.map((r) => r.ok ? "accepted" : r.error));
  expect("an agent cannot file the answer as a decided decision either", !propose(dir, { id: asked.decision, question: filed.question, status: "decided", answer: "done" }, { agentId: "strategy-agent" }).ok);
  process.env.MENTURA_ACTOR_ID = "strategy-agent";
  const byAgent = await runPromise(resumeWorkflow(dir, asked.run, { by: "Ada", harness: cmd })).then(() => null, refusal);
  Reflect.deleteProperty(process.env, "MENTURA_ACTOR_ID");
  expect("resume is a person's: an acting agent is refused, and told that a person answers the step's decision", /only a person's answer moves a waiting run/.test(byAgent ?? ""), byAgent);
  const unanswered = await runPromise(resumeWorkflow(dir, asked.run, { harness: cmd })).then(() => null, refusal);
  expect("a resume before anyone has answered is refused, naming the open question and how to answer it",
    new RegExp(`waits on ${FIRST} \\(its decision ${asked.decision} is open\\)`).test(unanswered ?? "") && /naive decide/.test(unanswered ?? ""), unanswered);
  const missing = await runPromise(resumeWorkflow(dir, "no-such-run", { harness: cmd })).then(() => null, refusal);
  expect("a resume of a run that is not open is refused, listing the open runs", /no open run no-such-run/.test(missing ?? "") && new RegExp(`${asked.run} \\(strategy/intake\\)`).test(missing ?? ""), missing);

  // One decision per run and step: a run that waits again reuses the question it filed.
  lines = [];
  const again = await runWorkflow(dir, "strategy/intake", { harness: cmd, wait: true, log: (l) => lines.push(l) });
  expect("a run picked up again asks the same question and files no second decision, and runs no finished step again",
    again.waiting?.decision === asked.decision && readdirSync(join(dir, "decisions")).length === 1 && ran(dir)["read-what-exists"] === 1, { waiting: again.waiting, decisions: readdirSync(join(dir, "decisions")), ran: ran(dir) });

  // The person does their own step, writing its record under the session the runner set, and answers.
  const wrote = await asPerson(dir, sessionOf(asked.run, FIRST), "foundation/pre-registration/first", { id: "first", status: "draft", thesis: { statement: "Ten founders pay for a weekly plan", falsified_if: "Fewer than two of ten pay" } });
  expect("a person writes their own step's record under its session", wrote && existsSync(join(dir, "foundation", "pre-registration", "first.json")));
  const decided = answer(dir, asked.decision, "done");
  expect("a person answers the step's decision", decided.ok, decided.ok ? "" : decided.error);
  expect("answering twice as worded changes nothing: the door keeps the first answer", !answer(dir, asked.decision, "done").ok, answer(dir, asked.decision, "done"));

  // Answer first: the answer is read from the record before the wait, so an answer given while the process was down
  // is seen even on the memory engine, where nothing of the wait outlives a process.
  lines = [];
  const third = await runPromise(resumeWorkflow(dir, asked.run, { harness: cmd, log: (l) => lines.push(l) }));
  expect("the answer carries the run on from that step, settled by the person, and the run then waits on their next step",
    lines.some((l) => l.startsWith(`${FIRST}: done [person]`) && /Ada answered done on step-/.test(l) && /so the run carried on from this step/.test(l))
    && third.waiting?.step === PERSON[1], { lines, waiting: third.waiting });
  expect("no agent was ever started for a person's step", PERSON.every((id) => !ran(dir)[id]), ran(dir));

  // The wake through the deferred: a caller that can answer without a new process answers each step as the run
  // suspends on it, and the completed wait point carries the run on.
  lines = [];
  const woke: string[] = [];
  const onWait = (waiting: Waiting): void => {
    woke.push(waiting.step);
    const a = waiting.options.includes("not-needed") ? "not-needed" : "done";
    const r = approve(dir, waiting.decision, { by: "Ada", answer: a });
    if (!r.ok) throw new Error(`${waiting.decision}: ${r.error}`);
  };
  const run = await runWorkflow(dir, "strategy/intake", { harness: cmd, wait: true, onWait, log: (l) => lines.push(l) });
  const recorded = run.run as WorkflowRun;
  const results = new Map((recorded?.results ?? []).map((r: StepResult) => [r.step, r]));
  expect("answering each step as the run suspends on it finishes the run in one process, with one result per step",
    recorded?.outcome === "done" && recorded?.results?.length === INTAKE.steps.length && recorded?.run === asked.run, { run: recorded?.run, outcome: recorded?.outcome, results: recorded?.results?.length });
  expect("the deferred woke the run at every step the person had not already answered", woke.join() === PERSON.slice(1).join(), woke);
  expect("every person's step is settled by the person, and the step to consider by their not-needed",
    PERSON.every((id) => results.get(id)?.engine?.by === "person") && results.get("ask-limits")?.status === "not-needed" && PERSON.filter((id) => id !== "ask-limits").every((id) => results.get(id)?.status === "done"),
    PERSON.map((id) => results.get(id)));
  expect("each step the agent runs ran once over every pass of this run", ["read-what-exists", "summarize"].every((id) => ran(dir)[id] === 1), ran(dir));
  expect("the citation check is settled by code, with no agent and no judge, because nothing the run wrote cites a record",
    !ran(dir)["summarize-check-citations"] && results.get("summarize-check-citations")?.engine?.by === "rule" && results.get("summarize-check-citations")?.status === "nothing-to-record", results.get("summarize-check-citations"));
  expect("the open run is closed once it is recorded, so the next run starts afresh", runSync(openRuns(dir, "workflows")).length === 0 && !existsSync(join(dir, ".naive", "durable-runs", "workflows-strategy_intake.json")));
  expect("a recorded run is no longer in flight: it is listed from its line, with its proof", runSync(inFlightChecks(dir)).length === 0, runSync(inFlightChecks(dir)));
  const byStep = new Map(run.check?.steps.map((s) => [s.step, s]) ?? []);
  expect("a person's step they wrote records for under its session is proven, and one they only answered is not",
    byStep.get(FIRST)?.verdict === "proven" && byStep.get(PERSON[1])?.verdict === "unproven" && run.check?.verdict === "unverified", { first: byStep.get(FIRST), second: byStep.get(PERSON[1]) });
  expect("the step to consider they judged not needed is considered, against its own when", byStep.get("ask-limits")?.verdict === "considered", byStep.get("ask-limits"));
  const ledger = runSync(skippedFor(dir, new Date().toISOString())).map((i) => i.id);
  expect("a person's step they did and proved leaves the skipped ledger; one they answered with nothing written stays on it, unproven",
    !ledger.includes(`strategy/intake#${FIRST}`) && ledger.includes(`strategy/intake#${PERSON[1]}`) && !ledger.includes("strategy/intake#ask-limits"), ledger);
  const closed = await runPromise(resumeWorkflow(dir, asked.run, { harness: cmd })).then(() => null, refusal);
  expect("a recorded run is not picked up again", /no open run/.test(closed ?? ""), closed);
  expect("one decision per person's step of that run, and no more", readdirSync(join(dir, "decisions")).filter((f) => f.startsWith("step-")).length === PERSON.length, readdirSync(join(dir, "decisions")));

  // ---- Across processes, on the memory engine: decided while the process was down.
  const restart = venture("r");
  const one = drive(restart, ["strategy/intake", "--wait"]);
  const waits = jsonOf<Waiting>(one.stdout);
  expect("naive workflow run --wait exits 4 and prints the step it waits on, recording no run",
    one.status === 4 && waits.step === FIRST && !existsSync(join(restart, ".naive", "workflow-runs.jsonl")), { status: one.status, out: one.stdout + one.stderr });
  // The person answers every step of this run while nothing is running: each question is filed by the runner's own
  // door, so the ids are the ones the run will look for when it is picked up again.
  const rflow = runSync(workflowsOf(restart)).find((f) => `${f.function}/${f.id}` === "strategy/intake") as DueWorkflow;
  for (const s of personSteps(rflow)) {
    const a = runSync(askPerson(restart, rflow, s, waits.run, "strategy-agent"));
    const r = approve(restart, a.decision, { by: "Ada", answer: a.options.includes("not-needed") ? "not-needed" : "done" });
    if (!r.ok) throw new Error(`${a.decision}: ${r.error}`);
  }
  const two = drive(restart, ["resume", waits.run]);
  const log = existsSync(join(restart, ".naive", "workflow-runs.jsonl")) ? readFileSync(join(restart, ".naive", "workflow-runs.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as WorkflowRun) : [];
  const after = new Map((log.at(-1)?.results ?? []).map((r) => [r.step, r]));
  expect("a run whose person answered while the process was down is picked up and finishes, recording one run with one result per step",
    two.status === 1 && log.length === 1 && log[0].run === waits.run && log[0].outcome === "done" && (log[0].results?.length ?? 0) === INTAKE.steps.length,
    { status: two.status, out: two.stdout.slice(-400) + two.stderr.slice(-400), log: log.length });
  expect("every person's step of the resumed run is settled by their answer, and none was waited on again",
    PERSON.every((id) => after.get(id)?.engine?.by === "person") && !/waiting on a person/.test(two.stdout), PERSON.map((id) => after.get(id)));
  expect("the steps the first process finished are not run again: one agent run per step over both processes",
    ran(restart)["read-what-exists"] === 1 && ran(restart)["summarize"] === 1 && !ran(restart)["summarize-check-citations"], ran(restart));

  // ---- On the sqlite engine, where the wait point itself outlives the process.
  const durable = venture("d", { durable: { engine: "sqlite" } });
  const d1 = drive(durable, ["strategy/intake", "--wait"]);
  const dwaits = jsonOf<Waiting>(d1.stdout);
  expect("a durable run waits the same way, and keeps its wait point in its own sqlite file",
    d1.status === 4 && dwaits.step === FIRST && existsSync(join(durable, ".naive", "durable-workflows.sqlite")), { status: d1.status, out: d1.stdout + d1.stderr });
  const dflow = runSync(workflowsOf(durable)).find((f) => `${f.function}/${f.id}` === "strategy/intake") as DueWorkflow;
  for (const s of personSteps(dflow)) {
    const a = runSync(askPerson(durable, dflow, s, dwaits.run, "strategy-agent"));
    approve(durable, a.decision, { by: "Ada", answer: a.options.includes("not-needed") ? "not-needed" : "done" });
  }
  const d2 = drive(durable, ["resume", dwaits.run]);
  const dlog = existsSync(join(durable, ".naive", "workflow-runs.jsonl")) ? readFileSync(join(durable, ".naive", "workflow-runs.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as WorkflowRun) : [];
  expect("the durable run carries on from the step it waited on and records one run, running no finished step again",
    d2.status === 1 && dlog.length === 1 && dlog[0].run === dwaits.run && (dlog[0].results?.length ?? 0) === INTAKE.steps.length && ran(durable)["read-what-exists"] === 1,
    { status: d2.status, out: d2.stdout.slice(-400) + d2.stderr.slice(-400), log: dlog.length, ran: ran(durable) });

  // ---- Two runs of one workflow and subject at once: a person's naive workflow run and a loop tick. The first
  // process is slow on its first step, so it holds the run's claim while the second starts. Before the claim both
  // opened run 1 and both recorded it (Concurrent.cfg: OneProcessPerRun breaks).
  const race = venture("c");
  const env = { ...process.env, NAIVE_AGENT_CMD: cmd, NAIVE_WAIT_COUNT: count(race), NAIVE_WAIT_WS: race };
  const slow = spawn(process.execPath, [RUNNER, race, "strategy/intake", "--json"], { env: { ...env, NAIVE_WAIT_SLOW: "3000" }, stdio: ["ignore", "pipe", "pipe"] });
  let slowOut = "";
  slow.stdout.on("data", (b: Buffer) => { slowOut += b.toString(); });
  slow.stderr.on("data", (b: Buffer) => { slowOut += b.toString(); });
  const slowDone = new Promise<number | null>((ok) => slow.on("close", ok));
  // The stand-in agent counts its run before it sleeps, so once it has counted the first process is inside a step.
  for (let i = 0; i < 400 && !ran(race)["read-what-exists"]; i++) await new Promise((ok) => setTimeout(ok, 25));
  const second = spawnSync(process.execPath, [RUNNER, race, "strategy/intake", "--json"], { encoding: "utf8", env });
  const firstCode = await slowDone;
  const raceLog = existsSync(join(race, ".naive", "workflow-runs.jsonl")) ? readFileSync(join(race, ".naive", "workflow-runs.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l) as WorkflowRun) : [];
  expect("a second run of one workflow and subject while the first is running is refused at once with exit 5, naming the run",
    second.status === 5 && /another process is running strategy\/intake/.test(second.stderr), { status: second.status, out: second.stdout.slice(-300) + second.stderr.slice(-300) });
  expect("the first run finishes alone: one run line, recorded by it, and every step the agent runs ran once",
    firstCode === 1 && raceLog.length === 1 && ran(race)["read-what-exists"] === 1 && ran(race)["summarize"] === 1, { firstCode, lines: raceLog.length, ran: ran(race), out: slowOut.slice(-400) });
  expect("the claim is let go when the run is done with, and the open run is closed",
    !existsSync(claimFile(race, "workflows", "strategy/intake")) && runSync(openRuns(race, "workflows")).length === 0);

  // The same refusal in process, with the claim held by a live process (this one), and the claim of a process that
  // died taken by the next run, as a dead holder's lock is stolen.
  const held = claimFile(race, "workflows", "strategy/intake");
  writeFileSync(held, String(process.pid));
  const refused = await runWorkflow(race, "strategy/intake", { harness: cmd, log: () => {} }).then(() => null, refusal);
  expect("a run whose claim a live process holds is refused before it opens a run, and opens none",
    /another process is running strategy\/intake/.test(refused ?? "") && runSync(openRuns(race, "workflows")).length === 0 && existsSync(held), refused);
  writeFileSync(held, String(spawnSync(process.execPath, ["-e", ""]).pid));
  const taken = await runWorkflow(race, "strategy/intake", { harness: cmd, log: () => {} });
  expect("a claim left by a process that died is taken, and the run goes ahead and lets it go",
    taken.run?.outcome === "done" && !existsSync(held), { outcome: taken.run?.outcome, held: existsSync(held) });
} finally {
  rmSync(ws, { recursive: true, force: true });
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("workflow-wait: all passed");
