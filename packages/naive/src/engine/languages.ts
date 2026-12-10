// `naive languages`: the language rubric (EE-189, packages/naive/src/functions/it/language-rubric.json) as a command.
//
//   naive languages [criteria] [--json]        each criterion with its weight, whether it is a gate, and its question
//   naive languages score <file.json> [--json] ranks a system's candidates with scoreLanguages
//   node packages/naive/src/engine/languages.ts <business dir> (criteria | --score <file>) --json
//                                              the routes it/languages and it/languages/score; the file is in the business
//
// The score file is { "system"?: string, "candidates": [{ "id", "language", "scores": { <criterion>: 0..4 } }],
// "weights"?: { <criterion>: number }, "must"?: { <criterion>: 0..4 } }. It reads only and writes nothing, and the
// ranking names no winner: a person decides. Scoring is pure in language-rubric.ts; this file reads the two files.
import { isAbsolute, join, relative, resolve } from "node:path";
import { Effect } from "effect";
import { CannotRun } from "../core/effect/errors.ts";
import type { NaiveError } from "../core/effect/errors.ts";
import { readJson } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import type { LanguageRubric } from "../records/types/records.d.ts";
import { scoreLanguages, type Candidate, type Ranking, type SystemOptions } from "./language-rubric.ts";

const root = new URL("../../../..", import.meta.url).pathname;
const RUBRIC = "packages/naive/src/functions/it/language-rubric.json";
const USAGE = "usage: naive languages [criteria | score <file.json>] [--json]";

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const isNumbers = (v: unknown): v is Record<string, number> => isObject(v) && Object.values(v).every((n) => typeof n === "number");

/** The system a score file describes, or why it cannot be read. */
export function parseSystem(v: unknown): { system: string | null, candidates: Candidate[], opts: SystemOptions } | string {
  if (!isObject(v) || !Array.isArray(v.candidates) || !v.candidates.length) return "the file needs a candidates list";
  const candidates: Candidate[] = [];
  for (const c of v.candidates) {
    if (!isObject(c) || typeof c.id !== "string" || typeof c.language !== "string" || !isNumbers(c.scores)) return "each candidate needs an id, a language and scores by criterion";
    candidates.push({ id: c.id, language: c.language, scores: c.scores });
  }
  for (const k of ["weights", "must"] as const) if (v[k] !== undefined && !isNumbers(v[k])) return `${k} must map criteria to numbers`;
  return {
    system: typeof v.system === "string" ? v.system : null, candidates,
    opts: { ...(v.weights ? { weights: v.weights as Record<string, number> } : {}), ...(v.must ? { must: v.must as Record<string, number> } : {}) },
  };
}

const line = (r: Ranking["results"][number]): string =>
  r.status === "ranked" ? `  ${r.rank}. ${r.language} (${r.id})  ${r.total.toFixed(3)}${r.tied ? "  tied" : ""}`
    : r.status === "ruled-out" ? `  ruled out: ${r.language} (${r.id})  ${r.ruled_out.map((s) => `${s.criterion} ${s.score} needs ${s.needs} (${s.why})`).join(", ")}`
      : `  incomplete: ${r.language} (${r.id})  not scored on ${r.unscored.join(", ")}`;

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  // The routes it/languages and it/languages/score call it as <business dir> criteria and <business dir> --score <file>,
  // and a score file named there is read from the business folder.
  const at = args.indexOf("--score");
  const scored = at < 0 ? undefined : args[at + 1];
  const words = args.filter((a, i) => a !== "--json" && !(at >= 0 && (i === at || i === at + 1)));
  const dir = words.length && words[0] !== "criteria" && words[0] !== "score" && (words.length > 1 || scored !== undefined) ? words.shift() : undefined;
  const [what = scored !== undefined ? "score" : "criteria", given, ...stray] = words;
  const file = scored !== undefined ? (given === undefined ? scored : undefined) : given;
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    if (stray.length || (scored !== undefined && (what !== "score" || given !== undefined)) || args.some((a, i) => a.startsWith("--") && a !== "--json" && i !== at) || !(what === "criteria" ? file === undefined : what === "score" && file !== undefined))
      return yield* new CannotRun({ message: USAGE });
    const rubric = (yield* readJson(join(root, RUBRIC))) as LanguageRubric;
    if (what === "criteria") {
      if (json) { console.log(JSON.stringify({ tie_band: rubric.tie_band, criteria: rubric.criteria.map((c) => ({ id: c.id, weight: c.weight, gate: c.gate === true, question: c.question })) }, null, 2)); return; }
      console.log(`The language rubric (${RUBRIC}). Weights are unvalidated priors; a gate rules out a 0.`);
      for (const c of rubric.criteria) console.log(`  ${c.id}  ${c.weight.toFixed(2)}${c.gate ? "  gate" : ""}  ${c.question}`);
      return;
    }
    const scorePath = dir === undefined ? file! : resolve(dir, file!);
    if (dir !== undefined) {
      const rel = relative(resolve(dir), scorePath);
      if (rel.startsWith("..") || isAbsolute(rel)) return yield* new CannotRun({ message: `${file}: the score file is outside the business folder` });
    }
    const parsed = parseSystem(yield* readJson(scorePath));
    if (typeof parsed === "string") return yield* new CannotRun({ message: `${file}: ${parsed}` });
    const ranking = yield* Effect.try({ try: () => scoreLanguages(rubric, parsed.candidates, parsed.opts), catch: (e) => new CannotRun({ message: `${file}: ${(e as Error).message}` }) });
    if (json) { console.log(JSON.stringify({ system: parsed.system, ...ranking }, null, 2)); return; }
    if (parsed.system) console.log(parsed.system);
    for (const r of ranking.results) console.log(line(r));
    console.log(ranking.note);
  });
  await runMain(program);
}
