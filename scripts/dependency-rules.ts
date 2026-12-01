// The monorepo's dependency rules (plan: the monorepo rebuild, PR 2).
//
//   node scripts/dependency-rules.ts            check, exit 1 on a broken rule
//   node scripts/dependency-rules.ts --graph    print the import graph between units
//
// Five rules:
//
//   acyclic       Units import each other without cycles. A unit is a folder of packages/naive/src, another folder
//                 of packages/naive, another package under packages/, or else a tracked top-level folder. Today's cycles are listed in
//                 scripts/dependency-rules.json as known, so the check passes now and fails on any new cycle, on a
//                 known cycle that grew, and on a known cycle that is gone but still listed (so the list only shrinks).
//   one version   Every package.json of the workspace (the root and each workspace in its `workspaces`, where a
//                 trailing `/*` names every folder under it with a package.json) asks for a shared dependency by the
//                 same version, across dependencies, devDependencies, peerDependencies and optionalDependencies.
//   leaf          A folder listed under `leaves` in scripts/dependency-rules.json imports nothing in the repository
//                 outside itself. packages/naive/src/records, the record types' resolver, is one: every unit reads the record
//                 types through it, so it must sit below them all.
//   imports only  A folder listed under `imports_only` in scripts/dependency-rules.json imports nothing in the
//                 repository outside itself and the units it names. packages/naive/src/platform, the record store
//                 (layer A), is one: it imports only core, records and store.
//   private       A folder listed under `private` in scripts/dependency-rules.json is imported only by its own files and
//                 by its front door, the module of the same name beside it (packages/naive/src/engine/signals.ts for
//                 packages/naive/src/engine/signals). packages/naive/src/engine/signals, the pure signal render, is one:
//                 only the signal engine calls it.
//
// An import is a relative specifier in `import ... from`, `export ... from`, `import "..."`, `import("...")` or
// `require("...")` in a tracked .mjs, .js, .cjs, .ts or .tsx file, whose target exists. A specifier that names no file
// (an example inside a string or a comment) is not an edge. Bare specifiers (npm packages) are not edges between units.
// A type-only `import type ... from` or `export type ... from` is not an edge either: type stripping erases it, so it
// loads nothing at run time (core reads record shapes from packages/naive/src/records/types/records.d.ts this way).

import { spawnSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { dirname, join, normalize, relative } from "node:path";
import { fileURLToPath } from "node:url";

export type Bound = { readonly units: readonly string[]; readonly why: string };
export type Rules = { readonly known_cycles: readonly (readonly string[])[]; readonly leaves?: Readonly<Record<string, string>>; readonly imports_only?: Readonly<Record<string, Bound>>; readonly private?: Readonly<Record<string, string>> };
export type Graph = ReadonlyMap<string, ReadonlyMap<string, number>>;
export type Finding = { readonly rule: "acyclic" | "one-version" | "leaf" | "imports-only" | "private"; readonly detail: string };

export const CODE = /\.(mjs|cjs|js|ts|tsx)$/;
const SPECIFIER = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*|\bimport\s+)["'](\.{1,2}\/[^"']+)["']/g;
const TYPE_ONLY = /\b(?:import|export)\s+type\s+[^;]*?\bfrom\s*["'][^"']+["']/g;

/** The relative specifiers a file's text imports at run time: SPECIFIER matches less type-only imports and exports. */
export const specifiers = (text: string): IterableIterator<RegExpMatchArray> => text.replace(TYPE_ONLY, "").matchAll(SPECIFIER);

export function tracked(root: string): string[] {
  const out = spawnSync("git", ["ls-files"], { cwd: root, encoding: "utf8" });
  if (out.status !== 0) throw new Error(`git ls-files failed: ${out.stderr}`);
  return out.stdout.split("\n").filter(Boolean);
}

/** The unit a repository path belongs to: a folder of packages/naive/src (packages/naive/src/engine), another folder of
 *  packages/naive (packages/naive/lean), another package (packages/create-venture), else its top-level folder, or
 *  "(root)" for a file at the root. */
export function unitOf(path: string): string {
  const parts = path.split("/");
  if (parts.length === 1) return "(root)";
  if (parts[0] === "packages" && parts[1] === "naive" && parts[2] === "src" && parts.length > 4) return parts.slice(0, 4).join("/");
  if (parts[0] === "packages" && parts[1] === "naive" && parts.length > 3) return parts.slice(0, 3).join("/");
  if (parts[0] === "packages" && parts.length > 2) return parts.slice(0, 2).join("/");
  return parts[0];
}

/** The import graph between units: from unit, to unit, number of imports. Edges inside a unit are left out. */
export function graph(root: string, files = tracked(root)): Graph {
  const g = new Map<string, Map<string, number>>();
  for (const file of files) {
    if (!CODE.test(file) || file.includes("node_modules/")) continue;
    const full = join(root, file);
    if (!existsSync(full)) continue;
    const from = unitOf(file);
    for (const m of specifiers(readFileSync(full, "utf8"))) {
      const target = normalize(join(dirname(file), m[1]));
      if (target.startsWith("..")) continue; // outside the repository
      if (!existsSync(join(root, target))) continue; // names no file: an example in a string or a comment
      const to = unitOf(target);
      if (to === from) continue;
      const edges = g.get(from) ?? new Map<string, number>();
      edges.set(to, (edges.get(to) ?? 0) + 1);
      g.set(from, edges);
    }
  }
  return g;
}

/** The strongly connected components with more than one unit, each sorted, sorted by first member (Tarjan). */
export function cycles(g: Graph): string[][] {
  const nodes = new Set<string>([...g.keys(), ...[...g.values()].flatMap((e) => [...e.keys()])]);
  const index = new Map<string, number>();
  const low = new Map<string, number>();
  const stack: string[] = [];
  const on = new Set<string>();
  const out: string[][] = [];
  let next = 0;
  const visit = (v: string): void => {
    index.set(v, next);
    low.set(v, next);
    next++;
    stack.push(v);
    on.add(v);
    for (const w of g.get(v)?.keys() ?? []) {
      if (!index.has(w)) {
        visit(w);
        low.set(v, Math.min(low.get(v)!, low.get(w)!));
      } else if (on.has(w)) low.set(v, Math.min(low.get(v)!, index.get(w)!));
    }
    if (low.get(v) === index.get(v)) {
      const comp: string[] = [];
      let w: string;
      do {
        w = stack.pop()!;
        on.delete(w);
        comp.push(w);
      } while (w !== v);
      if (comp.length > 1) out.push(comp.sort());
    }
  };
  for (const v of [...nodes].sort()) if (!index.has(v)) visit(v);
  return out.sort((a, b) => a[0].localeCompare(b[0]));
}

/** Findings for the acyclic rule: a cycle not inside one known cycle, or a known cycle that no longer exists. */
export function checkCycles(found: readonly (readonly string[])[], rules: Rules): Finding[] {
  const out: Finding[] = [];
  const key = (c: readonly string[]) => [...c].sort().join(" ");
  for (const c of found) {
    if (!rules.known_cycles.some((k) => c.every((u) => k.includes(u)))) out.push({ rule: "acyclic", detail: `new cycle: ${key(c)}` });
  }
  for (const k of rules.known_cycles) {
    if (found.some((c) => key(c) === key(k))) continue;
    const grown = found.some((c) => k.every((u) => c.includes(u)));
    out.push({ rule: "acyclic", detail: grown
      ? `known cycle ${key(k)} grew; remove the import that joined it (the list may only shrink)`
      : `known cycle ${key(k)} is gone or smaller; update scripts/dependency-rules.json to what --graph shows` });
  }
  return out;
}

/** Findings for one bounded folder: an import from it to a file outside it and outside the units it may import, or
 *  the folder holding no code. A leaf is a bounded folder that may import no unit. */
function checkBound(root: string, folder: string, bound: Bound, rule: "leaf" | "imports-only", list: string, files: readonly string[]): Finding[] {
  const out: Finding[] = [];
  const within = (p: string, f: string) => p === f || p.startsWith(`${f}/`);
  const code = files.filter((f) => within(f, folder) && CODE.test(f) && existsSync(join(root, f)));
  if (!code.length) out.push({ rule, detail: `${folder} holds no code; remove it from ${list} in scripts/dependency-rules.json` });
  for (const file of code) {
    for (const m of specifiers(readFileSync(join(root, file), "utf8"))) {
      const target = normalize(join(dirname(file), m[1]));
      if (within(target, folder) || bound.units.some((u) => within(target, u))) continue;
      if (!target.startsWith("..") && !existsSync(join(root, target))) continue; // names no file
      const may = bound.units.length ? `imports only ${bound.units.join(", ")}` : "imports nothing outside itself";
      out.push({ rule, detail: `${file} imports ${target}, but ${folder} ${may} (${bound.why})` });
    }
  }
  return out;
}

/** Findings for the leaf rule: an import from a leaf folder to a file outside it, or a leaf that holds no code. */
export function checkLeaves(root: string, leaves: Readonly<Record<string, string>>, files = tracked(root)): Finding[] {
  return Object.keys(leaves).sort().flatMap((leaf) => checkBound(root, leaf, { units: [], why: leaves[leaf] }, "leaf", "leaves", files));
}

/** Findings for the imports-only rule: an import from a listed folder to a file outside it and the units it names,
 *  or a listed folder that holds no code. */
export function checkImportsOnly(root: string, folders: Readonly<Record<string, Bound>>, files = tracked(root)): Finding[] {
  return Object.keys(folders).sort().flatMap((folder) => checkBound(root, folder, folders[folder], "imports-only", "imports_only", files));
}

/** The front doors of a private folder: the module of the same name beside it. */
export const frontDoors = (folder: string): string[] => [".ts", ".mts", ".mjs", ".js", ".cjs"].map((ext) => `${folder}${ext}`);

/** Findings for the private rule: a file outside a private folder, other than its front door, that imports a file
 *  inside it, or a private folder that holds no code. */
export function checkPrivate(root: string, folders: Readonly<Record<string, string>>, files = tracked(root)): Finding[] {
  const out: Finding[] = [];
  for (const folder of Object.keys(folders).sort()) {
    const inside = (p: string) => p.startsWith(`${folder}/`);
    if (!files.some((f) => inside(f) && CODE.test(f) && existsSync(join(root, f)))) out.push({ rule: "private", detail: `${folder} holds no code; remove it from private in scripts/dependency-rules.json` });
    const doors = new Set(frontDoors(folder));
    for (const file of files) {
      if (!CODE.test(file) || file.includes("node_modules/") || inside(file) || doors.has(file) || !existsSync(join(root, file))) continue;
      for (const m of specifiers(readFileSync(join(root, file), "utf8"))) {
        const target = normalize(join(dirname(file), m[1]));
        if (!inside(target) || !existsSync(join(root, target))) continue;
        out.push({ rule: "private", detail: `${file} imports ${target}, but ${folder} is private: only its own files and ${folder}.ts may import it (${folders[folder]})` });
      }
    }
  }
  return out;
}

type Deps = Record<string, string>;
type Manifest = {
  readonly workspaces?: readonly string[] | { readonly packages?: readonly string[] };
  readonly dependencies?: Deps;
  readonly devDependencies?: Deps;
  readonly peerDependencies?: Deps;
  readonly optionalDependencies?: Deps;
};

/** The workspace folders a root manifest names, with a trailing `/*` glob expanded to the folders that hold a package.json. */
export function workspaceDirs(root: string, top: Manifest): string[] {
  const listed = Array.isArray(top.workspaces) ? top.workspaces : ((top.workspaces as { packages?: readonly string[] } | undefined)?.packages ?? []);
  return listed.flatMap((w) => {
    if (!w.endsWith("/*")) return [w];
    const parent = w.slice(0, -2);
    if (!existsSync(join(root, parent))) return [];
    return readdirSync(join(root, parent), { withFileTypes: true })
      .filter((e) => e.isDirectory() && existsSync(join(root, parent, e.name, "package.json")))
      .map((e) => `${parent}/${e.name}`);
  });
}

/** Findings for the one-version rule over the root package.json and each workspace it names. */
export function checkVersions(root: string): Finding[] {
  const read = (dir: string): Manifest => JSON.parse(readFileSync(join(root, dir, "package.json"), "utf8")) as Manifest;
  const top = read(".");
  const dirs = [".", ...workspaceDirs(root, top)];
  const asked = new Map<string, Map<string, string[]>>();
  for (const dir of dirs) {
    const m = read(dir);
    for (const deps of [m.dependencies, m.devDependencies, m.peerDependencies, m.optionalDependencies]) {
      for (const [name, version] of Object.entries(deps ?? {})) {
        const byVersion = asked.get(name) ?? new Map<string, string[]>();
        byVersion.set(version, [...(byVersion.get(version) ?? []), dir === "." ? "(root)" : dir]);
        asked.set(name, byVersion);
      }
    }
  }
  const out: Finding[] = [];
  for (const [name, byVersion] of [...asked].sort((a, b) => a[0].localeCompare(b[0]))) {
    if (byVersion.size > 1) out.push({ rule: "one-version", detail: `${name}: ${[...byVersion].map(([v, where]) => `${v} in ${where.join(", ")}`).join("; ")}` });
  }
  return out;
}

export function check(root: string): Finding[] {
  const rules = JSON.parse(readFileSync(join(root, "scripts/dependency-rules.json"), "utf8")) as Rules;
  return [...checkCycles(cycles(graph(root)), rules), ...checkLeaves(root, rules.leaves ?? {}), ...checkImportsOnly(root, rules.imports_only ?? {}), ...checkPrivate(root, rules.private ?? {}), ...checkVersions(root)];
}

if (process.argv[1] && relative(process.argv[1], fileURLToPath(import.meta.url)) === "") {
  const root = fileURLToPath(new URL("..", import.meta.url));
  if (process.argv.includes("--graph")) {
    const g = graph(root);
    for (const [from, edges] of [...g].sort((a, b) => a[0].localeCompare(b[0]))) {
      console.log(`${from} -> ${[...edges].sort((a, b) => b[1] - a[1]).map(([to, n]) => `${to} (${n})`).join(", ")}`);
    }
    console.log(`cycles: ${JSON.stringify(cycles(g))}`);
  } else {
    const findings = check(root);
    for (const f of findings) console.log(`FAIL  ${f.rule}: ${f.detail}`);
    if (findings.length) process.exit(1);
    console.log("pass  dependency rules: no new cycle between units, leaf folders import nothing else, bounded folders import only the units they name, private folders are imported only through their front door, one version per shared dependency");
  }
}
