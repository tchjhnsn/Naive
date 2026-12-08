// The port the provenance log calls. Platform's timeline module registers `appendLine` here.
// Core does not import platform. The registry imports nothing else, so the counter can register
// itself without a cycle.

import type { Effect } from "effect";
import type { ChainBroken, JournalRef, JournalWrite, TimelineEventIn } from "./timeline-port.ts";
import type { IoError, ParseError } from "./effect/errors.ts";
import type { Refused } from "./effect/errors.ts";

export type TimelineAppend = (
  _dir: string,
  _journal: JournalRef,
  _line: Readonly<Record<string, unknown>>,
  _events: readonly TimelineEventIn[],
  _key: string,
  _seq?: number,
) => Effect.Effect<JournalWrite, IoError | ParseError | ChainBroken | Refused, "naive/VentureFs">;

let current: TimelineAppend | null = null;

/** Platform sets this to `appendLine`. The counter module sets it to `appendJournal` when it loads. */
export function registerTimelineAppend(fn: TimelineAppend): void {
  current = fn;
}

/** The writer a provenance record uses, or null until the counter module has loaded. */
export function timelineAppend(): TimelineAppend | null {
  return current;
}
