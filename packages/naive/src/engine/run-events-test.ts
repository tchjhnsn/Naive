// Tests the run event stream (EE-227, build item 8 of the workflows-as-Effect design): the pure list of a run's
// events in timeline order, the cursor a watcher resumes with, and a real run of the strategy intake driven by a
// stand-in agent, followed as it goes.
//
//   node packages/naive/src/engine/run-events-test.ts

import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Stream } from "effect";
import { openRunEffect } from "../core/effect/durable.ts";
import { runPromise, runSync } from "../core/effect/run.ts";
import type { Entry } from "../core/provenance.ts";
import type { DueWorkflow, WorkflowRun } from "./due.ts";
import { pageOf, readRunEvents, runEventsOf, runEventStream, stepOfSession, type RunEvent } from "./run-events.ts";
import { verifyRun, type ProofFacts, type Step } from "./run-proof.ts";
import { finished, runWorkflow } from "./workflow-run.ts";

const repo = new URL("../../../../", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };
for (const k of ["MENTURA_ACTOR_ID", "MENTURA_ACTOR", "MENTURA_SESSION", "MENTURA_MODEL", "NAIVE_AGENT_CMD", "NAIVE_DURABLE_KILL"]) Reflect.deleteProperty(process.env, k);

// ---- The pure list, on a stand-in log.
expect("a session names its step only when it is this run's",
  stepOfSession("r1", "run:r1/write") === "write" && stepOfSession("r1", "run:other/write") === null
  && stepOfSession("r1", undefined) === null && stepOfSession("r1", "run:r1/") === null);

const line = (over: Partial<Entry>): Entry => ({ at: "2026-12-07T10:00:30.000Z", entity: "foundation/problem.json", route: "foundation/problem", activity: "write", agent: { kind: "agent", via: "cli", id: "strategy-agent", session: "run:r1/a" }, sha256: "aa", seq: 7, prev: "", hash: "h1", ...over } as Entry);
const facts = (lines: Entry[]): ProofFacts => ({ byHash: new Map(lines.map((l) => [l.hash as string, l])), blob: (s) => s === "aa", brokenAt: null });
const step = (over: Partial<Step> = {}): Step => ({ id: "a", do: "Write the problem.", writes: ["foundation/problem"], ...over } as Step);
const flow = { id: "w", function: "strategy", title: "W", trigger: { kind: "request" }, steps: [step(), step({ id: "b", writes: ["decisions/*"] })] } as DueWorkflow;
const runLine = {
  workflow: "strategy/w", at: "2026-12-07T10:05:00.000Z", outcome: "done", by: "strategy-agent", run: "r1", started: "2026-12-07T10:00:00.000Z", seq: 9, hash: "runhash",
  results: [
    { step: "a", status: "done", session: "run:r1/a", started: "2026-12-07T10:00:00.000Z", ended: "2026-12-07T10:05:00.000Z", evidence: ["h1"] },
    { step: "b", status: "nothing-to-record", why: "nothing was left to decide" },
  ],
} as WorkflowRun;

const wrote = [line({}), line({ hash: "h2", route: "foundation/icp/one", activity: "draft", agent: { kind: "agent", via: "cli", id: "strategy-agent", session: "run:r1/a" }, seq: 8 })];
const noise = [line({ hash: "hx", agent: { kind: "agent", via: "cli", id: "strategy-agent", session: "run:other/a" } })];
const open = runEventsOf("r1", [...wrote, ...noise], null);
expect("before the run is recorded a run's events are the lines its steps wrote, in journal order, and no other run's",
  open.length === 2 && open.map((e) => e.event).join() === "wrote,wrote" && open.map((e) => e.line).join() === "h1,h2" && open.every((e) => e.step === "a"), open);
expect("each write names the step, the route, the activity and its place on the timeline, and moves the run nowhere",
  open[1].route === "foundation/icp/one" && open[1].activity === "draft" && open[1].seq === 8 && open[0].state === null && open[0].by === "strategy-agent", open);
expect("cursors are 1-based and have no gaps", open.map((e) => e.cursor).join() === "1,2");

const check = verifyRun(runLine, flow, facts(wrote));
const all = runEventsOf("r1", [...wrote, ...noise], { line: runLine, check });
const kind = all.filter((e) => e.journal === "runs");
expect("the run line adds the kind's own events after the writes, in step order, each with the state it left",
  all.length === 8 && kind.map((e) => e.event).join() === "start,step-start,step-done,step-start,step-done,finish"
  && kind.map((e) => e.state).join() === "running,running,running,running,running,finished", kind);
expect("the writes keep the cursors they had, so a watcher that resumed misses nothing",
  all.slice(0, 2).every((e, i) => e.cursor === open[i].cursor && e.line === open[i].line), all.slice(0, 2));
expect("every event of the run line carries its time, its sequence number and the line it was read from",
  kind.every((e) => e.at === runLine.at && e.seq === 9 && e.line === "runhash"), kind[0]);
expect("the page says where the run stands, that it ended, and the last cursor",
  pageOf("r1", all, { line: runLine, check }).state === "finished" && pageOf("r1", all, { line: runLine, check }).done && pageOf("r1", all, { line: runLine, check }).cursor === 8);
expect("a page past a cursor holds only the events after it, and still says how many there are in all",
  pageOf("r1", all, { line: runLine, check }, 2).events.map((e) => e.cursor).join() === "3,4,5,6,7,8" && pageOf("r1", all, { line: runLine, check }, 2).cursor === 8);
expect("a run nothing has recorded is absent and not done", pageOf("r1", open, null).state === "absent" && !pageOf("r1", open, null).done);

const failedRun = { ...runLine, results: [{ step: "a", status: "skipped", why: "could not do it" }] } as WorkflowRun;
const failedCheck = verifyRun(failedRun, flow, facts(wrote));
const failedEvents = runEventsOf("r1", wrote, { line: failedRun, check: failedCheck }).filter((e) => e.journal === "runs");
expect("a step that did not settle fails the run at that step, and the events stop there",
  failedEvents.map((e) => e.event).join() === "start,step-start,step-fail" && failedEvents[2].state === "failed" && failedEvents[2].step === "a" && failedEvents[2].why === "skipped", failedEvents);
const givenUp = { ...runLine, outcome: "skipped" } as WorkflowRun;
const givenUpEvents = runEventsOf("r1", [], { line: givenUp, check: verifyRun(givenUp, flow, facts([])) }).filter((e) => e.journal === "runs");
expect("an occurrence a person skipped is abandoned, with the reason on the event",
  givenUpEvents.map((e) => e.event).join() === "start,abandon" && givenUpEvents[1].state === "abandoned" && /skipped this occurrence/.test(givenUpEvents[1].why ?? ""), givenUpEvents);

// ---- A venture, a stand-in harness, and the run followed as it goes.
const ws = mkdtempSync(join(tmpdir(), "run-events-"));
const dir = join(ws, "v");
const harness = join(ws, "harness.ts");
writeFileSync(harness, `
import { writeFileSync } from "node:fs";
import { call } from ${JSON.stringify(join(repo, "packages/naive/src/router/router.ts"))};
const step = process.env.NAIVE_STEP;
const say = (r) => writeFileSync(process.env.NAIVE_STEP_RESULT, JSON.stringify(r));
const write = (route, input) => call({ workspace: ${JSON.stringify(ws)}, venture: "v", route, action: "write", actor: "agent", actor_id: process.env.MENTURA_ACTOR_ID, input });
if (step === "read-what-exists") {
  for (const id of ["first", "second"]) {
    const r = await write("foundation/pre-registration/" + id, { id, status: "draft", thesis: { statement: "Solo founders pay for a weekly plan", falsified_if: "Fewer than two of ten pay" } });
    if (!r.ok) { console.error(r.error); process.exit(3); }
  }
  say({ status: "done" });
} else if (step === "summarize") say({ status: "nothing-to-record", why: "no decision was needed from this intake" });
else if (step === "summarize-check-citations") say({ status: "nothing-to-record", why: "every record the summary cites holds its sentence" });
else { console.error("the runner handed " + step + " to the agent"); process.exit(3); }
`);

try {
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "v", name: "V", type: "software-startup", parent: null, owner: "self", status: "active", layers: {}, phase: "discovery", departments: ["strategy"] }));
  // The run id is minted before the run, so the watcher knows which run to follow; the runner reads the same open run.
  const id = await runPromise(openRunEffect(dir, "workflows", "strategy/intake"));
  const watching: Promise<readonly RunEvent[]> = runPromise(Stream.runCollect(
    runEventStream(dir, id, { follow: true, every: 25, for: 120_000 }).pipe(Stream.takeUntil((e) => e.journal === "runs" && (e.event === "finish" || e.event === "step-fail" || e.event === "abandon"))),
  ));
  const r = finished(await runWorkflow(dir, "strategy/intake", { harness: `${process.execPath} ${harness}`, log: () => {} }));
  const seen = [...await watching];
  expect("the run the watcher followed is the run the runner recorded", r.run.run === id, { watched: id, recorded: r.run.run });
  const writes = seen.filter((e) => e.journal === "runs" ? false : true);
  expect("every record the first step wrote through the router arrives as a write of that step",
    writes.length === 2 && writes.every((e) => e.step === "read-what-exists" && e.by === "strategy-agent" && /^foundation\/pre-registration/.test(e.route ?? "")), writes);
  const events = seen.filter((e) => e.journal === "runs");
  expect("the kind's events follow, starting the run and settling the first step",
    events[0]?.event === "start" && events[0]?.state === "running" && events[1]?.event === "step-start" && events[1]?.step === "read-what-exists"
    && events.some((e) => e.event === "step-done" && e.step === "read-what-exists"), events.slice(0, 3));
  expect("each person's step the runner skipped for a person leaves the run waiting on it",
    events.filter((e) => e.event === "await-person").map((e) => e.step).join() === "pre-register-the-first-test,ask-telos,ask-problem-and-customer,ask-limits,ask-goals-and-kill-criteria",
    events.filter((e) => e.event === "await-person"));
  expect("the last event is the finish the machine refuses, so a run with a person's step unanswered is still waiting",
    events.at(-1)?.event === "finish" && events.at(-1)?.state === "waiting", events.at(-1));
  expect("the stream wrote nothing: the run log holds one line and no watcher wrote a record",
    runSync(readRunEvents(dir, id)).events.length === seen.length, { stream: seen.length });
  expect("cursors run 1 to n with no gaps and no repeats, so a watcher resumes with the last one it saw",
    seen.every((e, i) => e.cursor === i + 1), seen.map((e) => e.cursor));
  const page = runSync(readRunEvents(dir, id, 2));
  expect("reading past a cursor gives the rest and nothing before it",
    page.events[0].cursor === 3 && page.events.length === seen.length - 2 && page.cursor === seen.length && page.state === "waiting" && !page.done, { first: page.events[0], state: page.state });
  expect("the page names the workflow the run is of", page.workflow === "strategy/intake", page.workflow);
  const none = runSync(readRunEvents(dir, "no-such-run"));
  expect("a run the journals know nothing about has no events and is absent", none.events.length === 0 && none.state === "absent" && none.cursor === 0, none);
} finally {
  rmSync(ws, { recursive: true, force: true });
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("run-events: all passed");
