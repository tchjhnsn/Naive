// Question files (EE-253): the questions a judge site asks, kept as data in <site>.questions.json beside the code that
// asks them (packages/naive/src/records/question-file.schema.json), so the words can be tuned without code.
//
//   import { question, questionsBeside } from "../core/judge-questions.ts"
//   const Q = questionsBeside(import.meta.url, "venture-type")
//   question(Q, "type", { label: "software company" })   ->  the question in the judge protocol, its {placeholders} filled
//
// A question's words may hold {name} placeholders; each is listed in the file's fills, and question refuses a missing one,
// naming it. An open choice names its options only when asked: question takes them as the fill its options_from names.
// reverseOptions and optionOrderStable test a Choice for option-order bias, a known weakness of the judge.
// It reads framework files only, which packages/naive/src/checks/check-judges.ts checks; no model, no network.

import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { LINES, type ChoiceQuestion, type Entry, type JudgeQuestion } from "./judge-protocol.ts";
import type { QuestionFile } from "../records/types/records.d.ts";

export type { QuestionFile };
export const SUFFIX = ".questions.json";
/** A {name} placeholder in a question's words. */
const PLACEHOLDER = /\{([a-z][a-z0-9_]*)\}/g;

// The files are framework files and do not change under a running process.
const loaded = new Map<string, QuestionFile>();

/** The question file at a path. */
export function loadQuestions(path: string): QuestionFile {
  let q = loaded.get(path);
  if (!q) {
    try { q = JSON.parse(readFileSync(path, "utf8")) as QuestionFile; } catch (e) { throw new Error(`${path} is not a readable question file: ${e instanceof Error ? e.message : e}`); }
    loaded.set(path, q);
  }
  return q;
}

/** The question file of a site, beside the module whose import.meta.url is given. */
export const questionsBeside = (moduleUrl: string, site: string): QuestionFile => loadQuestions(join(dirname(fileURLToPath(moduleUrl)), `${site}${SUFFIX}`));

/** Every placeholder name in a value's strings, once each, in order. Pure. */
export function placeholders(value: unknown): string[] {
  const out = new Set<string>();
  const walk = (v: unknown): void => {
    if (typeof v === "string") for (const m of v.matchAll(PLACEHOLDER)) out.add(m[1]);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk(value);
  return [...out];
}

/** A value with every placeholder in its strings filled; a placeholder with no fill throws, naming it. Pure. */
export function fill<T>(value: T, fills: Readonly<Record<string, unknown>>): T {
  const walk = (v: unknown): unknown => {
    if (typeof v === "string") return v.replace(PLACEHOLDER, (_, k: string) => {
      const x = fills[k];
      if (typeof x !== "string" && typeof x !== "number") throw new Error(`placeholder {${k}} has no fill`);
      return String(x);
    });
    if (Array.isArray(v)) return v.map(walk);
    if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
    return v;
  };
  return walk(value) as T;
}

/**
 * One question of a file, ready to ask: its placeholders filled. An open choice takes its options, each label with its
 * description, from the fill its options_from names. Pure.
 */
export function question(file: QuestionFile, name: string, fills: Readonly<Record<string, unknown>> = {}): JudgeQuestion {
  const q = file.questions[name];
  if (!q) throw new Error(`${file.site}${SUFFIX} has no question ${name}`);
  if ("options_from" in q) {
    const options = fills[q.options_from];
    if (!options || typeof options !== "object" || Array.isArray(options)) throw new Error(`${file.site}${SUFFIX} question ${name} takes its options from {${q.options_from}}, which has none`);
    return { type: "choice", instructions: fill(q.instructions, fills), criteria: options as Record<string, Entry> };
  }
  return fill(q, fills);
}

/** The line in force a file names: its yes line, and its no line when it draws one. Typesafe's default when it says nothing more. */
export const lineOf = (file: QuestionFile): { yes: number; no?: number } => ({ yes: file.line.yes, ...(file.line.no !== undefined ? { no: file.line.no } : {}) });

/** Whether a file's line is Typesafe's default pair (EE-252), which needs no reason. Pure. */
export const isDefaultLine = (file: QuestionFile): boolean => file.line.yes === LINES.yes && file.line.no === LINES.no;

/** A Choice with its options in reverse order, the same labels and descriptions. Pure. */
export const reverseOptions = (q: ChoiceQuestion): ChoiceQuestion => ({ ...q, criteria: Object.fromEntries(Object.entries(q.criteria).reverse()) });

/**
 * Whether a judge picks the same label for a Choice with its options in either order. A judge that leans on order
 * (the first option, or the last) picks differently. The judge is a function, so a test passes a stand-in.
 */
export async function optionOrderStable(q: ChoiceQuestion, pick: (q: ChoiceQuestion) => string | Promise<string>): Promise<boolean> {
  return (await pick(q)) === (await pick(reverseOptions(q)));
}
