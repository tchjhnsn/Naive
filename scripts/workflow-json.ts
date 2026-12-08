// Writes each function workflow's JSON from its TypeScript module (packages/naive/src/engine/workflow-module.ts), so
// every reader of the JSON (the checks, the element graph, need-now, the docs) keeps working while the module is
// the source of truth. A module is packages/naive/src/functions/<function>/workflows/<id>.ts beside <id>.json.
//
//   node scripts/workflow-json.ts           write every generated JSON file
//   node scripts/workflow-json.ts --check   fail when one is stale
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { Effect } from "effect";
import { VentureFs } from "../packages/naive/src/core/effect/fs.ts";
import { CannotRun } from "../packages/naive/src/core/effect/errors.ts";
import { runPromise } from "../packages/naive/src/core/effect/run.ts";
import { definitionText, type WorkflowModule } from "../packages/naive/src/engine/workflow-module.ts";

export const FUNCTIONS = fileURLToPath(new URL("../packages/naive/src/functions", import.meta.url));

/** Every workflow module under `root`: its path and the JSON path it writes. */
export const modules = Effect.fn("modules")(function* (root: string) {
  const fs = yield* VentureFs;
  const out: { module: string; json: string }[] = [];
  for (const fn of (yield* fs.list(root)).toSorted()) {
    const dir = join(root, fn, "workflows");
    if (!(yield* fs.isDirectory(dir))) continue;
    for (const f of (yield* fs.list(dir)).toSorted()) if (f.endsWith(".ts") && !f.endsWith("-test.ts")) out.push({ module: join(dir, f), json: join(dir, `${f.slice(0, -3)}.json`) });
  }
  return out;
});

/** Writes each module's JSON, or with check names each stale or missing one and writes nothing. */
export const generate = Effect.fn("generate")(function* (root: string, check: boolean) {
  const fs = yield* VentureFs;
  const stale: string[] = [];
  const found = yield* modules(root);
  for (const m of found) {
    const mod = yield* Effect.tryPromise({ try: () => import(m.module) as Promise<{ default?: WorkflowModule }>, catch: (cause) => new CannotRun({ message: `cannot load ${m.module}`, cause }) });
    if (!mod.default?.definition) return yield* new CannotRun({ message: `${m.module} has no default workflow module` });
    const text = definitionText(mod.default);
    const current = (yield* fs.exists(m.json)) ? yield* fs.readText(m.json) : null;
    if (current === text) continue;
    if (check) stale.push(m.json);
    else yield* fs.writeText(m.json, text);
  }
  return { modules: found.length, stale };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const check = process.argv.includes("--check");
  const r = await runPromise(generate(FUNCTIONS, check));
  if (r.stale.length) {
    for (const s of r.stale) console.error(`FAIL  ${s} is stale; run node scripts/workflow-json.ts`);
    process.exit(1);
  }
  console.log(`${check ? "pass" : "wrote"}  ${r.modules} workflow module${r.modules === 1 ? "" : "s"}: their JSON is generated from the module`);
}
