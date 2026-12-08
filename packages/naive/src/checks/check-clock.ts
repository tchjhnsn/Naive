// Business time comes from one clock (EE-281, packages/naive/src/platform/clock.ts). Code reads `now()`, `nowMs()` or
// `nowIso()` for when something happened or is due, and `wallClock()` only for elapsed time, timeouts, lock
// staleness and unique names. This check fails on a module under packages/naive/src that reads the system clock
// any other way (`new Date()` with no arguments, or `Date.now()`), because a simulation that sets NAIVE_NOW would
// see that module run on the wall clock and write wrong times into its records.
//
//   node packages/naive/src/checks/check-clock.ts [--json]     exit 1 on a finding
//
// Tests and fixtures are not checked: a test may read the system clock to compare with. Comment lines are skipped.
//
// The files are read through VentureFs (EE-125) and a git that cannot list them fails with CannotRun, so the CLI
// runs one Effect at the edge.

import { Effect } from "effect";
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { CannotRun } from "../core/effect/errors.ts";
import { VentureFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";

export type Finding = { readonly file: string; readonly line: number; readonly text: string };

/** Files and folders that read the system clock on purpose, each with its reason. A folder covers what is under it. */
export const ALLOW: Readonly<Record<string, string>> = {
  "packages/naive/src/platform/clock.ts": "the one clock: wallClock() is the only place Naive reads the system clock",
  "packages/naive/src/core": "core sits below the platform layer, which imports core, so it cannot import the one clock without a cycle between units (scripts/dependency-rules.ts)",
  "packages/naive/src/store": "the store sits below the platform layer, which imports it, so it cannot import the one clock without a cycle between units (scripts/dependency-rules.ts)",
  "packages/naive/src/engine/recipes/sandbox.ts": "the recipe sandbox injects code that makes the Date constructor and its now method throw",
  "packages/naive/src/interfaces/demo/board.ts": "browser code inside a page template: the time shown is the viewer's own",
};

const CODE = /\.(mjs|ts)$/;
const TEST = /(-test\.|\/tests\/|\/fixtures\/|\.steps\.)/;
const COMMENT = /^\s*(\/\/|\/\*|\*)/;
const READ = /new Date\(\s*\)|\bDate\.now\(\s*\)/;

/** The reason a file is allowed to read the system clock, or undefined when it is not. */
export const allowed = (file: string): string | undefined =>
  Object.entries(ALLOW).find(([k]) => file === k || file.startsWith(`${k}/`))?.[1];

/** The findings in one file's text. */
export function findings(file: string, text: string): Finding[] {
  if (allowed(file) || TEST.test(file) || !CODE.test(file)) return [];
  const out: Finding[] = [];
  text.split("\n").forEach((line, i) => { if (!COMMENT.test(line) && READ.test(line)) out.push({ file, line: i + 1, text: line.trim().slice(0, 160) }); });
  return out;
}

/** Checks every tracked module under packages/naive/src in the repository at root. */
export const check = Effect.fn("checkClock")(function* (root: string): Effect.fn.Return<Finding[], CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const listed = spawnSync("git", ["ls-files", "packages/naive/src"], { cwd: root, encoding: "utf8" });
  if (listed.status !== 0) return yield* new CannotRun({ message: `git ls-files failed: ${listed.stderr}` });
  const out: Finding[] = [];
  for (const f of listed.stdout.split("\n").filter(Boolean)) {
    const text = yield* fs.readText(join(root, f)).pipe(Effect.mapError((e) => new CannotRun({ message: e.message, cause: e })));
    out.push(...findings(f, text));
  }
  return out;
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(fileURLToPath(new URL(".", import.meta.url)), "../../../..");
  await runMain(Effect.map(check(root), (found) => {
    if (process.argv.includes("--json")) console.log(JSON.stringify({ ok: found.length === 0, findings: found }, null, 2));
    else if (found.length === 0) console.log("pass  every module reads business time from the one clock (platform/clock.ts)");
    else for (const f of found) console.log(`FAIL  ${f.file}:${f.line}  reads the system clock; use now(), nowMs() or nowIso() for business time, wallClock() for elapsed time: ${f.text}`);
    if (found.length) process.exitCode = 1;
  }).pipe(Effect.catchTag("CannotRun", (e) => Effect.sync(() => { console.error(`Error: ${e.message}`); process.exitCode = 2; }))));
}
