// Outcomes of surfaced signals: what a person made of each signal a record surfaced to them, and the inverse
// propensity estimate that scores a candidate recipe on them (everything-ecosystem docs/design/
// AUTORESEARCH_RECORDS_2026-11-06.md, "Noise stored beside the record", optional probes, build plan item 10).
//
//   standingOutcomes(known)                 the outcome that stands per record and signal: a person's probe-outcome
//                                           signal that nothing withdrew, the latest by observed time
//   loggedOf(doc, outcomes)                 one receptions file as ipwEstimate's logged receptions
//   recordOutcome(dir, input)               a person records an outcome: a probe-outcome signal in the local library
//   estimateProbes(dir, pattern, candidate) the candidate's and the live recipe's estimates from the logged receptions
//
// An outcome is a person's signal of type probe-outcome (packages/naive/library/packages/evidence/signals/types/) in
// the venture's local library, so it is settled by the rule every claim is settled by: only a local signal whose
// provenance line is a person's counts (loadSignals in eval-set.ts), and an agent's counts for nothing. recordOutcome
// also refuses an acting agent before it writes. Reception files are the projector's, so an outcome never goes into
// one. The outcome is one immutable event: a person changes it by recording it again, which supersedes the one that
// stood, and the signal library's withdrawal rule decides which stands, so it has no lifecycle of its own to model.
//
// The command, behind `naive recipes outcome` and `naive recipes estimate`:
//   node packages/naive/src/engine/recipes/probe-outcomes.ts <venture dir> outcome <record> <signal> <0..1> --by <person> [--json]
//   node packages/naive/src/engine/recipes/probe-outcomes.ts <venture dir> estimate <pattern> --candidate <file> [--json]
import { Effect } from "effect";
import { CannotRun, NotFound, Refused, type NaiveError } from "../../core/effect/errors.ts";
import { readJson, VentureFs } from "../../core/effect/fs.ts";
import { runMain } from "../../core/effect/run.ts";
import { actingAgent, agentFromEnv } from "../../core/provenance.ts";
import { ventureFile } from "../../core/venture-paths.ts";
import { nowIso } from "../../platform/clock.ts";
import { writeRecordEffect } from "../../store/record-write.ts";
import { buildSignal, fill, LOCAL_ROOT, slug, withdraw } from "../signals.ts";
import { loadSignals } from "./eval-set.ts";
import type { Known } from "./outcomes.ts";
import { WHOLE, lintSubjects, recipeInput, timeMs } from "./outcomes.ts";
import { ipwEstimate, propensity } from "./probes.ts";
import type { Estimate, Logged } from "./probes.ts";
import { collectionOf, factsAsOf, projectedPatterns, subjectIn } from "./render.ts";
import { recipeExports, runRecipes } from "./sandbox.ts";
import type { Reception, SignalType } from "../../records/types/records.d.ts";

export const OUTCOME_TYPE = "probe-outcome";
const TYPE_FILE = new URL("../../../library/packages/evidence/signals/types/probe-outcome/1.0.0.signal.json", import.meta.url).pathname;

/** What a person made of one surfaced signal at one record, and the signal that says so. */
export type Outcome = { readonly record: string; readonly signal: string; readonly outcome: number; readonly producer: string; readonly observed: string; readonly id: string };
const keyOf = (record: string, signal: string) => `${record}\n${signal}`;
const receptionFile = (record: string) => record.replace(/\.json$/, ".reception.json");

/**
 * The outcome that stands for each record and signal (keyed "<record>\n<signal>"): of the probe-outcome signals a
 * person wrote in the local library, those no other person's signal retracted or superseded, the latest by observed
 * time, then id. A producer's or an agent's outcome is never read, and cannot withdraw a person's.
 */
export function standingOutcomes(known: readonly Known[]): Map<string, Outcome> {
  const mine = known.filter((k) => k.by === "person" && k.signal.type.startsWith(`${OUTCOME_TYPE}@`));
  const withdrawn = withdraw(mine.map((k) => ({ signal: k.signal, library: k.library }))).withdrawn;
  const out = new Map<string, Outcome>();
  const order = [...mine].sort((a, b) => timeMs(a.signal.observed) - timeMs(b.signal.observed) || (a.signal.id < b.signal.id ? -1 : 1));
  for (const k of order) {
    const p = k.signal.props as { record?: unknown; signal?: unknown; outcome?: unknown };
    if (k.signal.retracts || withdrawn.has(k.signal.id) || typeof p.record !== "string" || typeof p.signal !== "string" || typeof p.outcome !== "number") continue;
    out.set(keyOf(p.record, p.signal), { record: p.record, signal: p.signal, outcome: p.outcome, producer: k.signal.producer, observed: k.signal.observed, id: k.signal.id });
  }
  return out;
}

/**
 * One receptions file as ipwEstimate's logged receptions, each with the outcome that stands for it when it was
 * surfaced (salient, or noise the venture probed) and null otherwise. Each `signal` is "<record>\n<signal>", so the
 * receptions of several records go into one estimate without two records' receptions of one signal meeting.
 */
export function loggedOf(doc: Pick<Reception, "record" | "receptions">, outcomes: ReadonlyMap<string, Outcome>): Logged[] {
  return doc.receptions.map((r) => {
    const signal = keyOf(doc.record, r.signal);
    const surfaced = propensity({ signal, kind: r.kind, ...(r.probe ? { probe: r.probe } : {}) }) > 0;
    return { signal, kind: r.kind, ...(r.probe ? { probe: r.probe } : {}), outcome: surfaced ? outcomes.get(signal)?.outcome ?? null : null };
  });
}

export type OutcomeInput = { readonly record: string; readonly signal: string; readonly outcome: number; readonly by?: string; readonly now?: string };
export type Recorded = { readonly signal: string; readonly file: string; readonly supersedes: string | null };

const loadKnown = (dir: string) => Effect.tryPromise({
  try: () => loadSignals(dir),
  catch: (cause) => new CannotRun({ message: `the signal libraries of ${dir} cannot be read`, cause }),
});

/**
 * A person records what they made of a signal a record surfaced to them: a probe-outcome signal in the venture's
 * local library, logged in provenance as theirs, with its day log line. It refuses when no person is named, when an
 * agent is acting, an outcome outside 0 to 1, a record with no receptions file, and a signal the record did not
 * surface (no reception, or noise nobody probed: nobody was shown it). An outcome that already stands for the record
 * and signal is superseded by the new one.
 */
export const recordOutcome = Effect.fn("recordOutcome")(function* (dir: string, o: OutcomeInput): Effect.fn.Return<Recorded, NaiveError, "naive/VentureFs"> {
  if (!o.by) return yield* new Refused({ rule: "person-only", message: "an outcome is a person's: name them with --by <person>" });
  const agent = actingAgent(o.by);
  if (agent) return yield* new Refused({ rule: "person-only", message: `an agent (${agent}) is acting: only a person records what they made of a signal` });
  if (!(typeof o.outcome === "number" && o.outcome >= 0 && o.outcome <= 1)) return yield* new Refused({ rule: "outcome-range", message: `the outcome is a number from 0 to 1, not ${String(o.outcome)}` });
  const pattern = projectedPatterns().find((p) => subjectIn(p, o.record.replace(/\.json$/, "")) !== null);
  const subject = pattern ? subjectIn(pattern, o.record.replace(/\.json$/, "")) : null;
  if (!pattern || !subject) return yield* new Refused({ rule: "not-surfaced", message: `${o.record} is no record a recipe renders` });
  const fs = yield* VentureFs;
  const docFile = ventureFile(dir, receptionFile(o.record));
  if (!(yield* fs.exists(docFile))) return yield* new Refused({ rule: "not-surfaced", message: `${o.record} has no receptions file, so it surfaced nothing` });
  const doc = (yield* readJson(docFile)) as Reception;
  const reception = doc.receptions.find((r) => r.signal === o.signal);
  if (!reception) return yield* new Refused({ rule: "not-surfaced", message: `${o.record} heard no signal ${o.signal}` });
  if (propensity(reception) === 0) return yield* new Refused({ rule: "not-surfaced", message: `${o.signal} is noise at ${o.record} that nobody probed, so nobody was shown it` });

  const type = (yield* readJson(TYPE_FILE)) as SignalType;
  const { known } = yield* loadKnown(dir);
  const standing = standingOutcomes(known).get(keyOf(o.record, o.signal)) ?? null;
  // The outcome is filed under the record's subject; a record of a pattern with no [id] folds every subject, so it
  // is filed under the surfaced signal's own.
  const about = subject === WHOLE ? known.find((k) => k.signal.id === o.signal)?.signal.subject : subject;
  if (!about) return yield* new Refused({ rule: "not-surfaced", message: `${o.signal} is in no library this venture reads` });
  const now = o.now ?? nowIso();
  const built = buildSignal(type, {
    props: { record: o.record, signal: o.signal, outcome: o.outcome }, subject: about, time: now.slice(0, 10), observed: now, producer: `local/${slug(o.by) || "person"}`,
    rating: { reliability: "C", credibility: 3 }, ...(standing ? { supersedes: standing.id } : {}),
  });
  if (built.ok === false) return yield* new Refused({ rule: "invalid-signal", message: built.error });
  const person = agentFromEnv("person", "cli", { id: o.by });
  const file = `${LOCAL_ROOT}/${built.path}`;
  yield* writeRecordEffect(dir, file, built.signal, { route: "knowledge/signal", activity: "create", agent: person, note: `outcome ${o.outcome} for signal ${o.signal} at ${o.record}` });
  const log = ventureFile(dir, `${LOCAL_ROOT}/log/${OUTCOME_TYPE}/${now.slice(0, 10)}.jsonl`);
  const before = (yield* fs.exists(log)) ? yield* fs.readText(log) : "";
  const line = JSON.stringify({ id: built.signal.id, subject: about, path: built.path, published: now });
  yield* writeRecordEffect(dir, `${LOCAL_ROOT}/log/${OUTCOME_TYPE}/${now.slice(0, 10)}.jsonl`, `${before}${line}\n`, { route: "knowledge/signal-log", activity: "write", agent: person, note: `published signal ${built.signal.id} in the local library` });
  return { signal: built.signal.id, file, supersedes: standing?.id ?? null };
});

export type ProbeEstimate = {
  readonly pattern: string;
  /** Receptions files read, and receptions in them. */
  readonly records: number;
  readonly receptions: number;
  /** Noise receptions the venture probed, and surfaced receptions with an outcome a person recorded. */
  readonly probed: number;
  readonly outcomes: number;
  readonly live: Estimate;
  readonly candidate: Estimate;
};

/** What a recipe surfaces at each receptions file's render: "<record>\n<signal>" for each salient reception. */
const surfacedBy = Effect.fn("surfacedBy")(function* (source: string, which: string, docs: readonly { doc: Reception; subject: string }[], known: readonly Known[], pattern: string, dir: string): Effect.fn.Return<Set<string>, NaiveError> {
  const ex = yield* Effect.tryPromise({ try: () => recipeExports(source), catch: (cause) => new CannotRun({ message: `the ${which} recipe cannot be read`, cause }) });
  if (!ex.ok) return yield* new Refused({ rule: "recipe-failed", message: `the ${which} recipe's exports cannot be read: ${ex.reason}` });
  const ranges = ex.output.hears.signals as string[];
  const facts = Object.fromEntries(Object.entries(ex.output.hears.facts ?? {}).filter((e): e is [string, string] => typeof e[1] === "string"));
  const inputs = docs.map(({ doc, subject }) => { const t = Date.parse(doc.as_of); return recipeInput(known, ranges, pattern, subject, t, factsAsOf(dir, facts, t)); });
  const results = yield* Effect.tryPromise({ try: () => runRecipes(source, inputs.map((input) => ({ input, knobs: null })), { subjects: lintSubjects(docs.map((d) => d.subject), inputs), signals: [...new Set(inputs.flatMap((i) => i.signals.map((s) => s.id)))] }), catch: (cause) => new CannotRun({ message: `the ${which} recipe cannot run`, cause }) });
  const out = new Set<string>();
  for (const [i, r] of results.entries()) {
    if (!r.ok) return yield* new Refused({ rule: "recipe-failed", message: `the ${which} recipe failed for ${docs[i].doc.record}: ${r.reason}` });
    for (const x of r.output.receptions) if (x.kind === "salient") out.add(keyOf(docs[i].doc.record, String(x.signal)));
  }
  return out;
});

/**
 * A candidate recipe's mean outcome against the live one's (<pattern>.recipe.ts), both estimated by ipwEstimate from
 * the receptions files the venture logged at the pattern and the outcomes people recorded. Each recipe runs in the
 * sandbox at each file's render, with the input the render gave (every heard signal observed by then, and the facts
 * as of then), and surfaces what it calls salient there. A recipe that does not run refuses the estimate.
 */
export const estimateProbes = Effect.fn("estimateProbes")(function* (dir: string, pattern: string, candidate: string): Effect.fn.Return<ProbeEstimate, NaiveError, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const liveFile = ventureFile(dir, `${pattern}.recipe.ts`);
  if (!(yield* fs.exists(liveFile))) return yield* new NotFound({ what: "live recipe", path: `${pattern}.recipe.ts` });
  const live = yield* fs.readText(liveFile);
  // A collection's receptions sit at each subject's record; a pattern with no [id] has one, at the pattern itself.
  const collection = collectionOf(pattern);
  const folder = collection === null ? null : ventureFile(dir, collection);
  const ids = folder === null ? [WHOLE] : (yield* fs.isDirectory(folder)) ? (yield* fs.list(folder)).filter((x) => /^[a-z0-9][a-z0-9-]*$/.test(x)).sort() : [];
  const docs: { doc: Reception; subject: string }[] = [];
  for (const subject of ids) {
    const f = ventureFile(dir, `${fill(pattern, subject)}.reception.json`);
    if (yield* fs.exists(f)) docs.push({ doc: (yield* readJson(f)) as Reception, subject });
  }
  const { known } = yield* loadKnown(dir);
  const outcomes = standingOutcomes(known);
  const logged = docs.flatMap(({ doc }) => loggedOf(doc, outcomes));
  const liveSet = yield* surfacedBy(live, "live", docs, known, pattern, dir);
  const candidateSet = yield* surfacedBy(candidate, "candidate", docs, known, pattern, dir);
  return {
    pattern, records: docs.length, receptions: logged.length,
    probed: logged.filter((r) => r.kind === "noise" && propensity(r) > 0).length,
    outcomes: logged.filter((r) => r.outcome !== null).length,
    live: ipwEstimate(logged, (s) => liveSet.has(s)),
    candidate: ipwEstimate(logged, (s) => candidateSet.has(s)),
  };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const [dir, cmd, ...rest] = process.argv.slice(2);
  const opt = (name: string): string | undefined => { const i = rest.indexOf(`--${name}`); return i >= 0 ? rest[i + 1] : undefined; };
  const json = rest.includes("--json");
  const valued = new Set(["--by", "--candidate"]);
  const args = rest.filter((a, i) => !a.startsWith("--") && !valued.has(rest[i - 1] ?? ""));
  const round = (x: number | null) => (x === null ? "none" : String(Math.round(x * 1e4) / 1e4));
  const usage = "usage: naive recipes outcome <record> <signal> <0..1> --by <person> [--json] | naive recipes estimate <pattern> --candidate <file> [--json]";
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    if (!dir || (cmd !== "outcome" && cmd !== "estimate")) return yield* new CannotRun({ message: usage });
    if (cmd === "outcome") {
      const [record, signal, value] = args;
      if (!record || !signal || value === undefined) return yield* new CannotRun({ message: usage });
      const r = yield* recordOutcome(dir, { record, signal, outcome: Number(value), by: opt("by") });
      console.log(json ? JSON.stringify(r, null, 2) : `recorded ${r.signal} (${r.file})${r.supersedes ? `, superseding ${r.supersedes}` : ""}`);
      return;
    }
    const [pattern] = args;
    const file = opt("candidate");
    if (!pattern || !file) return yield* new CannotRun({ message: usage });
    const fs = yield* VentureFs;
    const e = yield* estimateProbes(dir, pattern, yield* fs.readText(file));
    if (json) { console.log(JSON.stringify(e, null, 2)); return; }
    console.log(`${e.pattern}: ${e.records} receptions files, ${e.receptions} receptions, ${e.probed} probed, ${e.outcomes} with an outcome`);
    for (const [name, x] of [["live", e.live], ["candidate", e.candidate]] as const) console.log(`  ${name}  estimate ${round(x.estimate)}  normalized ${round(x.normalized)}  used ${x.used} of ${x.n}  effective sample ${round(x.ess)}`);
  });
  await runMain(program);
}
