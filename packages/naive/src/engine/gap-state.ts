// The lifecycle of a gap between one part of a target architecture and its baseline (EE-269,
// docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md section 5). This file is the statechart and the reading of a
// baseline against a target, both pure, so the gap engine (packages/naive/src/engine/gap.ts), its tests and the Lean
// model in packages/naive/lean/Naive/Gaps.lean read one table.
//
//   transition("open", { kind: "change-the-thing", by: "person" })        // { to: "changing_thing", refused: null }
//   transition("open", { kind: "change-the-target", by: "person", reason: "" })
//                                                                           // { to: "open", refused: "... needs a reason" }
//   compare("A cheap base.", "a cheap  base")                              // true
//
// The machine is total: every state and event gives an answer, and an event the state has no move for leaves the state
// as it was with the reason. Only a person's decision leaves open: change the thing, or change the target with a
// reason. target_changed is absorbing, the old part being superseded by the new one. met goes back to open only on
// evidence that differs, and changing_thing reaches met only on evidence that matches.

/** The four states of a gap. */
export const STATES = ["met", "open", "changing_thing", "target_changed"] as const;
export type GapState = typeof STATES[number];
/** Who causes a decision event: a person, or an agent. */
export const ACTORS = ["person", "agent"] as const;
export type Actor = typeof ACTORS[number];
/** The five kinds of event. */
export const KINDS = ["evidence-matches", "evidence-differs", "change-the-thing", "change-the-target", "superseded"] as const;
export type GapEvent =
  | { kind: "evidence-matches" }
  | { kind: "evidence-differs" }
  | { kind: "change-the-thing"; by: Actor }
  | { kind: "change-the-target"; by: Actor; reason: string }
  | { kind: "superseded" };

/** The two candidates every gap decision carries, as their candidate ids (EE-211). */
export const CHANGE_THE_THING = "change-the-thing";
export const CHANGE_THE_TARGET = "change-the-target";

/** Whether a reason says something. */
export const hasReason = (reason: string | null | undefined): boolean => typeof reason === "string" && reason.trim() !== "";

/** Every event the machine distinguishes: each decision by each actor, and a change of the target with and without a reason. */
export const EVENTS: readonly GapEvent[] = [
  { kind: "evidence-matches" },
  { kind: "evidence-differs" },
  ...ACTORS.map((by): GapEvent => ({ kind: "change-the-thing", by })),
  ...ACTORS.flatMap((by): GapEvent[] => [{ kind: "change-the-target", by, reason: "a reason" }, { kind: "change-the-target", by, reason: "" }]),
  { kind: "superseded" },
];

/** One step of the machine. Total: a move the state lacks leaves the state with the reason. */
export function transition(from: GapState, e: GapEvent): { to: GapState; refused: string | null } {
  const stay = (refused: string) => ({ to: from, refused });
  if (from === "target_changed") return stay("the target changed and the old part is superseded: a gap on the new part starts again");
  switch (e.kind) {
    case "evidence-matches":
      return from === "changing_thing" ? { to: "met", refused: null }
        : stay(from === "open" ? "evidence that matches does not close an open gap: a person chooses change the thing or change the target" : "the gap is met already");
    case "evidence-differs":
      return from === "met" ? { to: "open", refused: null } : stay(`evidence that differs leaves a ${from} gap as it is`);
    case "change-the-thing":
      if (from !== "open") return stay(`a ${from} gap has no choice to make`);
      return e.by === "person" ? { to: "changing_thing", refused: null } : stay("only a person chooses to change the thing");
    case "change-the-target":
      if (from !== "open") return stay(`a ${from} gap has no choice to make`);
      if (e.by !== "person") return stay("only a person chooses to change the target");
      return hasReason(e.reason) ? { to: "target_changed", refused: null } : stay("changing the target needs a reason");
    case "superseded":
      return stay("only a changed target supersedes a part");
    default: { const _exhaustive: never = e; return _exhaustive; }
  }
}

/** What a baseline says against a target: it matches, it differs, or nothing evidenced says. */
export type Reading = "matches" | "differs" | "unknown";

/**
 * A value as the comparison sees it, or null when it is not one value: a number as its decimal form ("1,000" and
 * 1000 are both "1000"), true or false, or a string trimmed, its runs of white space made one space, a final period
 * dropped and lower-cased. An object, an array, an empty string and null are not one value.
 */
export function normalize(v: unknown): string | null {
  if (typeof v === "number") return Number.isFinite(v) ? String(v) : null;
  if (typeof v === "boolean") return String(v);
  if (typeof v !== "string") return null;
  const s = v.trim().replace(/\s+/g, " ").replace(/\.$/, "").toLowerCase();
  if (s === "") return null;
  return /^-?\d{1,3}(,\d{3})+(\.\d+)?$|^-?\d+(\.\d+)?$/.test(s) ? String(Number(s.replace(/,/g, ""))) : s;
}

/** Whether a baseline value is the target value: equal once both are normalized. Two values that are not one value never match. */
export function compare(target: unknown, baseline: unknown): boolean {
  const a = normalize(target), b = normalize(baseline);
  return a !== null && a === b;
}

/** The reading of every evidenced baseline value against a target: matches when one is the target, differs when there are some and none is, unknown when there are none. */
export const readValues = (target: unknown, evidenced: readonly unknown[]): Reading =>
  !evidenced.length ? "unknown" : evidenced.some((v) => compare(target, v)) ? "matches" : "differs";

/** A gap decision as the engine reads it: its status, the candidate a person chose, who decided and the reasons they gave. */
export type GapDecision = { status: string; answer: string | null; by: Actor | null; reason: string | null };

/**
 * A gap's state now, replayed through `transition`. With no decision (or one a person withdrew) the gap starts from
 * the evidence: met when it matches, open otherwise. A decision says the gap was open when it was filed; a decided
 * one adds the person's choice, and the evidence now is the last event. Unknown evidence is no event.
 */
export function stateOf(reading: Reading, decision: GapDecision | null): GapState {
  if (!decision || decision.status === "withdrawn") return reading === "matches" ? "met" : "open";
  let s: GapState = "open";
  if (decision.status === "decided" && decision.by) {
    if (decision.answer === CHANGE_THE_THING) s = transition(s, { kind: "change-the-thing", by: decision.by }).to;
    else if (decision.answer === CHANGE_THE_TARGET) s = transition(s, { kind: "change-the-target", by: decision.by, reason: decision.reason ?? "" }).to;
  }
  if (reading === "unknown") return s;
  return transition(s, { kind: reading === "matches" ? "evidence-matches" : "evidence-differs" }).to;
}

/** Whether a gap in this state holds a gated part back: it is open, or a person chose to change the thing and the evidence does not match yet. */
export const holds = (s: GapState): boolean => s === "open" || s === "changing_thing";
