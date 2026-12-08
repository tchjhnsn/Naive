// Breaks each rule of check-effect-foundation.ts on copies, holds the counting to what it claims, and runs the check
// on the repository (EE-125).
//
//   node packages/naive/src/checks/check-effect-foundation-test.ts

import assert from "node:assert/strict";
import { test } from "node:test";
import { Effect } from "effect";
import { MemoryFs } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import {
  BASELINE, checkEffectFoundation, countFile, formatBaseline, foundationErrors, foundCounts, inScope, isEntry,
  lowered, PATTERNS, report, sourceFiles, type Baseline, type Found,
} from "./check-effect-foundation.ts";

const S = "packages/naive/src";
const run = <A, E>(effect: Effect.Effect<A, E, "naive/VentureFs">, files: Record<string, string> = {}) =>
  Effect.runPromise(Effect.provide(effect, MemoryFs(files)));

/** One file of each pattern, away from any entry point. */
const dirty = `
import { readFileSync, existsSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { Effect } from "effect";
export const read = (p: string): string => { if (!existsSync(p)) throw new Error("gone"); return readFileSync(p, "utf8"); };
export const git = (): string => spawnSync("git", ["status"]).stdout.toString();
export const wrapped = (p: string) => Effect.gen(function* () { return yield* Effect.succeed(p); });
export async function later(): Promise<number> { return 1; }
export const now = (p: string): string => { console.log("reading", p); return runSync(Effect.succeed(p)); };
`;

test("each pattern is counted once in a file that holds one of each", () => {
  assert.deepEqual(countFile(`${S}/engine/dirty.ts`, dirty), {
    "fs-sync": 2, "throw-error": 1, "run-effect": 1, "async-fn": 1, "spawn-sync": 1, "console": 1, "gen-wrapper": 1,
  });
});

test("a pattern inside a string, a comment or a template is not counted", () => {
  const text = [
    "// readFileSync and throw new Error and console.log, in a comment",
    "/* spawnSync(\"git\") */",
    "export const says = \"readFileSync(p) and runSync(x) and console.warn(y)\";",
    "export const hint = `throw new Error(\"x\")`;",
  ].join("\n");
  assert.deepEqual(countFile(`${S}/engine/words.ts`, text), {});
});

test("an entry point may run an effect and print, and is still counted for reading a file", () => {
  const text = "import { readFileSync } from \"node:fs\";\nconsole.log(runSync(x));\nreadFileSync(\"a\");\n";
  assert.deepEqual(countFile(`${S}/interfaces/cli/naive.ts`, text), { "fs-sync": 1 });
  assert.deepEqual(countFile(`${S}/engine/x.ts`, text), { "fs-sync": 1, "run-effect": 1, "console": 1 });
});

test("a module's own command line is an edge too, and the body around it is not", () => {
  const text = [
    "export const go = () => console.warn(runPromise(p));",
    "if (import.meta.url === `file://${process.argv[1]}`) {",
    "  console.log(runSync(p));",
    "}",
  ].join("\n");
  assert.deepEqual(countFile(`${S}/engine/x.ts`, text), { "run-effect": 1, "console": 1 });
});

test("a named wrapper around Effect.gen is counted; Effect.fn, an inline thunk and a plain Effect.gen are not", () => {
  const text = [
    "export const named = (p: string) => Effect.gen(function* () { return p; });",
    "const block = (p: string) => { return Effect.gen(function* () { return p; }); };",
    "export const fn = Effect.fnUntraced(function* (p: string) { return p; });",
    "export const value = Effect.gen(function* () { return 1; });",
    "const lazy = Effect.suspend(() => Effect.gen(function* () { return 1; }));",
    "export const piped = (p: string) => Effect.gen(function* () { return p; }).pipe(Effect.orDie);",
  ].join("\n");
  assert.deepEqual(countFile(`${S}/engine/wrappers.ts`, text), { "gen-wrapper": 2 });
});

test("every pattern says what to write instead, and the ids are unique", () => {
  for (const p of PATTERNS) assert.ok(p.says.length > 20, p.id);
  assert.equal(new Set(PATTERNS.map((p) => p.id)).size, PATTERNS.length);
});

test("scope and entry points: tests, fixtures and declarations are out, scripts and frameworks are in", () => {
  for (const file of [`${S}/engine/goals.ts`, "scripts/build.ts", "frameworks/telos/adapter.ts", `${S}/records/validate.mjs`]) assert.ok(inScope(file), file);
  for (const file of [`${S}/engine/goals-test.ts`, `${S}/checks/test.ts`, `${S}/interfaces/tests/gate-test.ts`, `${S}/records/types/records.d.ts`, `${S}/records/examples/software/a.ts`, `${S}/engine/features/x.feature`, "test.ts", "site/app/page.tsx", "repos/effect/src/Effect.ts"]) assert.ok(!inScope(file), file);
  for (const file of [`${S}/interfaces/cli/naive.ts`, `${S}/interfaces/mcp/server.ts`, `${S}/interfaces/api/server.ts`, `${S}/core/effect/run.ts`, "scripts/build.ts"]) assert.ok(isEntry(file), file);
  for (const file of [`${S}/engine/goals.ts`, `${S}/interfaces/harness/run.ts`, "frameworks/telos/adapter.ts"]) assert.ok(!isEntry(file), file);
});

const baseline: Baseline = { files: { [`${S}/engine/a.ts`]: { "fs-sync": 2, "console": 1 } } };
const found = (counts: Found): Found => ({ [`${S}/engine/a.ts`]: {}, ...counts });

test("a file at its baseline passes", () => {
  assert.deepEqual(foundationErrors({ [`${S}/engine/a.ts`]: { "fs-sync": 2, "console": 1 } }, baseline), []);
});

test("a new file that holds a count fails, and a new file that holds none passes", () => {
  const out = foundationErrors({ ...baseline.files, [`${S}/engine/b.ts`]: { "throw-error": 1 }, [`${S}/engine/c.ts`]: {} }, baseline);
  assert.equal(out.length, 1);
  assert.match(out[0], /engine\/b\.ts: 1 throw-error, and it is not in .*effect-foundation\.json; a new file is an Effect program/);
});

test("a count above its entry fails, naming what to write instead", () => {
  const out = foundationErrors({ [`${S}/engine/a.ts`]: { "fs-sync": 3, "console": 1 } }, baseline);
  assert.equal(out.length, 1);
  assert.match(out[0], /3 fs-sync and .* allows 2; the new one goes through Effect \(a synchronous node:fs call/);
});

test("a count below its entry fails until the baseline is lowered in the same change", () => {
  const out = foundationErrors({ [`${S}/engine/a.ts`]: { "fs-sync": 1 } }, baseline);
  assert.equal(out.length, 2);
  assert.match(out.join("\n"), /1 fs-sync and .* says 2; lower its entry to 1/);
  assert.match(out.join("\n"), /0 console and .* says 1; lower its entry to 0/);
});

test("an entry for a file the check no longer reads fails", () => {
  assert.match(foundationErrors({}, baseline).join("\n"), new RegExp(`engine/a.ts: in .* but the check no longer reads it`));
});

test("an entry that names no pattern, or a count that is not a whole number of 1 or more, fails", () => {
  const bad = { files: { [`${S}/engine/a.ts`]: { "fs-sink": 2, "console": 0 } } } as unknown as Baseline;
  const out = foundationErrors(found({}), bad);
  assert.match(out.join("\n"), /names fs-sink, which is no pattern/);
  assert.match(out.join("\n"), /its console in .* must be a whole number of 1 or more/);
});

test("lowered() lowers a count, drops a clean file and a file that is gone, and never raises or adds", () => {
  const next = lowered({ [`${S}/engine/a.ts`]: { "fs-sync": 1, "console": 4 }, [`${S}/engine/new.ts`]: { "async-fn": 3 } }, baseline);
  assert.deepEqual(next.files, { [`${S}/engine/a.ts`]: { "fs-sync": 1, "console": 1 } });
  assert.deepEqual(lowered({ [`${S}/engine/a.ts`]: {} }, baseline).files, {});
  assert.deepEqual(lowered({}, baseline).files, {});
  assert.deepEqual(foundationErrors({ [`${S}/engine/a.ts`]: { "fs-sync": 2, "console": 1 } }, next), [
    `${S}/engine/a.ts: 2 fs-sync and ${BASELINE} allows 1; the new one goes through Effect (a synchronous node:fs call; reach files through VentureFs (core/effect/fs.ts))`,
  ]);
});

test("the baseline file is one line per file, sorted, and reads back as itself", () => {
  const text = formatBaseline({ says: "why", files: { "b.ts": { "console": 1 }, "a.ts": { "throw-error": 2, "fs-sync": 1 } } });
  assert.equal(text, "{\n  \"says\": \"why\",\n  \"files\": {\n    \"a.ts\": { \"fs-sync\": 1, \"throw-error\": 2 },\n    \"b.ts\": { \"console\": 1 }\n  }\n}\n");
  assert.deepEqual((JSON.parse(text) as Baseline).files["a.ts"], { "fs-sync": 1, "throw-error": 2 });
});

test("the report prints a total for every pattern and the files holding the most", () => {
  const lines = report({ "a.ts": { "fs-sync": 2 }, "b.ts": { "fs-sync": 5 }, "c.ts": {} }).join("\n");
  assert.match(lines, /3 files read, 2 holding something outside Effect/);
  assert.match(lines, /fs-sync: 7 in 2 files/);
  assert.match(lines, /5 {2}b\.ts\n\s+2 {2}a\.ts/);
  for (const p of PATTERNS) assert.match(lines, new RegExp(`\\n${p.id}: \\d+ in \\d+ file`), p.id);
});

test("the walk reads the scope and nothing else, and counts each file it reads", async () => {
  const files = {
    [`/r/${S}/engine/a.ts`]: "export const a = 1;\n",
    [`/r/${S}/engine/a-test.ts`]: dirty,
    [`/r/${S}/engine/tests/b.ts`]: dirty,
    [`/r/${S}/records/examples/software/c.ts`]: dirty,
    [`/r/${S}/engine/dirty.ts`]: dirty,
    "/r/scripts/tool.ts": dirty,
    "/r/frameworks/telos/adapter.ts": "import { readFileSync } from \"node:fs\";\nreadFileSync(\"a\");\n",
    "/r/site/app/page.tsx": dirty,
    "/r/repos/effect/x.ts": dirty,
    "/r/test.ts": dirty,
  };
  assert.deepEqual(await run(sourceFiles("/r"), files), [
    "frameworks/telos/adapter.ts", `${S}/engine/a.ts`, `${S}/engine/dirty.ts`, "scripts/tool.ts",
  ]);
  const counts = await run(foundCounts("/r"), files);
  assert.deepEqual(counts[`${S}/engine/a.ts`], {});
  assert.deepEqual(counts[`${S}/engine/dirty.ts`], { "fs-sync": 2, "throw-error": 1, "run-effect": 1, "async-fn": 1, "spawn-sync": 1, "console": 1, "gen-wrapper": 1 });
  // scripts/ is an entry point, so the same text keeps its reads and loses its run and its print.
  assert.deepEqual(counts["scripts/tool.ts"], { "fs-sync": 2, "throw-error": 1, "async-fn": 1, "spawn-sync": 1, "gen-wrapper": 1 });
});

test("a baseline that is not an object with files cannot run", async () => {
  for (const text of ["[]", "{}", "{\"files\": 3}"]) {
    const exit = await Effect.runPromise(Effect.exit(Effect.provide(checkEffectFoundation("/r"), MemoryFs({ [`/r/${BASELINE}`]: text }))));
    assert.equal(exit._tag, "Failure", text);
  }
});

test("the repository passes as it is, and the baseline holds every file that holds something", async () => {
  const root = new URL("../../../..", import.meta.url).pathname;
  const r = await runMain(checkEffectFoundation(root));
  assert.ok(r, "the check ran");
  assert.deepEqual(r.errors, []);
  const holding = Object.entries(r.found).filter(([, c]) => Object.keys(c).length).map(([f]) => f);
  assert.deepEqual(holding.sort(), Object.keys(r.baseline.files).sort());
  assert.ok(holding.length > 100, `${holding.length} files hold something`);
  assert.equal(r.found["packages/naive/src/checks/check-effect-foundation.ts"] !== undefined, true);
  assert.deepEqual(r.found["packages/naive/src/checks/check-effect-foundation.ts"], {}, "the check itself is an Effect program");
});
