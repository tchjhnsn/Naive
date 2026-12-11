// A step that calls another workflow (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, the gap table row
// "subgraphs", and the checked model docs/design/models/workflows-as-effect/RunPlus.tla).
//
// `calls` on a step names another function workflow, `<function>/<workflow>`. The runner starts it as a child run of
// its own, under the id the parent run and the step derive (`childRunId` in packages/naive/src/engine/run-proof.ts),
// and waits on the child's end state. One child to a step is the `one-child-per-step` guard on the workflow run kind
// (packages/naive/src/engine/kinds/workflow-run.ts), and the derived id is what makes that hold across a crash.
//
// This file is the pure reading of the calls a workflow makes, which check-functions.ts refuses on:
//
//   callsOf(steps)              the workflows those steps call, in step order
//   callProblems(flows)         a call that names no workflow, a call to itself, a cycle, a called workflow that runs
//                               once per subject, a calling step that is not a code step or that writes records
//
// Nothing here reads a venture, a clock or a model. The runner is packages/naive/src/engine/workflow-run.ts.

/** A workflow as this reads it: enough of a function workflow to see what it calls. */
export type Calling = {
  readonly subject?: unknown;
  readonly steps?: readonly { readonly id?: string; readonly engine?: string; readonly calls?: string; readonly writes?: readonly string[] }[];
};
/** One problem, named by the workflow it belongs to, in the shape check-functions.ts reports. */
export type CallProblem = { readonly workflow: string; readonly error: string };

/** The workflows these steps call, in step order, with repeats kept. Pure. */
export const callsOf = (flow: Calling): readonly string[] =>
  (flow.steps ?? []).flatMap((s) => (typeof s.calls === "string" && s.calls ? [s.calls] : []));

/** The first path from `key` back to itself through calls, or null when there is none. Pure. */
function cycleFrom(key: string, flows: ReadonlyMap<string, Calling>): readonly string[] | null {
  const walk = (at: string, path: readonly string[]): readonly string[] | null => {
    for (const next of callsOf(flows.get(at) ?? {})) {
      if (next === key) return [...path, next];
      if (path.includes(next) || !flows.has(next)) continue;
      const found = walk(next, [...path, next]);
      if (found) return found;
    }
    return null;
  };
  return walk(key, [key]);
}

/**
 * What every workflow's calls must hold, as sentences for check-functions.ts, empty when they do. A call names a
 * workflow the framework ships, never the workflow itself and never one that calls back round to it, because a run
 * that called itself would never end. A called workflow runs once for the business and not once per subject, since
 * nothing names a subject for a child. A calling step is a code step that writes nothing of its own: its work is the
 * child's, and its own result is nothing to record. Pure.
 */
export function callProblems(flows: ReadonlyMap<string, Calling>): readonly CallProblem[] {
  const out: CallProblem[] = [];
  for (const [key, flow] of flows) {
    for (const s of flow.steps ?? []) {
      const called = typeof s.calls === "string" ? s.calls : null;
      if (called === null) continue;
      const step = String(s.id);
      if (s.engine !== "code") out.push({ workflow: key, error: `step ${step} calls ${called} and is a ${String(s.engine)} step; a step that calls another workflow is a code step, because the child run does the work` });
      if (s.writes?.length) out.push({ workflow: key, error: `step ${step} calls ${called} and writes ${s.writes.join(", ")}; a calling step records nothing of its own, and the child run's line holds its evidence` });
      if (called === key) { out.push({ workflow: key, error: `step ${step} calls ${key}, the workflow it is a step of; a run that called itself would never end` }); continue; }
      const child = flows.get(called);
      if (!child) { out.push({ workflow: key, error: `step ${step} calls ${called}, which is no function workflow` }); continue; }
      if (child.subject) out.push({ workflow: key, error: `step ${step} calls ${called}, which runs once per subject; nothing names a subject for a child run, so it cannot be called` });
    }
    const cycle = cycleFrom(key, flows);
    if (cycle) out.push({ workflow: key, error: `its calls come back round to it (${cycle.join(" calls ")}); a run that called itself would never end` });
  }
  return out;
}
