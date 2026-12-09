// The model cascade (EE-263, TypeSafe's sde_cascade pattern, docs/design/JEV_IN_NAIVE_2026-11-28.md "Model cascade").
// A cheap model drafts, the judge checks each field of the draft, and a stronger model runs only when a field does
// not pass. TypeSafe measured 96.5% correct at $0.49 per 1,000 tasks this way, against 98.1% at $1.89 for a reasoning
// model on everything.
//
// This module is the plan and the check, and it is pure: no I/O, no clock, no model.
//
//   cascadePlan(config, site, env)      which commands run: the cheap one then, on a failed check, the stronger one,
//                                       or the one agent command as before, with why
//   cascadeAsk(file, task, draft, ...)  the one judge request: one field-wrong Noul per field
//   cascadeCheck(answers, fields, ...)  keep the draft or escalate it, with each field's call
//
// The config names each model by the environment variable that holds its command (`cascade.sites.<site>.draft` and
// `.escalate` in naive.config.json, `packages/naive/src/records/naive-config.schema.json`), never by a command line,
// and set_by names the person who turned it on. The check is strict: a field passes only at or below the no line, so
// an unsure field, a missing answer, a draft that fails its schema and a judge that cannot be asked all escalate.
// With no cascade, no set_by or a draft variable that is not set, the site runs NAIVE_AGENT_CMD alone, as it did.
//
// Copy drafting runs it (packages/naive/src/functions/marketing-and-sales/marketing/copy.ts, `naive copy draft`): the
// cheap command drafts, this check is asked through the judge seam for each candidate, and only the elements it does
// not keep are drafted again by the stronger command. Not built: the other sites the design names (migrate, documents,
// handoff evidence).

import { noulCall, type JudgeAnswer, type JudgeQuestion, type NoulAnswer } from "../core/judge-protocol.ts";
import { lineOf, question, questionsBeside, type QuestionFile } from "../core/judge-questions.ts";
import type { NaiveConfig } from "../records/types/records.d.ts";

export const SITE = "cascade-check";
const QUESTIONS = questionsBeside(import.meta.url, SITE);
type Line = { yes: number; no: number };
export const LINE: Line = { yes: lineOf(QUESTIONS).yes, no: lineOf(QUESTIONS).no ?? 1 - lineOf(QUESTIONS).yes };
/** The stronger model's variable when the config names none: the one agent command (EE-255). */
export const AGENT_CMD = "NAIVE_AGENT_CMD";
/** The sites that may cascade, as the config schema lists them. */
export type CascadeSite = keyof NonNullable<NaiveConfig["cascade"]>["sites"];

export type Plan =
  | { kind: "cascade"; draft: string; escalate: string; why: string }
  | { kind: "single"; command: string; why: string };

/**
 * Which commands a site runs. A cascade needs the site in the config, set_by naming a person and the draft variable
 * set in env; the stronger model's variable defaults to NAIVE_AGENT_CMD. Anything less is the one agent command, with
 * why. env is the environment as the runtime gives it (hosted, no command is read, so pass {}). Pure.
 */
export function cascadePlan(config: Pick<NaiveConfig, "cascade"> | null | undefined, site: CascadeSite, env: Readonly<Record<string, string | undefined>>): Plan {
  const c = config?.cascade;
  const single = (why: string): Plan => ({ kind: "single", command: AGENT_CMD, why: `${why}, so ${AGENT_CMD} runs alone` });
  if (!c) return single("naive.config.json has no cascade");
  if (!c.set_by?.person) return single("the cascade names no person who turned it on (cascade.set_by)");
  const s = c.sites?.[site];
  if (!s) return single(`the cascade does not list the site ${site}`);
  if (!env[s.draft]) return single(`${s.draft}, the cheap model's command, is not set`);
  const escalate = s.escalate ?? AGENT_CMD;
  if (escalate === s.draft) return single(`the draft and the stronger model are both ${s.draft}`);
  return { kind: "cascade", draft: s.draft, escalate, why: `${s.draft} drafts, the judge checks each field, and ${escalate} runs only when a field does not pass (set by ${c.set_by.person})` };
}

/** The one judge request: the task, the draft and the text of the records it cites as the state, one Noul per field. Pure. */
export function cascadeAsk(file: QuestionFile, task: string, draft: Readonly<Record<string, unknown>>, cited: Readonly<Record<string, unknown>> = {}): { state: unknown; questions: Record<string, JudgeQuestion> } {
  const questions: Record<string, JudgeQuestion> = {};
  for (const f of Object.keys(draft)) questions[`field-wrong:${f}`] = question(file, "field-wrong", { field: f });
  return { state: { task, draft, cited }, questions };
}

/** The request with this module's question file. */
export const askFor = (task: string, draft: Readonly<Record<string, unknown>>, cited: Readonly<Record<string, unknown>> = {}) => cascadeAsk(QUESTIONS, task, draft, cited);

export type FieldCall = { field: string; call: "pass" | "wrong" | "unsure" | "unasked"; p: number | null };
export type Check = { keep: boolean; fields: FieldCall[]; why: string };

/**
 * Keep the cheap draft or escalate it. A field passes only when its field-wrong Noul is at or below the no line; a
 * schema error, any field above the no line and any field the judge did not answer escalate the whole draft. Pure.
 */
export function cascadeCheck(answers: Readonly<Record<string, JudgeAnswer>> | null, fields: readonly string[], { line = LINE, schemaErrors = [] }: { line?: Line; schemaErrors?: readonly string[] } = {}): Check {
  const calls: FieldCall[] = fields.map((field) => {
    const a = answers?.[`field-wrong:${field}`] as NoulAnswer | undefined;
    if (!a || a.type !== "noul") return { field, call: "unasked", p: null };
    const c = noulCall(a.noul, line);
    return { field, call: c === "no" ? "pass" : c === "yes" ? "wrong" : "unsure", p: a.noul };
  });
  if (schemaErrors.length) return { keep: false, fields: calls, why: `the draft fails its schema (${schemaErrors.slice(0, 3).join("; ")}), so the stronger model drafts` };
  if (!answers) return { keep: false, fields: calls, why: "the judge was not asked, so the stronger model drafts" };
  if (!fields.length) return { keep: false, fields: calls, why: "the draft has no fields to check, so the stronger model drafts" };
  const failed = calls.filter((c) => c.call !== "pass");
  if (!failed.length) return { keep: true, fields: calls, why: `every field passed at or below the no line ${line.no}, so the cheap draft is kept` };
  return { keep: false, fields: calls, why: `${failed.map((c) => `${c.field} ${c.call === "unasked" ? "was not answered" : `is ${c.call} at ${(c.p ?? 0).toFixed(2)}`}`).join("; ")}, so the stronger model drafts` };
}
