// The layer rules (docs/design/TOP_DOWN_REORGANIZATION_2026-11-30.md, R1).
//
//   node scripts/layer-rules.ts            check, exit 1 on a broken rule
//   node scripts/layer-rules.ts --report   print the wrong-way imports by layer pair, then each one
//
// Naive has four layers, named in scripts/layers.json: A the record store platform, B the Naive framework, C harnesses
// and D agents. A imports only A, B imports A and B, and C and D import any layer. Each source file takes the layer of
// the longest path in `paths` that is the file or a folder above it. Tests, vendored code and repository tooling are
// left out (`tests` and `excluded`). Three rules:
//
//   direction   A file imports only files of the layers its own layer may import (`may_import`), unless the import is
//               listed in scripts/layer-rules.json. That list holds the wrong-way imports that existed when the check
//               began, so the check passes now and fails on any new one.
//   shrink      Every import listed in scripts/layer-rules.json still exists and still goes the wrong way. Fixing one
//               means removing it from the list in the same change, so the list only shrinks.
//   labelled    Every source file has a layer or is left out, and every path in scripts/layers.json is a tracked file or
//               folder. A folder of data (agents/, packages/naive/library/) may carry a layer too, for the map.
//
// An import is what scripts/dependency-rules.ts counts, read with its parser: a relative specifier whose target file
// exists, less type-only imports. An edge is one importing file and one imported file, however many times it imports it.

import { existsSync, readFileSync, statSync } from "node:fs";
import { dirname, join, normalize, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { CODE, specifiers, tracked } from "./dependency-rules.ts";

export type Layer = "A" | "B" | "C" | "D";
export type LayerMap = {
  readonly may_import: Readonly<Record<Layer, readonly Layer[]>>;
  readonly tests: string;
  readonly excluded: Readonly<Record<string, string>>;
  readonly paths: Readonly<Record<string, Layer>>;
};
export type Known = { readonly edges: readonly string[] };
export type Edge = { readonly key: string; readonly from: string; readonly to: string; readonly fromLayer: Layer; readonly toLayer: Layer };
export type Scan = { readonly wrongWay: readonly Edge[]; readonly unlabelled: readonly string[]; readonly unused: readonly string[] };
export type Finding = { readonly rule: "direction" | "shrink" | "labelled"; readonly detail: string };

const LAYERS: readonly string[] = ["A", "B", "C", "D"];

/** Reads scripts/layers.json, refusing a layer outside A to D and a path both labelled and excluded. */
export function parseLayers(text: string): LayerMap {
  const map = JSON.parse(text) as LayerMap;
  for (const [path, layer] of Object.entries(map.paths)) {
    if (!LAYERS.includes(layer)) throw new Error(`scripts/layers.json: ${path} has layer ${layer}, not one of ${LAYERS.join(", ")}`);
    if (path in map.excluded) throw new Error(`scripts/layers.json: ${path} is both labelled and excluded`);
  }
  for (const layer of LAYERS) {
    const may = map.may_import[layer as Layer];
    if (!may?.every((l) => LAYERS.includes(l))) throw new Error(`scripts/layers.json: may_import of ${layer} must list layers among ${LAYERS.join(", ")}`);
  }
  return map;
}

/** The label of a path: the layer of the longest key in `paths` or `excluded` that is the path or a folder above it,
 *  "excluded" for a test file or an excluded path, and undefined when no key applies. */
function labelOf(map: LayerMap, tests: RegExp, path: string): Layer | "excluded" | undefined {
  if (tests.test(path)) return "excluded";
  let key: string | undefined;
  for (const k of [...Object.keys(map.paths), ...Object.keys(map.excluded)]) {
    if ((path === k || path.startsWith(`${k}/`)) && k.length > (key?.length ?? -1)) key = k;
  }
  if (key === undefined) return undefined;
  return key in map.excluded ? "excluded" : map.paths[key];
}

/** Walks the file-level import graph: the wrong-way edges, the source files with no label, and the map's keys that
 *  name no tracked file or folder. Excluded files are not read. */
export function scan(root: string, map: LayerMap, files = tracked(root)): Scan {
  const tests = new RegExp(map.tests);
  const unlabelled: string[] = [];
  const wrongWay = new Map<string, Edge>();
  for (const file of files) {
    if (!CODE.test(file) || file.includes("node_modules/") || !existsSync(join(root, file))) continue;
    const from = labelOf(map, tests, file);
    if (from === undefined) unlabelled.push(file);
    if (from === undefined || from === "excluded") continue;
    for (const m of specifiers(readFileSync(join(root, file), "utf8"))) {
      const to = normalize(join(dirname(file), m[1]));
      if (to.startsWith("..") || !existsSync(join(root, to)) || statSync(join(root, to)).isDirectory()) continue;
      const toLayer = labelOf(map, tests, to);
      if (toLayer === undefined || toLayer === "excluded" || map.may_import[from].includes(toLayer)) continue;
      const key = `${file} -> ${to}`;
      wrongWay.set(key, { key, from: file, to, fromLayer: from, toLayer });
    }
  }
  const present = new Set(files.flatMap((f) => f.split("/").map((_, i, parts) => parts.slice(0, i + 1).join("/"))));
  const unused = [...Object.keys(map.paths), ...Object.keys(map.excluded)].filter((k) => !present.has(k)).sort();
  return { wrongWay: [...wrongWay.values()].sort((a, b) => a.key.localeCompare(b.key)), unlabelled: unlabelled.sort(), unused };
}

/** Findings for the three rules, given a scan and the listed wrong-way edges. */
export function check(found: Scan, map: LayerMap, known: Known): Finding[] {
  const listed = new Set(known.edges);
  const current = new Set(found.wrongWay.map((e) => e.key));
  const out: Finding[] = [];
  for (const e of found.wrongWay) {
    if (listed.has(e.key)) continue;
    out.push({ rule: "direction", detail: `${e.from} (${e.fromLayer}) imports ${e.to} (${e.toLayer}), but layer ${e.fromLayer} may import only ${map.may_import[e.fromLayer].join(", ")} (scripts/layers.json)` });
  }
  for (const k of [...listed].sort()) {
    if (!current.has(k)) out.push({ rule: "shrink", detail: `scripts/layer-rules.json lists ${k}, which is gone or no longer goes the wrong way; remove it (the list may only shrink)` });
  }
  for (const f of found.unlabelled) out.push({ rule: "labelled", detail: `${f} has no layer; add it, or a folder above it, to paths in scripts/layers.json` });
  for (const k of found.unused) out.push({ rule: "labelled", detail: `scripts/layers.json names ${k}, which is no tracked file or folder; remove it` });
  return out;
}

/** The wrong-way edges grouped by layer pair, each pair with its count, then each edge. */
export function report(found: Scan, known: Known): string[] {
  const listed = new Set(known.edges);
  const byPair = new Map<string, Edge[]>();
  for (const e of found.wrongWay) {
    const pair = `${e.fromLayer} -> ${e.toLayer}`;
    byPair.set(pair, [...(byPair.get(pair) ?? []), e]);
  }
  const pairs = [...byPair.keys()].sort();
  const lines = [`wrong-way edges: ${found.wrongWay.length} (${found.wrongWay.filter((e) => listed.has(e.key)).length} listed in scripts/layer-rules.json)`];
  for (const p of pairs) lines.push(`  ${p}  ${byPair.get(p)!.length}`);
  for (const p of pairs) {
    lines.push("", p);
    for (const e of byPair.get(p)!) lines.push(`  ${e.from} -> ${e.to}${listed.has(e.key) ? "" : "  (not listed)"}`);
  }
  return lines;
}

if (process.argv[1] && relative(process.argv[1], fileURLToPath(import.meta.url)) === "") {
  const root = fileURLToPath(new URL("..", import.meta.url));
  const map = parseLayers(readFileSync(join(root, "scripts/layers.json"), "utf8"));
  const known = JSON.parse(readFileSync(join(root, "scripts/layer-rules.json"), "utf8")) as Known;
  const found = scan(root, map);
  if (process.argv.includes("--report")) {
    for (const line of report(found, known)) console.log(line);
  } else {
    const findings = check(found, map, known);
    for (const f of findings) console.log(`FAIL  ${f.rule}: ${f.detail}`);
    if (findings.length) process.exit(1);
    console.log(`pass  layer rules: every source file has a layer, and no import goes the wrong way beyond the ${known.edges.length} listed in scripts/layer-rules.json`);
  }
}
