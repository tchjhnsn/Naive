// Tests scripts/workflow-module.ts, the converter that writes a TypeScript module for a workflow that is JSON alone:
// every shipped workflow converts to a module that loads and gives back the same workflow, a code step is written
// with no body, a step to consider keeps its why and its when, and a workflow that already has a module is left as
// it is. The round trip is run over all 400 shipped workflows, each module written into a temporary folder whose
// `engine` is a link to this repository's, so the module's text is the text that ships.
//
//   node scripts/workflow-module-test.ts
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join } from "node:path";
import { Effect } from "effect";
import { NodeFs, VentureFs } from "../packages/naive/src/core/effect/fs.ts";
import { definitionText, type WorkflowModule } from "../packages/naive/src/engine/workflow-module.ts";
import type { FunctionWorkflow } from "../packages/naive/src/records/types/records.d.ts";
import { convert, moduleText, pending, stepText } from "./workflow-module.ts";
import { FUNCTIONS } from "./workflow-json.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${String(typeof detail === "string" ? detail : JSON.stringify(detail)).slice(0, 900)}`}`); if (!ok) failed++; };
/** A value with every object's keys sorted, so two workflows compare by what they hold and not by their key order. */
const stable = (v: unknown): unknown => Array.isArray(v) ? v.map(stable)
  : v !== null && typeof v === "object" ? Object.fromEntries(Object.entries(v).toSorted(([a], [b]) => a.localeCompare(b)).map(([k, x]) => [k, stable(x)]))
    : v;
const run = <A>(e: Effect.Effect<A, unknown, "naive/VentureFs">): Promise<A> => Effect.runPromise(e.pipe(Effect.provide(NodeFs)));

// ---- One step at a time.
expect("a code step is written with no body, because a body is a rule in code that is written later",
  stepText({ id: "count", do: "Count them.", engine: "code" }) === 'code("count", { do: "Count them." })', stepText({ id: "count", do: "Count them.", engine: "code" }));
expect("a judge step keeps its questions and its detector",
  stepText({ id: "match", do: "Match them.", engine: "judge", judge: { questions: "q.json", detector: "d" } }) === 'judge("match", { do: "Match them.", judge: { questions: "q.json", detector: "d" } })');
expect("a step to consider is wrapped, with its why and its when",
  stepText({ id: "p", do: "Try it.", engine: "person", consider: { why: "Because.", when: "It holds." } }) === 'consider(person("p", { do: "Try it." }), { why: "Because.", when: "It holds." })');
expect("a sentence with a quotation mark is written as a TypeScript string",
  stepText({ id: "s", do: 'Say "no".', engine: "generate" }) === 'generate("s", { do: "Say \\"no\\"." })', stepText({ id: "s", do: 'Say "no".', engine: "generate" }));

// ---- Every shipped workflow, round trip.
const dir = mkdtempSync(join(tmpdir(), "workflow-module-"));
try {
  symlinkSync(join(FUNCTIONS, "../engine"), join(dir, "engine"));
  const all = await run(pending(FUNCTIONS));
  const files = await run(Effect.fn("every")(function* () {
    const fs = yield* VentureFs;
    const out: { fn: string; json: string }[] = [];
    for (const fn of (yield* fs.list(FUNCTIONS)).toSorted()) {
      const w = join(FUNCTIONS, fn, "workflows");
      if (!(yield* fs.isDirectory(w))) continue;
      for (const f of (yield* fs.list(w)).toSorted()) if (f.endsWith(".json")) out.push({ fn, json: join(w, f) });
    }
    return out;
  })());
  expect("every function workflow in the repository is read", files.length >= 400, files.length);
  expect("a workflow that already has a module is not converted again", !all.some((p) => p.module.endsWith("competitor-review.ts")), all.slice(0, 3));

  const bad: string[] = [];
  let one: WorkflowModule | null = null;
  for (const f of files) {
    const w = JSON.parse(readFileSync(f.json, "utf8")) as FunctionWorkflow;
    const at = join(dir, "f", f.fn, "workflows", basename(f.json).replace(/\.json$/, ".ts"));
    mkdirSync(dirname(at), { recursive: true });
    writeFileSync(at, moduleText(w));
    const mod = (await import(at)) as { default?: WorkflowModule };
    if (!mod.default?.definition) { bad.push(`${f.fn}/${w.id}: no workflow module`); continue; }
    if (JSON.stringify(stable(mod.default.definition)) !== JSON.stringify(stable(w))) bad.push(`${f.fn}/${w.id}: the module writes a different workflow`);
    if (JSON.parse(definitionText(mod.default)) === null) bad.push(`${f.fn}/${w.id}: its JSON does not parse`);
    if (mod.default.bodies.size || mod.default.tests.size) bad.push(`${f.fn}/${w.id}: a converted module holds a body or a test`);
    if (w.id === "bet-review") one = mod.default;
  }
  expect(`all ${files.length} shipped workflows convert to a module that gives back the same workflow`, bad.length === 0, bad.slice(0, 5));
  expect("the JSON a module writes holds its keys in one order, the steps before the done criteria and each step's engine after its sentence",
    !!one && Object.keys(one.definition).join(",") === "id,function,title,goal,measures,trigger,requires,reads,steps,done_criteria"
    && Object.keys(one.definition.steps[1]).join(",") === "id,do,engine,skill,ask,writes,raises"
    && definitionText(one).startsWith('{\n  "id": "bet-review"'), one && [Object.keys(one.definition), Object.keys(one.definition.steps[1])]);

  // ---- The converter on a folder of its own: it writes the module it is missing and leaves the other alone.
  const root = join(dir, "root");
  const w = JSON.parse(readFileSync(join(FUNCTIONS, "strategy/workflows/intake.json"), "utf8")) as FunctionWorkflow;
  for (const id of ["one", "two"]) {
    mkdirSync(join(root, "strategy/workflows"), { recursive: true });
    writeFileSync(join(root, "strategy/workflows", `${id}.json`), `${JSON.stringify({ ...w, id }, null, 2)}\n`);
  }
  writeFileSync(join(root, "strategy/workflows/two.ts"), "// written by hand\n");
  const checked = await run(convert(root, true));
  expect("check writes nothing and names the workflow with no module", checked.length === 1 && checked[0].endsWith("one.ts") && readFileSync(join(root, "strategy/workflows/two.ts"), "utf8") === "// written by hand\n", checked);
  const written = await run(convert(root, false));
  expect("the converter writes the module it is missing and leaves the hand-written one alone",
    written.length === 1 && readFileSync(join(root, "strategy/workflows/one.ts"), "utf8").includes("export default workflow({") && readFileSync(join(root, "strategy/workflows/two.ts"), "utf8") === "// written by hand\n", written);
  expect("a rerun writes nothing, because every workflow now has a module", (await run(convert(root, false))).length === 0);
} finally { rmSync(dir, { recursive: true, force: true }); }

if (failed) { console.log(`\n${failed} failing`); process.exit(1); }
console.log("workflow modules: all passed");
