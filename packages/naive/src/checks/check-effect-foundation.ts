// Effect is the foundation (EE-125): code that reads or writes files, can fail, runs work at once, calls a process or
// needs a service is an Effect program, and effects run only at an entry point. This check counts what still runs
// outside Effect, file by file, and holds each count to a baseline that may only shrink, so the foundation is never
// walked back by a new file or by a new line in an old one.
//
//   node packages/naive/src/checks/check-effect-foundation.ts            check, exit 1 on a finding
//   node packages/naive/src/checks/check-effect-foundation.ts --report   totals per pattern, then the worst files
//   node packages/naive/src/checks/check-effect-foundation.ts --json     the counts and the findings as JSON
//   node packages/naive/src/checks/check-effect-foundation.ts --fix      lower the baseline to what the code holds now
//
// What it reads: every .ts, .mjs and .cjs file under the folders in SCOPE (packages/naive/src, scripts, frameworks).
// Tests, step definitions, fixtures, examples, declaration files, node_modules and dist are left out, and so is
// repos/, the vendored reference, which is outside the scope. Each file is parsed with TypeScript, so a pattern inside
// a string or a comment is not counted.
//
// The seven patterns, each counted per file (PATTERNS):
//   fs-sync      a synchronous node:fs call (readFileSync and the rest): files are reached through VentureFs.
//   throw-error  `throw new Error(...)`: an Effect fails with a tagged error, `return yield* new IoError(...)`.
//   run-effect   runSync, runPromise or Effect.run* away from an entry point: an effect is run at the edge, once.
//   async-fn     an `async` function, method or arrow: work that runs at once instead of an Effect the edge runs.
//   spawn-sync   spawnSync, execSync or execFileSync: a process is started through the host's hooks.
//   console      console.log, .error or .warn away from an entry point: only the edge prints.
//   gen-wrapper  a function whose whole body is `return Effect.gen(...)`: that is `Effect.fn` or `Effect.fnUntraced`
//                (repos/effect/LLMS.md: "Avoid functions that only wrap and return Effect.gen").
//
// An entry point is where a program begins, so running an effect and printing there is the design and not a finding:
// the paths in ENTRY_POINTS, and a module's own `if (import.meta.url === ...)` block, which is its command line. The
// other five patterns are counted everywhere in scope, an entry point included: a file read outside Effect is one
// wherever it sits.
//
// What it does not prove: a file with no count is not thereby an Effect program, and the counts say nothing about
// Schema, layers or spans. It counts by name, so an effect run or a file read behind another name is not seen.

import { join } from "node:path";
import { Effect } from "effect";
import ts from "typescript";
import { CannotRun, type NaiveError } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";

/** The baseline: how much of each pattern each file still holds. It may only shrink. */
export const BASELINE = "packages/naive/src/checks/effect-foundation.json";
/** The folders whose code must be Effect. */
export const SCOPE: readonly string[] = ["packages/naive/src", "scripts", "frameworks"];
/** Where a program begins, so running an effect and printing there is the design, with the reason each one is an edge. */
export const ENTRY_POINTS: Readonly<Record<string, string>> = {
  "packages/naive/src/interfaces/cli": "the CLI: one process per command",
  "packages/naive/src/interfaces/mcp": "the MCP server: one process serving tools",
  "packages/naive/src/interfaces/api": "the local HTTP API: one process serving requests",
  "packages/naive/src/core/effect/run.ts": "the runners themselves (EE-125)",
  "scripts": "this repository's own tooling, each script run as a command",
  "packages/naive/src/engine/init-venture.ts": "the start of a business folder: a whole-file script that create-venture and naive new run as its own process",
};

const CODE = /\.(ts|mts|mjs|cjs)$/;
/** Folders the check does not walk. */
const SKIP_DIR = /^(node_modules|dist|tests|fixtures|examples|\.naive)$/;
/** Files the check does not read: tests, step definitions and declaration files. */
const SKIP_FILE = /-test\.(ts|mts|mjs|cjs|js|tsx)$|(^|\/)test\.ts$|\.steps\.(ts|mjs)$|\.d\.ts$/;
/** A module's own command line: a top-level `if` on import.meta.url or process.argv[1]. */
const MAIN_GUARD = /import\.meta\.url|process\.argv\[1\]/;

const FS_SYNC = new Set(["readFileSync", "writeFileSync", "existsSync", "readdirSync", "mkdirSync", "appendFileSync", "renameSync", "rmSync"]);
const SPAWN_SYNC = new Set(["spawnSync", "execSync", "execFileSync"]);
const RUNNERS = new Set(["runSync", "runPromise", "runFork", "runSyncExit", "runPromiseExit"]);
const PRINTS = new Set(["log", "error", "warn"]);

export type PatternId = "fs-sync" | "throw-error" | "run-effect" | "async-fn" | "spawn-sync" | "console" | "gen-wrapper";
export type Pattern = { readonly id: PatternId; readonly says: string; readonly everywhere: boolean };
export type Counts = Readonly<Partial<Record<PatternId, number>>>;
export type Found = Readonly<Record<string, Counts>>;
export interface Baseline {
  readonly says?: string;
  readonly files: Readonly<Record<string, Counts>>;
}

/** The patterns, in report order. `everywhere` false means an entry point may hold it and is not counted there. */
export const PATTERNS: readonly Pattern[] = [
  { id: "fs-sync", says: "a synchronous node:fs call; reach files through VentureFs (core/effect/fs.ts)", everywhere: true },
  { id: "throw-error", says: "`throw new Error`; fail with a tagged error from core/effect/errors.ts", everywhere: true },
  { id: "run-effect", says: "runSync, runPromise or Effect.run* away from an entry point; run an effect at the edge", everywhere: false },
  { id: "async-fn", says: "an async function; return an Effect and let the edge run it", everywhere: true },
  { id: "spawn-sync", says: "spawnSync, execSync or execFileSync; start a process through the host's hooks", everywhere: true },
  { id: "console", says: "console.log, .error or .warn away from an entry point; only the edge prints", everywhere: false },
  { id: "gen-wrapper", says: "a function whose body is only `return Effect.gen(...)`; use Effect.fn or Effect.fnUntraced", everywhere: true },
];

const IDS: readonly PatternId[] = PATTERNS.map((p) => p.id);
const EVERYWHERE = new Set(PATTERNS.filter((p) => p.everywhere).map((p) => p.id));
const under = (file: string, folder: string): boolean => file === folder || file.startsWith(`${folder}/`);

/** True when the file is an entry point: a program's own beginning, named in ENTRY_POINTS. */
export const isEntry = (file: string): boolean => Object.keys(ENTRY_POINTS).some((e) => under(file, e));

/** True when the check reads this file. */
export const inScope = (file: string): boolean =>
  CODE.test(file) && !SKIP_FILE.test(file) && SCOPE.some((s) => under(file, s)) && !file.split("/").some((part) => SKIP_DIR.test(part));

/** The name a call names: `readFileSync(...)` and `fs.readFileSync(...)` are both readFileSync. */
const callee = (node: ts.CallExpression): string | undefined => {
  const e = node.expression;
  if (ts.isIdentifier(e)) return e.text;
  if (ts.isPropertyAccessExpression(e)) return e.name.text;
  return undefined;
};

/** True for a call to Effect.gen, the body a wrapper returns instead of being an Effect.fn. */
const isEffectGen = (e: ts.Expression | undefined): boolean =>
  e !== undefined && ts.isCallExpression(e) && ts.isPropertyAccessExpression(e.expression)
  && ts.isIdentifier(e.expression.expression) && e.expression.expression.text === "Effect" && e.expression.name.text === "gen";

/** The function a name is bound to: a declaration, a method, or an arrow or function given to a const or a property.
 *  A callback passed inline is nobody's reusable function, so a thunk such as `Effect.suspend(() => Effect.gen(...))`
 *  is not one. */
const namedFunction = (node: ts.Node): ts.SignatureDeclaration | undefined => {
  if (ts.isFunctionDeclaration(node) || ts.isMethodDeclaration(node)) return node;
  if (!ts.isVariableDeclaration(node) && !ts.isPropertyAssignment(node) && !ts.isPropertyDeclaration(node)) return undefined;
  const init = node.initializer;
  return init !== undefined && (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) ? init : undefined;
};

/** The expression a function returns when its whole body is one return, or an arrow's own body. */
const onlyReturns = (node: ts.SignatureDeclaration): ts.Expression | undefined => {
  if (ts.isArrowFunction(node) && !ts.isBlock(node.body)) return node.body;
  const body = "body" in node ? node.body : undefined;
  if (body === undefined || !ts.isBlock(body) || body.statements.length !== 1) return undefined;
  const only = body.statements[0];
  return ts.isReturnStatement(only) ? only.expression : undefined;
};

/** What one file holds, by pattern, counting only what is above zero. Pure: the parser reads the text and nothing else. */
export function countFile(file: string, text: string): Counts {
  const src = ts.createSourceFile(file, text, ts.ScriptTarget.ESNext, false, /\.(mjs|cjs)$/.test(file) ? ts.ScriptKind.JS : ts.ScriptKind.TS);
  const edge = isEntry(file);
  // A module's own command line is an edge too, so the effects it runs and the lines it prints are the design.
  const mains = src.statements
    .filter((st): st is ts.IfStatement => ts.isIfStatement(st) && MAIN_GUARD.test(src.text.slice(st.expression.pos, st.expression.end)))
    .map((st) => [st.pos, st.end] as const);
  const counts: Partial<Record<PatternId, number>> = {};
  const bump = (id: PatternId, node: ts.Node): void => {
    if (!EVERYWHERE.has(id) && (edge || mains.some(([from, to]) => node.pos >= from && node.end <= to))) return;
    counts[id] = (counts[id] ?? 0) + 1;
  };
  const visit = (node: ts.Node): void => {
    if (ts.isCallExpression(node)) {
      const name = callee(node);
      if (name !== undefined && FS_SYNC.has(name)) bump("fs-sync", node);
      if (name !== undefined && SPAWN_SYNC.has(name)) bump("spawn-sync", node);
      if (name !== undefined && RUNNERS.has(name)) bump("run-effect", node);
      const target = node.expression;
      if (ts.isPropertyAccessExpression(target) && ts.isIdentifier(target.expression) && target.expression.text === "console" && PRINTS.has(target.name.text)) bump("console", node);
    }
    if (ts.isThrowStatement(node) && node.expression !== undefined && ts.isNewExpression(node.expression)
      && ts.isIdentifier(node.expression.expression) && node.expression.expression.text === "Error") bump("throw-error", node);
    if (ts.canHaveModifiers(node) && ts.getModifiers(node)?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword)) bump("async-fn", node);
    const fn = namedFunction(node);
    if (fn !== undefined && isEffectGen(onlyReturns(fn))) bump("gen-wrapper", fn);
    ts.forEachChild(node, visit);
  };
  visit(src);
  return counts;
}

/** Every file the check reads, by repository path, sorted. */
export const sourceFiles = Effect.fnUntraced(function* (root: string): Effect.fn.Return<string[], never, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const out: string[] = [];
  const todo = [...SCOPE];
  for (let i = 0; i < todo.length; i++) {
    const dir = todo[i];
    for (const name of yield* fs.list(join(root, dir)).pipe(Effect.orElseSucceed(() => []))) {
      const path = `${dir}/${name}`;
      if (yield* fs.isDirectory(join(root, path))) {
        if (!SKIP_DIR.test(name)) todo.push(path);
      } else if (inScope(path)) out.push(path);
    }
  }
  return out.sort();
});

/** What the code holds now: every file the check reads, with its counts, empty when it holds none. */
export const foundCounts = Effect.fnUntraced(function* (root: string): Effect.fn.Return<Found, CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const out: Record<string, Counts> = {};
  for (const file of yield* sourceFiles(root)) {
    const text = yield* fs.readText(join(root, file)).pipe(Effect.mapError((e) => new CannotRun({ message: `${file}: ${describe(e)}`, cause: e })));
    out[file] = countFile(file, text);
  }
  return out;
});

/** Every finding, pure, so the test can break each rule on a copy. */
export function foundationErrors(found: Found, baseline: Baseline): string[] {
  const out: string[] = [];
  const says = (id: PatternId): string => PATTERNS.find((p) => p.id === id)?.says ?? id;
  for (const [file, counts] of Object.entries(found)) {
    const entry = baseline.files[file];
    if (entry === undefined) {
      const held = IDS.filter((id) => (counts[id] ?? 0) > 0);
      if (held.length) out.push(`${file}: ${held.map((id) => `${counts[id]} ${id}`).join(", ")}, and it is not in ${BASELINE}; a new file is an Effect program (${held.map(says).join("; ")})`);
      continue;
    }
    for (const id of IDS) {
      const now = counts[id] ?? 0, was = entry[id] ?? 0;
      if (now > was) out.push(`${file}: ${now} ${id} and ${BASELINE} allows ${was}; the new one goes through Effect (${says(id)})`);
      else if (now < was) out.push(`${file}: ${now} ${id} and ${BASELINE} says ${was}; lower its entry to ${now} in this change (the baseline only shrinks; --fix does it)`);
    }
  }
  for (const [file, entry] of Object.entries(baseline.files)) {
    if (!(file in found)) {
      out.push(`${file}: in ${BASELINE} but the check no longer reads it; remove its entry`);
      continue;
    }
    for (const [id, n] of Object.entries(entry)) {
      if (!IDS.includes(id as PatternId)) out.push(`${file}: its entry in ${BASELINE} names ${id}, which is no pattern (${IDS.join(", ")})`);
      else if (!Number.isInteger(n) || n < 1) out.push(`${file}: its ${id} in ${BASELINE} must be a whole number of 1 or more, or be left out`);
    }
  }
  return out;
}

/** The baseline lowered to what the code holds now: no count raised, no file added. */
export function lowered(found: Found, baseline: Baseline): Baseline {
  const files: Record<string, Counts> = {};
  for (const [file, entry] of Object.entries(baseline.files)) {
    const counts = found[file];
    if (counts === undefined) continue;
    const kept = IDS.map((id) => [id, Math.min(entry[id] ?? 0, counts[id] ?? 0)] as const).filter(([, n]) => n > 0);
    if (kept.length) files[file] = Object.fromEntries(kept);
  }
  return { ...baseline, files };
}

/** The baseline as its file: one line per file, files sorted by path and counts in report order. */
export function formatBaseline(baseline: Baseline): string {
  const lines = Object.keys(baseline.files).sort().map((file) => {
    const entry = baseline.files[file];
    const counts = IDS.filter((id) => (entry[id] ?? 0) > 0).map((id) => `${JSON.stringify(id)}: ${entry[id]}`);
    return `    ${JSON.stringify(file)}: { ${counts.join(", ")} }`;
  });
  return `{\n  "says": ${JSON.stringify(baseline.says ?? "")},\n  "files": {\n${lines.join(",\n")}\n  }\n}\n`;
}

/** The total of one pattern across every file read. */
export const totalOf = (found: Found, id: PatternId): number => Object.values(found).reduce((a, c) => a + (c[id] ?? 0), 0);

/** Totals per pattern, then the files holding the most of each. */
export function report(found: Found, worst = 10): string[] {
  const holding = Object.values(found).filter((c) => IDS.some((id) => (c[id] ?? 0) > 0)).length;
  const lines: string[] = [`${Object.keys(found).length} files read, ${holding} holding something outside Effect`];
  for (const p of PATTERNS) {
    const held = Object.entries(found).filter(([, c]) => (c[p.id] ?? 0) > 0);
    lines.push("", `${p.id}: ${totalOf(found, p.id)} in ${held.length} file${held.length === 1 ? "" : "s"} (${p.says})`);
    for (const [file, c] of held.sort((a, b) => (b[1][p.id] ?? 0) - (a[1][p.id] ?? 0)).slice(0, worst)) lines.push(`  ${String(c[p.id]).padStart(4)}  ${file}`);
  }
  return lines;
}

export const readBaseline = Effect.fnUntraced(function* (root: string): Effect.fn.Return<Baseline, CannotRun, "naive/VentureFs"> {
  const read = yield* readJson(join(root, BASELINE)).pipe(Effect.mapError((e) => new CannotRun({ message: `${BASELINE}: ${describe(e)}`, cause: e })));
  if (read === null || typeof read !== "object" || !("files" in read) || read.files === null || typeof read.files !== "object") {
    return yield* new CannotRun({ message: `${BASELINE} has no files` });
  }
  return read as Baseline;
});

export const checkEffectFoundation = Effect.fnUntraced(function* (root: string): Effect.fn.Return<{ found: Found; baseline: Baseline; errors: string[] }, CannotRun, "naive/VentureFs"> {
  const baseline = yield* readBaseline(root);
  const found = yield* foundCounts(root);
  return { found, baseline, errors: foundationErrors(found, baseline) };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const root = new URL("../../../..", import.meta.url).pathname;
  const args = process.argv.slice(2);
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    const r = yield* checkEffectFoundation(root);
    const totals = PATTERNS.map((p) => [p.id, totalOf(r.found, p.id)] as const);
    if (args.includes("--fix")) {
      const next = lowered(r.found, r.baseline);
      const fs = yield* VentureFs;
      yield* fs.writeText(join(root, BASELINE), formatBaseline(next));
      const gone = Object.keys(r.baseline.files).length - Object.keys(next.files).length;
      console.log(`lowered ${BASELINE} to ${Object.keys(next.files).length} files, ${gone} dropped: ${totals.map(([id, n]) => `${id} ${n}`).join(", ")}. A baseline never rises; a new count is code to write as an Effect.`);
      return;
    }
    if (args.includes("--json")) console.log(JSON.stringify({ files: Object.keys(r.found).length, totals: Object.fromEntries(totals), errors: r.errors }, null, 2));
    else if (args.includes("--report")) for (const line of report(r.found)) console.log(line);
    else {
      for (const e of r.errors) console.log(`FAIL  ${e}`);
      if (!r.errors.length) console.log(`pass  Effect is the foundation: ${Object.keys(r.found).length} files read, nothing outside Effect beyond the ${totals.reduce((a, [, n]) => a + n, 0)} counts in ${Object.keys(r.baseline.files).length} files that ${BASELINE} names (${totals.map(([id, n]) => `${id} ${n}`).join(", ")})`);
    }
    if (r.errors.length) process.exitCode = 1;
  });
  await runMain(program);
}
