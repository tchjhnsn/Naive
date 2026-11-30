// The one clock (EE-279): what time it is for a workspace or venture (Torian, 2026-10-30: the clock and
// the calendar exist from the moment a workspace is initiated). Every module reads business time from
// `now()`: when a record was written, what is due, what is stale, what day it is. A simulation sets
// NAIVE_NOW to the simulated instant, and so does a test that pins time, so the whole of Naive agrees on
// what time it is (docs/design/SIMULATION_2026-11-26.md, step 2). The zone is the IANA time zone in
// naive-workspace.json or venture.json (timeZone), else the nearest workspace's, else the system's. Dates
// a person reads are local dates in that zone, never UTC slices.
//
//   now()                         the current instant (a Date): NAIVE_NOW when set, else the system clock
//   nowMs()                       the same in epoch milliseconds
//   nowIso()                      the same as an ISO 8601 string
//   wallClock()                   the system clock in epoch milliseconds, never pinned: only for elapsed
//                                 time, timeouts, lock staleness against file mtimes and unique names,
//                                 which must follow real time even in a simulation
//   naiveClock                    Effect's Clock service reading now(), so Effect code agrees with the rest
//   withNaiveClock               provides naiveClock to an Effect
//   zoneOf(dir)                   the IANA zone for a venture or workspace folder
//   systemZone()                  the machine's zone
//   localDate(instant, zone)      "YYYY-MM-DD" in that zone
//   localDateTime(instant, zone)  "YYYY-MM-DDTHH:MM:SS" in that zone (a JSCalendar LocalDateTime)
//   toInstant(local, zone)        the instant a local date-time names in that zone
//   inDays(when, zone, from)      whole calendar days from today to when, in that zone (negative: past)
//   daysBetween(a, b)             whole calendar days from day a to day b ("YYYY-MM-DD")
//   addDays(day, n)               the day n calendar days after day
//   due(when, zone, from)         true when when is today or past; overdue(...) when strictly past
//
// An unparseable NAIVE_NOW throws instead of falling back to the system clock: a simulation that silently
// ran on the wall clock would write wrong times into its records. Hosted runs (NAIVE_RUNTIME=hosted) ignore
// NAIVE_NOW, because a tenant's real records must carry real times. `node
// packages/naive/src/checks/check-clock.ts` fails on a module that reads the system clock any other way.

import { Clock, Effect } from "effect";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { isHosted } from "../core/runtime.ts";

const read = (f: string) => { try { return JSON.parse(readFileSync(f, "utf8")); } catch { return null; } };

/** The system clock in epoch milliseconds. Only for elapsed time, timeouts, lock staleness and unique names. */
export const wallClock = (): number => Date.now();

/** The pinned instant from NAIVE_NOW, or null when time is not pinned. Throws when NAIVE_NOW does not parse. */
export function pinned(): number | null {
  const v = process.env.NAIVE_NOW;
  if (!v || isHosted()) return null;
  const ms = Date.parse(v);
  if (Number.isNaN(ms)) throw new Error(`NAIVE_NOW is not a date and time Naive can read: ${JSON.stringify(v)}. Use ISO 8601, such as 2027-03-01T09:00:00Z.`);
  return ms;
}

/** The current business time in epoch milliseconds. */
export const nowMs = (): number => pinned() ?? wallClock();

/** The current business time. */
export const now = (): Date => new Date(nowMs());

/** The current business time as an ISO 8601 string. */
export const nowIso = (): string => now().toISOString();

// The system's Clock, whose sleep the naive clock borrows, so sleeping still waits in real time.
const system: Clock.Clock = Clock.Clock.defaultValue();

/** Effect's Clock, reading business time. Sleeping still waits in real time. */
export const naiveClock: Clock.Clock = {
  currentTimeMillisUnsafe: () => nowMs(),
  currentTimeMillis: Effect.sync(() => nowMs()),
  currentTimeNanosUnsafe: () => BigInt(nowMs()) * 1_000_000n,
  currentTimeNanos: Effect.sync(() => BigInt(nowMs()) * 1_000_000n),
  monotonicTimeNanosUnsafe: () => process.hrtime.bigint(),
  monotonicTimeNanos: Effect.sync(() => process.hrtime.bigint()),
  sleep: (duration) => system.sleep(duration),
};

/** Runs an Effect with naiveClock as its Clock. */
export const withNaiveClock = <A, E, R>(effect: Effect.Effect<A, E, R>): Effect.Effect<A, E, R> => Effect.provideService(effect, Clock.Clock, naiveClock);

export const systemZone = (): string => Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";

/** Whether zone is a time zone this runtime knows. */
export function validZone(zone: unknown): zone is string {
  try { new Intl.DateTimeFormat("en-US", { timeZone: zone as string }); return typeof zone === "string" && zone.length > 0; } catch { return false; }
}

/** The zone of a venture or workspace: its own timeZone, else the nearest workspace's above it, else the system's. */
export function zoneOf(dir?: string | null): string {
  let up = resolve(dir ?? process.cwd());
  for (;;) {
    for (const f of ["venture.json", "naive-workspace.json", "workspace.json"]) {
      const z = existsSync(join(up, f)) ? read(join(up, f))?.timeZone : null;
      if (z && validZone(z)) return z;
    }
    if (dirname(up) === up) return systemZone();
    up = dirname(up);
  }
}

/** An instant: a Date, epoch milliseconds, or a string Date can parse. */
export type Instant = Date | number | string;

const parts = (instant: Instant, zone: string): Record<string, string> => {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: zone, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", second: "2-digit" })
    .formatToParts(new Date(instant)).filter((x) => x.type !== "literal").map((x) => [x.type, x.value]));
  return p;
};
export function localDate(instant: Instant, zone = systemZone()): string { const p = parts(instant, zone); return `${p.year}-${p.month}-${p.day}`; }
export function localDateTime(instant: Instant, zone = systemZone()): string { const p = parts(instant, zone); return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}:${p.second}`; }

/** The instant a local date-time ("YYYY-MM-DD" or "YYYY-MM-DDTHH:MM[:SS]") names in zone. */
export function toInstant(local: unknown, zone = systemZone()): Date {
  const [d, t = "00:00:00"] = String(local).split("T");
  const guess = Date.parse(`${d}T${t.length === 5 ? `${t}:00` : t}Z`);
  // Two passes of offset correction settle DST edges.
  let ms = guess;
  for (let i = 0; i < 2; i++) { const shown = Date.parse(`${localDateTime(ms, zone)}Z`); ms += guess - shown; }
  return new Date(ms);
}

// A value with an offset or Z is an instant; a bare date or local date-time is read in the zone.
const asInstant = (when: Instant, zone: string): Date => (when instanceof Date ? when : /([zZ]|[+-]\d\d:?\d\d)$/.test(String(when)) ? new Date(when) : toInstant(when, zone));
const dayNumber = (ymd: string) => Math.round(Date.parse(`${ymd}T00:00:00Z`) / 864e5);

export function inDays(when: Instant, zone = systemZone(), from: Date = now()): number {
  return dayNumber(localDate(asInstant(when, zone), zone)) - dayNumber(localDate(from, zone));
}
export const daysBetween = (a: string, b: string) => dayNumber(b) - dayNumber(a);
export const addDays = (day: string, n: number) => new Date((dayNumber(day) + n) * 864e5).toISOString().slice(0, 10);
export const due = (when: Instant, zone = systemZone(), from: Date = now()): boolean => asInstant(when, zone).getTime() <= from.getTime() || inDays(when, zone, from) <= 0;
export const overdue = (when: Instant, zone = systemZone(), from: Date = now()): boolean => asInstant(when, zone).getTime() < from.getTime() && (String(when).length > 10 || inDays(when, zone, from) < 0);
