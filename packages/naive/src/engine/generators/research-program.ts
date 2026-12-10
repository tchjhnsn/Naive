// Record generator for a research program (EE-099; autoresearch design, everything-ecosystem
// docs/design/AUTORESEARCH_RECORDS_2026-11-06.md, "program.md per function"). A research program is prose a person
// owns, programs/<function>.md, so it has no schema and the draft is its text: the function's starter,
// packages/naive/src/functions/<function>/templates/research-program.md. Only a person writes it, through the router
// (mentura operations/research-program/<function> write --as person); an agent's write is refused before anything
// else, so an agent may use this generator only to show the starter to a person. The starter's front matter names the
// research methods its researcher may use (methods, EE-233), which the person edits; a starter whose methods are not
// research methods is refused here, as the router refuses a person's write of one.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { cli, repo } from "./generate.ts";
import { isFunction, programMethods, programPath, templateOf } from "../research-programs.ts";

export const record = "research-program";
export const describe = () => ({ record, ask: [
  { field: "function", required: true, type: "string", says: "The function the program is for, an id in packages/naive/src/functions/departments.json: strategy" },
], derived: { file: "programs/<function>.md", text: "the function's starter, packages/naive/src/functions/<function>/templates/research-program.md", methods: "the research methods the starter's front matter names (methods), which the person edits" } });

export function draft(a: { function?: string }) {
  const fn = a.function;
  if (!fn || !isFunction(fn)) return { ok: false, record, errors: ["a research program is for one function in packages/naive/src/functions/departments.json, such as strategy"] };
  const template = templateOf(fn);
  if (!existsSync(join(repo, template))) return { ok: false, record, errors: [`${template} is missing`] };
  const text = readFileSync(join(repo, template), "utf8");
  const { problems } = programMethods(text);
  if (problems.length) return { ok: false, record, errors: problems.map((p) => `${template}: ${p}`) };
  return { ok: true, record, file: programPath(fn), draft: text, errors: [] };
}

if (import.meta.url === `file://${process.argv[1]}`) process.exitCode = await cli({ record, describe, draft });
