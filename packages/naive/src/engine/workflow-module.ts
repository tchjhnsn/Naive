// A function workflow written as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
//
// The module is the source of truth: `workflow` holds the definition every reader of the JSON reads (checks, the
// element graph, the docs), and beside each step it may hold an Effect. A code step's body is a deterministic rule,
// and a step to consider may carry a test in code that says whether its `when` holds, so nothing judges a `when` by
// reading prose. The JSON beside the module is generated from it (scripts/workflow-json.ts, with a stale check).
//
// `group` puts two or more steps side by side: they carry one group id, the runner runs them at once, and the step
// after them waits for every one of them (packages/naive/src/engine/workflow-group.ts).
//
// `ruledStep` is what the observed runner (workflow-run.ts) asks before it hands a step to the agent: a test that
// does not hold settles the step as not needed, a code body settles it as nothing to record or fails it, each by
// rule, and a step with neither goes to its engine as before.

import { Effect } from "effect";
import { fileURLToPath } from "node:url";
import { CannotRun, type NaiveError } from "../core/effect/errors.ts";
import { VentureFs } from "../core/effect/fs.ts";
import type { FunctionWorkflow } from "../records/types/records.d.ts";
import type { StepResult } from "./run-proof.ts";

export type StepDefinition = FunctionWorkflow["steps"][number];
/** What a code body or a test is given: the business, the workflow and the run it belongs to, and the step. */
export type StepContext = { readonly dir: string; readonly workflow: string; readonly run: string; readonly step: string };
/** A code body's answer: the rule held, with what it found, or it did not, with why, which fails a required step. */
export type CodeResult = { readonly ok: boolean; readonly why: string };
export type CodeBody = (ctx: StepContext) => Effect.Effect<CodeResult, NaiveError, "naive/VentureFs">;
/** Whether a step to consider runs: the `when` decided in code, with the facts it read. */
export type Test = (ctx: StepContext) => Effect.Effect<{ readonly holds: boolean; readonly why: string }, NaiveError, "naive/VentureFs">;
/** One step as a builder makes it: its definition and, when it has them, its body and its test. */
export type BuiltStep = { readonly definition: StepDefinition; readonly body?: CodeBody; readonly test?: Test };
type Fields = Omit<StepDefinition, "id" | "engine" | "consider" | "group" | "calls">;

/**
 * A deterministic step: the body decides it, no agent runs it. The body is optional, because a step's engine says
 * what settles it and the rule in code is written later: a code step with no body goes to its engine, as every step
 * did before its module was written.
 */
export const code = (id: string, fields: Fields, body?: CodeBody): BuiltStep => ({ definition: made(id, "code", fields), ...(body ? { body } : {}) });
/** A step a model writes, run by the agent under the gate. */
export const generate = (id: string, fields: Fields): BuiltStep => ({ definition: made(id, "generate", fields) });
/** A step the judge answers through the judge seam (step-judge.ts). */
export const judge = (id: string, fields: Fields): BuiltStep => ({ definition: made(id, "judge", fields) });
/** A person's step: no agent runs it, so the run leaves it to a person. */
export const person = (id: string, fields: Fields): BuiltStep => ({ definition: made(id, "person", fields) });

/**
 * A step that runs another workflow as a child run (`calls`, `<function>/<workflow>`). The child's id is derived
 * from the parent run and this step, the parent waits on the child's end state, and the step itself writes nothing:
 * the work and its evidence are the child's own run (packages/naive/src/engine/workflow-run.ts, `callChild`).
 */
export const calls = (id: string, fields: Fields, workflow: string): BuiltStep =>
  ({ definition: { id, ...pick(fields), engine: "code", calls: workflow } });

/**
 * A parallel step group: the steps run side by side, and the step after them starts only when every one of them has
 * settled (packages/naive/src/engine/workflow-group.ts, and the `group-joined` guard on the workflow run kind). The
 * group's steps keep the order they are written in, which is the order their results are reported in.
 */
export const group = (id: string, steps: readonly BuiltStep[]): readonly BuiltStep[] =>
  steps.map((s) => {
    const { consider, ...head } = s.definition;
    return { ...s, definition: { ...head, group: id, ...(consider ? { consider } : {}) } };
  });

/** A step to consider, not required (EE-181). With a test, the runner settles it as not needed when the test does not hold. */
export const consider = (step: BuiltStep, c: { why: string; when?: string }, test?: Test): BuiltStep =>
  ({ ...step, definition: { ...step.definition, consider: { why: c.why, ...(c.when ? { when: c.when } : {}) } }, ...(test ? { test } : {}) });

/** A workflow module: the definition the JSON is generated from, and the bodies and tests by step id. */
export type WorkflowModule = {
  readonly definition: FunctionWorkflow;
  readonly bodies: ReadonlyMap<string, CodeBody>;
  readonly tests: ReadonlyMap<string, Test>;
};

export const workflow = (def: Omit<FunctionWorkflow, "steps"> & { steps: readonly (BuiltStep | readonly BuiltStep[])[] }): WorkflowModule => {
  const { steps: given, ...rest } = def;
  const steps = given.flatMap((s) => (Array.isArray(s) ? [...s] : [s as BuiltStep]));
  return {
    definition: inOrder({ ...rest, steps: steps.map((s) => s.definition) }, WORKFLOW_FIELDS) as unknown as FunctionWorkflow,
    bodies: new Map(steps.flatMap((s) => (s.body ? [[s.definition.id, s.body] as const] : []))),
    tests: new Map(steps.flatMap((s) => (s.test ? [[s.definition.id, s.test] as const] : []))),
  };
};

/** The JSON file's text for a module: two-space JSON and a final newline, the way the shipped files are written. */
export const definitionText = (m: WorkflowModule): string => `${JSON.stringify(m.definition, null, 2)}\n`;

/**
 * The step settled by rule, or null when the module holds no rule for it and its engine runs it. A test that does
 * not hold makes a step to consider not needed. A code body that holds is nothing to record, since a rule writes no
 * record, and one that does not hold carries `failed`, which stops the run at a required step.
 */
export const ruledStep = Effect.fn("ruledStep")(function* (m: WorkflowModule, ctx: StepContext, session: string) {
  const declared = m.definition.steps.find((s) => s.id === ctx.step)?.engine ?? "generate";
  const test = m.tests.get(ctx.step);
  if (test) {
    const t = yield* test(ctx);
    if (!t.holds) return { step: ctx.step, status: "not-needed", why: t.why, session, engine: { declared, by: "rule" } } as StepResult & { failed?: string };
  }
  const body = m.bodies.get(ctx.step);
  if (!body) return null;
  const r = yield* body(ctx);
  if (r.ok) return { step: ctx.step, status: "nothing-to-record", why: r.why, session, engine: { declared, by: "rule" } } as StepResult & { failed?: string };
  return { step: ctx.step, status: "skipped", why: r.why, session, engine: { declared, by: "rule" }, failed: r.why } as StepResult & { failed?: string };
});

/** This file's own extension, so a module is found as `.ts` in the repository and as `.mjs` in the compiled package. */
const EXT = import.meta.url.slice(import.meta.url.lastIndexOf("."));

/** Where a function workflow's module sits, beside its JSON: functions/<function>/workflows/<id>.ts. Pure. */
export const modulePath = (fn: string, id: string): string => fileURLToPath(new URL(`../functions/${fn}/workflows/${id}${EXT}`, import.meta.url));

/**
 * The workflow module of one function workflow, or null when the workflow is JSON alone. A module that exists and
 * does not load, or exports no workflow module, fails: a run must not quietly lose the rules its module holds.
 */
export const moduleOf = Effect.fn("moduleOf")(function* (fn: string, id: string) {
  const path = modulePath(fn, id);
  if (!(yield* (yield* VentureFs).exists(path))) return null;
  const mod = yield* Effect.tryPromise({ try: () => import(path) as Promise<{ default?: WorkflowModule }>, catch: (cause) => new CannotRun({ message: `cannot load the workflow module ${path}`, cause }) });
  if (!mod.default?.definition || !(mod.default.bodies instanceof Map)) return yield* new CannotRun({ message: `${path} exports no workflow module as its default` });
  return mod.default;
});

/**
 * The order the generated JSON keeps a workflow's own keys in, and a step's keys after `id`, `do` and `engine`.
 * One order for every workflow, so the JSON a module writes does not depend on how its literal was written. It is
 * the order the shipped files already held where they agreed: 398 of the 400 workflows and 2367 of the 2737 steps
 * kept their own key order when the modules were written (scripts/workflow-module.ts).
 */
export const WORKFLOW_FIELDS = ["id", "function", "process", "title", "goal", "measures", "subject", "trigger", "requires", "reads", "steps", "done_criteria"] as const;
export const STEP_FIELDS = ["judge", "requires", "skill", "activity", "ask", "writes", "raises"] as const;

/** `v` with the named keys first, in that order, then any other key it holds. A key with no value is left out. Pure. */
export function inOrder(v: Record<string, unknown>, keys: readonly string[]): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const k of keys) if (v[k] !== undefined) out[k] = v[k];
  for (const k of Object.keys(v)) if (!(k in out) && v[k] !== undefined) out[k] = v[k];
  return out;
}

/** One step's definition: its id, its sentence and its engine, then its other fields in the order above. Pure. */
function made(id: string, engine: StepDefinition["engine"], fields: Fields): StepDefinition {
  const { do: sentence, ...rest } = fields;
  return { id, do: sentence, engine, ...inOrder(rest as Record<string, unknown>, STEP_FIELDS) } as StepDefinition;
}
