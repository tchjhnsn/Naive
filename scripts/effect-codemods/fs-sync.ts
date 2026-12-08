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
import { addImport, applyEdits, type Codemod, dropImport, type Edit, EMPTY, enclosingFn, identifierCalls, importPath, indentAt, type Named, namedFunctions, nodes, parse, type Refusal, lineOf, mainGuard, valueUses, walk } from "./ast.ts";
import { convertFunction, yieldCall } from "./to-effect.ts";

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

function rewriteFile(file: string, text: string, unit: Readonly<Record<string, string>>, outside: Readonly<Record<string, string>>): { readonly text?: string; readonly refusals: Refusal[]; readonly notes: Refusal[] } {
  const src = parse(file, text);
  const refusals: Refusal[] = [];
  const notes: Refusal[] = [];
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
  if (sites.length === 0) return { refusals, notes };
  if (refusals.length > 0) return { refusals: [{ file, line: 0, what: "the file", why: `${refusals.length} call(s) it cannot rewrite, so none of it is rewritten` }, ...refusals], notes };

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
    const errors = seeds.get(own.name) ?? new Set<string>();
    for (const e of site.op.errors) errors.add(e);
    seeds.set(own.name, errors);
    if (site.op.note !== undefined) notes.push(at(site.call, site.name, site.op.note));
  }
  if (refusals.length > 0) return { refusals: [{ file, line: 0, what: "the file", why: `${refusals.length} call(s) it cannot move into an Effect, so none of it is rewritten` }, ...refusals], notes };

  const reached = closure(seeds, src, named);
  for (const name of reached.keys()) {
    const fn = named.get(name);
    if (fn === undefined) continue;
    if (fn.exported) {
      const importers = Object.entries(outside)
        .filter(([path]) => !(path in unit))
        .filter(([path, other]) => new RegExp(String.raw`\b${name}\b`).test(other) && other.includes(importPath(path, file).replace(/^\.\//, "")))
        .map(([path]) => path);
      if (importers.length > 0) {
        refusals.push({ file, line: lineOf(src, fn.decl.getStart(src)), what: name, why: `${importers.length} file(s) outside the unit call it, so they would have to become Effects in the same change: ${importers.sort().join(", ")}` });
      }
    }
    const used = valueUses(src, name).filter((u) => u.parent !== fn?.decl);
    if (used.length > 0) refusals.push({ file, line: lineOf(src, used[0].getStart(src)), what: name, why: "its name is used as a value, and the value is an Effect now" });
  }
  if (refusals.length > 0) return { refusals: [{ file, line: 0, what: "the file", why: "a function it would convert is reached from outside the unit, so none of it is rewritten" }, ...refusals], notes };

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
  for (const { call, name } of identifierCalls(src)) {
    if (!reached.has(name)) continue;
    const inside = enclosingFn(call);
    const insideConverted = inside !== undefined && [...named.values()].some((n) => n.fn === inside && reached.has(n.name));
    const insideMain = inside === undefined && guard !== undefined && call.pos >= guard.pos && call.end <= guard.end;
    if (!insideConverted && !insideMain) continue;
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
  if (refusals.length > 0) return { refusals: [{ file, line: 0, what: "the file", why: "a function it would convert cannot be, so none of it is rewritten" }, ...refusals], notes };

  const errorNames = new Set<string>();
  for (const errors of reached.values()) for (const e of errors) if (named.get([...reached.keys()][0]) !== undefined) errorNames.add(e);
  for (const [name, errors] of reached) if (named.get(name)?.fn.type !== undefined) for (const e of errors) errorNames.add(e);

  // The module's own command line becomes one Effect the runner runs.
  let mainText: string | undefined;
  if (guard !== undefined && (mainSeeded || [...identifierCalls(src)].some(({ call, name }) => reached.has(name) && enclosingFn(call) === undefined && call.pos >= guard.pos && call.end <= guard.end))) {
    const block = guard.thenStatement;
    if (!ts.isBlock(block)) return { refusals: [{ file, line: lineOf(src, guard.getStart(src)), what: "the command line", why: "its `if` has no block, so there is nothing to wrap" }], notes };
    const from = block.getStart(src) + 1, to = block.end - 1;
    const inner = edits.filter((e) => e.from >= from && e.to <= to);
    const rest = edits.filter((e) => !(e.from >= from && e.to <= to));
    const applied = applyEdits(text.slice(from, to), inner.map((e) => ({ ...e, from: e.from - from, to: e.to - from })));
    if (applied.overlap !== undefined) return { refusals: [{ file, line: 0, what: "the file", why: "two of its edits overlap, which is a bug in the codemod" }], notes };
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
    return { refusals: [{ file, line: 0, what: "the file", why: `two of its edits overlap at ${all.overlap[0].from}, which is a bug in the codemod` }], notes };
  }
  return { text: all.text, refusals, notes };
}

export const fsSync: Codemod = {
  id: "fs-sync",
  says: "a synchronous node:fs call becomes a VentureFs call yielded inside an Effect, and every caller in the unit becomes an Effect with it",
  run: (unit, outside = {}) => {
    const files: Record<string, string> = {};
    const refusals: Refusal[] = [];
    for (const file of Object.keys(unit).sort()) {
      const r = rewriteFile(file, unit[file], unit, outside);
      for (const x of r.refusals) refusals.push(x);
      for (const x of r.notes) refusals.push({ ...x, why: `note: ${x.why}` });
      if (r.text !== undefined && r.text !== unit[file]) files[file] = r.text;
    }
    return Object.keys(files).length === 0 && refusals.length === 0 ? EMPTY : { files, refusals };
  },
};
