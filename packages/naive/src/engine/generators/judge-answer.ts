// Record generator for a judge answer line (EE-099, EE-252): one line of <venture>/.naive/judge-answers.jsonl. The
// judgment cache appends its own lines through packages/naive/src/engine/judge-answers.ts; this drafts one by hand,
// filling the time (now when absent) and empty lists, so the draft passes the schema.
import { cli, drop, questions, schemaOf, validate } from "./generate.ts";
import { LOG } from "../judge-answers.ts";
import type { JudgeAnswer } from "../../records/types/records.d.ts";
import { now } from "../../platform/clock.ts";

export const record = "judge-answer";
export const describe = () => ({ record, ask: questions(schemaOf(record)).filter((q: { field: string }) => q.field !== "at"), derived: { at: "now unless given", cached: "[] unless given", asked: "[] unless given" } });

export function draft(a: Partial<JudgeAnswer>) {
  if (!a.site || !a.questions?.length) return { ok: false, record, errors: ["a judge answer needs the site that asked and its question ids"] };
  const rec = drop({ ...a, at: a.at ?? now().toISOString(), cached: a.cached ?? [], asked: a.asked ?? [] }) as JudgeAnswer;
  const v = validate(record, rec);
  return { ok: v.ok, record, file: LOG, draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
