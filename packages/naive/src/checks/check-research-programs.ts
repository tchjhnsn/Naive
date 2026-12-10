// Checks a venture's research programs at rest (autoresearch design, everything-ecosystem
// docs/design/AUTORESEARCH_RECORDS_2026-11-06.md, "program.md per function"): each programs/<id>.md is for a function in
// packages/naive/src/functions/departments.json, and the research methods its front matter names (methods, EE-233) are
// values of packages/naive/src/records/research-method.schema.json, each once. The router refuses a person's write of
// a program that breaks either rule; this check catches one edited by hand. A program that names no methods passes
// with a warning, because its researcher then works every method.
//
//   node packages/naive/src/checks/check-research-programs.ts <venture dir>... [--json]
import { Effect } from "effect";
import type { IoError, NotFound } from "../core/effect/errors.ts";
import { VentureFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { isFunction, PROGRAMS, programMethods } from "../engine/research-programs.ts";

export type ProgramReport = { readonly path: string; readonly methods: readonly string[] | null; readonly errors: readonly string[]; readonly warnings: readonly string[] };

/** The rules for one program's text, pure: its function and its methods. */
export function programProblems(fn: string, text: string): { methods: string[] | null; errors: string[]; warnings: string[] } {
  const { methods, problems } = programMethods(text);
  const errors = [...(isFunction(fn) ? [] : [`${fn} is not a function in packages/naive/src/functions/departments.json`]), ...problems];
  const warnings = !problems.length && methods === null ? ["names no research methods, so its researcher works every method"] : [];
  return { methods, errors, warnings };
}

/** Every research program in one venture, each with what is wrong with it. */
export const checkPrograms = Effect.fn("checkPrograms")(function* (dir: string): Effect.fn.Return<ProgramReport[], IoError | NotFound, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const folder = ventureFile(dir, PROGRAMS);
  const out: ProgramReport[] = [];
  for (const name of (yield* fs.list(folder)).filter((f) => f.endsWith(".md"))) {
    const text = yield* fs.readText(`${folder}/${name}`);
    out.push({ path: `${PROGRAMS}/${name}`, ...programProblems(name.replace(/\.md$/, ""), text) });
  }
  return out;
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const dirs = args.filter((a) => a !== "--json");
  if (!dirs.length) { console.error("usage: node packages/naive/src/checks/check-research-programs.ts <venture dir>... [--json]"); process.exit(2); }
  await runMain(Effect.gen(function* () {
    const reports = (yield* Effect.forEach(dirs, (d) => checkPrograms(d))).flat();
    const errors = reports.flatMap((r) => r.errors.map((e) => `${r.path}: ${e}`));
    if (json) { console.log(JSON.stringify({ ok: errors.length === 0, programs: reports }, null, 2)); if (errors.length) process.exitCode = 1; return; }
    for (const r of reports) for (const w of r.warnings) console.warn(`warning: ${r.path} ${w}`);
    if (errors.length) { console.error(errors.join("\n")); process.exitCode = 1; return; }
    console.log(`ok  ${reports.length} research ${reports.length === 1 ? "program" : "programs"}: each is for a function and names only research methods`);
  }));
}
