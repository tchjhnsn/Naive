// Tests the loop occurrence kind (EE-183, EE-300, loop-occurrence.ts) over every state, event and payload the loop
// can hand it, then the bug path the TLA+ model found (docs/design/models/loop/Loop.cfg): an occurrence the loop
// already acted on is never started again on the same answer.
//
//   node packages/naive/src/engine/kinds/loop-occurrence-test.ts

import { kindProblems } from "../../platform/graph/machine.ts";
import { EVENTS, MODES, REGISTERED, STATES, loopOccurrence, nextEvent, occurrenceState, transition } from "./loop-occurrence.ts";
import type { OccurrencePayload } from "./loop-occurrence.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };

const payloads: OccurrencePayload[] = MODES.flatMap((mode) => [false, true].flatMap((failedRun) => [null, "start", "skip", "later"].map((answer) => ({ mode, failed: failedRun, answer, at: "2026-06-15T02:00:00.000Z", lastRun: null }))));
const all = STATES.flatMap((s) => EVENTS.flatMap((e) => payloads.flatMap((p) => (["loop", "evidence"] as const).map((by) => ({ s, e, p, by, r: transition(s, e, p, by) })))));

expect("the table breaks no rule every kind is held to", kindProblems(new Map(REGISTERED.map((k) => [k.id, k]))).length === 0, kindProblems(new Map(REGISTERED.map((k) => [k.id, k]))));
expect("the machine is total: every state, event, payload and actor gives a state", all.every((x) => (STATES as readonly string[]).includes(x.r.to)));
expect("failed and skipped are absorbing", loopOccurrence.states.failed.absorbing === true && loopOccurrence.states.skipped.absorbing === true && all.filter((x) => x.s === "failed" || x.s === "skipped").every((x) => !x.r.moved && x.r.to === x.s));

// Each answer acts once (EachAnswerActsOnce): no event starts or skips an occurrence the loop already acted on.
expect("an occurrence the loop started is never started or skipped again, whatever the answer says", all.filter((x) => x.s === "started" && (x.e === "start" || x.e === "skip")).every((x) => !x.r.moved && x.r.refused?.rule === "no-row"));
expect("only started has a failed run, and only the evidence reader records one", all.filter((x) => x.e === "run-failed" && x.r.moved).every((x) => x.s === "started" && x.by === "evidence" && x.r.to === "failed") && transition("started", "run-failed", payloads[0]!, "loop").refused?.rule === "authority");

// Manual: the loop moves nothing.
expect("in manual mode the loop asks nothing, starts nothing and skips nothing, even on an answer", all.filter((x) => x.p.mode === "manual" && x.by === "loop" && x.e !== "run-failed").every((x) => !x.r.moved));
// Ask and auto.
const ask = (o: Partial<OccurrencePayload> = {}): OccurrencePayload => ({ mode: "ask", failed: false, answer: null, at: "2026-06-15T02:00:00.000Z", lastRun: null, ...o });
expect("ask mode asks about a due occurrence", transition("due", "ask", ask()).to === "asked" && transition("due", "start", ask()).refused?.rule === "guard");
expect("auto starts a due occurrence whose last run did not fail", transition("due", "start", ask({ mode: "auto" })).to === "started");
expect("auto asks first when the last run failed, and does not start", transition("due", "ask", ask({ mode: "auto", failed: true })).to === "asked" && transition("due", "start", ask({ mode: "auto", failed: true })).refused?.rule === "guard");
expect("an asked occurrence waits until a person answers", nextEvent("asked", ask()) === null && nextEvent("asked", ask({ answer: "later" })) === null && transition("asked", "ask", ask()).refused?.rule === "no-row");
expect("a person's start starts it and a person's skip skips it", transition("asked", "start", ask({ answer: "start" })).to === "started" && transition("asked", "skip", ask({ answer: "skip" })).to === "skipped" && transition("asked", "skip", ask({ answer: "start" })).refused?.rule === "guard");
expect("a skip comes only after a question", transition("due", "skip", ask({ answer: "skip" })).refused?.rule === "no-row");
expect("the first move the table allows is the loop's next action", nextEvent("due", ask())?.event === "ask" && nextEvent("due", ask({ mode: "auto" }))?.event === "start" && nextEvent("asked", ask({ answer: "start" }))?.event === "start" && nextEvent("asked", ask({ answer: "skip" }))?.event === "skip" && nextEvent("due", ask({ mode: "manual" })) === null);
expect("an occurrence with no question is due, and one with a question is asked", occurrenceState(undefined) === "due" && occurrenceState({ status: "open", answer: null }) === "asked" && occurrenceState({ status: "withdrawn", answer: null }) === "asked");
expect("its run log lines settle it across ticks: the latest is skipped, failed, or a finished run that leaves it started", occurrenceState({ status: "decided", answer: "skip" }, [{ outcome: "skipped", at: "2026-06-15T03:00:00.000Z" }]) === "skipped" && occurrenceState({ status: "decided", answer: "start" }, [{ outcome: "done", at: "2026-06-15T03:00:00.000Z" }]) === "started" && occurrenceState(undefined, [{ outcome: "done", at: "2026-06-15T03:00:00.000Z" }, { outcome: "failed", at: "2026-06-15T04:00:00.000Z" }]) === "failed");
// A decided answer wins over the mode: auto does not start an occurrence a person answered skip on.
expect("a decided skip wins over auto: the loop skips and does not start", transition("asked", "start", ask({ mode: "auto", answer: "skip" })).refused?.rule === "guard" && nextEvent("asked", ask({ mode: "auto", answer: "skip" }))?.event === "skip" && transition("due", "start", ask({ mode: "auto", answer: "skip" })).refused?.rule === "guard" && transition("asked", "start", ask({ mode: "auto", answer: "start" })).to === "started");
// The model's TheLoopSkips: a skip lands only after the last run.
const last = "2026-06-15T02:00:00.000Z";
expect("a skip at or before the last run is refused, and one after it lands", transition("asked", "skip", ask({ answer: "skip", lastRun: last, at: last })).refused?.rule === "guard" && transition("asked", "skip", ask({ answer: "skip", lastRun: last, at: "2026-06-15T01:00:00.000Z" })).refused?.rule === "guard" && transition("asked", "skip", ask({ answer: "skip", lastRun: last, at: "2026-06-15T03:00:00.000Z" })).to === "skipped" && nextEvent("asked", ask({ answer: "skip", lastRun: last, at: last })) === null);

// The model's bug path, as the kind now meets it. A run fails, a person answers start on the question about it,
// the restart fails again; if the second failure fell under the same occurrence, the loop would start it again on
// the old answer. The kind holds that occurrence at failed, where start has no row.
let s = occurrenceState({ status: "decided", answer: "start" });
const first = transition(s, "start", ask({ mode: "auto", failed: true, answer: "start" }));
s = first.to;
const fails = transition(s, "run-failed", ask(), "evidence");
s = fails.to;
const again = transition(s, "start", ask({ mode: "auto", failed: true, answer: "start" }));
expect("the model's bug path is refused: a failed occurrence is not started again on the answer that started it", first.to === "started" && fails.to === "failed" && !again.moved && again.refused?.rule === "no-row", { first, fails, again });

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("loop occurrence kind tests passed");
