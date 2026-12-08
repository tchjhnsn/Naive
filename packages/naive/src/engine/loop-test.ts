// Tests the loop (EE-183): the mode for a workflow, the plan for each mode, and ticks over one venture folder made
// here, with a stand-in starter in place of an agent harness.
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { runSync } from "../core/effect/run.ts";
import { approve, decisionFile } from "./decisions.ts";
import { dueFor, readRuns } from "./due.ts";
import type { DueEntry } from "./due.ts";
import { askId, loopProblems, modeFor, plan, planFor, setMode, startAgent, tick } from "./loop.ts";
import type { Asked, LoopConfig, LoopStep } from "./loop.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = "") => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 700)}`}`); if (!ok) failed++; };
for (const k of ["NAIVE_AGENT_CMD", "MENTURA_ACTOR", "MENTURA_ACTOR_ID", "MENTURA_MODEL"]) Reflect.deleteProperty(process.env, k);

const cfg: LoopConfig = { mode: "ask", functions: { f: "auto" }, workflows: { "f/slow": "manual" } };
expect("the workflow's mode wins, then the function's, then the venture's, then manual", modeFor(cfg, "f/slow").mode === "manual" && modeFor(cfg, "f/slow").from === "workflow" && modeFor(cfg, "f/fast").mode === "auto" && modeFor(cfg, "f/fast").from === "function" && modeFor(cfg, "g/any").mode === "ask" && modeFor(cfg, "g/any").from === "venture" && modeFor(undefined, "g/any").mode === "manual" && modeFor(undefined, "g/any").from === "default");

const entry = (id: string, over: Partial<DueEntry> = {}): DueEntry => ({ workflow: `f/${id}`, function: "f", title: id, role: "f-agent", trigger: { kind: "schedule", cadence: "weekly" }, status: "due", why: "It runs weekly and has never run.", last_done: null, last_failed: null, next_due: null, in_phase: true, time_box: null, missing: [], ...over });
expect("the question about an occurrence is named by the workflow and its last run", askId(entry("w")) === "run-f-w-first" && askId(entry("w", { last_done: "2026-06-08T09:30:00.000Z" })) === "run-f-w-20260608t093000000" && askId(entry("w", { last_done: "2026-06-08T09:30:00.000Z", last_failed: "2026-06-14T10:00:00.000Z" })) === "run-f-w-20260614t100000000");

const none = new Map<string, Asked>();
const one = (e: DueEntry, c: LoopConfig | undefined, asked = none, canStart = true): LoopStep => plan([e], c, asked, canStart)[0];
expect("a workflow that is not due is not in the plan", plan([entry("w", { status: "not-due" }), entry("r", { status: "on-request" })], { mode: "auto" }, none, true).length === 0);
expect("with no mode set the loop leaves a due workflow to a person", one(entry("w"), undefined).action === "leave" && one(entry("w"), { mode: "manual" }).action === "leave");
expect("auto starts it", one(entry("w"), { mode: "auto" }).action === "start" && one(entry("w"), { mode: "auto" }).decision === null);
expect("ask files a question first", one(entry("w"), { mode: "ask" }).action === "ask" && one(entry("w"), { mode: "ask" }).decision === "run-f-w-first");
expect("a decided skip wins over auto: switching to auto after a skip answer does not start it", one(entry("w"), { mode: "auto" }, new Map([["run-f-w-first", { status: "decided", answer: "skip" }]])).action === "skip");
const later = (o: string) => [{ workflow: "f/w", outcome: o as "done" | "failed" | "skipped", at: "2026-06-15T05:00:00.000Z", by: "f-agent" }];
expect("an occurrence the run log says the loop already started, failed or skipped is left, so its answer does not act again", (["done", "failed", "skipped"] as const).every((o) => plan([entry("w")], { mode: "ask" }, new Map([["run-f-w-first", { status: "decided", answer: "start" }]]), true, later(o), "2026-06-15T01:00:00.000Z")[0].action === "leave"));
expect("and waits while the question is open", one(entry("w"), { mode: "ask" }, new Map([["run-f-w-first", { status: "open", answer: null }]])).action === "wait");
expect("a person's start starts it and a person's skip skips it", one(entry("w"), { mode: "ask" }, new Map([["run-f-w-first", { status: "decided", answer: "start" }]])).action === "start" && one(entry("w"), { mode: "ask" }, new Map([["run-f-w-first", { status: "decided", answer: "skip" }]])).action === "skip");
expect("any other answer waits", one(entry("w"), { mode: "ask" }, new Map([["run-f-w-first", { status: "decided", answer: "later" }]])).action === "wait");
expect("a workflow the phase does not list is left alone, unless a mode names that workflow", one(entry("w", { in_phase: false }), { mode: "auto", functions: { f: "auto" } }).action === "leave" && one(entry("w", { in_phase: false }), { workflows: { "f/w": "auto" } }).action === "start");
const broke = entry("w", { last_done: "2026-06-01T00:00:00.000Z", last_failed: "2026-06-14T00:00:00.000Z" });
expect("auto asks before it starts a workflow whose last run failed", one(broke, { mode: "auto" }).action === "ask" && /failed/.test(one(broke, { mode: "auto" }).why) && one(broke, { mode: "manual" }).action === "leave");
expect("with no agent harness a start is blocked and says why", one(entry("w"), { mode: "auto" }, none, false).action === "blocked" && /NAIVE_AGENT_CMD/.test(one(entry("w"), { mode: "auto" }, none, false).why));
// The bug path the TLA+ model found (docs/design/models/loop/Loop.cfg): a run fails, a person answers start on the
// question about it, and the restarted run fails again within the same minute. The question about the new failure
// must be a new one, or the loop starts it again on the person's old answer.
const firstFail = entry("w", { last_failed: "2026-06-14T10:00:05.000Z" }), againFail = entry("w", { last_failed: "2026-06-14T10:00:40.000Z" });
expect("a run that fails again within the minute is a new occurrence, so the loop asks again instead of starting on the old answer", askId(firstFail) !== askId(againFail) && one(againFail, { mode: "auto" }, new Map([[askId(firstFail), { status: "decided", answer: "start" }]])).action === "ask", [askId(firstFail), askId(againFail)]);

// Time boxes (EE-186): an open campaign or sprint's mode applies to the workflows it covers.
const sprint = { id: "s1", kind: "sprint" as const, loop_mode: "auto" as const, set_by: "Founder" };
expect("an open time box's mode wins over the function's and the venture's, and a workflow's mode wins over it", modeFor({ mode: "manual", functions: { f: "ask" } }, "f/w", sprint).mode === "auto" && modeFor({ mode: "manual", functions: { f: "ask" } }, "f/w", sprint).from === "time-box" && modeFor({ workflows: { "f/w": "manual" } }, "f/w", sprint).mode === "manual");
expect("a time box's mode with no person who set it does not count", modeFor({ mode: "ask" }, "f/w", { ...sprint, set_by: null }).from === "venture" && modeFor(undefined, "f/w", { ...sprint, loop_mode: null }).from === "default");
const inSprint = one(entry("w", { in_phase: false, time_box: sprint }), { mode: "manual" });
expect("inside a sprint set to auto the loop starts a covered workflow, even one the phase does not list, and says whose mode it is", inSprint.action === "start" && inSprint.from === "time-box" && /set by Founder for the sprint s1/.test(inSprint.why), inSprint);
expect("a sprint still asks before it restarts a failed workflow", one({ ...broke, time_box: sprint }, undefined).action === "ask");

expect("a config check finds a mode outside the three, an unknown function or workflow, and a mode past manual with no person", loopProblems({ mode: "bypass" as "auto" }, [], []).length === 1 && loopProblems({ functions: { g: "manual" } }, ["f"], []).length === 1 && loopProblems({ workflows: { "f/x": "manual" } }, ["f"], ["f/w"]).length === 1 && loopProblems({ mode: "auto" }, [], []).length === 1 && loopProblems({ mode: "auto", set_by: { person: "Ada", at: "2026-06-01" } }, [], []).length === 0 && loopProblems({ mode: "manual" }, [], []).length === 0);

// One venture folder: two functions in Discovery, read from the shipped function modules. Its pre-registration (EE-220), strategy foundation and
// its founding strategy meeting are there, so no workflow is blocked on its prerequisites (EE-217) and the modes alone
// decide what starts; packages/naive/src/engine/prerequisites-test.ts tests the lock itself.
const dir = mkdtempSync(join(tmpdir(), "naive-loop-"));
try {
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "v", name: "V", phase: "discovery", departments: ["strategy", "customer-service"] }));
  const put = (rel: string, body: unknown) => { mkdirSync(join(dir, rel.split("/").slice(0, -1).join("/")), { recursive: true }); writeFileSync(join(dir, rel), JSON.stringify(body, null, 2) + "\n"); };
  put("foundation/pre-registration/first-test.json", { id: "first-test", status: "draft", thesis: { statement: "Founders run what the loop starts." } });
  put("foundation/problem.json", { venture: "v", problem: "Nothing says what is blocked." });
  put("foundation/icp/primary.json", { venture: "v", id: "primary", name: "Solo founder" });
  put("foundation/goals/telos.json", { venture: "v", id: "telos", goal: "Know what is blocked." });
  put("operations/meetings/founding-strategy.json", { venture: "v", id: "founding-strategy", title: "Founding strategy", goal: "Settle what V is for.",
    outcome_expected: ["a problem record"], workflow: "strategy/intake", called_by: "Ada", attendees: [{ id: "Ada", kind: "person" }], status: "closed",
    opened_at: "2026-06-01T09:00:00Z", closed_at: "2026-06-01T10:00:00Z", agenda: [{ id: "telos", title: "What is V for?", status: "done" }],
    outcome: { reached: "yes", summary: "Settled and drafted." } });
  const t1 = "2026-06-15T00:00:00.000Z", t2 = "2026-06-15T01:00:00.000Z", t3 = "2026-06-15T02:00:00.000Z", t4 = "2026-06-15T03:00:00.000Z";
  const started: string[] = [];
  const ok = (_d: string, s: LoopStep) => { started.push(s.workflow); return 0; };
  const by = (list: readonly { workflow: string }[]) => Object.fromEntries(list.map((e) => [e.workflow, e])) as Record<string, LoopStep & { did?: string }>;
  const wasDue = runSync(dueFor(dir, t1)).filter((e) => e.status === "due").length;

  const quiet = runSync(tick(dir, t1, { start: ok }));
  expect("with no mode set a tick starts nothing, asks nothing and records nothing", quiet.length === wasDue && quiet.every((s) => s.action === "leave" && s.did === "nothing") && started.length === 0 && runSync(readRuns(dir)).length === 0 && !existsSync(join(dir, "decisions")), quiet);
  expect("and it leaves no lock behind", !existsSync(join(dir, ".naive/loop.lock")));

  const refuse = (f: () => unknown): string => { try { f(); return ""; } catch (e) { return (e as Error).message; } };
  expect("setting a mode needs a person's name", /person sets/.test(refuse(() => runSync(setMode(dir, "ask", {})))));
  process.env.MENTURA_ACTOR = "agent";
  expect("an acting agent may not set a mode", /is acting/.test(refuse(() => runSync(setMode(dir, "auto", { by: "Ada" })))) && !existsSync(join(dir, "naive.config.json")));
  Reflect.deleteProperty(process.env, "MENTURA_ACTOR");
  expect("a mode outside the three, a function and a workflow the venture lacks are refused", /one of manual/.test(refuse(() => runSync(setMode(dir, "bypass", { by: "Ada" })))) && /finance is not a function/.test(refuse(() => runSync(setMode(dir, "ask", { by: "Ada", function: "finance" })))) && /strategy\/nope is not a workflow/.test(refuse(() => runSync(setMode(dir, "ask", { by: "Ada", workflow: "strategy/nope" })))));
  const set = runSync(setMode(dir, "ask", { by: "Ada", function: "strategy", at: t1 }));
  const written = JSON.parse(readFileSync(join(dir, "naive.config.json"), "utf8")) as { loops: LoopConfig };
  expect("a person's mode is written to naive.config.json with who set it, and logged", set.functions?.strategy === "ask" && written.loops.functions?.strategy === "ask" && written.loops.set_by?.person === "Ada" && /loop mode ask for strategy/.test(readFileSync(join(dir, "provenance.jsonl"), "utf8")), written);

  const asked = by(runSync(tick(dir, t1, { start: ok })));
  const q = "run-strategy-intake-first";
  const file = decisionFile(dir, q);
  const dec = file ? JSON.parse(readFileSync(join(dir, file), "utf8")) as { status: string; options: string[]; question: string } : null;
  expect("ask mode files one open decision per due occurrence, with start and skip as options", asked["strategy/intake"].did === "asked" && dec?.status === "open" && dec.options.join() === "start,skip" && /strategy\/intake/.test(dec.question) && started.length === 0, { asked: asked["strategy/intake"], dec });
  expect("the other function keeps its own mode", asked["customer-service/weekly-contact-review"].action === "leave");
  const again = by(runSync(tick(dir, t1, { start: ok })));
  expect("a second tick waits on the open decision and files nothing new", again["strategy/intake"].action === "wait" && again["strategy/intake"].did === "nothing" && started.length === 0);

  const yes = approve(dir, q, { by: "Ada", answer: "start" });
  const ran = by(runSync(tick(dir, t2, { start: ok, clock: () => t2 })));
  const runs = runSync(readRuns(dir));
  expect("after a person answers start, the next tick starts it as its function agent and records the run", yes.ok && ran["strategy/intake"].did === "started-done" && started.join() === "strategy/intake" && runs.some((r) => r.workflow === "strategy/intake" && r.outcome === "done" && r.by === "strategy-agent" && r.at === t2), { yes, ran: ran["strategy/intake"], runs });
  expect("and it is no longer due", !runSync(planFor(dir, t3, true)).some((s) => s.workflow === "strategy/intake"));

  // Auto for one workflow by name, which Discovery does not list as active. Its first run fails.
  runSync(setMode(dir, "auto", { by: "Ada", workflow: "customer-service/intake", at: t2 }));
  const fail = by(runSync(tick(dir, t2, { start: () => 1, clock: () => t2 })));
  expect("auto starts a workflow named by its own mode, and a start that fails is recorded as failed", fail["customer-service/intake"].action === "start" && fail["customer-service/intake"].did === "started-failed" && runSync(readRuns(dir)).some((r) => r.workflow === "customer-service/intake" && r.outcome === "failed"));
  const retry = by(runSync(tick(dir, t3, { start: ok, clock: () => t3 })));
  const rq = retry["customer-service/intake"].decision ?? "";
  expect("the next tick does not start it again: it asks", retry["customer-service/intake"].did === "asked" && rq === "run-customer-service-intake-20260615t010000000" && !started.includes("customer-service/intake"), retry["customer-service/intake"]);
  const no = approve(dir, rq, { by: "Ada", answer: "skip" });
  const skips = () => runSync(readRuns(dir)).filter((r) => r.workflow === "customer-service/intake" && r.outcome === "skipped").length;
  // The model's TheLoopSkips: a tick at or before the last run (t2, its failure) records no skip, however often it runs.
  const early = by(runSync(tick(dir, t2, { start: ok, clock: () => t2 })));
  runSync(tick(dir, t2, { start: ok, clock: () => t2 }));
  expect("a person's skip is not recorded by a tick at or before the last run, however many times it ticks", no.ok && early["customer-service/intake"].did === "nothing" && skips() === 0, early["customer-service/intake"]);
  const skipped = by(runSync(tick(dir, t4, { start: ok, clock: () => t4 })));
  runSync(tick(dir, t4, { start: ok, clock: () => t4 }));
  expect("after the last run a skip lands once: a second tick at the same time records no second skipped line", skips() === 1);
  expect("a person's skip is recorded as skipped and settles the occurrence", no.ok && skipped["customer-service/intake"].did === "skipped" && runSync(readRuns(dir)).some((r) => r.workflow === "customer-service/intake" && r.outcome === "skipped" && r.by === `decision ${rq}`) && !runSync(planFor(dir, "2026-06-15T04:00:00.000Z", true)).some((s) => s.workflow === "customer-service/intake"), { no, s: skipped["customer-service/intake"] });

  // Auto for the whole venture and for two workflows by name: each due one starts, at most max in one tick.
  runSync(setMode(dir, "auto", { by: "Ada", at: t4 }));
  runSync(setMode(dir, "auto", { by: "Ada", function: "strategy", at: t4 }));
  for (const w of ["strategy/competitor-review", "customer-service/weekly-contact-review"]) runSync(setMode(dir, "auto", { by: "Ada", workflow: w, at: t4 }));
  const want = runSync(planFor(dir, t4, true)).filter((s) => s.action === "start").length;
  const before = started.length;
  const capped = runSync(tick(dir, t4, { start: ok, max: 1, clock: () => t4 }));
  expect("a tick starts at most max workflows and leaves the rest for the next", want > 1 && started.length === before + 1 && capped.filter((s) => s.did === "started-done").length === 1 && capped.filter((s) => s.action === "start" && s.did === "nothing").length === want - 1, { want, capped: capped.map((s) => [s.workflow, s.action, s.did]) });
  const blocked = runSync(tick(dir, t4, {}));
  expect("with no NAIVE_AGENT_CMD a tick starts nothing and says so", blocked.some((s) => s.action === "blocked") && blocked.every((s) => s.did === "nothing") && started.length === before + 1);
  // The observed runner records its own run (EE-256): the loop records only a start that did not run.
  const runsBefore = runSync(readRuns(dir)).length;
  const own = runSync(tick(dir, t4, { start: Object.assign((_d: string, s: LoopStep) => { started.push(s.workflow); return 1; }, { records: true }), max: 1, clock: () => t4 }));
  expect("a starter that records its own run is not recorded again by the loop, and the default starter is one", startAgent.records === true && own.filter((s) => s.did === "started-failed").length === 1 && runSync(readRuns(dir)).length === runsBefore, own.map((s) => [s.workflow, s.did]));
  runSync(tick(dir, t4, { start: Object.assign(() => 3, { records: true }), max: 1, clock: () => t4 }));
  expect("a start that did not run (exit 3) is recorded by the loop as failed", runSync(readRuns(dir)).length === runsBefore + 1 && runSync(readRuns(dir)).at(-1)?.outcome === "failed");

  const cli = (...a: string[]) => spawnSync(process.execPath, ["packages/naive/src/engine/loop.ts", dir, ...a], { encoding: "utf8", env: { ...process.env } });
  const planned = cli("plan", "--at", t4, "--json");
  expect("the command prints the plan as JSON and writes nothing", planned.status === 0 && (JSON.parse(planned.stdout) as { steps: LoopStep[] }).steps.some((s) => s.action === "blocked"), planned.stderr);
  const modes = cli("mode");
  expect("mode with no argument lists each workflow's mode and where it comes from", modes.status === 0 && /auto\s+customer-service\/intake\s+set for the workflow/.test(modes.stdout) && /auto\s+strategy\/intake\s+set for the function/.test(modes.stdout), modes.stdout + modes.stderr);
  const bad = cli("mode", "auto");
  expect("mode without --by is refused", bad.status === 1 && /person sets/.test(bad.stderr), bad.stderr);
  const check = () => spawnSync(process.execPath, ["packages/naive/src/checks/check-config.ts", dir, "--json"], { encoding: "utf8" });
  const fine = check();
  expect("the config check accepts the loop modes a person set", fine.status === 0, fine.stdout + fine.stderr);
  const c = JSON.parse(readFileSync(join(dir, "naive.config.json"), "utf8")) as { loops: LoopConfig };
  writeFileSync(join(dir, "naive.config.json"), JSON.stringify({ ...c, loops: { ...c.loops, functions: { finance: "auto" } } }));
  const wrong = check();
  expect("and refuses a function the venture does not list", wrong.status === 1 && /finance, which is not a function/.test(wrong.stdout + wrong.stderr), wrong.stdout + wrong.stderr);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("loop tests passed");
