// One authority point (EE-300). A write is admitted in packages/naive/src/platform/graph/admit.ts, and the machine
// in packages/naive/src/platform/graph/machine.ts is what that door asks. This check fails when other code reads
// the actor to decide who may do what: a call of a refusal the door replaced, or a comparison of the actor's
// kind. The allow list is the refusals the next two rows of the venture graph still own. Those rows empty it.
//
//   node packages/naive/src/checks/check-authority.ts [--json]
//
// Tests are not checked. A function's own definition line is not a call.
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

/**
 * Files that still decide who may act, each with the row that removes the decision. The list is empty once
 * those rows have moved the decisions into admit.
 */
export const ALLOW: Readonly<Record<string, string>> = {
  "packages/naive/src/router/bets.ts": "row 8 deletes the bet hook",
  "packages/naive/src/router/handoff-claim.ts": "row 9 moves handoffWriteRefusal into the handoff kind",
  "packages/naive/src/router/pre-registration.ts": "row 8 deletes the pre-registration hook",
  "packages/naive/src/router/router.ts": "rows 8 and 9 remove the goal, bet, pre-registration, handoff and version-scope calls this file still makes",
};

/** The door and the machine it asks. They are the authority point, not exceptions the later rows delete. */
export const DOOR = [
  "packages/naive/src/platform/graph/admit.ts",
  "packages/naive/src/platform/graph/machine.ts",
];

const CODE = /\.(mjs|ts)$/;
const TEST = /(-test\.|\/tests\/|\/fixtures\/|\.steps\.)/;
const COMMENT = /^\s*(\/\/|\/\*|\*)/;
const DEFINITION = /^\s*(export\s+)?(async\s+)?function\s+/;
const LEGACY = /\b(goalWriteRefusal|goalSettles|betWriteRefusal|betWriteRuleEffect|preRegistrationRefusal|preRegistrationWriteRuleEffect|handoffWriteRefusal|handoffWriteRuleEffect|versionScopeCommits|targetWriteRefusal|targetWriteRuleEffect|workerWriteRefusal)\s*\(/;
const ACTOR = /\bactor\.kind\s*===\s*["'](?:person|agent|worker|system)["']|\bctx\.actor\.kind\b|\bprincipalOf\s*\(|\bmayFire\s*\(/;

/** The reason a file may still decide who acts, or undefined when it may not. */
export const allowed = (file: string): string | undefined => ALLOW[file];

/** The findings in one file's text. A door file and an allowed file have none. */
export function findings(file: string, text: string): Finding[] {
  if (allowed(file) || DOOR.includes(file) || TEST.test(file) || !CODE.test(file)) return [];
  const out: Finding[] = [];
  text.split("\n").forEach((line, i) => {
    if (COMMENT.test(line) || DEFINITION.test(line)) return;
    if (LEGACY.test(line) || ACTOR.test(line)) out.push({ file, line: i + 1, text: line.trim().slice(0, 200) });
  });
  return out;
}

/** Checks every tracked module under packages/naive/src. */
export const check = Effect.fn("checkAuthority")(function* (root: string): Effect.fn.Return<Finding[], CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const listed = spawnSync("git", ["ls-files", "packages/naive/src"], { cwd: root, encoding: "utf8" });
  if (listed.status !== 0) return yield* new CannotRun({ message: `git ls-files failed: ${listed.stderr}` });
  const out: Finding[] = [];
  for (const f of listed.stdout.split("\n").filter(Boolean)) {
    const at = join(root, f);
    if (!(yield* fs.exists(at))) continue;
    const text = yield* fs.readText(at).pipe(Effect.mapError((e) => new CannotRun({ message: e.message, cause: e })));
    out.push(...findings(f, text));
  }
  return out;
});

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const root = join(fileURLToPath(new URL(".", import.meta.url)), "../../../..");
  await runMain(Effect.map(check(root), (found) => {
    if (process.argv.includes("--json")) console.log(JSON.stringify({ ok: found.length === 0, findings: found }, null, 2));
    else if (found.length === 0) console.log("pass  authority is read in admit, and nowhere else outside the allow list");
    else for (const f of found) console.log(`FAIL  ${f.file}:${f.line}  reads the actor to decide who may act; admit is the door: ${f.text}`);
    if (found.length) process.exitCode = 1;
  }).pipe(Effect.catchTag("CannotRun", (e) => Effect.sync(() => { console.error(`Error: ${e.message}`); process.exitCode = 2; }))));
}
