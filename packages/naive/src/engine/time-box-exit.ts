#!/usr/bin/env node
// A time box's exit criteria (EE-264): what must be true for a campaign or a sprint to close, beyond its end date.
// They are the success criteria of a project charter (PMBOK Guide), written for one time box, and they sit on the
// record (time-box.schema.json `exit_criteria`). Each criterion says how it is judged, and nothing else judges it:
//
//   record    a record is live at the route it names. A draft the gate holds is not live.
//   measure   the goal measure `<goal>/<measure>` reached the criterion's threshold, from the value a person
//             recorded in that goal's result (EE-210). No other number counts.
//   person    a person confirmed it, which is what `confirmed_by` on the criterion records.
//
// It fails closed, as the prerequisite lock does: a criterion nothing here can resolve is not met, so a time box
// whose ground is unknown stays open. A time box whose every criterion is met is reported as met and covers no
// workflow from then on, exactly as one past its end does not (`boxState`, read by `isOpen` in
// packages/naive/src/engine/due.ts, so `naive due` and `naive loop` both follow it). Closing the record is still a
// person's: `closed_by` names who ended it and when, the schema requires it of a closed or cancelled time box, and
// only a person writes a time box at all (writer person). An agent never closes one and never confirms a criterion.
//
// No model is asked anything here. The record criterion is a file, the measure criterion is arithmetic over a number
// a person wrote, and the person criterion is a person's own line.
//
//   node packages/naive/src/engine/time-box-exit.ts <venture dir> [--at <iso>] [--json]
//   naive timebox [list] [--at <iso>] [--json]
//
// exitVerdict, boxState, measuresOf and knownRoutes are pure. Reading the venture is an Effect through VentureFs
// (EE-125).

import { Effect } from "effect";
import { join } from "node:path";
import { CannotRun } from "../core/effect/errors.ts";
import type { NaiveError } from "../core/effect/errors.ts";
import { VentureFs, readJson } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { resolve } from "../records/routes/routes.ts";
import { readGoals } from "./goals.ts";
import { gatherFacts } from "./prerequisites.ts";
import type { Goal, TimeBox } from "../records/types/records.d.ts";
import { now as clockNow } from "../platform/clock.ts";

/** One exit criterion, as the schema defines it. */
export type ExitCriterion = NonNullable<TimeBox["exit_criteria"]>[number];
/** The part of a time box this reads. */
export type ExitBox = { readonly id?: string; readonly status?: TimeBox["status"]; readonly starts?: string; readonly ends?: string; readonly exit_criteria?: readonly ExitCriterion[] };
/** Whether a criterion holds: met, unmet (it may yet be met), or unresolved (nothing here can say, so it fails closed). */
export type CriterionState = "met" | "unmet" | "unresolved";
/** One criterion's verdict, with the sentence a person reads. */
export type CriterionVerdict = { readonly id: string; readonly statement: string; readonly judged_by: ExitCriterion["judged_by"]; readonly state: CriterionState; readonly why: string };
/** A time box's verdict on its criteria. `met` is false for a time box that has none: then only its end or a person closes it. */
export type TimeBoxExit = { readonly criteria: readonly CriterionVerdict[]; readonly met: boolean };
/**
 * Where a time box stands at a moment. waiting: its start has not come. open: it covers its workflows. met: every
 * exit criterion is met, so it covers nothing more and waits for a person to close it. ended: its end has passed.
 * closed, cancelled: a person ended it, which `closed_by` records.
 */
export type BoxState = "waiting" | "open" | "met" | "ended" | "closed" | "cancelled";
/**
 * What the venture says about the names its criteria use, gathered once and judged purely. `known` holds the record
 * routes the route table serves, `live` the ones a record is live at, and `measures` every `<goal>/<measure>` the
 * venture has, with the value a person recorded for it or null when none is recorded.
 */
export type ExitFacts = {
  readonly known: ReadonlySet<string>;
  readonly live: ReadonlySet<string>;
  readonly measures: ReadonlyMap<string, number | string | null>;
};

/** Whether the route table serves this ref as a record route. The one predicate behind `known`. Pure. */
export const isRecordRoute = (ref: string): boolean => resolve(ref).r?.kind === "record";

/** The criteria of these time boxes, in the order given. Pure. */
export const criteriaOf = (boxes: readonly ExitBox[]): ExitCriterion[] => boxes.flatMap((b) => [...(b.exit_criteria ?? [])]);

/** The record routes these criteria name that the route table serves. Pure. */
export const knownRoutes = (boxes: readonly ExitBox[]): Set<string> =>
  new Set(criteriaOf(boxes).flatMap((c) => (c.judged_by === "record" && c.record && isRecordRoute(c.record) ? [c.record] : [])));

/**
 * Every `<goal>/<measure>` the venture has, with the value a person recorded for it in that goal's result (EE-210),
 * or null when the goal carries none. A measure the map does not hold is a measure the venture lacks. Pure.
 */
export function measuresOf(goals: readonly Pick<Goal, "id" | "measures" | "result">[]): Map<string, number | string | null> {
  const out = new Map<string, number | string | null>();
  for (const g of goals) {
    for (const m of g.measures ?? []) {
      const seen = (g.result?.measures ?? []).find((x) => x.id === m.id);
      out.set(`${g.id}/${m.id}`, seen?.value ?? null);
    }
  }
  return out;
}

/** One criterion's verdict from the facts. Pure, and fail-closed: anything it cannot resolve is unresolved. */
export function criterionVerdict(c: ExitCriterion, facts: ExitFacts): CriterionVerdict {
  const base = { id: c.id, statement: c.statement, judged_by: c.judged_by };
  const at = (state: CriterionState, why: string): CriterionVerdict => ({ ...base, state, why });
  if (c.judged_by === "person") {
    const who = c.confirmed_by?.person?.trim();
    return who
      ? at("met", `${who} confirmed it on ${(c.confirmed_by?.at ?? "").slice(0, 10)}.`)
      : at("unmet", "No person has confirmed it: only a person does, by writing confirmed_by on the criterion.");
  }
  if (c.judged_by === "record") {
    const ref = c.record ?? "";
    if (!facts.known.has(ref)) return at("unresolved", `${ref} is no record route this install serves, so nothing can say whether it exists.`);
    return facts.live.has(ref)
      ? at("met", `A record is live at ${ref}.`)
      : at("unmet", `No record is live at ${ref}: write it, and a person accepts it if the gate holds the draft.`);
  }
  const ref = c.measure ?? "";
  if (!facts.measures.has(ref)) return at("unresolved", `${ref} is no measure of one of the venture's goals, so nothing can say what it reached.`);
  const value = facts.measures.get(ref) ?? null;
  const threshold = c.threshold;
  if (typeof threshold !== "number") return at("unresolved", `${ref} has no threshold to compare its value with.`);
  const want = c.direction === "at-most" ? "at most" : "at least";
  if (value === null) return at("unmet", `No value is recorded for ${ref}: a person records it in the goal's result, and it must be ${want} ${threshold}.`);
  const n = typeof value === "number" ? value : Number(value);
  if (!Number.isFinite(n)) return at("unresolved", `the value recorded for ${ref} is ${JSON.stringify(value)}, which is no number, so nothing can compare it with ${threshold}.`);
  const holds = c.direction === "at-most" ? n <= threshold : n >= threshold;
  return holds ? at("met", `${ref} is ${n}, ${want} ${threshold}.`) : at("unmet", `${ref} is ${n}, and it must be ${want} ${threshold}.`);
}

/** A time box's verdict on its criteria. Pure. A time box with no criteria is never met: its end or a person closes it. */
export function exitVerdict(box: ExitBox, facts: ExitFacts): TimeBoxExit {
  const criteria = (box.exit_criteria ?? []).map((c) => criterionVerdict(c, facts));
  return { criteria, met: criteria.length > 0 && criteria.every((v) => v.state === "met") };
}

/**
 * Where a time box stands at `now`, from its own fields and the verdict on its criteria. This is the one place that
 * says whether a time box covers its workflows: only `open` does. Pure.
 */
export function boxState(box: ExitBox, now: string, exit?: TimeBoxExit): BoxState {
  if (box.status === "closed") return "closed";
  if (box.status === "cancelled") return "cancelled";
  if (exit?.met) return "met";
  if (Date.parse(now) < Date.parse(box.starts ?? "")) return "waiting";
  if (Date.parse(now) >= Date.parse(box.ends ?? "")) return "ended";
  return "open";
}

/** Why each criterion names something this install or this venture does not have. Pure; the check reads it. */
export const namingProblems = (box: ExitBox, facts: ExitFacts): CriterionVerdict[] => exitVerdict(box, facts).criteria.filter((v) => v.state === "unresolved");

/**
 * The facts for these time boxes: whether each record route is served and live, and the venture's goal measures with
 * the values a person recorded. The liveness of a record is read the way the prerequisite lock reads it, so the two
 * agree on what live means.
 */
export const exitFacts = Effect.fn("exitFacts")(function* (dir: string, boxes: readonly ExitBox[]): Effect.fn.Return<ExitFacts, NaiveError, "naive/VentureFs"> {
  const criteria = criteriaOf(boxes);
  const known = knownRoutes(boxes);
  const live = known.size ? (yield* gatherFacts(dir, [...known].map((ref) => ({ kind: "record" as const, ref })))).live : new Set<string>();
  // Only the live goals count: a goal still waiting as a draft has reached nothing (readGoals, EE-210).
  const measures = criteria.some((c) => c.judged_by === "measure") ? measuresOf((yield* readGoals(dir)).map((g) => g.goal)) : new Map<string, number | string | null>();
  return { known, live, measures };
});

export const TIME_BOXES = "operations/time-boxes";
/** A time box as it is read, with the verdict on its criteria attached: derived, never written to the file. */
export type TimeBoxRecord = TimeBox & { exit?: TimeBoxExit };

/** The venture's time boxes, by file name, as they are written. A missing folder is none. */
export const readTimeBoxFiles = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<TimeBoxRecord[], NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const folder = ventureFile(dir, TIME_BOXES);
  const out: TimeBoxRecord[] = [];
  for (const f of (yield* fs.list(folder)).filter((x) => x.endsWith(".json"))) out.push((yield* readJson(join(folder, f))) as TimeBoxRecord);
  return out;
});

/** The venture's time boxes, each with the verdict on its criteria. This is what `naive due` and `naive loop` read. */
export const readTimeBoxes = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<TimeBoxRecord[], NaiveError, "naive/VentureFs"> {
  const boxes = yield* readTimeBoxFiles(dir);
  if (!criteriaOf(boxes).length) return boxes;
  const facts = yield* exitFacts(dir, boxes);
  return boxes.map((box) => ({ ...box, exit: exitVerdict(box, facts) }));
});

/** Each time box of the venture with its verdict and its state at `now`. */
export const exitsFor = Effect.fnUntraced(function* (dir: string, now: string): Effect.fn.Return<{ box: TimeBoxRecord; exit: TimeBoxExit; state: BoxState }[], NaiveError, "naive/VentureFs"> {
  const boxes = yield* readTimeBoxes(dir);
  return boxes.map((box) => {
    const exit = box.exit ?? { criteria: [], met: false };
    return { box, exit, state: boxState(box, now, exit) };
  });
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const flag = (name: string): string | undefined => { const i = args.indexOf(name); return i < 0 ? undefined : args[i + 1]; };
  const valued = ["--at"];
  const [dir, cmd = "list"] = args.filter((a, i) => !a.startsWith("--") && !valued.includes(args[i - 1]));
  const at = flag("--at") ?? clockNow().toISOString();
  const usage = "usage: node packages/naive/src/engine/time-box-exit.ts <venture dir> [list] [--at <iso>] [--json]";
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    if (!dir || cmd !== "list" || Number.isNaN(Date.parse(at))) return yield* new CannotRun({ message: usage });
    const now = new Date(at).toISOString();
    const found = yield* exitsFor(dir, now);
    if (args.includes("--json")) { console.log(JSON.stringify({ at: now, time_boxes: found }, null, 2)); return; }
    if (!found.length) { console.log("The venture has no time boxes: a person writes one at operations/time-box/<id>."); return; }
    for (const { box, exit, state } of found) {
      const ended = state === "closed" || state === "cancelled" ? ` by ${box.closed_by?.person ?? "nobody named"}` : "";
      console.log(`${state.padEnd(9)} ${box.id.padEnd(24)} ${box.kind} until ${box.ends.slice(0, 10)}${ended}: ${box.goal}`);
      for (const v of exit.criteria) console.log(`  ${v.state.padEnd(12)} ${v.id.padEnd(22)} ${v.statement} ${v.why}`);
      if (state === "met") console.log("  every criterion is met, so it covers no workflow: a person closes it (set status closed and closed_by).");
    }
  });
  await runMain(program);
}
