// Parallel step groups in a function workflow (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, the gap table
// row "parallel branches and a join", and the checked model docs/design/models/workflows-as-effect/RunPlus.tla).
//
// A group is steps as data: the steps that carry one `group` id, and sit together in the list, run side by side, and
// the step after the group starts only when every step of the group has settled. Settled is what run proof calls
// proven, considered or reasoned (packages/naive/src/engine/run-proof.ts). The join itself is a guard on the workflow
// run kind (packages/naive/src/engine/kinds/workflow-run.ts, `group-joined`), so the rule is in the machine and the
// Lean tables get it; this file is the pure reading of the steps that the runner, the kind's fold and
// check-functions.ts all share, so none of the three can read a group differently.
//
//   blocksOf(steps)   the steps in the order they run: one block per group, one block per step outside a group
//   joinsOf(steps)    for each step, the step ids that must have settled before it starts
//   groupProblems()   what check-functions.ts refuses: a group of one, a group split apart, a person's step in one
//
// Nothing here reads a venture or a clock. The runner is packages/naive/src/engine/workflow-run.ts.

import type { FunctionWorkflow } from "../records/types/records.d.ts";

export type Step = FunctionWorkflow["steps"][number];
/** One piece of a workflow as it runs: a group's steps side by side, or one step on its own (`group` null). */
export type Block = { readonly group: string | null; readonly steps: readonly Step[] };

/**
 * The workflow's steps as blocks, in order. Steps that share a `group` id and are next to each other are one block;
 * every other step is a block of its own. A group id that comes back after a break makes a second block, which
 * `groupProblems` refuses, so the runner never has to guess what a split group means. Pure.
 */
export function blocksOf(steps: readonly Step[]): readonly Block[] {
  const out: Block[] = [];
  for (const s of steps) {
    const group = typeof s.group === "string" && s.group ? s.group : null;
    const last = out.at(-1);
    if (group !== null && last && last.group === group) out[out.length - 1] = { group, steps: [...last.steps, s] };
    else out.push({ group, steps: [s] });
  }
  return out;
}

/**
 * For each step, the ids that must have settled before it starts: the steps of the group before it, and nothing when
 * the block before it is not a group, because a run walks its blocks in order anyway. This is what the kind's
 * `group-joined` guard reads, and the model's JoinHolds. Pure.
 */
export function joinsOf(steps: readonly Step[]): ReadonlyMap<string, readonly string[]> {
  const out = new Map<string, readonly string[]>();
  const blocks = blocksOf(steps);
  blocks.forEach((b, i) => {
    const before = blocks[i - 1];
    const join = before && before.group !== null ? before.steps.map((s) => s.id) : [];
    for (const s of b.steps) out.set(s.id, join);
  });
  return out;
}

/** The steps of one group, wherever they sit in the list. Pure. */
const membersOf = (steps: readonly Step[], group: string): readonly Step[] => steps.filter((s) => s.group === group);

/**
 * What a workflow's groups must hold, as sentences for check-functions.ts, empty when they do. A group of one step
 * says nothing a plain step does not. A group split apart cannot run side by side, since the run walks its blocks in
 * order. A person's step waits for that person, so it is never one of several steps running at once. Pure.
 */
export function groupProblems(steps: readonly Step[]): readonly string[] {
  const out: string[] = [];
  const blocks = blocksOf(steps);
  const seen = new Set<string>();
  for (const b of blocks) {
    if (b.group === null) continue;
    if (seen.has(b.group)) {
      out.push(`the steps of group ${b.group} are not together (${membersOf(steps, b.group).map((s) => s.id).join(", ")}); a group runs side by side, so its steps sit next to each other`);
      continue;
    }
    seen.add(b.group);
    if (b.steps.length < 2) out.push(`group ${b.group} holds one step, ${b.steps[0]?.id}; a group is two or more steps that run side by side`);
    for (const s of b.steps) if (s.engine === "person") out.push(`step ${s.id} is a person's and sits in group ${b.group}; a person's step waits for that person, so it runs on its own`);
  }
  return out;
}
