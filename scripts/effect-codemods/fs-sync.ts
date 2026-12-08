// fs-sync: a synchronous node:fs call becomes a VentureFs call yielded inside an Effect (EE-125).
//
//   readFileSync(p, "utf8")   ->  yield* fs.readText(p)
//   writeFileSync(p, t)       ->  yield* fs.writeText(p, t)
//   existsSync(p)             ->  yield* fs.exists(p)
//   readdirSync(d)            ->  yield* fs.list(d)
//   mkdirSync(d, {recursive}) ->  yield* fs.makeDirectory(d)
//
// The function the call sits in becomes an Effect.fnUntraced, and so does every function in the unit that calls it,
// up to the module's own command line, which becomes `await runMain(Effect.gen(function* () { ... }))`. That walk is
// the whole point: a file read is not moved into Effect one call at a time, it is moved with its callers.
//
// What it refuses, rather than write something that compiles and means something else:
//   - a call at the top level of a module, or inside a callback such as `.map(() => readFileSync(f))`, because
//     nothing there can yield;
//   - a converted function that a file outside the unit imports, because that caller would have to change too; the
//     refusal names every such file, so the operator can widen the unit or stop;
//   - a converted function whose name is used as a value (`[f].map(...)`, `export default f`), because the value is
//     now an Effect and the caller would have to yield it;
//   - `readdirSync(d, { withFileTypes: true })` whose entries are used anywhere but in a callback chained straight
//     off the call, because VentureFs gives `{ name, isDirectory }` and not a Dirent with methods;
//   - a call whose arguments it does not recognise, such as `readFileSync(p, { encoding })` or `rmSync(p)` inside a
//     try that means to see the error.
//
// Two notes it always prints, because the meaning changes a little and a reviewer must agree:
//   - `readdirSync` sorts and gives nothing for a folder that is not there, where node:fs throws;
//   - `rmSync` becomes a remove that is always recursive and never complains about a path that is gone.

import ts from "typescript";
import { addImport, applyEdits, type Codemod, dropImport, type Edit, EMPTY, enclosingFn, identifierCalls, declaredType, importPath, imports, inEffect, indentAt, isTest, type Named, namedFunctions, nodes, parse, type Refusal, lineOf, mainGuard, valueUses, walk } from "./ast.ts";
import { convertFunction, widenErrors, yieldCall } from "./to-effect.ts";

const FS = "packages/naive/src/core/effect/fs.ts";
const RUN = "packages/naive/src/core/effect/run.ts";
const ERRORS = "packages/naive/src/core/effect/errors.ts";

/** One node:fs call and the VentureFs call that replaces it. */
type Op = { readonly op: string; readonly errors: readonly string[]; readonly args?: readonly string[]; readonly note?: string };

const IO: readonly string[] = ["IoError"];
const READ: readonly string[] = ["IoError", "NotFound"];

/** The VentureFs call one node:fs call becomes, or why the codemod will not rewrite it. */
export function opFor(src: ts.SourceFile, call: ts.CallExpression, name: string): Op | { readonly refuse: string } {
  const args = call.arguments.map((a) => a.getText(src));
  const second = call.arguments[1];
  switch (name) {
    case "readFileSync":
      if (args.length === 1) return { op: "readBytes", errors: READ, args: [args[0]] };
      if (args.length === 2 && /^["'`]utf-?8["'`]$/.test(args[1])) return { op: "readText", errors: READ, args: [args[0]] };
      return { refuse: `readFileSync(${args.join(", ")}): only readFileSync(p) and readFileSync(p, "utf8") map onto VentureFs` };
    case "writeFileSync":
      if (args.length === 2) return { op: "writeText", errors: IO, args };
      return { refuse: `writeFileSync with ${args.length} arguments: VentureFs.writeText takes a path and the text` };
    case "appendFileSync":
      if (args.length === 2) return { op: "append", errors: IO, args };
      return { refuse: `appendFileSync with ${args.length} arguments: VentureFs.append takes a path and the text` };
    case "existsSync":
      return { op: "exists", errors: [], args };
    case "renameSync":
      return { op: "rename", errors: IO, args };
    case "rmSync":
      return { op: "remove", errors: IO, args: [args[0]], note: "VentureFs.remove is always recursive and never complains about a path that is gone" };
    case "mkdirSync":
      return { op: "makeDirectory", errors: IO, args: [args[0]], note: "VentureFs.makeDirectory always makes the folders above it" };
    case "readdirSync": {
      if (args.length === 1) return { op: "list", errors: IO, args, note: "VentureFs.list sorts the names and gives nothing for a folder that is not there, where readdirSync throws" };
      if (second === undefined || !ts.isObjectLiteralExpression(second)) return { refuse: `readdirSync(${args.join(", ")}): its options are not an object literal this codemod reads` };
      const keys = second.properties.map((p) => (p.name !== undefined && ts.isIdentifier(p.name) ? p.name.text : "?"));
      const on = (key: string): boolean => second.properties.some((p) => ts.isPropertyAssignment(p) && p.name !== undefined && ts.isIdentifier(p.name) && p.name.text === key && p.initializer.kind === ts.SyntaxKind.TrueKeyword);
      if (keys.every((k) => ["withFileTypes"].includes(k)) && on("withFileTypes")) {
        return { op: "listEntries", errors: IO, args: [args[0]], note: "VentureFs.listEntries gives { name, isDirectory } and not a Dirent" };
      }
      if (keys.every((k) => ["recursive", "encoding"].includes(k)) && on("recursive")) {
        return { op: "listTree", errors: IO, args: [args[0]], note: "VentureFs.listTree sorts the paths and gives nothing for a folder that is not there" };
      }
      return { refuse: `readdirSync with options { ${keys.join(", ")} }: VentureFs has list, listEntries and listTree and nothing else` };
    }
    default:
      return { refuse: `${name} has no VentureFs call` };
  }
}

const FS_NAMES = new Set(["readFileSync", "writeFileSync", "existsSync", "readdirSync", "mkdirSync", "appendFileSync", "renameSync", "rmSync"]);

type Site = { readonly call: ts.CallExpression; readonly name: string; readonly op: Op };

/** The identifier `e` of every `e.isDirectory()` inside a callback handed to a method chained straight off `call`. */
function direntUses(src: ts.SourceFile, call: ts.CallExpression): { readonly inside: ts.CallExpression[]; readonly loose: ts.Node[] } {
  const inside: ts.CallExpression[] = [];
  const loose: ts.Node[] = [];
  const parent = call.parent;
  const chained = ts.isPropertyAccessExpression(parent) && ts.isCallExpression(parent.parent) ? parent.parent : undefined;
  const bound = new Set<string>();
  if (chained !== undefined) {
    for (const arg of chained.arguments) {
      if (!ts.isArrowFunction(arg) && !ts.isFunctionExpression(arg)) continue;
      const p = arg.parameters[0];
      if (p !== undefined && ts.isIdentifier(p.name)) bound.add(p.name.text);
    }
  }
  const scope: ts.Node = chained ?? call;
  walk(scope, (n) => {
    if (!ts.isCallExpression(n) || !ts.isPropertyAccessExpression(n.expression)) return;
    if (n.expression.name.text !== "isDirectory") return;
    if (ts.isIdentifier(n.expression.expression) && bound.has(n.expression.expression.text)) inside.push(n);
  });
  // Anything that leaves the chain is not read here, so the entries could be used as Dirents elsewhere.
  if (chained === undefined && !ts.isExpressionStatement(call.parent)) loose.push(call);
  return { inside, loose };
}

/** The named function a call sits in, or why the call cannot be moved into an Effect where it is. */
function owner(src: ts.SourceFile, call: ts.CallExpression, named: Map<string, Named>, guard: ts.IfStatement | undefined): Named | "main" | { readonly refuse: string } {
  const fn = enclosingFn(call);
  if (fn === undefined) {
    if (guard !== undefined && call.pos >= guard.pos && call.end <= guard.end) return "main";
    return { refuse: "it runs at the top level of the module, where nothing can yield" };
  }
  for (const n of named.values()) if (n.fn === fn) return n;
  return { refuse: "it sits in a nested function or a callback, which cannot yield for its caller" };
}

/** Every function of the unit a call reaches, its callers included, and the errors each can then fail with. */
function closure(seeds: Map<string, Set<string>>, src: ts.SourceFile, named: Map<string, Named>): Map<string, Set<string>> {
  const out = new Map(seeds);
  for (let again = true; again;) {
    again = false;
    for (const [name, fn] of named) {
      if (fn.effectful) continue;
      const errors = out.get(name) ?? new Set<string>();
      const before = errors.size;
      let reaches = out.has(name);
      for (const { call, name: callee } of identifierCalls(src)) {
        if (!out.has(callee) || callee === name) continue;
        const inside = enclosingFn(call);
        if (inside !== fn.fn) continue;
        reaches = true;
        for (const e of out.get(callee) ?? []) errors.add(e);
      }
      if (reaches && (!out.has(name) || errors.size !== before)) { out.set(name, errors); again = true; }
    }
  }
  return out;
}

/** What each file of the unit converts and exports: the function's name and the errors it can then fail with. */
export type Induced = Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>;

/**
 * The names this file imports from a file of the unit that became Effects there, with the errors each brings. The
 * import is resolved by the path the file writes, so a name from outside the unit is never mistaken for one inside it.
 */
function importedEffects(file: string, src: ts.SourceFile, induced: Induced): Map<string, Set<string>> {
  const out = new Map<string, Set<string>>();
  for (const line of imports(src)) {
    if (!line.from.startsWith(".")) continue;
    const from = Object.keys(induced).find((other) => importPath(file, other) === line.from);
    if (from === undefined) continue;
    for (const spec of line.names) {
      const errors = induced[from][spec.propertyName?.text ?? spec.name.text];
      if (errors !== undefined) out.set(spec.name.text, new Set(errors));
    }
  }
  return out;
}

type Rewrite = { readonly text?: string; readonly refusals: Refusal[]; readonly notes: Refusal[]; readonly exported: Record<string, readonly string[]> };

/**
 * A test that calls a function the unit turned into an Effect runs it, rather than becoming an Effect itself:
 * `admitAll()` becomes `runSync(admitAll())`, which is what `run.ts` offers an edge. A test inside an Effect
 * generator yields instead. Nothing else in the test changes, and its own node:fs calls are left alone, because the
 * ratchet does not count a test.
 */
function wrapEdge(file: string, text: string, induced: Induced): Rewrite {
  const src = parse(file, text);
  const imported = importedEffects(file, src, induced);
  const nothing: Record<string, readonly string[]> = {};
  if (imported.size === 0) return { refusals: [], notes: [], exported: nothing };
  const refusals: Refusal[] = [];
  for (const name of imported.keys()) {
    const used = valueUses(src, name);
    if (used.length > 0) refusals.push({ file, line: lineOf(src, used[0].getStart(src)), what: name, why: "the unit makes it an Effect, and this test uses its name as a value" });
  }
  if (refusals.length > 0) return { refusals, notes: [], exported: nothing };
  const edits: Edit[] = [];
  let runs = false;
  for (const { call, name } of identifierCalls(src)) {
    if (!imported.has(name)) continue;
    if (inEffect(call)) { for (const e of yieldCall(src, call)) edits.push(e); continue; }
    edits.push({ from: call.getStart(src), to: call.getStart(src), text: "runSync(" });
    edits.push({ from: call.end, to: call.end, text: ")" });
    runs = true;
  }
  if (edits.length === 0) return { refusals: [], notes: [], exported: nothing };
  const wanted = runs ? addImport(src, importPath(file, RUN), ["runSync"]) : [];
  const all = applyEdits(text, [...edits, ...wanted]);
  if (all.overlap !== undefined) return { refusals: [{ file, line: 0, what: "the file", why: "two of its edits overlap, which is a bug in the codemod" }], notes: [], exported: nothing };
  return { text: all.text, refusals: [], notes: [], exported: nothing };
}

function rewriteFile(file: string, text: string, unit: Readonly<Record<string, string>>, outside: Readonly<Record<string, string>>, induced: Induced = {}): Rewrite {
  if (isTest(file)) return wrapEdge(file, text, induced);
  const src = parse(file, text);
  const refusals: Refusal[] = [];
  const notes: Refusal[] = [];
  const imported = importedEffects(file, src, induced);
  const nothing: Record<string, readonly string[]> = {};
  const at = (node: ts.Node, what: string, why: string): Refusal => ({ file, line: lineOf(src, node.getStart(src)), what, why });

  const sites: Site[] = [];
  for (const n of nodes(src)) {
    if (!ts.isCallExpression(n)) continue;
    const e = n.expression;
    const name = ts.isIdentifier(e) ? e.text : ts.isPropertyAccessExpression(e) ? e.name.text : undefined;
    if (name === undefined || !FS_NAMES.has(name)) continue;
    const op = opFor(src, n, name);
    if ("refuse" in op) { refusals.push(at(n, name, op.refuse)); continue; }
    sites.push({ call: n, name, op });
  }
  if (sites.length === 0 && imported.size === 0) return { refusals, notes, exported: nothing };
  if (refusals.length > 0) return { refusals: [{ file, line: 0, what: "the file", why: `${refusals.length} call(s) it cannot rewrite, so none of it is rewritten` }, ...refusals], notes, exported: nothing };

  const named = namedFunctions(src);
  const guard = mainGuard(src);
  const seeds = new Map<string, Set<string>>();
  let mainSeeded = false;
  const direntEdits: Edit[] = [];
  for (const site of sites) {
    const own = owner(src, site.call, named, guard);
    if (typeof own === "object" && "refuse" in own) { refusals.push(at(site.call, site.name, own.refuse)); continue; }
    if (site.op.op === "listEntries") {
      const used = direntUses(src, site.call);
      if (used.loose.length > 0) { refusals.push(at(site.call, site.name, "its entries leave the chain, so a Dirent method could be called on them somewhere this codemod cannot see")); continue; }
      for (const call of used.inside) direntEdits.push({ from: call.expression.end, to: call.end, text: "" });
    }
    if (own === "main") { mainSeeded = true; continue; }
    if (own.effectful) { refusals.push(at(site.call, site.name, `${own.name} is already an Effect, and this codemod does not add \`const fs = yield* VentureFs\` to one; add that line by hand and run it again`)); continue; }
    const errors = seeds.get(own.name) ?? new Set<string>();
    for (const e of site.op.errors) errors.add(e);
    seeds.set(own.name, errors);
    if (site.op.note !== undefined) notes.push(at(site.call, site.name, site.op.note));
  }
  // A call to a function another file of the unit turned into an Effect seeds its caller here, so the walk crosses files.
  const importedCalls: ts.CallExpression[] = [];
  for (const { call, name } of identifierCalls(src)) {
    const brings = imported.get(name);
    if (brings === undefined) continue;
    importedCalls.push(call);
    const own = owner(src, call, named, guard);
    if (typeof own === "object" && "refuse" in own) { refusals.push(at(call, name, own.refuse)); continue; }
    if (own === "main") { mainSeeded = true; continue; }
    // A caller that is already an Effect can yield the call where it stands, so it needs no conversion and no seed.
    if (own.effectful) continue;
    const errors = seeds.get(own.name) ?? new Set<string>();
    for (const e of brings) errors.add(e);
    seeds.set(own.name, errors);
  }
  for (const name of imported.keys()) {
    const used = valueUses(src, name);
    if (used.length > 0) refusals.push({ file, line: lineOf(src, used[0].getStart(src)), what: name, why: "another file of the unit makes it an Effect, and its name is used here as a value" });
  }
  if (refusals.length > 0) return { refusals: [{ file, line: 0, what: "the file", why: `${refusals.length} call(s) it cannot move into an Effect, so none of it is rewritten` }, ...refusals], notes, exported: nothing };

  const reached = closure(seeds, src, named);
  for (const name of reached.keys()) {
    const fn = named.get(name);
    if (fn === undefined) continue;
    if (fn.exported) {
      const importers = Object.entries(outside)
        .filter(([path]) => !(path in unit) && !isTest(path))
        .filter(([path, other]) => new RegExp(String.raw`\b${name}\b`).test(other) && other.includes(importPath(path, file).replace(/^\.\//, "")))
        .map(([path]) => path);
      if (importers.length > 0) {
        refusals.push({ file, line: lineOf(src, fn.decl.getStart(src)), what: name, why: `${importers.length} file(s) outside the unit call it, so they would have to become Effects in the same change: ${importers.sort().join(", ")}` });
      }
    }
    const used = valueUses(src, name).filter((u) => u.parent !== fn?.decl);
    if (used.length > 0) refusals.push({ file, line: lineOf(src, used[0].getStart(src)), what: name, why: "its name is used as a value, and the value is an Effect now" });
  }
  if (refusals.length > 0) return { refusals: [{ file, line: 0, what: "the file", why: "a function it would convert is reached from outside the unit, so none of it is rewritten" }, ...refusals], notes, exported: nothing };

  const edits: Edit[] = [...direntEdits];
  const needFs = new Set<string>();
  for (const site of sites) {
    const own = owner(src, site.call, named, guard);
    const where = own === "main" ? "main" : typeof own === "object" && "refuse" in own ? "main" : own.name;
    needFs.add(where);
    const args = (site.op.args ?? []).join(", ");
    edits.push({ from: site.call.getStart(src), to: site.call.end, text: `fs.${site.op.op}(${args})` });
    for (const e of yieldCall(src, site.call)) edits.push(e);
  }
  // A function that was already an Effect keeps its own declared error set, so what it now yields has to go in it.
  const widen = new Map<Named, Set<string>>();
  for (const { call, name } of identifierCalls(src)) {
    if (!reached.has(name) && !imported.has(name)) continue;
    const inside = enclosingFn(call);
    const holder = inside === undefined ? undefined : [...named.values()].find((n) => n.fn === inside);
    const insideConverted = holder !== undefined && (reached.has(holder.name) || holder.effectful);
    const insideMain = inside === undefined && guard !== undefined && call.pos >= guard.pos && call.end <= guard.end;
    if (!insideConverted && !insideMain) continue;
    if (holder?.effectful === true && !reached.has(holder.name)) {
      const have = widen.get(holder) ?? new Set<string>();
      for (const e of reached.get(name) ?? imported.get(name) ?? []) have.add(e);
      widen.set(holder, have);
    }
    for (const e of yieldCall(src, call)) edits.push(e);
  }
  for (const [name, errors] of reached) {
    const fn = named.get(name);
    if (fn === undefined) continue;
    const prelude = needFs.has(name) ? ["const fs = yield* VentureFs;"] : [];
    const made = convertFunction(src, fn, { errors, services: ["naive/VentureFs"], prelude });
    if ("refuse" in made) { refusals.push({ file, line: lineOf(src, fn.decl.getStart(src)), what: name, why: made.refuse }); continue; }
    for (const e of made.edits) edits.push(e);
  }
  if (refusals.length > 0) return { refusals: [{ file, line: 0, what: "the file", why: "a function it would convert cannot be, so none of it is rewritten" }, ...refusals], notes, exported: nothing };

  // Only a function whose return type was written needs its error names, because only that one gets an Effect.fn.Return.
  const errorNames = new Set<string>();
  for (const [name, errors] of reached) if (named.get(name)?.fn.type !== undefined) for (const e of errors) errorNames.add(e);
  for (const [holder, have] of widen) {
    const made = widenErrors(src, declaredType(holder), have);
    for (const e of made.edits) edits.push(e);
    for (const n of made.names) errorNames.add(n);
  }

  // What this file now offers the rest of the unit: the exported functions that became Effects, with their errors.
  const exported: Record<string, readonly string[]> = {};
  for (const [name, errors] of reached) if (named.get(name)?.exported === true) exported[name] = [...errors].sort();

  // The module's own command line becomes one Effect the runner runs.
  let mainText: string | undefined;
  if (guard !== undefined && (mainSeeded || [...identifierCalls(src)].some(({ call, name }) => reached.has(name) && enclosingFn(call) === undefined && call.pos >= guard.pos && call.end <= guard.end))) {
    const block = guard.thenStatement;
    if (!ts.isBlock(block)) return { refusals: [{ file, line: lineOf(src, guard.getStart(src)), what: "the command line", why: "its `if` has no block, so there is nothing to wrap" }], notes, exported: nothing };
    const from = block.getStart(src) + 1, to = block.end - 1;
    const inner = edits.filter((e) => e.from >= from && e.to <= to);
    const rest = edits.filter((e) => !(e.from >= from && e.to <= to));
    const applied = applyEdits(text.slice(from, to), inner.map((e) => ({ ...e, from: e.from - from, to: e.to - from })));
    if (applied.overlap !== undefined) return { refusals: [{ file, line: 0, what: "the file", why: "two of its edits overlap, which is a bug in the codemod" }], notes, exported: nothing };
    const indent = indentAt(src, guard.getStart(src));
    const moved = applied.text.replace(/^\n/, "").trimEnd().split("\n").map((l) => (l.trim() === "" ? l : `  ${l}`)).join("\n");
    const prelude = needFs.has("main") ? `${indent}    const fs = yield* VentureFs;\n` : "";
    mainText = `\n${indent}  await runMain(Effect.gen(function* () {\n${prelude}${moved}\n${indent}  }));\n${indent}`;
    edits.length = 0;
    for (const e of rest) edits.push(e);
    edits.push({ from, to, text: mainText });
  }

  const wanted: Edit[] = [...addImport(src, "effect", ["Effect"])];
  if (needFs.size > 0) for (const e of addImport(src, importPath(file, FS), ["VentureFs"])) wanted.push(e);
  if (mainText !== undefined) for (const e of addImport(src, importPath(file, RUN), ["runMain"])) wanted.push(e);
  if (errorNames.size > 0) for (const e of addImport(src, importPath(file, ERRORS), [...errorNames].sort())) wanted.push(e);
  const stillUsed = new Set<string>();
  for (const n of nodes(src)) {
    if (!ts.isIdentifier(n) || !FS_NAMES.has(n.text)) continue;
    if (ts.isImportSpecifier(n.parent)) continue;
    if (!sites.some((s) => s.call.expression === n)) stillUsed.add(n.text);
  }
  for (const e of dropImport(src, "node:fs", new Set([...FS_NAMES].filter((n) => !stillUsed.has(n))))) wanted.push(e);

  const all = applyEdits(text, [...edits, ...wanted]);
  if (all.overlap !== undefined) {
    return { refusals: [{ file, line: 0, what: "the file", why: `two of its edits overlap at ${all.overlap[0].from}, which is a bug in the codemod` }], notes, exported: nothing };
  }
  return { text: all.text, refusals, notes, exported };
}

export const fsSync: Codemod = {
  id: "fs-sync",
  says: "a synchronous node:fs call becomes a VentureFs call yielded inside an Effect, and every caller in the unit becomes an Effect with it",
  run: (unit, outside = {}) => {
    // Every test of the repository is planned too, wherever it sits: a test is an edge, so it never becomes an
    // Effect, and the one `runSync` it gains is what keeps it running once the unit it calls has moved.
    const names = [...new Set([...Object.keys(unit), ...Object.keys(outside).filter(isTest)])].sort();
    const textOf = (file: string): string => unit[file] ?? outside[file];
    // The walk crosses files, so what each file converts is settled first, by repeating the plan until it stops moving.
    // Each round can only turn more functions into Effects, and the unit is finite, so it reaches a fixpoint.
    let induced: Induced = {};
    for (let round = 0; round <= names.length; round++) {
      const next: Record<string, Readonly<Record<string, readonly string[]>>> = {};
      for (const file of names) next[file] = rewriteFile(file, textOf(file), unit, outside, induced).exported;
      if (JSON.stringify(next) === JSON.stringify(induced)) break;
      induced = next;
    }
    // A file that refuses holds back every file of the unit whose Effects it calls, because half a walk is broken code:
    // the caller would be left calling an Effect it never yields. Holding only ever removes work, so this settles too.
    const held = new Map<string, string>();
    let plans: Record<string, ReturnType<typeof rewriteFile>> = {};
    for (let settled = false; !settled;) {
      const active: Record<string, Readonly<Record<string, readonly string[]>>> = {};
      for (const file of names) if (!held.has(file)) active[file] = induced[file] ?? {};
      plans = {};
      for (const file of names) plans[file] = rewriteFile(file, textOf(file), unit, outside, held.has(file) ? {} : active);
      settled = true;
      for (const file of names) {
        const why = plans[file].refusals.find((r) => r.line > 0) ?? plans[file].refusals[0];
        if (held.has(file) || why === undefined) continue;
        const src = parse(file, textOf(file));
        for (const other of Object.keys(active)) {
          if (other === file || held.has(other) || Object.keys(active[other]).length === 0) continue;
          if (importedEffects(file, src, { [other]: active[other] }).size === 0) continue;
          held.set(other, `${file} calls it and is refused (${why.what}: ${why.why})`);
          settled = false;
        }
      }
    }
    const files: Record<string, string> = {};
    const refusals: Refusal[] = [];
    for (const file of names) {
      const r = plans[file];
      for (const x of r.refusals) refusals.push(x);
      for (const x of r.notes) refusals.push({ ...x, why: `note: ${x.why}` });
      const by = held.get(file);
      if (by !== undefined) {
        if (r.text !== undefined && r.text !== textOf(file)) refusals.push({ file, line: 0, what: "the file", why: `converting it would leave a caller calling an Effect it never yields: ${by}` });
        continue;
      }
      if (r.text !== undefined && r.text !== textOf(file)) files[file] = r.text;
    }
    return Object.keys(files).length === 0 && refusals.length === 0 ? EMPTY : { files, refusals };
  },
};
