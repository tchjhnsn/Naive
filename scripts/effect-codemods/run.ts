// The Effect codemods, run over one unit.
//
//   node scripts/effect-codemods/run.ts --unit packages/naive/src/terms
//   node scripts/effect-codemods/run.ts --unit packages/naive/src/roles --pattern fs-sync --dry-run
//   node scripts/effect-codemods/run.ts --unit packages/naive/src/terms --list
//
// A unit is a folder, because the codemods walk callers: a file read moves into Effect together with every function
// in the unit that calls it. Outside the unit nothing is written, and a converted function that a file outside
// imports is refused and named, so the operator widens the unit or stops.
//
// The patterns run in this order, and each reads what the one before it wrote: async-fn first, because a function
// that is both async and reads a file has to stop being async before it can yield; then fs-sync, which is what
// makes most functions Effects; then run-effect, then throw-error and console, which both need a function that is
// already an Effect to yield from. `--pattern` runs one of them.
//
// After writing, it lowers the ratchet with the same code `node packages/naive/src/checks/check-effect-foundation.ts
// --fix` runs, so the baseline matches the tree in the same change. With --dry-run nothing is written and nothing
// is lowered.

import { join } from "node:path";
import { Effect } from "effect";
import { BASELINE, checkEffectFoundation, formatBaseline, inScope, lowered, PATTERNS, sourceFiles, totalOf } from "../../packages/naive/src/checks/check-effect-foundation.ts";
import { CannotRun, type NaiveError } from "../../packages/naive/src/core/effect/errors.ts";
import { VentureFs } from "../../packages/naive/src/core/effect/fs.ts";
import { describe, runMain } from "../../packages/naive/src/core/effect/run.ts";
import { type Codemod, type Outcome, type Refusal } from "./ast.ts";
import { asyncFn } from "./async-fn.ts";
import { consolePrints } from "./console.ts";
import { fsSync } from "./fs-sync.ts";
import { runEffect } from "./run-effect.ts";
import { throwError } from "./throw-error.ts";

/**
 * Files another thread owns while the debt program runs (2026-12-08). The driver never writes one, whatever unit it
 * is pointed at, so two threads do not rewrite the same file. Drop a line once that thread's change has landed.
 */
export const OWNED_ELSEWHERE: readonly string[] = [
  "packages/naive/src/engine/workflow-run.ts",
  "packages/naive/src/engine/workflow-module.ts",
  "packages/naive/src/engine/kinds/workflow-run.ts",
  "packages/naive/src/functions/*/workflows/*",
];

const owned = (file: string): boolean => OWNED_ELSEWHERE.some((p) => (p.includes("*")
  ? new RegExp(`^${p.split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join("[^/]*")}`).test(file)
  : file === p));

export const codemods = (entryPoints: boolean): readonly Codemod[] => [asyncFn, fsSync, runEffect, throwError, consolePrints(entryPoints)];

const flag = (args: readonly string[], name: string): string | undefined => {
  const at = args.indexOf(name);
  return at >= 0 ? args[at + 1] : undefined;
};

/** Every file of the repository the foundation check reads, as text, by repository path. */
const readAll = Effect.fnUntraced(function* (root: string): Effect.fn.Return<Record<string, string>, CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const out: Record<string, string> = {};
  for (const file of yield* sourceFiles(root)) {
    out[file] = yield* fs.readText(join(root, file)).pipe(Effect.mapError((e) => new CannotRun({ message: `${file}: ${describe(e)}`, cause: e })));
  }
  return out;
});

const under = (file: string, folder: string): boolean => file === folder || file.startsWith(`${folder}/`);

/** One line per refusal, in file and line order, so a run reads as a list of reasons. */
export const refusalLines = (refusals: readonly Refusal[]): string[] =>
  [...refusals].sort((a, b) => a.file.localeCompare(b.file) || a.line - b.line)
    .map((r) => `  ${r.file}:${r.line || "-"}  ${r.what}: ${r.why}`);

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = new URL("../..", import.meta.url).pathname;
  const args = process.argv.slice(2);
  const unit = flag(args, "--unit");
  const only = flag(args, "--pattern");
  const dry = args.includes("--dry-run");
  const list = args.includes("--list");
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    const chosen = codemods(args.includes("--entry-points")).filter((c) => only === undefined || c.id === only);
    if (list) { for (const c of chosen) console.log(`${c.id}: ${c.says}`); return; }
    if (unit === undefined) return yield* new CannotRun({ message: "say which unit to run on: --unit <path>, a folder under packages/naive/src, scripts or frameworks" });
    if (only !== undefined && chosen.length === 0) return yield* new CannotRun({ message: `no codemod called ${only}; they are ${codemods(false).map((c) => c.id).join(", ")}` });
    const all = yield* readAll(root);
    const files = Object.keys(all).filter((f) => under(f, unit) && inScope(f) && !owned(f));
    if (files.length === 0) return yield* new CannotRun({ message: `${unit} holds no file the foundation check reads` });
    const skipped = Object.keys(all).filter((f) => under(f, unit) && owned(f));
    for (const f of skipped) console.log(`skipped ${f}: another thread owns it (OWNED_ELSEWHERE in scripts/effect-codemods/run.ts)`);

    let current: Record<string, string> = Object.fromEntries(files.map((f) => [f, all[f]]));
    const changed = new Set<string>();
    for (const codemod of chosen) {
      const outcome: Outcome = codemod.run(current, all);
      console.log(`${codemod.id}: ${Object.keys(outcome.files).length} file(s) rewritten, ${outcome.refusals.length} left alone`);
      for (const line of refusalLines(outcome.refusals)) console.log(line);
      current = { ...current, ...outcome.files };
      for (const f of Object.keys(outcome.files)) changed.add(f);
    }
    if (changed.size === 0) { console.log("nothing to rewrite"); return; }
    if (dry) { console.log(`--dry-run: ${changed.size} file(s) would change: ${[...changed].sort().join(", ")}`); return; }
    const fs = yield* VentureFs;
    for (const file of [...changed].sort()) yield* fs.writeText(join(root, file), current[file]);
    console.log(`wrote ${changed.size} file(s): ${[...changed].sort().join(", ")}`);
    const after = yield* checkEffectFoundation(root);
    const next = lowered(after.found, after.baseline);
    yield* fs.writeText(join(root, BASELINE), formatBaseline(next));
    console.log(`lowered ${BASELINE}: ${PATTERNS.map((p) => `${p.id} ${totalOf(after.found, p.id)}`).join(", ")}`);
  });
  await runMain(program);
}
