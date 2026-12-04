// Cells of the element anatomy (EE-302, A2). Pure. Every member arrives as an argument.
// The framework reader is query.ts. The business reader is not built.
//
// One part of one element on one layer is one cell. STATE_ORDER is the order of the applicable states, lowest first.
// not-applicable sits outside that order and always carries a reason. The other states never do.
//
//   ruleFor(profiles, "purpose", 4, "agent")
//   cellOf({ element, level, performer, part, layer, members, profiles, off })
//   grade(cells)   // { grade, counts }
//   complete(cells)
//   rollUp(own, children)
//
// The one profile rule applies. More or fewer than one is a defect check-anatomy.ts already refuses, returned here
// as a tagged error and never thrown. A rule whose outcome is not required makes the cell not-applicable and cites
// that rule. Otherwise a business that switched the part off does the same. Otherwise no members means absent, and
// any members mean the lowest of their states, so one declared member holds the cell at declared.

import type { AnatomyProfiles, AnatomyProfilesPerformer } from "../../records/types/records.d.ts";

/** Applicable states, lowest first. not-applicable is outside this order. */
export const STATE_ORDER = ["absent", "declared", "built", "verified"] as const;

export type Layer = "framework" | "business";
export type Level = 1 | 2 | 3 | 4 | 5;
export type MemberState = "declared" | "built" | "verified";
export type Member = { id: string; state: MemberState };
export type CellState = "absent" | MemberState | "not-applicable";

/** The grade of an element. complete means every cell is verified or not-applicable. */
export type GradeName = "absent" | "declared" | "built" | "complete";

export type Reason =
  | { kind: "inherited" | "not-at-level" | "person-performs"; rule: string }
  | { kind: "switched-off"; by: "departments" }
  | { kind: "switched-off"; by: "decision"; decision: string };

type CellBase = { element: string; level: Level; part: string; layer: Layer; members: Member[] };

/** reason is present exactly when state is not-applicable. */
export type Cell =
  | (CellBase & { state: "absent" | MemberState })
  | (CellBase & { state: "not-applicable"; reason: Reason });

export type Rule = AnatomyProfiles["rules"][number];

/** More than one rule, or none. found is how many rules matched. */
export type RuleDefect = {
  _tag: "RuleDefect";
  found: number;
  part: string;
  level: Level;
  performer: AnatomyProfilesPerformer;
};

export type RuleFor = { _tag: "Rule"; rule: Rule } | RuleDefect;

export type SwitchedOff = { by: "departments" } | { by: "decision"; decision: string };

export type CellOfInput = {
  element: string;
  level: Level;
  performer: AnatomyProfilesPerformer;
  part: string;
  layer: Layer;
  members: readonly Member[];
  profiles: AnatomyProfiles;
  off?: SwitchedOff;
};

export type Counts = Record<CellState, number>;
export type Grade = { grade: GradeName; counts: Counts };
export type Roll = { grade: GradeName; complete: boolean };

/** Where a state sits in STATE_ORDER, or null when it is outside the order. */
const rankOf = (state: CellState): number | null => {
  for (let i = 0; i < STATE_ORDER.length; i++) if (STATE_ORDER[i] === state) return i;
  return null;
};

/** The one rule for this part, level and performer. */
export function ruleFor(profiles: AnatomyProfiles, part: string, level: Level, performer: AnatomyProfilesPerformer): RuleFor {
  const hits = profiles.rules.filter((rule) => rule.part === part && rule.levels.includes(level) && rule.performers.includes(performer));
  const rule = hits[0];
  if (hits.length !== 1 || !rule) return { _tag: "RuleDefect", found: hits.length, part, level, performer };
  return { _tag: "Rule", rule };
}

/** A profile outcome other than required, as the reason a cell cites. required has no reason. */
const profileReason = (rule: Rule): Reason | null => {
  switch (rule.outcome) {
    case "required": return null;
    case "inherited":
    case "not-at-level":
    case "person-performs":
      return { kind: rule.outcome, rule: rule.id };
    default: {
      const never: never = rule.outcome;
      return never;
    }
  }
};

const switchedReason = (off: SwitchedOff): Reason =>
  off.by === "departments" ? { kind: "switched-off", by: "departments" } : { kind: "switched-off", by: "decision", decision: off.decision };

/** The lowest member state. members is not empty. */
const lowestMember = (members: readonly Member[]): MemberState => {
  let best = rankOf("verified") ?? 0;
  let state: MemberState = "verified";
  for (const member of members) {
    const rank = rankOf(member.state);
    if (rank !== null && rank < best) {
      best = rank;
      state = member.state;
    }
  }
  return state;
};

/** The cell for one part of one element on one layer. A coverage defect is returned, not thrown. */
export function cellOf(input: CellOfInput): Cell | RuleDefect {
  const found = ruleFor(input.profiles, input.part, input.level, input.performer);
  if (found._tag === "RuleDefect") return found;
  const members = input.members.map((member) => ({ id: member.id, state: member.state }));
  const head = { element: input.element, level: input.level, part: input.part, layer: input.layer };
  const reason = profileReason(found.rule);
  if (reason) return { ...head, state: "not-applicable", members, reason };
  if (input.off) return { ...head, state: "not-applicable", members, reason: switchedReason(input.off) };
  if (members.length === 0) return { ...head, state: "absent", members };
  return { ...head, state: lowestMember(members), members };
}

const COUNT_STATES: readonly CellState[] = [...STATE_ORDER, "not-applicable"];

const emptyCounts = (): Counts => {
  const counts = {} as Counts;
  for (const state of COUNT_STATES) counts[state] = 0;
  return counts;
};

/** A state at this rank, or complete when the rank is verified or past the order. */
const gradeAt = (rank: number): GradeName => {
  const state = STATE_ORDER[rank];
  if (state === "absent" || state === "declared" || state === "built") return state;
  return "complete";
};

/** The lowest applicable state, and a count of every state. Verified, and a layer with no applicable cell, grade complete. */
export function grade(cells: readonly Cell[]): Grade {
  const counts = emptyCounts();
  let low: number | null = null;
  for (const cell of cells) {
    counts[cell.state] += 1;
    const rank = rankOf(cell.state);
    if (rank === null) continue;
    if (low === null || rank < low) low = rank;
  }
  const verified = rankOf("verified");
  if (low === null || low === verified) return { grade: "complete", counts };
  return { grade: gradeAt(low), counts };
}

/** True when every cell is verified or not-applicable. An empty list is complete. */
export function complete(cells: readonly Cell[]): boolean {
  const verified = rankOf("verified");
  return cells.every((cell) => {
    const rank = rankOf(cell.state);
    return rank === null || rank === verified;
  });
}

/** Where a grade sits. complete is one step above verified, still read off STATE_ORDER. */
const gradeRank = (name: GradeName): number => name === "complete" ? STATE_ORDER.length : (rankOf(name) ?? 0);

/**
 * A parent's grade is the lowest of its own and its children's. It is complete only when it and every child are.
 */
export function rollUp(own: { grade: GradeName }, children: readonly { grade: GradeName }[]): Roll {
  let lowest = own.grade;
  for (const child of children) if (gradeRank(child.grade) < gradeRank(lowest)) lowest = child.grade;
  const everyChild = children.every((child) => child.grade === "complete");
  return { grade: lowest, complete: own.grade === "complete" && everyChild };
}
