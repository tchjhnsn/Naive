#!/usr/bin/env node
// Checks each business's fiscal calendar (EE-292, finance/fiscal-calendar.json): that it passes its schema, that a
// fixed date is one its month has, that only a 52-53-week year carries a quarter pattern, and that the years around
// the current one and their periods tile the calendar with no gap and no overlap, every 52-53-week year 52 or 53 weeks
// long. A business that keeps no fiscal calendar passes: the record is suggested from Beachhead (need-now), not required.
//
//   node packages/naive/src/checks/check-fiscal-calendar.ts <workspace or venture dir> [--json]
//
// Exit 1 on any problem, 2 when it cannot run. It reads through VentureFs (EE-125), writes nothing and calls no model.
// The rules are pure, in packages/naive/src/engine/fiscal-calendar.ts (calendarProblems).

import { Effect } from "effect";
import { CannotRun, type NaiveError } from "../core/effect/errors.ts";
import { runMain } from "../core/effect/run.ts";
import { localDate, now } from "../platform/clock.ts";
import { fiscalCalendarOf } from "../engine/fiscal.ts";
import { venturesIn } from "./check-goals.ts";

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const [dir] = args.filter((a) => !a.startsWith("--"));
  const json = args.includes("--json");
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    if (!dir) return yield* new CannotRun({ message: "usage: node packages/naive/src/checks/check-fiscal-calendar.ts <workspace or venture dir> [--json]" });
    const roots = yield* venturesIn(dir);
    if (!roots.length) return yield* new CannotRun({ message: `no venture.json in ${dir} or below it` });
    const around = Number(localDate(now(), "UTC").slice(0, 4));
    const errors: string[] = [];
    let kept = 0;
    for (const vdir of roots) {
      const name = vdir.slice(dir.length).replace(/^\/+/, "") || ".";
      const read = yield* fiscalCalendarOf(vdir, around);
      if (read.calendar || read.problems.length) kept++;
      errors.push(...read.problems.map((p) => `${name}: finance/fiscal-calendar.json: ${p}`));
    }
    if (json) { console.log(JSON.stringify({ ok: errors.length === 0, errors, calendars: kept, ventures: roots.length }, null, 2)); if (errors.length) process.exitCode = 1; return; }
    if (errors.length) { console.error(errors.join("\n")); process.exitCode = 1; return; }
    console.log(`ok  ${kept} fiscal ${kept === 1 ? "calendar" : "calendars"} in ${roots.length} ${roots.length === 1 ? "venture" : "ventures"}: each passes its schema and its years and periods tile the calendar.`);
  });
  await runMain(program);
}
