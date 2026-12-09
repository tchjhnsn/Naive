// Checks the judge sites' question files and the workflow steps that name them (EE-253).
//
//   node packages/naive/src/checks/check-judges.ts [--root <repository copy>] [--json]
//
// A question file is <site>.questions.json anywhere under packages/naive/src (question-file.schema.json), loaded by
// packages/naive/src/core/judge-questions.ts. It fails when:
//   - a question file is not JSON, repeats a key inside one object (JSON.parse would keep only the last), does not
//     match question-file.schema.json, or its site is not its file name;
//   - its module is not a file in the repository, or does not name its site;
//   - its detector is not one of Naive's default detectors (packages/naive/template/governance/detectors/<id>.json),
//     or its line differs from that detector's criterion;
//   - its line is not Typesafe's default (yes 0.7, no 0.3) and gives no reason;
//   - a question is not one the judge protocol carries (questionErrors in packages/naive/src/core/judge-protocol.ts):
//     a Choice has 1 to 255 options, a Score 2 to 10 levels; or a Choice names two options that differ only in case
//     or spacing;
//   - a question the protocol carries does not map to an effect/ai Decision (decisionErrors in
//     packages/naive/src/core/judge-decision.ts, EE-252): null instructions, a Choice over one option, a Score level
//     with no description, a Noul describing only one outcome, or a Box whose instructions are not words;
//   - a question's criteria need arithmetic or a date (arithmeticIn in packages/naive/src/engine/step-engine.ts),
//     which code does and a judgment is weak at;
//   - a question uses a placeholder its fills do not list, an open choice takes its options from a fill not listed, or
//     a fill is listed that no question uses.
// And for every judge step of a function workflow (packages/naive/src/functions/*/workflows/*.json):
//   - questions given as a path name one of the question files above, and the step's detector is that file's;
//   - its detector is one of Naive's default detectors;
//   - an inline Choice has at most 255 options and no two that differ only in case or spacing.
// Option order, a known weakness of the judge, is tested with reverseOptions and optionOrderStable in
// packages/naive/src/core/judge-questions.ts against a stand-in judge (check-judges-test.ts); no judge is called here.
//
// It reads files through VentureFs (EE-125). Findings exit 1; a file that cannot be read exits 2.

import { join, relative } from "node:path";
import { Effect } from "effect";
import { CannotRun, type NaiveError } from "../core/effect/errors.ts";
import { VentureFs } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import { decisionErrors } from "../core/judge-decision.ts";
import { CHOICE_OPTIONS, questionErrors } from "../core/judge-protocol.ts";
import { isDefaultLine, placeholders, SUFFIX } from "../core/judge-questions.ts";
import { arithmeticIn } from "../engine/step-engine.ts";
import { validateValue } from "../records/validate.ts";
import type { Detector, QuestionFile } from "../records/types/records.d.ts";

const args = process.argv.slice(2);
const at = args.indexOf("--root");
const root = at >= 0 ? args[at + 1] : new URL("../../../..", import.meta.url).pathname;
export const SOURCES = "packages/naive/src";
export const DETECTORS = "packages/naive/template/governance/detectors";
export const FUNCTIONS = "packages/naive/src/functions";

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
/** How two option labels compare when only case or spacing differs. */
const norm = (s: string) => s.toLowerCase().replace(/[\s_-]+/g, " ").trim();
const twins = (labels: string[]): string[] => {
  const seen = new Map<string, string>(), out: string[] = [];
  for (const l of labels) { const k = norm(l), o = seen.get(k); if (o !== undefined) out.push(`${o} and ${l}`); else seen.set(k, l); }
  return out;
};

/**
 * Every key repeated inside one object of a JSON text, as `<key>` once per repeat. JSON.parse keeps the last value of a
 * repeated key silently, so a Choice option written twice would vanish without this. Assumes the text parses. Pure.
 */
export function repeatedKeys(text: string): string[] {
  const out: string[] = [], stack: (Set<string> | null)[] = [];
  let expectKey = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      while (text[j] !== '"') j += text[j] === "\\" ? 2 : 1;
      const s = JSON.parse(text.slice(i, j + 1)) as string;
      const top = stack[stack.length - 1];
      if (expectKey && top) { if (top.has(s)) out.push(s); top.add(s); expectKey = false; }
      i = j;
    } else if (c === "{") { stack.push(new Set()); expectKey = true; }
    else if (c === "[") stack.push(null);
    else if (c === "}" || c === "]") stack.pop();
    else if (c === ",") expectKey = stack[stack.length - 1] !== null;
  }
  return out;
}

/** The strings of a question's criteria, where arithmetic or a date is refused. Pure. */
const criteriaText = (q: Record<string, unknown>): string[] => {
  const walk = (v: unknown): string[] => (typeof v === "string" ? [v] : Array.isArray(v) ? v.flatMap(walk) : isObject(v) ? Object.values(v).flatMap(walk) : []);
  return walk(q.criteria);
};

/** The detectors Naive ships, by id, with the lines their criteria draw. */
export type Shipped = ReadonlyMap<string, Detector>;

/** Every finding for one question file's text at a repository path, given the detectors and the files that exist. Pure. */
export function fileErrors(path: string, text: string, ctx: { detectors: Shipped; moduleText: (p: string) => string | null }): string[] {
  let raw: unknown;
  try { raw = JSON.parse(text); } catch (e) { return [`${path}: not JSON: ${e instanceof Error ? e.message : e}`]; }
  const out = repeatedKeys(text).map((k) => `${path}: the key ${k} is repeated inside one object, and JSON keeps only its last value`);
  const v = validateValue("question-file.schema.json", raw);
  if (v.status !== 0) return [...out, ...(v.stdout + v.stderr).trim().split("\n").filter((l: string) => l && !/checked against/.test(l)).map((l: string) => `${path}: ${l}`)];
  const f = raw as QuestionFile;
  const name = path.split("/").pop()?.slice(0, -SUFFIX.length);
  if (f.site !== name) out.push(`${path}: its site is ${f.site}, but the file is named for ${name}`);
  if (f.module !== undefined) {
    const src = ctx.moduleText(f.module);
    if (src === null) out.push(`${path}: its module ${f.module} is not a file in the repository`);
    else if (!src.includes(`"${f.site}"`)) out.push(`${path}: its module ${f.module} does not name the site "${f.site}", so it does not load this file`);
  }
  const d = ctx.detectors.get(f.detector);
  if (!d) out.push(`${path}: its detector ${f.detector} is not one of Naive's default detectors in ${DETECTORS}`);
  else {
    const yes = d.criterion?.yes?.value, no = d.criterion?.no?.value;
    if (yes !== f.line.yes || no !== f.line.no) out.push(`${path}: its line (yes ${f.line.yes}${f.line.no !== undefined ? `, no ${f.line.no}` : ""}) differs from detector ${f.detector}'s (yes ${yes}${no !== undefined ? `, no ${no}` : ""})`);
  }
  if (!isDefaultLine(f) && !f.line.reason) out.push(`${path}: its line is not Typesafe's default (yes 0.7, no 0.3), so it names a reason`);
  const fills = new Set(Object.keys(f.fills ?? {})), used = new Set<string>();
  for (const [key, q] of Object.entries(f.questions)) {
    const at = `${path}: question ${key}`;
    for (const p of placeholders(q)) { used.add(p); if (!fills.has(p)) out.push(`${at} uses the placeholder {${p}}, which fills does not list`); }
    if ("options_from" in q) {
      used.add(q.options_from);
      if (!fills.has(q.options_from)) out.push(`${at} takes its options from {${q.options_from}}, which fills does not list`);
      continue;
    }
    const carried = questionErrors(key, q);
    for (const e of carried) out.push(`${path}: ${e}`);
    if (!carried.length) for (const e of decisionErrors(key, q)) out.push(`${path}: ${e}, so it cannot be asked as a Decision (packages/naive/src/core/judge-decision.ts)`);
    if (q.type === "choice") for (const t of twins(Object.keys(q.criteria))) out.push(`${at} names the options ${t}, which differ only in case or spacing`);
    for (const s of criteriaText(q)) { const w = arithmeticIn(s); if (w) out.push(`${at} has criteria that need arithmetic or a date ("${w}"), which code does and a judgment is weak at`); }
  }
  for (const k of fills) if (!used.has(k)) out.push(`${path}: fills lists {${k}}, which no question uses`);
  return out;
}

/** Every finding for the judge steps of one workflow, given the question files by path and the detectors. Pure. */
export function stepErrors(path: string, workflow: unknown, ctx: { files: ReadonlyMap<string, QuestionFile | null>; detectors: Shipped }): string[] {
  if (!isObject(workflow) || !Array.isArray(workflow.steps)) return [];
  const out: string[] = [];
  for (const s of workflow.steps.filter(isObject)) {
    if (s.engine !== "judge" || !isObject(s.judge)) continue;
    const at = `${path}: step ${String(s.id)}`;
    const det = String(s.judge.detector);
    if (!ctx.detectors.has(det)) out.push(`${at} names the detector ${det}, which is not one of Naive's default detectors in ${DETECTORS}`);
    const q = s.judge.questions;
    if (typeof q === "string") {
      if (!ctx.files.has(q)) out.push(`${at} names its questions as ${q}, which is not a question file (<site>${SUFFIX}) under ${SOURCES}`);
      else { const f = ctx.files.get(q); if (f && f.detector !== det) out.push(`${at} names the detector ${det}, but its question file ${q} names ${f.detector}`); }
    } else if (Array.isArray(q)) {
      for (const x of q.filter(isObject)) {
        const options = Array.isArray(x.options) ? x.options.map(String) : [];
        if (options.length > CHOICE_OPTIONS.max) out.push(`${at} asks question ${String(x.id)} with ${options.length} options; a Choice has at most ${CHOICE_OPTIONS.max}`);
        for (const t of twins(options)) out.push(`${at} asks question ${String(x.id)} with the options ${t}, which differ only in case or spacing`);
      }
    }
  }
  return out;
}

const cannot = (file: string) => (e: NaiveError) => new CannotRun({ message: `${file}: ${describe(e)}`, cause: e });

/** Every file under a folder whose name ends with a suffix, by repository path. */
const walk = Effect.fnUntraced(function* (dir: string, suffix: string): Effect.fn.Return<string[], CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const out: string[] = [];
  for (const name of (yield* fs.list(join(root, dir)).pipe(Effect.mapError(cannot(dir)))).sort()) {
    if (name === "node_modules" || name.startsWith(".")) continue;
    const p = `${dir}/${name}`;
    if (yield* fs.isDirectory(join(root, p))) out.push(...(yield* walk(p, suffix)));
    else if (name.endsWith(suffix)) out.push(p);
  }
  return out;
});

/** Reads the question files, the default detectors and the workflows, and checks them. */
export const checkJudges = Effect.gen(function* () {
  const fs = yield* VentureFs;
  const text = (p: string) => fs.readText(join(root, p)).pipe(Effect.mapError(cannot(p)));
  const detectors = new Map<string, Detector>();
  for (const p of yield* walk(DETECTORS, ".json")) {
    try { const d = JSON.parse(yield* text(p)) as Detector; detectors.set(d.id, d); } catch { /* check-detectors.ts and check-data-model.ts report a broken detector */ }
  }
  const paths = yield* walk(SOURCES, SUFFIX);
  const modules = new Map<string, string | null>();
  for (const p of paths) {
    try { const m = (JSON.parse(yield* text(p)) as { module?: unknown }).module; if (typeof m === "string" && !modules.has(m)) modules.set(m, (yield* fs.exists(join(root, m))) ? yield* text(m) : null); } catch { /* reported below */ }
  }
  const errors: string[] = [];
  const files = new Map<string, QuestionFile | null>();
  for (const p of paths) {
    const t = yield* text(p);
    const e = fileErrors(p, t, { detectors, moduleText: (m) => modules.get(m) ?? null });
    errors.push(...e);
    let parsed: QuestionFile | null = null;
    try { parsed = JSON.parse(t) as QuestionFile; } catch { /* reported */ }
    files.set(p, parsed);
  }
  const workflows = (yield* walk(FUNCTIONS, ".json")).filter((p) => p.split("/").at(-2) === "workflows");
  let steps = 0;
  for (const p of workflows) {
    let w: unknown;
    try { w = JSON.parse(yield* text(p)); } catch { continue; /* check-functions.ts reports it */ }
    steps += isObject(w) && Array.isArray(w.steps) ? w.steps.filter((s) => isObject(s) && s.engine === "judge").length : 0;
    errors.push(...stepErrors(p, w, { files, detectors }));
  }
  return { errors, files: [...files.keys()].map((p) => relative(".", p)), steps };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const json = args.includes("--json");
  await runMain(Effect.map(checkJudges, ({ errors, files, steps }) => {
    if (json) console.log(JSON.stringify({ ok: !errors.length, errors, files, judge_steps: steps }, null, 2));
    else for (const e of errors) console.error(`FAIL  ${e}`);
    if (errors.length) { process.exitCode = 1; return; }
    if (!json) console.log(`ok    ${files.length} question files and ${steps} judge steps: every file validates, every path and detector resolves, every line matches its detector`);
  }));
}
