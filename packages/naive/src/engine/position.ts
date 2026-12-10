#!/usr/bin/env node
// Where a business is (P2 of docs/design/PHASES_SUBPHASES_BUILD_PLAN_2026-11-30.md, after the design in
// docs/design/PHASES_SUBPHASES_AND_PLAYBOOKS_2026-11-30.md): the venture's phase, the subphases active inside it,
// every checkpoint met or unmet with what it still needs, and what each next checkpoint unlocks.
//
//   node packages/naive/src/engine/position.ts <venture dir> [--json]
//
// It is `naive position` and the route system/position. Nothing is stored and nothing is written, so a position
// cannot drift from the records: it is worked out on each call from which records exist, which meetings closed with
// their goal reached and which decisions a person decided. A draft the gate holds is not live, so it does not count
// (packages/naive/src/engine/prerequisites.ts, liveAt).
//
// The phase is the one Naive already keeps, venture.json's `phase`, read as packages/naive/src/engine/phase-gate.ts
// reads it, and the phases themselves come from the one loader, packages/naive/src/phases/phases.ts. A recycle
// (EE-264) moves that field back, so a recycled venture is reported in the phase it was moved to with nothing extra
// here. lifecycle.ts is deliberately not imported: it runs the gate, the proof and the gap analysis, and position is
// a read that must stay cheap.
//
// A checkpoint is judged by the EE-217 prerequisites lock's own code and nothing else: requirementsIn to read the
// `requires`, gatherFacts once for every checkpoint in scope, then judge per checkpoint. So a checkpoint fails closed
// exactly as a workflow's ground does, and the rules live in one place. A venture's `prerequisites` in
// naive.config.json loosens a named workflow, not a checkpoint, so no `off` is passed here. A checkpoint no verdict
// answers for blocks as well (`verdictOf`), so a walk over a map built for another phase reports no progress that
// nothing judged; only a subphase that carries no checkpoint at all is met by its structure alone.
//
// The statechart, after Harel and W3C SCXML as the design says. A phase is a list of steps: an in-order subphase is a
// step of its own, and the regions of one parallel group are one step whose next in-order subphase is the join.
//
//   not-started  a step before it has not exited
//   blocked      its turn has come and its own entry checkpoint is unmet
//   active       its turn has come, its entry is met and its exit is not
//   exited       its entry and its exit are both met
//
// A subphase exits only if it also entered, so evidence that arrives before the pre-registration that was to grade it
// never exits D4. The gate subphase has no exit of its own: the phase gate above is its exit, a person's go, recycle
// or stop, so it never exits here and a venture standing there is reported at its gate.
//
// What the shape cannot say, it does not pretend to say. A `requires` says only that a record is live, so "a result
// for each experiment" and "as many interviews as the pre-registration set" are counted by nothing here; each
// checkpoint's own `note` carries that, and position passes the note through so a reader sees it (note E on PR #306).
// Each unmet entry also names the function workflows that would produce it, which is empty for a record no workflow
// writes (note F), so a checkpoint with nothing to run says so rather than looking like work waiting to be done.
//
// A phase the venture has already passed counts as passed, because its gate was the proof: every subphase of it
// counts as exited and its unlocks are all open, and only the current phase's checkpoints are read from the records.
// A recycle closes the unlocks of the phases after the one it goes back to, with no rule of its own, because those
// phases are no longer passed.
//
// walk, stepsOf, groupOf, exited and the rest are pure over the phase module and the verdicts, which is what P3's
// Lean model checks. Reading the venture is an Effect through VentureFs (EE-125), and positionOf runs it with runSync
// inside one action scope, so the route table the lock resolves each entry against is built once a call.

import { Effect } from "effect";
import { join } from "node:path";
import { actionScope } from "../core/action-scope.ts";
import { CannotRun } from "../core/effect/errors.ts";
import type { NaiveError } from "../core/effect/errors.ts";
import { readJson } from "../core/effect/fs.ts";
import { runMain, runSync } from "../core/effect/run.ts";
import { loadPhases } from "../phases/phases.ts";
import { gatherFacts, judge, requirementsIn, writersOf } from "./prerequisites.ts";
import type { Facts, Missing, Prerequisites, Requirement } from "./prerequisites.ts";
import type { PhaseModule } from "../records/types/records.d.ts";
import { ventureFile } from "../core/venture-paths.ts";

/** One subphase of a phase module, as the module defines it. */
export type Subphase = PhaseModule["subphases"][number];
/** The two checkpoints a subphase may carry. */
export type CheckpointKind = "entry" | "exit";
/** Where a subphase stands. */
export type SubphaseState = "not-started" | "blocked" | "active" | "exited";

/** One entry a checkpoint still needs, with what would produce it. */
export type Needed = Missing & {
  /**
   * The function workflows that would produce it: the workflows that write the record, the workflow a meeting walks,
   * and none for a decision, which a person raises and decides. Empty means nothing shipped produces it.
   */
  readonly produced_by: readonly string[];
};

/** One checkpoint of one subphase, judged. */
export type Checkpoint = {
  readonly kind: CheckpointKind;
  readonly met: boolean;
  /** What it still needs, in the order the checkpoint named it. Empty when it is met. */
  readonly needs: readonly Needed[];
  /** What the `requires` shape cannot say, as the checkpoint itself puts it. */
  readonly note: string | null;
  /** The capability ids meeting it unlocks. Only an exit unlocks anything. */
  readonly unlocks: readonly string[];
};

/** One subphase, where it stands and what its checkpoints say. */
export type SubphasePosition = {
  readonly id: string;
  readonly title: string;
  /** The parallel group it is a region of, or null when it runs in order. */
  readonly group: string | null;
  /** Whether it is the phase gate, whose exit is the gate above. */
  readonly gate: boolean;
  readonly state: SubphaseState;
  /** Its entry checkpoint, or null when the structure is its whole entry. */
  readonly entry: Checkpoint | null;
  /** Its exit checkpoint, or null on the gate subphase. */
  readonly exit: Checkpoint | null;
  readonly note: string | null;
};

/** A checkpoint that stands in the way now: the entry of a blocked subphase, or the exit of an active one. */
export type NextCheckpoint = Checkpoint & { readonly subphase: string; readonly title: string };

/** Where a business is. Worked out on each call; stored nowhere. */
export type Position = {
  readonly venture: string;
  readonly phase: string;
  readonly name: string;
  readonly question: string;
  readonly step: number;
  readonly of: number;
  /** The gate this phase ends at, which is the last subphase's exit. */
  readonly gate: string;
  /** The ids of the subphases running now, several while a parallel group is open. */
  readonly active: readonly string[];
  /** Every subphase of the current phase, in the order they are walked. */
  readonly subphases: readonly SubphasePosition[];
  /** The checkpoints that stand in the way now, in that same order. Empty at the gate. */
  readonly next: readonly NextCheckpoint[];
  /** Whether the venture stands at the phase gate, where a person decides go, recycle or stop. */
  readonly at_gate: boolean;
  /** The capability ids open now: every subphase of a phase already passed, and this phase's exited subphases. */
  readonly unlocked: readonly string[];
};

const MET: Prerequisites = { met: true, missing: [] };

/** The parallel group a subphase is a region of, or null when it runs in order. Pure. */
export const groupOf = (s: Subphase): string | null => (typeof s.runs === "string" ? null : s.runs.parallel);

/**
 * The steps of a phase: an in-order subphase is a step of its own, and the regions of one parallel group are one
 * step, whose join is the in-order subphase after it. check-phases.ts holds a group's regions together in the list,
 * so consecutive regions of one group are the whole group. Pure.
 */
export function stepsOf(subphases: readonly Subphase[]): Subphase[][] {
  const steps: Subphase[][] = [];
  for (const s of subphases) {
    const group = groupOf(s);
    const last = steps[steps.length - 1];
    if (group !== null && last && groupOf(last[0]) === group) last.push(s);
    else steps.push([s]);
  }
  return steps;
}

/** A checkpoint's key in the verdicts map: `<subphase id> entry` or `<subphase id> exit`. */
export const checkpointKey = (subphase: string, kind: CheckpointKind): string => `${subphase} ${kind}`;

/** Every checkpoint a phase has, with the key it is judged under. Pure. */
export function checkpointsOf(phase: PhaseModule): { key: string; subphase: Subphase; kind: CheckpointKind }[] {
  return phase.subphases.flatMap((subphase) => ([["entry", subphase.entry], ["exit", subphase.exit]] as const)
    .filter(([, cp]) => cp !== undefined)
    .map(([kind]) => ({ key: checkpointKey(subphase.id, kind), subphase, kind })));
}

/**
 * The verdict on a checkpoint the map does not answer for. It blocks, rather than counting as met: a checkpoint the
 * subphase carries is a thing to prove, and a position that reported it met because nobody judged it would say a
 * business is further along than its records show. There is nothing to show under it, because nothing was read.
 * judgeCheckpoints judges every checkpoint of every phase it is given, so the walk inside positionOf never falls to
 * this; a caller that walks a phase with a map built for another one does.
 */
const UNJUDGED: Prerequisites = { met: false, missing: [] };

/**
 * The verdict on one of a subphase's checkpoints: met when the subphase carries none, because the structure is the
 * whole checkpoint then, and unmet when it carries one that nothing judged. Pure.
 */
const verdictOf = (s: Subphase, kind: CheckpointKind, verdicts: ReadonlyMap<string, Prerequisites>): Prerequisites =>
  (kind === "entry" ? s.entry : s.exit) === undefined ? MET : verdicts.get(checkpointKey(s.id, kind)) ?? UNJUDGED;

/** Whether a subphase's entry checkpoint is met. The structure is the whole entry when it carries none. Pure. */
export const entered = (s: Subphase, verdicts: ReadonlyMap<string, Prerequisites>): boolean => verdictOf(s, "entry", verdicts).met;

/**
 * Whether a subphase has exited: it entered, and its exit checkpoint is met. A gate subphase never exits here,
 * because its exit is the phase gate above, which a person settles. Pure.
 */
export const exited = (s: Subphase, verdicts: ReadonlyMap<string, Prerequisites>): boolean =>
  s.gate !== true && entered(s, verdicts) && verdictOf(s, "exit", verdicts).met;

/** How a checkpoint's missing entries are labelled with what would produce them. */
export type Producers = (_missing: Missing) => readonly string[];

/**
 * The function workflows that would produce one missing entry: the workflows whose steps write the record, the
 * workflow a meeting walks, and none for a decision, which a person raises and decides.
 */
export const producersOf: Producers = (m) => (m.kind === "record" ? writersOf(m.ref) : m.kind === "meeting" ? [m.ref] : []);

/** One judged checkpoint. Pure, given the verdict. */
const checkpoint = (s: Subphase, kind: CheckpointKind, verdicts: ReadonlyMap<string, Prerequisites>, producers: Producers): Checkpoint | null => {
  const cp = kind === "entry" ? s.entry : s.exit;
  if (cp === undefined) return null;
  const v = verdictOf(s, kind, verdicts);
  return {
    kind, met: v.met, needs: v.missing.map((m) => ({ ...m, produced_by: producers(m) })),
    note: cp.note ?? null, unlocks: kind === "exit" ? s.unlocks : [],
  };
};

/**
 * The walk of one phase: where each subphase stands, which are active, and the checkpoints that stand in the way.
 * Pure over the phase module and the checkpoint verdicts, which is what the Lean model (P3) checks.
 */
export function walk(
  phase: PhaseModule,
  verdicts: ReadonlyMap<string, Prerequisites>,
  producers: Producers = () => [],
): { subphases: SubphasePosition[]; active: string[]; next: NextCheckpoint[]; at_gate: boolean } {
  const steps = stepsOf(phase.subphases);
  const subphases: SubphasePosition[] = [];
  let reached = true;
  for (const step of steps) {
    for (const s of step) {
      const entry = checkpoint(s, "entry", verdicts, producers);
      const exit = checkpoint(s, "exit", verdicts, producers);
      const state: SubphaseState = !reached ? "not-started"
        : !entered(s, verdicts) ? "blocked"
        : exited(s, verdicts) ? "exited"
        : "active";
      subphases.push({ id: s.id, title: s.title, group: groupOf(s), gate: s.gate === true, state, entry, exit, note: s.note ?? null });
    }
    // The join: the next step starts only when every region of this one has exited.
    reached = reached && step.every((s) => exited(s, verdicts));
  }
  const next = subphases.flatMap((p): NextCheckpoint[] => {
    const cp = p.state === "blocked" ? p.entry : p.state === "active" ? p.exit : null;
    return cp && !cp.met ? [{ ...cp, subphase: p.id, title: p.title }] : [];
  });
  return {
    subphases, active: subphases.filter((p) => p.state === "active").map((p) => p.id), next,
    at_gate: subphases.some((p) => p.gate && (p.state === "active" || p.state === "blocked")),
  };
}

/**
 * The capability ids open now, in the order they were unlocked. A phase the venture has already passed counts as
 * passed, because its gate was the proof, so every subphase of it counts as exited and its unlocks are all open.
 * Inside the current phase the records decide on each call, and it is the walk that says a subphase exited, not its
 * exit checkpoint alone, so a capability never opens for a subphase whose turn has not come. A recycle moves the
 * venture back, which makes the phases after it no longer passed, so their unlocks close with no rule of their own.
 * Pure.
 */
export function unlockedBy(passed: readonly PhaseModule[], current: PhaseModule, verdicts: ReadonlyMap<string, Prerequisites>): string[] {
  const out = new Set<string>();
  for (const p of passed) for (const s of p.subphases) for (const c of s.unlocks) out.add(c);
  for (const s of walk(current, verdicts).subphases) if (s.state === "exited") for (const c of s.exit?.unlocks ?? []) out.add(c);
  return [...out];
}

/**
 * Every checkpoint of these phases, judged by the EE-217 lock's own code: the entries are read with requirementsIn,
 * the facts are gathered once for all of them, and each checkpoint is judged on its own.
 */
export const judgeCheckpoints = Effect.fnUntraced(function* (dir: string, phases: readonly PhaseModule[]): Effect.fn.Return<Map<string, Prerequisites>, NaiveError, "naive/VentureFs"> {
  const each = phases.flatMap((p) => checkpointsOf(p).map((c) => ({ ...c, reqs: requirementsIn((c.kind === "entry" ? c.subphase.entry : c.subphase.exit)?.requires) })));
  const facts: Facts = yield* gatherFacts(dir, each.flatMap((c): readonly Requirement[] => c.reqs));
  return new Map(each.map((c) => [c.key, c.reqs.length ? judge(c.reqs, facts) : MET]));
});

/** Where a business is, as an Effect over the venture's files. */
export const positionOfEffect = Effect.fn("positionOfEffect")(function* (dir: string): Effect.fn.Return<Position, NaiveError, "naive/VentureFs"> {
  const venture = (yield* readJson(ventureFile(dir, "venture.json"))) as { id?: string; phase?: string };
  const all = yield* loadPhases();
  const phase = all.find((p) => p.id === venture.phase);
  if (!phase) return yield* new CannotRun({ message: `venture.json phase ${String(venture.phase)} is no phase of the lifecycle (${all.map((p) => p.id).join(", ")})` });
  // Only the current phase's checkpoints are read: an earlier phase was passed at its gate, and a later one has not
  // been entered, so neither has anything a record could settle here.
  const verdicts = yield* judgeCheckpoints(dir, [phase]);
  const w = walk(phase, verdicts, producersOf);
  return {
    venture: venture.id ?? "venture", phase: phase.id, name: phase.name, question: phase.question,
    step: phase.step, of: all.length, gate: phase.gate.name,
    subphases: w.subphases, active: w.active, next: w.next, at_gate: w.at_gate,
    unlocked: unlockedBy(all.filter((p) => p.step < phase.step), phase, verdicts),
  };
});

/**
 * Where a business is: its phase, the subphases running now, every checkpoint met or unmet with what it still
 * needs, and what the next checkpoint unlocks. Reads only, and stores nothing.
 *
 * It runs as one action (packages/naive/src/core/action-scope.ts), so the route table the lock resolves every entry
 * against is built once instead of once per entry. Inside an action already, such as a call through the router, it
 * joins that one and shares what it has built.
 */
export const positionOf = (dir: string): Position => actionScope(() => runSync(positionOfEffect(dir)));

const MARK: Record<SubphaseState, string> = { exited: "✓", active: "●", blocked: "◐", "not-started": "○" };

/** The position as text, one line per subphase and the checkpoints that stand in the way under it. */
export function positionText(p: Position): string {
  const lines = [`${p.venture}: ${p.name} (phase ${p.step} of ${p.of}). ${p.question}`];
  for (const s of p.subphases) {
    const how = s.gate ? `the ${p.gate} gate` : s.group ? `in parallel, ${s.group}` : "in order";
    lines.push(`  ${MARK[s.state]} ${s.id.padEnd(18)} ${s.title.padEnd(28)} ${s.state} (${how})`);
    for (const cp of [s.entry, s.exit]) {
      if (!cp || cp.met) continue;
      if (!(s.state === "blocked" && cp.kind === "entry") && !(s.state === "active" && cp.kind === "exit")) continue;
      lines.push(`      ${cp.kind} checkpoint, unmet${cp.unlocks.length ? `, and it unlocks ${cp.unlocks.join(", ")}` : ""}`);
      for (const n of cp.needs) lines.push(`        ○ ${n.kind} ${n.ref}: ${n.why}${n.produced_by.length ? ` (run ${n.produced_by.join(" or ")})` : n.kind === "record" ? " (no function workflow writes it)" : ""}`);
      if (cp.note) lines.push(`        note: ${cp.note}`);
    }
  }
  lines.push("");
  lines.push(p.active.length ? `Running now: ${p.active.join(", ")}.` : p.at_gate ? "Running now: nothing; the venture stands at its gate." : "Running now: nothing.");
  lines.push(p.at_gate
    ? `Next: the ${p.gate} gate. A person decides go, recycle or stop (naive phase <next>, naive phase recycle <earlier>).`
    : p.next.length ? `Next: ${p.next.map((n) => `${n.subphase} ${n.kind} (${n.needs.length} to go${n.unlocks.length ? `, unlocks ${n.unlocks.join(", ")}` : ""})`).join("; ")}.`
    : "Next: nothing is unmet, and no subphase is running.");
  lines.push(`Unlocked so far: ${p.unlocked.length ? p.unlocked.join(", ") : "nothing"}.`);
  return lines.join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const dir = args.find((a) => !a.startsWith("--"));
  await actionScope(() => runMain(Effect.gen(function* () {
    if (!dir) return yield* new CannotRun({ message: "usage: node packages/naive/src/engine/position.ts <venture dir> [--json]" });
    const p = yield* positionOfEffect(dir);
    console.log(args.includes("--json") ? JSON.stringify(p, null, 2) : positionText(p));
  })));
}
