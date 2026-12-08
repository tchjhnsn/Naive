// The Effect codemods, run over one unit.
//
//   node scripts/effect-codemods/run.ts --unit packages/naive/src/terms
//   node scripts/effect-codemods/run.ts --unit packages/naive/src/roles --pattern fs-sync --dry-run
//   node scripts/effect-codemods/run.ts --unit packages/naive/src/terms --list
//   node scripts/effect-codemods/run.ts --unit packages/naive/src/terms --unit packages/naive/src/checks/check-nouns.ts
//
// A unit is a folder, because the codemods walk callers: a file read moves into Effect together with every function
// in the unit that calls it. Outside the unit nothing is written, and a converted function that a file outside
// imports is refused and named, so the operator widens the unit or stops. `--unit` given again adds a folder or one
// named file, which is how a unit that one outside caller blocks is widened by exactly that caller and no more.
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

/** Every value of a flag given more than once, in the order it was given. */
const every = (args: readonly string[], name: string): string[] =>
  args.flatMap((a, i) => (a === name && args[i + 1] !== undefined ? [args[i + 1]] : []));

const SKIP_DIR = /^(node_modules|dist|repos|\.git|\.naive|lean)$/;
const CALLER = /\.(ts|mts|mjs|cjs|js|tsx)$/;

/**
 * Every file that could call a function the codemods convert: every TypeScript or JavaScript file of the repository,
 * tests included. The foundation check skips a test, because a test is not the debt it counts, but a test still calls
 * what a codemod would change, so a converted function a test names has to be refused like any other caller's.
 */
const callers = Effect.fnUntraced(function* (root: string): Effect.fn.Return<string[], never, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const out: string[] = [];
  const todo = ["packages", "scripts", "frameworks", "agents"];
  for (let i = 0; i < todo.length; i++) {
    const dir = todo[i];
    for (const name of yield* fs.list(join(root, dir)).pipe(Effect.orElseSucceed(() => []))) {
      const path = `${dir}/${name}`;
      if (yield* fs.isDirectory(join(root, path))) { if (!SKIP_DIR.test(name)) todo.push(path); }
      else if (CALLER.test(name) && !name.endsWith(".d.ts")) out.push(path);
    }
  }
  return out.sort();
});

/** Every file the codemods may read, as text, by repository path: the ones the check reads, and every other caller. */
const readAll = Effect.fnUntraced(function* (root: string): Effect.fn.Return<Record<string, string>, CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const out: Record<string, string> = {};
  for (const file of [...new Set([...(yield* sourceFiles(root)), ...(yield* callers(root))])].sort()) {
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
  const units = every(args, "--unit");
  const only = flag(args, "--pattern");
  const dry = args.includes("--dry-run");
  const list = args.includes("--list");
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    const chosen = codemods(args.includes("--entry-points")).filter((c) => only === undefined || c.id === only);
    if (list) { for (const c of chosen) console.log(`${c.id}: ${c.says}`); return; }
    if (units.length === 0) return yield* new CannotRun({ message: "say which unit to run on: --unit <path>, a folder or a file under packages/naive/src, scripts or frameworks; give it again to add a file another unit blocks on" });
    if (only !== undefined && chosen.length === 0) return yield* new CannotRun({ message: `no codemod called ${only}; they are ${codemods(false).map((c) => c.id).join(", ")}` });
    const all = yield* readAll(root);
    const inUnit = (f: string): boolean => units.some((u) => under(f, u));
    // A test beside the code is part of the unit: the ratchet does not count it, but it calls what the codemods
    // convert, so it moves with them. A test outside the unit is a caller like any other, and refuses the file.
    const files = Object.keys(all).filter((f) => inUnit(f) && !owned(f));
    if (files.length === 0) return yield* new CannotRun({ message: `${units.join(", ")} holds no file the foundation check reads` });
    const skipped = Object.keys(all).filter((f) => inUnit(f) && owned(f));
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
