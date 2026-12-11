// `naive runs show <run>` (EE-227, build item 9 of docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md): one
// run, shown three ways.
//
//   1. The workflow-run kind's chart, as mermaid from its own table (engine/kinds/workflow-run.ts), with the state
//      the run is in marked. The chart is read from the table, never written out by hand, so a move added to the
//      kind shows here without another edit.
//   2. Each step with its result, the engine that settled it and why, and its evidence: the provenance lines it
//      wrote, by hash, and the judge answer line a judge step cites.
//   3. The run's children, when a run has any.
//
//   node packages/naive/src/engine/run-show.ts <venture dir> <run id> [--json]
//
// It is pure over what run proof already reads: `runShow`, `runChart` and `childrenOf` take the checked run
// (run-proof.ts), the run's own line and the other lines of the run log, and return the whole report without
// reading a file. `showRun` is the one Effect here, and its reads are run proof's own (`verifyRunById`, `readRuns`).
// Nothing writes. The verdict on each step, and the run's state, stay run-proof's and the kind's: this file lays
// them out and decides neither.
//
// Not built: no run log line names a parent run yet, so `childrenOf` finds children only by the derived id the design
// gives a child run, `<parent run>/<step>`, and by a `parent` field on the line for when one lands. A venture whose
// runs have neither shows no children, which is what every venture shows today.

import { Effect } from "effect";
import type { NaiveError } from "../core/effect/errors.ts";
import { runMain } from "../core/effect/run.ts";
import { readRuns, type WorkflowRun } from "./due.ts";
import { workflowRun, type RunState } from "./kinds/workflow-run.ts";
import { verifyRunById, type RunCheck, type StepCheck, type StepResult, type StepVerdict } from "./run-proof.ts";

/** One step as the report shows it: run proof's verdict, the result the run line recorded, and the evidence for both. */
export interface ShownStep {
  readonly step: string;
  readonly verdict: StepVerdict;
  readonly required: boolean;
  /** What the run line said the step did, or null when the line recorded no result for it. */
  readonly status: StepResult["status"] | null;
  /** What ran the step and why (EE-254, EE-256), or null on a run recorded before engines or by hand. */
  readonly engine: StepResult["engine"] | null;
  /** The reason a step gives for not needing doing, having nothing to record, or being left out. */
  readonly why: string | null;
  /** The provenance lines the step wrote, by hash, with what each one wrote. */
  readonly evidence: StepCheck["evidence"];
  /** A judge step's answer line in .naive/judge-answers.jsonl, by hash, with its site and call. */
  readonly judged: StepResult["judged"] | null;
  /** What run proof could not accept. */
  readonly problems: readonly string[];
}

/** A run started under another run. */
export interface ShownChild {
  readonly run: string;
  readonly workflow: string;
  /** The step of the parent that started it, when the id says so (`<parent run>/<step>`). */
  readonly step: string | null;
  readonly outcome: WorkflowRun["outcome"];
  readonly at: string;
}

/** One run, laid out. */
export interface RunReport {
  readonly run: string;
  readonly workflow: string;
  readonly for: string | null;
  readonly at: string;
  readonly by: string;
  readonly observed: boolean;
  readonly verdict: RunCheck["verdict"];
  readonly state: RunCheck["state"];
  /** The workflow-run kind's chart, as mermaid, with the state the run is in marked. */
  readonly chart: string;
  readonly steps: readonly ShownStep[];
  readonly children: readonly ShownChild[];
  readonly problems: readonly string[];
}

/**
 * The workflow-run kind's chart as mermaid, read from its table, with `now` marked. Pure. A move whose `to` is
 * `same` is drawn as a loop on each state it holds from, and every absorbing state ends the chart.
 */
export function runChart(now: RunState | null, kind = workflowRun): string {
  const out = ["stateDiagram-v2", `    [*] --> ${kind.initial.s}`];
  for (const move of kind.moves) {
    for (const from of Array.isArray(move.from) ? move.from : [move.from]) {
      const guards = move.when?.length ? ` [${move.when.join(", ")}]` : "";
      out.push(`    ${from} --> ${move.to === "same" ? from : move.to}: ${move.on}${guards}`);
    }
  }
  for (const [state, spec] of Object.entries(kind.states)) if (spec.absorbing) out.push(`    ${state} --> [*]`);
  if (now !== null && now in kind.states) {
    out.push("    classDef now stroke-width:3px", `    class ${now} now`, `    note right of ${now} : the run is here`);
  }
  return out.join("\n");
}

/**
 * The runs started under one run. Pure. A child's id is `<parent run>/<step>` (the design), and a line may also name
 * its `parent` outright once the run log carries one. Neither today, so this is empty for every venture.
 */
export function childrenOf(run: string, lines: readonly WorkflowRun[]): readonly ShownChild[] {
  const prefix = `${run}/`;
  return lines
    .filter((l) => l.run !== run && (l.run?.startsWith(prefix) === true || (l as { parent?: unknown }).parent === run))
    .map((l): ShownChild => ({
      run: l.run as string,
      workflow: l.workflow,
      step: l.run?.startsWith(prefix) === true ? l.run.slice(prefix.length) : null,
      outcome: l.outcome,
      at: l.at,
    }));
}

/** One run laid out, from what run proof read. Pure. */
export function runShow(check: RunCheck, line: WorkflowRun | undefined, lines: readonly WorkflowRun[]): RunReport {
  const results = new Map((line?.results ?? []).map((r) => [r.step, r]));
  return {
    run: check.run,
    workflow: check.workflow,
    for: check.for ?? null,
    at: check.at,
    by: check.by,
    observed: check.observed,
    verdict: check.verdict,
    state: check.state,
    chart: runChart(check.state.s),
    steps: check.steps.map((s): ShownStep => {
      const r = results.get(s.step);
      return {
        step: s.step, verdict: s.verdict, required: s.required, status: r?.status ?? null, engine: r?.engine ?? null,
        why: s.why, evidence: s.evidence, judged: r?.judged ?? null, problems: s.problems,
      };
    }),
    children: childrenOf(check.run, lines),
    problems: check.problems,
  };
}

const OK = new Set<StepVerdict>(["proven", "considered", "reasoned"]);
const mark = (v: StepVerdict): string => (OK.has(v) ? "✓" : v === "skipped" || v === "missing" ? "○" : "✗");
const engineText = (e: StepResult["engine"] | null): string => (!e ? "" : `, ${e.declared} by ${e.by}${e.why ? ` (${e.why})` : ""}`);

/** The report as a person reads it. Pure. */
export function runReportText(r: RunReport): string {
  const head = `${r.verdict === "verified" ? "verified" : r.verdict === "not-finished" ? "not finished" : "NOT VERIFIED"}  ${r.workflow}${r.for ? ` for ${r.for}` : ""}  run ${r.run}  ${r.at.slice(0, 16)}  by ${r.by}${r.observed ? " (observed)" : " (reported)"}`;
  const state = `state ${r.state.s}${r.state.waiting.length ? ` on ${r.state.waiting.join(", ")}` : ""}${r.state.failed ? ` at ${r.state.failed}` : ""}`;
  const steps = r.steps.flatMap((s) => [
    `  ${mark(s.verdict)} ${s.step}: ${s.verdict}${s.status ? ` (${s.status})` : ""}${engineText(s.engine)}${s.required ? "" : ", to consider"}`,
    ...(s.why ? [`      why: ${s.why}`] : []),
    ...s.evidence.map((e) => `      wrote ${e.route ?? e.entity ?? "?"}${e.activity ? ` (${e.activity})` : ""}  line ${e.hash.slice(0, 12)}${e.held ? "  held for a person" : ""}`),
    ...(s.judged ? [`      judged ${s.judged.site}: ${s.judged.call}  answer line ${s.judged.line.slice(0, 12)}`] : []),
    // A step whose line said it was done and left nothing behind is the one worth naming; a step that was skipped or
    // had nothing to record says why above, and a problem that only repeats that why is not printed twice.
    ...(s.status === "done" && !s.evidence.length && !s.judged ? ["      no evidence"] : []),
    ...s.problems.filter((p) => !s.why || !p.endsWith(s.why)).map((p) => `      ${p}`),
  ]);
  return [
    head,
    state,
    "",
    "```mermaid",
    r.chart,
    "```",
    "",
    "steps",
    ...(steps.length ? steps : ["  none recorded"]),
    ...(r.steps.length ? [] : r.problems.map((p) => `  ${p}`)),
    "",
    "child runs",
    ...(r.children.length ? r.children.map((c) => `  ${c.run}  ${c.workflow}${c.step ? `  from ${c.step}` : ""}  ${c.outcome}  ${c.at.slice(0, 16)}`) : ["  none"]),
  ].join("\n");
}

/** One run of a venture, laid out. The reads are run proof's own. */
export const showRun = Effect.fnUntraced(function* (dir: string, id: string): Effect.fn.Return<RunReport, NaiveError, "naive/VentureFs"> {
  const check = yield* verifyRunById(dir, id);
  const lines = yield* readRuns(dir);
  return runShow(check, lines.filter((l) => l.run === check.run).at(-1), lines);
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const [dir, id] = args.filter((a) => !a.startsWith("--"));
  if (!dir || !id) {
    console.error("usage: node packages/naive/src/engine/run-show.ts <venture dir> <run id> [--json]");
    process.exit(2);
  }
  await runMain(Effect.gen(function* () {
    const report = yield* showRun(dir, id);
    console.log(args.includes("--json") ? JSON.stringify(report, null, 2) : runReportText(report));
  }));
}
