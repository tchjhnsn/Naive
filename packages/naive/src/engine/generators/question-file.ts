// Record generator for a question file (EE-099, EE-253): <site>.questions.json beside the module that asks, or a file
// workflow steps name. It fills Typesafe's default line (yes 0.7, no 0.3) when none is given and the fills from the
// placeholders the questions use, so the draft passes the schema. A line other than the default needs a reason, which
// packages/naive/src/checks/check-judges.ts enforces with the rest. It is a change to the framework, not a venture route.
import { join } from "node:path";
import { cli, drop, questions, schemaOf, validate } from "./generate.ts";
import { LINES } from "../../core/judge-protocol.ts";
import { placeholders, SUFFIX } from "../../core/judge-questions.ts";
import type { QuestionFile } from "../../records/types/records.d.ts";

export const record = "question-file";
export const describe = () => ({ record, ask: questions(schemaOf(record)), derived: { line: "yes 0.7 and no 0.3 unless given", fills: "each placeholder the questions use, unless given", file: "<folder>/<site>.questions.json" } });

export function draft(a: Partial<QuestionFile> & { folder?: string }) {
  if (!a.site || !a.detector || !a.questions || !Object.keys(a.questions).length || !a.state) return { ok: false, record, errors: ["a question file needs its site, its detector, what may leave the machine, and at least one question"] };
  const fills = a.fills ?? Object.fromEntries(placeholders(a.questions).map((k) => [k, "filled by the code that asks"]));
  const rec = drop({ site: a.site, description: a.description, module: a.module, detector: a.detector, line: a.line ?? { ...LINES }, state: a.state, fills: Object.keys(fills).length ? fills : undefined, questions: a.questions }) as QuestionFile;
  const v = validate(record, rec);
  return { ok: v.ok, record, file: join(a.folder ?? ".", `${a.site}${SUFFIX}`), draft: rec, errors: v.errors };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
