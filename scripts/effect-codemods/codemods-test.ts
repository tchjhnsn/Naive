// Tests the Effect codemods on the fixtures beside them (scripts/effect-codemods/fixtures/).
//
// Each case names a codemod, a repository path to pretend the fixture sits at (the codemods write relative imports
// from it), the expected text and the refusals it must report. A case whose expected file is the input unchanged is
// one the codemod must refuse. Every case is run twice, because a codemod that is not idempotent would rewrite its
// own output.
//
//   node scripts/effect-codemods/codemods-test.ts

import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { applyEdits, importPath } from "./ast.ts";
import { asyncFn } from "./async-fn.ts";
import { consolePrints } from "./console.ts";
import { fsSync } from "./fs-sync.ts";
import { codemods, OWNED_ELSEWHERE, refusalLines } from "./run.ts";
import { runEffect } from "./run-effect.ts";
import { kebab, TAGS, tagFor, throwError } from "./throw-error.ts";

const here = new URL(".", import.meta.url).pathname;
const fixtures = join(here, "fixtures");
const write = process.argv.includes("--write");
const results: [string, boolean][] = [];
const test = (name: string, fn: () => void) => {
  try { fn(); results.push([name, true]); } catch (e) { results.push([name, false]); console.error(name, e); }
};

const all = [asyncFn, fsSync, runEffect, throwError, consolePrints(false)];
const by = (id: string) => { const c = all.find((x) => x.id === id); if (c === undefined) throw new Error(`no codemod ${id}`); return c; };

type Case = { readonly name: string; readonly codemod: string; readonly at: string; readonly refuses: readonly string[]; readonly outside?: Readonly<Record<string, string>> };

const CASES: readonly Case[] = [
  { name: "fs-sync-basic", codemod: "fs-sync", at: "packages/naive/src/terms/x.ts", refuses: [] },
  { name: "fs-sync-callback", codemod: "fs-sync", at: "packages/naive/src/terms/x.ts", refuses: ["it sits in a nested function or a callback"] },
  { name: "fs-sync-dirents", codemod: "fs-sync", at: "packages/naive/src/roles/x.ts", refuses: ["note: VentureFs.listEntries gives { name, isDirectory }"] },
  { name: "console-channels", codemod: "console", at: "packages/naive/src/terms/x.ts", refuses: ["the function it sits in is not an Effect yet"] },
  { name: "throw-tagged", codemod: "throw-error", at: "packages/naive/src/terms/x.ts", refuses: ["still a thrown defect"] },
  { name: "async-effect", codemod: "async-fn", at: "packages/naive/src/engine/x.ts", refuses: [] },
  { name: "run-effect-lift", codemod: "run-effect", at: "packages/naive/src/engine/x.ts", refuses: ["the chain to lift is one -> two"] },
  { name: "console-main-guard", codemod: "console", at: "packages/naive/src/terms/x.ts", refuses: [] },
];

/** A unit of more than one file: the codemod walks the call from the test, through b.ts, to the read in a.ts. */
const ACROSS = {
  "packages/naive/src/terms/a.ts": "fs-sync-across-files.a",
  "packages/naive/src/terms/b.ts": "fs-sync-across-files.b",
  "packages/naive/src/terms/b-test.ts": "fs-sync-across-files.c",
} as const;

test("fs-sync walks a call across the files of a unit, and a test at the edge runs the Effect instead of becoming one", () => {
  const unit = Object.fromEntries(Object.entries(ACROSS).map(([at, name]) => [at, readFileSync(join(fixtures, `${name}.input.txt`), "utf8")]));
  const out = fsSync.run(unit, unit);
  for (const [at, name] of Object.entries(ACROSS)) {
    const got = out.files[at] ?? unit[at];
    if (write) writeFileSync(join(fixtures, `${name}.expected.txt`), got);
    assert.equal(got, readFileSync(join(fixtures, `${name}.expected.txt`), "utf8"), `${name} differs; run with --write to record it`);
  }
  assert.equal(out.refusals.filter((r) => !r.why.startsWith("note:")).length, 0, refusalLines(out.refusals).join("\n"));
  const again = fsSync.run({ ...unit, ...out.files }, { ...unit, ...out.files });
  for (const at of Object.keys(ACROSS)) assert.equal(again.files[at], undefined, `${at} is not idempotent`);
});

test("a file of the unit that refuses holds back the file whose Effects it calls, and the refusal names it", () => {
  const unit = Object.fromEntries(Object.entries(ACROSS).map(([at, name]) => [at, readFileSync(join(fixtures, `${name}.input.txt`), "utf8")]));
  // b.ts now calls the read inside a callback, which cannot yield, so neither b.ts nor a.ts may be converted.
  unit["packages/naive/src/terms/b.ts"] = unit["packages/naive/src/terms/b.ts"].replace("return scopes(root).length;", "return [root].map((r) => scopes(r)).length;");
  const out = fsSync.run(unit, unit);
  assert.equal(out.files["packages/naive/src/terms/a.ts"], undefined, "a.ts was converted although its caller refused");
  assert.ok(refusalLines(out.refusals).join("\n").includes("packages/naive/src/terms/b.ts calls it and is refused"));
});

for (const c of CASES) {
  test(`${c.name}: ${c.codemod} rewrites the fixture as expected and says why it left the rest`, () => {
    const input = readFileSync(join(fixtures, `${c.name}.input.txt`), "utf8");
    const unit = { [c.at]: input };
    const out = by(c.codemod).run(unit, { ...unit, ...(c.outside ?? {}) });
    const got = out.files[c.at] ?? input;
    if (write) writeFileSync(join(fixtures, `${c.name}.expected.txt`), got);
    assert.equal(got, readFileSync(join(fixtures, `${c.name}.expected.txt`), "utf8"), `${c.name} differs; run with --write to record it`);
    const said = refusalLines(out.refusals).join("\n");
    for (const want of c.refuses) assert.ok(said.includes(want), `${c.name} should say "${want}", said:\n${said}`);
    if (c.refuses.length === 0) assert.equal(out.refusals.filter((r) => !r.why.startsWith("note:")).length, 0, `${c.name} refused: ${said}`);
  });

  test(`${c.name}: running ${c.codemod} again changes nothing`, () => {
    const once = readFileSync(join(fixtures, `${c.name}.expected.txt`), "utf8");
    const again = by(c.codemod).run({ [c.at]: once }, { [c.at]: once });
    assert.equal(again.files[c.at] ?? once, once, `${c.name} is not idempotent`);
  });
}

test("a print whose name the file already binds is refused, because the import would shadow it", () => {
  const input = "import { Effect } from \"effect\";\nconst out = 1;\nexport const f = Effect.fnUntraced(function* () { console.log(out); });\n";
  const at = "packages/naive/src/terms/x.ts";
  const made = consolePrints(false).run({ [at]: input }, { [at]: input });
  assert.equal(made.files[at], undefined);
  assert.ok(refusalLines(made.refusals).join("\n").includes("it already declares out"));
});

test("a refused file is left exactly as it was, byte for byte", () => {
  const input = readFileSync(join(fixtures, "fs-sync-callback.input.txt"), "utf8");
  const out = fsSync.run({ "packages/naive/src/terms/x.ts": input });
  assert.equal(out.files["packages/naive/src/terms/x.ts"], undefined);
  assert.ok(out.refusals.length > 0);
});

test("a function a file outside the unit imports is refused, and the refusal names that file", () => {
  const input = "import { readFileSync } from \"node:fs\";\nexport function read(p: string): string { return readFileSync(p, \"utf8\"); }\n";
  const out = fsSync.run(
    { "packages/naive/src/terms/x.ts": input },
    { "packages/naive/src/terms/x.ts": input, "packages/naive/src/checks/check-y.ts": "import { read } from \"../terms/x.ts\";\nread(\"a\");\n" },
  );
  assert.equal(out.files["packages/naive/src/terms/x.ts"], undefined);
  assert.ok(refusalLines(out.refusals).join("\n").includes("packages/naive/src/checks/check-y.ts"));
});

test("the tag table reads a refusal as Refused with the function's name as its rule, and everything else as CannotRun", () => {
  assert.deepEqual(tagFor('"it refused the line"', "authorFromProcess".replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase()), { tag: "Refused", fields: '{ rule: "author-from-process", message: "it refused the line" }' });
  assert.deepEqual(tagFor("`no cases for ${level}`", "admit"), { tag: "CannotRun", fields: "{ message: `no cases for ${level}` }" });
  assert.equal(kebab("readOperatingRules"), "read-operating-rules");
  assert.equal(TAGS[TAGS.length - 1].tag, "CannotRun");
});

test("edits that overlap are reported and never applied", () => {
  const got = applyEdits("abcdef", [{ from: 0, to: 3, text: "X" }, { from: 2, to: 4, text: "Y" }]);
  assert.equal(got.text, "abcdef");
  assert.ok(got.overlap !== undefined);
});

test("an import path is written the way Naive writes it, relative and with the .ts kept", () => {
  assert.equal(importPath("packages/naive/src/terms/admit.ts", "packages/naive/src/core/effect/fs.ts"), "../core/effect/fs.ts");
  assert.equal(importPath("packages/naive/src/terms/admit.ts", "packages/naive/src/terms/engine.ts"), "./engine.ts");
  assert.equal(importPath("scripts/effect-codemods/run.ts", "packages/naive/src/core/effect/fs.ts"), "../../packages/naive/src/core/effect/fs.ts");
});

test("the driver runs the five codemods in the order a conversion needs, and holds the files another thread owns", () => {
  assert.deepEqual(codemods(false).map((c) => c.id), ["async-fn", "fs-sync", "run-effect", "throw-error", "console"]);
  assert.ok(OWNED_ELSEWHERE.includes("packages/naive/src/engine/workflow-run.ts"));
});

for (const [name, ok] of results) console.log(`${ok ? "ok  " : "FAIL"} ${name}`);
if (results.some(([, ok]) => !ok)) process.exitCode = 1;
