// Tests the loop's watch journal (EE-183, packages/naive/src/engine/loop-journal.ts): what it reads back, the
// position it keeps, and the recovery that settles a start a stopped tick left behind. The TLA+ model's NoneLost is
// the property the recovery tests stand on (docs/design/models/loop/Loop.tla; LoopNoJournal.cfg is the same model
// with no journal, and it violates NoneLost).
import { Duration } from "effect";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runSync } from "../core/effect/run.ts";
import { readRuns } from "./due.ts";
import { EMPTY, JOURNAL, RECOVERED_BY, beginStart, dueIn, endStart, journalOf, noteTick, readJournal, recoverStarts, writeJournal } from "./loop-journal.ts";
import type { StartedEntry, WatchJournal } from "./loop-journal.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = "") => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 700)}`}`); if (!ok) failed++; };

// ---- What it reads back ----

expect("a journal that is missing, empty or unreadable is an empty one", journalOf(null).started.length === 0 && journalOf("nonsense").every_ms === null && journalOf({}).last_tick === null && journalOf(EMPTY).next_tick === null);
const raw = { every_ms: 900000, last_tick: "2026-06-15T00:00:00.000Z", next_tick: "2026-06-15T00:15:00.000Z", started: [{ workflow: "f/w", occurrence: "run-f-w-first", at: "2026-06-15T00:00:00.000Z", role: "f-agent" }, { workflow: "f/x" }] };
const read = journalOf(raw);
expect("a journal keeps its position and every start it can read, and drops a half-written one", read.every_ms === 900000 && read.last_tick === raw.last_tick && read.started.length === 1 && read.started[0].occurrence === "run-f-w-first", read);

// ---- The position ----

const every = Duration.minutes(15);
const at = (iso: string): WatchJournal => ({ ...EMPTY, next_tick: iso });
expect("a watch with no journal ticks at once", Duration.toMillis(dueIn(EMPTY, every, "2026-06-15T00:00:00.000Z")) === 0);
expect("a watch whose next tick has passed ticks at once", Duration.toMillis(dueIn(at("2026-06-15T00:00:00.000Z"), every, "2026-06-15T00:10:00.000Z")) === 0);
expect("a watch that starts again inside the interval waits out what is left of it", Duration.toMillis(dueIn(at("2026-06-15T00:15:00.000Z"), every, "2026-06-15T00:10:00.000Z")) === 5 * 60 * 1000);
expect("and never waits longer than the interval itself", Duration.toMillis(dueIn(at("2026-06-15T09:00:00.000Z"), every, "2026-06-15T00:00:00.000Z")) === 15 * 60 * 1000);
expect("a next tick that is not a time is no position", Duration.toMillis(dueIn(at("whenever"), every, "2026-06-15T00:00:00.000Z")) === 0);

// ---- One venture folder: the file, and the recovery ----

const dir = mkdtempSync(join(tmpdir(), "naive-loop-journal-"));
try {
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "v", name: "V", phase: "discovery", departments: ["strategy"] }));
  const t1 = "2026-06-15T00:00:00.000Z", t2 = "2026-06-15T00:05:00.000Z", t3 = "2026-06-15T00:10:00.000Z";
  const entry: StartedEntry = { workflow: "strategy/intake", occurrence: "run-strategy-intake-first", at: t1, role: "strategy-agent" };

  expect("a venture with no journal file reads as an empty journal", runSync(readJournal(dir)).started.length === 0);
  runSync(beginStart(dir, entry));
  runSync(beginStart(dir, entry));
  const begun = runSync(readJournal(dir));
  expect("a start is written down once, however often the tick writes it", begun.started.length === 1 && begun.started[0].workflow === "strategy/intake" && JSON.parse(readFileSync(join(dir, JOURNAL), "utf8")).started.length === 1, begun);
  runSync(endStart(dir, entry.occurrence));
  expect("and is dropped once its outcome is known", runSync(readJournal(dir)).started.length === 0);
  const noted = runSync(noteTick(dir, t1, every));
  expect("a tick writes its position: when it ran, how often, and when the next one is due", noted.last_tick === t1 && noted.every_ms === 900000 && noted.next_tick === "2026-06-15T00:15:00.000Z", noted);

  expect("recovery over an empty journal records nothing", runSync(recoverStarts(dir, t2)).length === 0 && runSync(readRuns(dir)).length === 0);

  // The bug path TLC finds with no journal (LoopNoJournal.cfg): the loop starts a workflow, stops before the run is
  // recorded, and the occurrence is lost. With the journal the restart records it failed, so a person is asked.
  runSync(beginStart(dir, entry));
  const lost = runSync(recoverStarts(dir, t2));
  const runs = runSync(readRuns(dir));
  expect("a start the loop began and could not settle is recorded as a failed run, and the journal is emptied", lost.length === 1 && lost[0].recorded && runs.length === 1 && runs[0].workflow === "strategy/intake" && runs[0].outcome === "failed" && runs[0].at === t2 && runs[0].by === RECOVERED_BY && runSync(readJournal(dir)).started.length === 0, { lost, runs });
  expect("and the recovery says what it did in a sentence", /stopped before its run was recorded/.test(lost[0].why), lost[0].why);

  // A run that recorded itself before the process stopped needs nothing: the entry is dropped and nothing is written.
  runSync(beginStart(dir, { ...entry, at: t2, occurrence: "run-strategy-intake-20260615t000500000" }));
  const settled = runSync(recoverStarts(dir, t3));
  expect("a start whose run was recorded settles itself: the entry is dropped and no second line is written", settled.length === 1 && !settled[0].recorded && runSync(readRuns(dir)).length === 1 && runSync(readJournal(dir)).started.length === 0, settled);

  runSync(writeJournal(dir, { ...EMPTY, started: [{ workflow: "finance/intake", occurrence: "run-finance-intake-first", at: t1, role: "finance-agent" }] }));
  const unknown = runSync(recoverStarts(dir, t3));
  expect("a start naming a workflow the venture no longer lists is dropped with nothing recorded", unknown.length === 1 && !unknown[0].recorded && /not a workflow this venture lists/.test(unknown[0].why) && runSync(readRuns(dir)).length === 1, unknown);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

if (failed) { console.error(`${failed} failed`); process.exit(1); }
console.log("loop journal tests passed");
