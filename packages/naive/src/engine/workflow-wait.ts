// A person's step in the observed runner: the run waits for that person instead of stepping over them
// (docs/design/models/workflow-run/WorkflowWait.tla, the pilot row of the design's gap table, EE-227).
//
// A step whose engine is person is nobody's to run but the person's. With --wait the runner files one
// decision for the step, keyed by the run and the step (waitDecisionId), and then suspends the run on a
// DurableDeferred of the same key (effect/workflow/DurableDeferred, driven in
// packages/naive/src/engine/workflow-run.ts). The person answers the decision in their own time, and the
// answer carries the step's status: done, skip, or not needed for a step to consider.
//
// Two rules keep it honest, and the model carries an invariant for each (nobody has run it through TLC
// yet, and the model file says so):
//   answer first   before it waits, and on every replay, the runner reads the decision record. A person
//                  who answered while the process was down is seen without the deferred, which is what
//                  makes the memory engine resume at all, since nothing of its state outlives a process.
//   a person only  the wait point is completed only from a decision a person answered, and only a person
//                  answers a decision (EE-058). An agent can file the question and carry the run on after
//                  the answer; it can never be the answer.

import { Effect, Schema } from "effect";
import { openRuns } from "../core/effect/durable.ts";
import { CannotRun, type NaiveError } from "../core/effect/errors.ts";
import { readJson } from "../core/effect/fs.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { decisionFile, propose } from "./decisions.ts";
import { workflowsOf, type DueWorkflow } from "./due.ts";
import type { Step, StepStatus } from "./run-proof.ts";

/** A person's step the run waits on: the decision that asks it, and what it offers them. */
export type Waiting = { run: string; workflow: string; for?: string; step: string; decision: string; question: string; options: string[] };

/** A person's answer on a step's decision: the answer, the person who approved it and when. */
export type Answered = { answer: string; by: string; at: string };

/** The fields a completed wait point carries back into the run. */
export const answerFields = { answer: Schema.String, by: Schema.String, at: Schema.String };

/** The name of one step's wait point. The run is the workflow execution, so the pair (run, step) keys it. */
export const waitName = (step: string): string => `person/${step}`;

/**
 * The id of the decision that asks a person to do one step of one run. Derived from the workflow, the step
 * and the run, never minted per attempt, so a run that waits again asks the same question and a later run
 * asks a new one. Pure.
 */
export const waitDecisionId = (flow: Pick<DueWorkflow, "function" | "id">, step: string, run: string): string =>
  `step-${flow.function}-${flow.id}-${step}-${run}`.toLowerCase().replace(/[^a-z0-9-]+/g, "-").replace(/^-+|-+$/g, "");

/** What a step's decision offers: a step to consider may also be judged not needed against its own when. */
export const waitOptions = (step: Step): string[] => (step.consider ? ["done", "skip", "not-needed"] : ["done", "skip"]);

/** Every step of the workflow that is a person's. Pure. */
export const personSteps = (flow: DueWorkflow): Step[] => (flow.steps ?? []).filter((s) => s.engine === "person");

/** The question one step asks its person, and the note under it. Pure. */
export function waitQuestion(flow: DueWorkflow & { goal?: string }, step: Step, run: string, about?: string | null): { question: string; note: string } {
  const options = waitOptions(step);
  return {
    question: `Step ${step.id} of ${flow.function}/${flow.id} is yours: ${step.do}`,
    note: [
      `Run ${run} of ${flow.function}/${flow.id}, "${flow.title}", waits on this step${flow.goal ? `, whose goal is: ${flow.goal}` : ""}.`,
      about ?? "",
      step.activity ? `It performs APQC ${step.activity}.` : "",
      step.skill ? `Its skill is ${step.skill}.` : "",
      step.consider ? `It is a step to consider: ${step.consider.why} Do it when ${step.consider.when}` : "",
      `No agent runs it. Answer done once you have done it, skip to leave it out${options.includes("not-needed") ? ", or not-needed when its when does not hold for this business" : ""}. The run carries on from this step when you have answered: naive workflow resume ${run}.`,
      `Records you write for this step count as its evidence only when you write them under the session run:${run}/${step.id} (MENTURA_SESSION), as proof of work asks (EE-227).`,
    ].filter(Boolean).join("\n\n"),
  };
}

/** A decision record, as far as a waiting step reads it. */
type Asked = { status?: unknown; answer?: unknown; question?: unknown; options?: unknown; provenance?: { approved_by?: unknown; approved_at?: unknown; drafted_by?: { id?: unknown } } };

/** The decision a step waits on as it stands, or null while this run has filed none. */
const askedRecord = Effect.fnUntraced(function* (dir: string, id: string): Effect.fn.Return<Asked | null, NaiveError, "naive/VentureFs"> {
  const file = yield* Effect.try({ try: () => decisionFile(dir, id), catch: (cause) => new CannotRun({ message: `cannot look for the decision ${id} in ${dir}`, cause }) });
  if (!file) return null;
  return (yield* readJson(ventureFile(dir, file))) as Asked;
});

/** A person's answer on a decision, or null while it is open, deferred, withdrawn or not filed at all. */
export const answerOf = Effect.fnUntraced(function* (dir: string, id: string): Effect.fn.Return<Answered | null, NaiveError, "naive/VentureFs"> {
  const d = yield* askedRecord(dir, id);
  if (d === null || d.status !== "decided") return null;
  return { answer: typeof d.answer === "string" ? d.answer : "", by: typeof d.provenance?.approved_by === "string" ? d.provenance.approved_by : "", at: typeof d.provenance?.approved_at === "string" ? d.provenance.approved_at : "" };
});

/** The status of a decision a step waits on, for a report: open, decided, deferred, withdrawn or none. */
export const askedState = Effect.fnUntraced(function* (dir: string, id: string): Effect.fn.Return<string, NaiveError, "naive/VentureFs"> {
  const d = yield* askedRecord(dir, id);
  if (d === null) return "none";
  return typeof d.status === "string" ? d.status : "open";
});

/**
 * Files the decision one person's step asks, or reuses the one this run already filed: the id is derived
 * from the run and the step, so this is the same question however often the run is picked up again, which
 * is what keeps one question per run and step however often the run is replayed. The runner's role is the
 * drafter; only a person answers it.
 */
export const askPerson = Effect.fnUntraced(function* (dir: string, flow: DueWorkflow & { goal?: string }, step: Step, run: string, actor: string, subject?: string, about?: string | null): Effect.fn.Return<Waiting, CannotRun> {
  const decision = waitDecisionId(flow, step.id, run);
  const options = waitOptions(step);
  const { question, note } = waitQuestion(flow, step, run, about);
  const filed = yield* Effect.try({
    try: () => (decisionFile(dir, decision) ? null : propose(dir, { id: decision, question, note, options }, { agentId: actor, via: "cli" })),
    catch: (cause) => new CannotRun({ message: `cannot ask ${step.id} of run ${run}`, cause }),
  });
  if (filed && !filed.ok) return yield* new CannotRun({ message: `cannot ask ${step.id} of run ${run}: ${filed.error}` });
  return { run, workflow: `${flow.function}/${flow.id}`, ...(subject ? { for: subject } : {}), step: step.id, decision, question, options };
});

/**
 * The step's status from the person's answer. done is theirs to claim; proof of work still asks for the
 * records under the step's session, so a step answered done with nothing written stays unproven, as a
 * step the agent only talked about does. Pure.
 */
export function answerStatus(step: Step, w: Pick<Waiting, "decision">, a: Answered): { status: StepStatus; why: string } {
  const who = `${a.by || "a person"} answered ${a.answer || "nothing"} on ${w.decision}${a.at ? ` at ${a.at}` : ""}`;
  if (a.answer === "done") return { status: "done", why: `${who}, so the run carried on from this step` };
  if (a.answer === "skip") return { status: "skipped", why: `${who}, so the step is left out of this run` };
  if (a.answer === "not-needed" && step.consider) return { status: "not-needed", why: `${who}: its when does not hold for this business` };
  return { status: "skipped", why: `${who}, which is not one of ${waitOptions(step).join(", ")}, so the step is left out` };
}

/** A run still open with no line of its own: what it is, who started it, and the person's steps it waits on. */
export type RunInFlight = {
  run: string;
  workflow: string;
  for?: string;
  /** When the run was opened, as the open run file records it, or "" for one opened before that was kept. */
  opened: string;
  /** The role the runner acted as, read from the drafter of the first decision it filed, or "" when none is filed. */
  by: string;
  waiting: { step: string; decision: string; status: string }[];
};

/**
 * The runs of this venture in flight: the open runs in `.naive/durable-runs/` that have written no run line, with
 * the person's steps each one waits on. A waiting run has no line by design, because a line is written only once
 * every step has a result (the model's HonestRunRecorded in docs/design/models/workflow-run/WorkflowWait.tla), so
 * the open run is the only thing that says the run exists, which is why it is read from there.
 *
 * A child run is left out: it is held under `child:<its id>`, which names no workflow, and a child is picked up
 * with its parent (reading a waiting child from its parent's run is not built).
 */
export const runsInFlight = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<RunInFlight[], NaiveError, "naive/VentureFs"> {
  const open = (yield* openRuns(dir, "workflows")).filter((r) => !r.name.startsWith("child:"));
  if (!open.length) return [];
  const flows = new Map((yield* workflowsOf(dir)).map((w) => [`${w.function}/${w.id}`, w]));
  const out: RunInFlight[] = [];
  for (const r of open) {
    const [key, subject] = r.name.split("#");
    const flow = flows.get(key as string);
    const waiting: RunInFlight["waiting"] = [];
    let by = "";
    for (const s of flow ? personSteps(flow) : []) {
      const decision = waitDecisionId(flow as DueWorkflow, s.id, r.id);
      const asked = yield* askedRecord(dir, decision);
      if (asked === null) continue;
      const drafted = asked.provenance?.drafted_by?.id;
      if (!by && typeof drafted === "string") by = drafted;
      const status = typeof asked.status === "string" ? asked.status : "open";
      if (status !== "decided") waiting.push({ step: s.id, decision, status });
    }
    out.push({ run: r.id, workflow: key as string, ...(subject ? { for: subject } : {}), opened: r.opened ?? "", by, waiting });
  }
  return out;
});
