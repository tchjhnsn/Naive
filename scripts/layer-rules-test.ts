// Each layer rule fails on a copy that breaks it, and the repository passes as it is.
//
//   node scripts/layer-rules-test.ts

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check, parseLayers, scan, type Known } from "./layer-rules.ts";

const root = new URL("..", import.meta.url).pathname;
const map = parseLayers(readFileSync(join(root, "scripts/layers.json"), "utf8"));
const known = JSON.parse(readFileSync(join(root, "scripts/layer-rules.json"), "utf8")) as Known;
const none: Known = { edges: [] };
let passed = 0;
const test = (name: string, fn: () => void): void => {
  fn();
  passed++;
  console.log(`ok ${name}`);
};

/** A small repository on disk at real paths, labelled by the real scripts/layers.json. Files are passed to scan()
 *  directly, so no git is needed. Every key of the map is tracked here, so only the file under test can fail. */
function findings(files: Record<string, string>, listed: Known = none): string[] {
  const dir = mkdtempSync(join(tmpdir(), "layer-rules-"));
  const all: Record<string, string> = {};
  for (const key of [...Object.keys(map.paths), ...Object.keys(map.excluded)]) all[/\.[a-z]+$/.test(key) ? key : `${key}/README.md`] = "";
  Object.assign(all, files);
  for (const [path, text] of Object.entries(all)) {
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return check(scan(dir, map, Object.keys(all)), map, listed).map((f) => `${f.rule}: ${f.detail}`);
}

const S = "packages/naive/src";

test("the repository passes as it is", () => {
  assert.deepEqual(check(scan(root, map), map, known), []);
});

test("direction: an added import from A to B fails, naming the file", () => {
  assert.deepEqual(findings({ [`${S}/store/x.ts`]: `import { g } from "../engine/goals.ts";`, [`${S}/engine/goals.ts`]: "export const g = 1;" }), [
    `direction: ${S}/store/x.ts (A) imports ${S}/engine/goals.ts (B), but layer A may import only A (scripts/layers.json)`,
  ]);
});

test("direction: imports down or within a layer pass, and C and D import any layer", () => {
  assert.deepEqual(findings({
    [`${S}/engine/goals.ts`]: `import "../store/x.ts";\nimport "./other.ts";`,
    [`${S}/engine/other.ts`]: "export {};",
    [`${S}/store/x.ts`]: `import "../core/y.ts";`,
    [`${S}/core/y.ts`]: "export {};",
    [`${S}/interfaces/cli/z.ts`]: `import "../../engine/agents/w.ts";\nimport "../../engine/goals.ts";`,
    [`${S}/engine/agents/w.ts`]: `import "../../interfaces/cli/z.ts";`,
  }), []);
});

test("direction: a file label overrides its folder's, both ways", () => {
  const found = findings({ [`${S}/engine/sync.ts`]: `import "./goals.ts";`, [`${S}/engine/goals.ts`]: `import "./sync.ts";` });
  assert.deepEqual(found, [`direction: ${S}/engine/sync.ts (A) imports ${S}/engine/goals.ts (B), but layer A may import only A (scripts/layers.json)`]);
});

test("direction: a type-only import is not an edge, and a test or excluded file is not checked", () => {
  assert.deepEqual(findings({
    [`${S}/store/x.ts`]: `import type { G } from "../engine/goals.ts";\nimport "../../../../scripts/tool.ts";`,
    [`${S}/store/x-test.ts`]: `import "../engine/goals.ts";`,
    [`${S}/engine/goals.ts`]: "export type G = 1;",
    "scripts/tool.ts": `import "../packages/naive/src/engine/agents/w.ts";`,
    [`${S}/engine/agents/w.ts`]: "export {};",
  }), []);
});

test("direction: a listed wrong-way import passes", () => {
  const files = { [`${S}/store/x.ts`]: `import "../engine/goals.ts";\nimport "../engine/goals.ts";`, [`${S}/engine/goals.ts`]: "export {};" };
  assert.deepEqual(findings(files, { edges: [`${S}/store/x.ts -> ${S}/engine/goals.ts`] }), []);
});

test("shrink: a listed import that is gone must leave the list", () => {
  assert.deepEqual(findings({ [`${S}/store/x.ts`]: "export {};" }, { edges: [`${S}/store/x.ts -> ${S}/engine/goals.ts`] }), [
    `shrink: scripts/layer-rules.json lists ${S}/store/x.ts -> ${S}/engine/goals.ts, which is gone or no longer goes the wrong way; remove it (the list may only shrink)`,
  ]);
});

test("labelled: a source file with no layer fails, and a data file with none passes", () => {
  assert.deepEqual(findings({ "newunit/x.ts": "export {};", "newunit/notes.md": "" }), [
    "labelled: newunit/x.ts has no layer; add it, or a folder above it, to paths in scripts/layers.json",
  ]);
});

test("labelled: a path in the map that is no tracked file or folder fails", () => {
  const dir = mkdtempSync(join(tmpdir(), "layer-rules-"));
  const found = check(scan(dir, map, []), map, none).map((f) => f.detail);
  assert.ok(found.includes("scripts/layers.json names packages/naive/src/engine/sync.ts, which is no tracked file or folder; remove it"), JSON.stringify(found));
  assert.equal(found.length, Object.keys(map.paths).length + Object.keys(map.excluded).length);
});

test("the map refuses a layer outside A to D and a path both labelled and excluded", () => {
  const base = { may_import: map.may_import, tests: map.tests, excluded: {} };
  assert.throws(() => parseLayers(JSON.stringify({ ...base, paths: { a: "E" } })), /a has layer E/);
  assert.throws(() => parseLayers(JSON.stringify({ ...base, excluded: { a: "why" }, paths: { a: "A" } })), /a is both labelled and excluded/);
});

console.log(`${passed} tests passed`);
