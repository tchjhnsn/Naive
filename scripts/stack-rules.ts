// The stack rules (docs/design/AGENT_STACK_2026-12-01.md, sections 4, 5 and 10, pushback P2).
//
//   node scripts/stack-rules.ts
//
// Every source file has a stack layer as well as its A to D layer. The six layers are business, model, harness,
// runtime, knowledge and tools, named in scripts/stack-layers.json. A file takes the layer of the longest path in
// `paths` that is the file or a folder above it. What counts as a source file is scripts/layers.json: its `tests`
// pattern and its `excluded` paths, so this check and the layer check leave out the same files. Four rules:
//
//   outside    A file tagged model, harness or runtime sits outside packages/naive/src/interfaces/ and is not listed
//              with a reason in scripts/stack-rules.json. Adapters, skills, hooks and the MCP server live under
//              interfaces/, which is the plug-in. The list is the exception.
//   shrink     Every file listed in scripts/stack-rules.json still exists and is still model, harness or runtime
//              outside interfaces/. Moving one or retagging it means removing it from the list in the same change,
//              so the list only shrinks.
//   labelled   Every source file has a stack layer.
//   present    Every path in scripts/stack-layers.json and scripts/stack-rules.json is a tracked file or folder.
//
// Not built: moving the frozen files under interfaces/, and confining tools the way this confines model, harness
// and runtime.

import { existsSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { CODE, tracked } from "./dependency-rules.ts";

export const STACKS = ["business", "model", "harness", "runtime", "knowledge", "tools"] as const;
export type Stack = (typeof STACKS)[number];
/** Where a plug-in lives. Model, harness and runtime code outside this folder is the exception the allowlist names. */
export const HOME = "packages/naive/src/interfaces";
const OUTSIDE = new Set<Stack>(["model", "harness", "runtime"]);

export type StackMap = {
  readonly layers: Readonly<Record<Stack, string>>;
  readonly paths: Readonly<Record<string, Stack>>;
};
export type Allow = { readonly files: Readonly<Record<string, string>> };
export type Exclusion = { readonly tests: string; readonly excluded: readonly string[] };
export type OutsideFile = { readonly file: string; readonly stack: Stack };
export type Unused = { readonly path: string; readonly from: "scripts/stack-layers.json" | "scripts/stack-rules.json" };
export type Scan = { readonly outside: readonly OutsideFile[]; readonly unlabelled: readonly string[]; readonly unused: readonly Unused[] };
export type Finding = { readonly rule: "outside" | "shrink" | "labelled" | "present"; readonly detail: string };

function objectOf(text: string, file: string): Record<string, unknown> {
  const raw: unknown = JSON.parse(text);
  if (typeof raw !== "object" || raw === null || Array.isArray(raw)) throw new Error(`${file}: not an object`);
  return raw as Record<string, unknown>;
}

function isStack(value: unknown): value is Stack {
  return typeof value === "string" && (STACKS as readonly string[]).includes(value);
}

/** Reads scripts/stack-layers.json, refusing a layer outside the six and a layers block that is not those six. */
export function parseStack(text: string): StackMap {
  const raw = objectOf(text, "scripts/stack-layers.json");
  const layers = raw.layers;
  if (typeof layers !== "object" || layers === null || Array.isArray(layers)) throw new Error(`scripts/stack-layers.json: layers must be ${STACKS.join(", ")}`);
  const described = layers as Record<string, unknown>;
  if (Object.keys(described).length !== STACKS.length || STACKS.some((s) => !(s in described))) {
    throw new Error(`scripts/stack-layers.json: layers must be ${STACKS.join(", ")}`);
  }
  for (const s of STACKS) {
    if (typeof described[s] !== "string" || described[s] === "") throw new Error(`scripts/stack-layers.json: layers.${s} must say what the layer is`);
  }
  const pathsRaw = raw.paths;
  if (typeof pathsRaw !== "object" || pathsRaw === null || Array.isArray(pathsRaw)) throw new Error("scripts/stack-layers.json: paths must be an object");
  const paths: Record<string, Stack> = {};
  for (const [path, layer] of Object.entries(pathsRaw)) {
    if (!isStack(layer)) throw new Error(`scripts/stack-layers.json: ${path} has stack ${String(layer)}, not one of ${STACKS.join(", ")}`);
    paths[path] = layer;
  }
  return { layers: described as StackMap["layers"], paths };
}

/** Reads scripts/stack-rules.json. Each listed file needs a reason, so a blank entry cannot hold a place. */
export function parseAllow(text: string): Allow {
  const raw = objectOf(text, "scripts/stack-rules.json");
  const files = raw.files;
  if (typeof files !== "object" || files === null || Array.isArray(files)) throw new Error("scripts/stack-rules.json: files must be an object");
  const out: Record<string, string> = {};
  for (const [path, reason] of Object.entries(files)) {
    if (typeof reason !== "string" || reason === "") throw new Error(`scripts/stack-rules.json: ${path} needs a reason`);
    out[path] = reason;
  }
  return { files: out };
}

/** The test pattern and the excluded paths from scripts/layers.json, so both checks leave out the same files. */
export function parseExclusion(text: string): Exclusion {
  const raw = objectOf(text, "scripts/layers.json");
  if (typeof raw.tests !== "string" || raw.tests === "") throw new Error("scripts/layers.json: tests must be a string");
  const excluded = raw.excluded;
  if (typeof excluded !== "object" || excluded === null || Array.isArray(excluded)) throw new Error("scripts/layers.json: excluded must be an object");
  return { tests: raw.tests, excluded: Object.keys(excluded) };
}

/** The stack of a path: the longest key in the map or the exclusion list that is the path or a folder above it,
 *  "excluded" for a test file or an excluded path, and undefined when no key applies. */
function stackOf(map: StackMap, tests: RegExp, excluded: ReadonlySet<string>, path: string): Stack | "excluded" | undefined {
  if (tests.test(path)) return "excluded";
  let key: string | undefined;
  for (const k of [...Object.keys(map.paths), ...excluded]) {
    if ((path === k || path.startsWith(`${k}/`)) && k.length > (key?.length ?? -1)) key = k;
  }
  if (key === undefined) return undefined;
  return excluded.has(key) ? "excluded" : map.paths[key];
}

function atHome(path: string): boolean {
  return path === HOME || path.startsWith(`${HOME}/`);
}

/** The source files tagged model, harness or runtime outside interfaces/, the source files with no stack layer,
 *  and the map or allowlist paths that name no tracked file or folder. */
export function scan(root: string, map: StackMap, exclusion: Exclusion, allow: Allow, files = tracked(root)): Scan {
  const tests = new RegExp(exclusion.tests);
  const excluded = new Set(exclusion.excluded);
  const unlabelled: string[] = [];
  const outside: OutsideFile[] = [];
  for (const file of files) {
    if (!CODE.test(file) || file.includes("node_modules/") || !existsSync(join(root, file))) continue;
    const stack = stackOf(map, tests, excluded, file);
    if (stack === undefined) unlabelled.push(file);
    if (stack === undefined || stack === "excluded" || !OUTSIDE.has(stack) || atHome(file)) continue;
    outside.push({ file, stack });
  }
  const present = new Set(files.flatMap((f) => f.split("/").map((_, i, parts) => parts.slice(0, i + 1).join("/"))));
  const unused: Unused[] = [
    ...Object.keys(map.paths).filter((k) => !present.has(k)).map((path) => ({ path, from: "scripts/stack-layers.json" as const })),
    ...Object.keys(allow.files).filter((k) => !present.has(k)).map((path) => ({ path, from: "scripts/stack-rules.json" as const })),
  ];
  outside.sort((a, b) => a.file.localeCompare(b.file));
  unlabelled.sort();
  unused.sort((a, b) => a.from.localeCompare(b.from) || a.path.localeCompare(b.path));
  return { outside, unlabelled, unused };
}

/** Findings for the four rules. */
export function check(found: Scan, allow: Allow): Finding[] {
  const listed = new Set(Object.keys(allow.files));
  const current = new Set(found.outside.map((e) => e.file));
  const out: Finding[] = [];
  for (const e of found.outside) {
    if (listed.has(e.file)) continue;
    out.push({ rule: "outside", detail: `${e.file} is ${e.stack}, outside ${HOME}; list it with a reason in scripts/stack-rules.json, or move it under ${HOME}` });
  }
  for (const k of [...listed].sort()) {
    if (current.has(k)) continue;
    out.push({ rule: "shrink", detail: `scripts/stack-rules.json lists ${k}, which is gone or no longer model, harness or runtime outside ${HOME}; remove it (the list may only shrink)` });
  }
  for (const f of found.unlabelled) out.push({ rule: "labelled", detail: `${f} has no stack layer; add it, or a folder above it, to paths in scripts/stack-layers.json` });
  for (const u of found.unused) out.push({ rule: "present", detail: `${u.from} names ${u.path}, which is no tracked file or folder; remove it` });
  return out;
}

if (process.argv[1] && relative(process.argv[1], fileURLToPath(import.meta.url)) === "") {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const map = parseStack(readFileSync(join(root, "scripts/stack-layers.json"), "utf8"));
  const allow = parseAllow(readFileSync(join(root, "scripts/stack-rules.json"), "utf8"));
  const exclusion = parseExclusion(readFileSync(join(root, "scripts/layers.json"), "utf8"));
  const findings = check(scan(root, map, exclusion, allow), allow);
  for (const f of findings) console.log(`FAIL  ${f.rule}: ${f.detail}`);
  if (findings.length) process.exit(1);
  console.log(`pass  stack rules: every source file has a stack layer, and no model, harness or runtime file sits outside ${HOME} beyond the ${Object.keys(allow.files).length} listed in scripts/stack-rules.json`);
}
