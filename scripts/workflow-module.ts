// Writes the TypeScript module of every function workflow that is JSON alone, so each workflow is a module and the
// JSON beside it is generated from that module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).
// It is the one-off converter the move needs: it reads <id>.json and writes <id>.ts beside it, with each step built
// by the typed builder its engine names (code, generate, judge, person) and wrapped in `consider` when the step is
// one to consider. A workflow that already has a module is left alone, so a hand-written body or test is never
// overwritten. No code step is given a body: a body is a rule in code, written step by step afterwards, and a step
// with none goes to its engine as it did before (packages/naive/src/engine/workflow-module.ts, `ruledStep`).
//
//   node scripts/workflow-module.ts           write a module for every workflow that has none
//   node scripts/workflow-module.ts --check   name each workflow that has no module and write nothing
//   node scripts/workflow-module.ts --json    the same as JSON
//
// The module writes the same workflow, not the same bytes: `workflow` puts a workflow's keys and a step's keys in
// one order (WORKFLOW_FIELDS and STEP_FIELDS), which 398 of the 400 shipped workflows and 2367 of their 2737 steps
// already held, so the JSON `node scripts/workflow-json.ts` writes afterwards differs from the JSON read here only
// by the order of the keys in those steps. Run that command after this one, and `--check` proves they agree.
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import { CannotRun } from "../packages/naive/src/core/effect/errors.ts";
import { readJson, VentureFs } from "../packages/naive/src/core/effect/fs.ts";
import { runPromise } from "../packages/naive/src/core/effect/run.ts";
import { inOrder, STEP_FIELDS, WORKFLOW_FIELDS } from "../packages/naive/src/engine/workflow-module.ts";
import type { FunctionWorkflow } from "../packages/naive/src/records/types/records.d.ts";
import { FUNCTIONS } from "./workflow-json.ts";

type Step = FunctionWorkflow["steps"][number];
/** Where a generated module imports the builders from: engine/workflow-module.ts, three folders up from a workflow. */
export const BUILDERS = "../../../engine/workflow-module.ts";
const IDENT = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** A JSON value as the TypeScript literal that writes it, on one line, with every key that is a name unquoted. Pure. */
export function literal(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(literal).join(", ")}]`;
  if (v !== null && typeof v === "object") {
    const fields = Object.entries(v).filter(([, x]) => x !== undefined);
    return fields.length ? `{ ${fields.map(([k, x]) => `${IDENT.test(k) ? k : JSON.stringify(k)}: ${literal(x)}`).join(", ")} }` : "{}";
  }
  return JSON.stringify(v);
}

/** One step as the builder call that makes it: `<engine>(id, fields)`, wrapped in `consider` when it is one. Pure. */
export function stepText(s: Step): string {
  const { id, engine, consider, ...fields } = s;
  const call = `${engine}(${JSON.stringify(id)}, ${literal(inOrder(fields as Record<string, unknown>, ["do", ...STEP_FIELDS]))})`;
  return consider ? `consider(${call}, ${literal(consider)})` : call;
}

/** The builders a workflow's steps use, in the order they are imported. Pure. */
export const builders = (w: FunctionWorkflow): string[] =>
  [...new Set<string>([...w.steps.map((s) => s.engine), ...(w.steps.some((s) => s.consider) ? ["consider"] : []), "workflow"])].toSorted();

/** The whole module file for one workflow, as it is written beside its JSON. Pure. */
export function moduleText(w: FunctionWorkflow, from: string = BUILDERS): string {
  const fields = inOrder(w as unknown as Record<string, unknown>, WORKFLOW_FIELDS);
  const lines = Object.entries(fields).map(([k, v]) => {
    if (k === "steps") return `  steps: [\n${w.steps.map((s) => `    ${stepText(s)},`).join("\n")}\n  ],`;
    if (k === "done_criteria") return `  done_criteria: [\n${w.done_criteria.map((d) => `    ${literal(d)},`).join("\n")}\n  ],`;
    return `  ${k}: ${literal(v)},`;
  });
  return [
    `// ${w.function}/${w.id} as a TypeScript module (docs/design/WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md, shape A).`,
    `// ${w.id}.json beside it is generated from this module by scripts/workflow-json.ts and must not be edited by hand.`,
    "//",
    "// scripts/workflow-module.ts wrote this module from that JSON. Every step keeps the engine the JSON declared, and",
    "// no step carries a code body or a test yet, so each one goes to its engine as it did before. A rule a step's",
    "// sentence states in prose belongs in a body or a test here, written one step at a time.",
    "",
    `import { ${builders(w).join(", ")} } from "${from}";`,
    "",
    "export default workflow({",
    ...lines,
    "});",
    "",
  ].join("\n");
}

/** Every workflow under `root` that is JSON alone: its function, its JSON and the module path it would be written to. */
export const pending = Effect.fn("pending")(function* (root: string) {
  const fs = yield* VentureFs;
  const out: { function: string; json: string; module: string }[] = [];
  for (const fn of (yield* fs.list(root)).toSorted()) {
    const dir = join(root, fn, "workflows");
    if (!(yield* fs.isDirectory(dir))) continue;
    for (const f of (yield* fs.list(dir)).toSorted()) {
      if (!f.endsWith(".json")) continue;
      const module = join(dir, `${f.slice(0, -5)}.ts`);
      if (yield* fs.exists(module)) continue;
      out.push({ function: fn, json: join(dir, f), module });
    }
  }
  return out;
});

/** One workflow read from its JSON, refused when a step declares no engine, since the converter never gives it one. */
export const workflowAt = Effect.fn("workflowAt")(function* (json: string) {
  const w = (yield* readJson(json)) as FunctionWorkflow;
  const missing = (w.steps ?? []).filter((s) => !s.engine).map((s) => s.id);
  if (missing.length) return yield* new CannotRun({ message: `${json} has ${missing.length} step${missing.length === 1 ? "" : "s"} with no engine (${missing.join(", ")}); run node scripts/fill-engines.ts first` });
  return w;
});

/** Writes a module for every workflow that has none, or with check names them and writes nothing. */
export const convert = Effect.fn("convert")(function* (root: string, check: boolean) {
  const fs = yield* VentureFs;
  const missing: string[] = [];
  for (const p of yield* pending(root)) {
    const text = moduleText(yield* workflowAt(p.json));
    if (!check) yield* fs.writeText(p.module, text);
    missing.push(p.module);
  }
  return missing;
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const check = process.argv.includes("--check");
  const missing = await runPromise(convert(FUNCTIONS, check));
  const root = fileURLToPath(new URL("..", import.meta.url));
  if (process.argv.includes("--json")) console.log(JSON.stringify({ check, count: missing.length, modules: missing.map((m) => m.replace(root, "")) }, null, 2));
  else console.log(`${check ? "found" : "wrote"}  ${missing.length} workflow${missing.length === 1 ? "" : "s"} with no module${missing.length && !check ? "; now run node scripts/workflow-json.ts" : ""}`);
  if (check && missing.length) process.exit(1);
}
