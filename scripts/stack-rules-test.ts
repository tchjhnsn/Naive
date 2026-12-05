// Each stack rule fails on a copy that breaks it, and the repository passes as it is.
//
//   node scripts/stack-rules-test.ts

import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { check, HOME, parseAllow, parseExclusion, parseStack, scan, type Allow, type Stack, type StackMap } from "./stack-rules.ts";

const root = new URL("..", import.meta.url).pathname;
const map = parseStack(readFileSync(join(root, "scripts/stack-layers.json"), "utf8"));
const allow = parseAllow(readFileSync(join(root, "scripts/stack-rules.json"), "utf8"));
const exclusion = parseExclusion(readFileSync(join(root, "scripts/layers.json"), "utf8"));
const none: Allow = { files: {} };
let passed = 0;
const test = (name: string, fn: () => void): void => {
  fn();
  passed++;
  console.log(`ok ${name}`);
};

/** A small repository on disk at real paths, labelled by the map under test. Files are passed to scan() directly,
 *  so no git is needed. Every key of the map is tracked here, so only the file under test can fail. */
function findings(files: Record<string, string>, stack: StackMap = map, listed: Allow = allow): string[] {
  const dir = mkdtempSync(join(tmpdir(), "stack-rules-"));
  const all: Record<string, string> = {};
  for (const key of Object.keys(stack.paths)) all[/\.[a-z]+$/.test(key) ? key : `${key}/README.md`] = "";
  Object.assign(all, files);
  for (const [path, text] of Object.entries(all)) {
    mkdirSync(join(dir, path, ".."), { recursive: true });
    writeFileSync(join(dir, path), text);
  }
  return check(scan(dir, stack, exclusion, listed, Object.keys(all)), listed).map((f) => `${f.rule}: ${f.detail}`);
}

function withPath(path: string, stack: Stack): StackMap {
  return { layers: map.layers, paths: { ...map.paths, [path]: stack } };
}

const S = "packages/naive/src";

test("the repository passes as it is", () => {
  assert.deepEqual(check(scan(root, map, exclusion, allow), allow), []);
});

test("outside: a file tagged harness outside interfaces fails, naming the file", () => {
  const path = `${S}/engine/rogue.ts`;
  assert.deepEqual(findings({ [path]: "export {};" }, withPath(path, "harness")), [
    `outside: ${path} is harness, outside ${HOME}; list it with a reason in scripts/stack-rules.json, or move it under ${HOME}`,
  ]);
});

test("outside: model and runtime fail the same way, and tools, business and knowledge do not", () => {
  for (const stack of ["model", "runtime"] as const) {
    const path = `${S}/engine/${stack}-extra.ts`;
    assert.deepEqual(findings({ [path]: "export {};" }, withPath(path, stack)), [
      `outside: ${path} is ${stack}, outside ${HOME}; list it with a reason in scripts/stack-rules.json, or move it under ${HOME}`,
    ]);
  }
  for (const stack of ["tools", "business", "knowledge"] as const) {
    const path = `${S}/engine/${stack}-extra.ts`;
    assert.deepEqual(findings({ [path]: "export {};" }, withPath(path, stack)), []);
  }
});

test("outside: a harness file under interfaces passes, and so does one the allowlist names", () => {
  const listed = `${S}/engine/kept.ts`;
  assert.deepEqual(findings({
    [`${S}/interfaces/mcp/extra.ts`]: "export {};",
    [listed]: "export {};",
  }, withPath(listed, "harness"), { files: { ...allow.files, [listed]: "a reason" } }), []);
});

test("shrink: a listed file that is no longer outside interfaces must leave the list", () => {
  const path = `${S}/interfaces/mcp/extra.ts`;
  assert.deepEqual(findings({ [path]: "export {};" }, map, { files: { ...allow.files, [path]: "now under interfaces" } }), [
    `shrink: scripts/stack-rules.json lists ${path}, which is gone or no longer model, harness or runtime outside ${HOME}; remove it (the list may only shrink)`,
  ]);
});

test("shrink: retagging a listed file to business must leave the list", () => {
  const path = `${S}/engine/cascade.ts`;
  assert.deepEqual(findings({}, withPath(path, "business")), [
    `shrink: scripts/stack-rules.json lists ${path}, which is gone or no longer model, harness or runtime outside ${HOME}; remove it (the list may only shrink)`,
  ]);
});

test("labelled: a source file with no stack layer fails, and a test or a data file with none passes", () => {
  assert.deepEqual(findings({ "newunit/x.ts": "export {};", "newunit/x-test.ts": "export {};", "newunit/notes.md": "" }), [
    "labelled: newunit/x.ts has no stack layer; add it, or a folder above it, to paths in scripts/stack-layers.json",
  ]);
});

test("present: a path in the map that is no tracked file or folder fails", () => {
  const dir = mkdtempSync(join(tmpdir(), "stack-rules-"));
  const found = check(scan(dir, map, exclusion, none, []), none).map((f) => f.detail);
  assert.ok(found.includes(`scripts/stack-layers.json names ${S}/engine/cascade.ts, which is no tracked file or folder; remove it`), JSON.stringify(found));
  assert.equal(found.length, Object.keys(map.paths).length);
});

test("present: a listed path that is no tracked file fails, and shrink names it too", () => {
  assert.deepEqual(findings({}, map, { files: { ...allow.files, "missing/gone.ts": "not here" } }), [
    "shrink: scripts/stack-rules.json lists missing/gone.ts, which is gone or no longer model, harness or runtime outside packages/naive/src/interfaces; remove it (the list may only shrink)",
    "present: scripts/stack-rules.json names missing/gone.ts, which is no tracked file or folder; remove it",
  ]);
});

test("the map refuses a stack outside the six, a layers block that is not the six, and a listed file with no reason", () => {
  assert.throws(() => parseStack(JSON.stringify({ layers: map.layers, paths: { a: "nope" } })), /a has stack nope/);
  const layers = Object.fromEntries(Object.entries(map.layers).filter(([name]) => name !== "tools"));
  assert.throws(() => parseStack(JSON.stringify({ layers, paths: {} })), /layers must be/);
  assert.throws(() => parseAllow(JSON.stringify({ files: { "a.ts": "" } })), /a\.ts needs a reason/);
});

console.log(`${passed} tests passed`);
