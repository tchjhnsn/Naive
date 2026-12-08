// async-fn: a plain async function becomes an Effect.fnUntraced, so the work it starts at once is work an entry
// point runs.
//
//   await <an Effect>        ->  yield* <that Effect>
//   await <a promise call>   ->  yield* Effect.tryPromise({ try: () => <call>, catch: (cause) => new CannotRun(...) })
//
// An await the codemod can read is one of two things: a call that already gives an Effect (`Effect.something(...)`,
// a call to a function this run converted, or a call the file writes as `somethingEffect(...)`), which is yielded;
// or any other call, which is a promise and is wrapped once with Effect.tryPromise so its rejection becomes a
// tagged failure instead of a rejected promise.
//
// It refuses, rather than guess:
//   - `await x` on anything that is not a call, because the value could be an Effect, a promise or neither;
//   - `await runPromise(...)`, which is the run-effect codemod's work: an Effect run in the middle of a program;
//   - `for await` and `await using`, which have no yield form here;
//   - an async function that is not a named function of the module, such as an async callback.

import ts from "typescript";
import { addImport, applyEdits, type Codemod, type Edit, EMPTY, enclosingFn, importPath, lineOf, type Named, namedFunctions, nodes, parse, isTest, type Refusal, valueUses } from "./ast.ts";
import { convertFunction } from "./to-effect.ts";

const ERRORS = "packages/naive/src/core/effect/errors.ts";
const RUNNERS = new Set(["runSync", "runPromise", "runFork", "runSyncExit", "runPromiseExit"]);

/** True when a call already gives an Effect: Effect.x(...), a name ending in Effect, or a function this run converted. */
export function givesEffect(src: ts.SourceFile, call: ts.CallExpression, converted: ReadonlySet<string>): boolean {
  const e = call.expression;
  if (ts.isIdentifier(e)) return converted.has(e.text) || /Effect$/.test(e.text);
  if (ts.isPropertyAccessExpression(e) && ts.isIdentifier(e.expression) && e.expression.text === "Effect") return true;
  return false;
}

export const asyncFn: Codemod = {
  id: "async-fn",
  says: "an async function becomes an Effect.fnUntraced: each await of an Effect is yielded and each await of a promise is wrapped once with Effect.tryPromise",
  run: (unit) => {
    const files: Record<string, string> = {};
    const refusals: Refusal[] = [];
    for (const file of Object.keys(unit).sort()) {
      if (isTest(file)) continue; // the ratchet does not read a test, so rewriting one is churn
      const text = unit[file];
      const src = parse(file, text);
      const named = namedFunctions(src);
      const asyncs: Named[] = [...named.values()].filter((n) => !n.effectful && ts.canHaveModifiers(n.fn) && (ts.getModifiers(n.fn)?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword) ?? false));
      const stray = nodes(src).filter((n) => ts.canHaveModifiers(n) && (ts.getModifiers(n)?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword) ?? false) && !asyncs.some((a) => a.fn === n));
      for (const n of stray) refusals.push({ file, line: lineOf(src, n.getStart(src)), what: "an async function", why: "it is not a named function of the module, so this codemod leaves it alone" });
      if (asyncs.length === 0) continue;
      const converted = new Set(asyncs.map((a) => a.name));
      const edits: Edit[] = [];
      const errors = new Set<string>();
      let refusedHere = false;
      for (const a of asyncs) {
        const used = valueUses(src, a.name).filter((u) => u.parent !== a.decl);
        if (used.length > 0) { refusals.push({ file, line: lineOf(src, used[0].getStart(src)), what: a.name, why: "its name is used as a value, and the value is an Effect now" }); refusedHere = true; }
      }
      for (const n of nodes(src)) {
        if (ts.isForOfStatement(n) && n.awaitModifier !== undefined) { refusals.push({ file, line: lineOf(src, n.getStart(src)), what: "for await", why: "an async iterable has no yield form here; use Stream" }); refusedHere = true; continue; }
        if (!ts.isAwaitExpression(n)) continue;
        const inside = enclosingFn(n);
        if (!asyncs.some((a) => a.fn === inside)) continue;
        const target = n.expression;
        if (!ts.isCallExpression(target)) { refusals.push({ file, line: lineOf(src, n.getStart(src)), what: "await", why: "it awaits something that is not a call, so the codemod cannot tell an Effect from a promise" }); refusedHere = true; continue; }
        const callee = ts.isIdentifier(target.expression) ? target.expression.text : ts.isPropertyAccessExpression(target.expression) ? target.expression.name.text : "";
        if (RUNNERS.has(callee)) { refusals.push({ file, line: lineOf(src, n.getStart(src)), what: `await ${callee}`, why: "an Effect run in the middle of a program; the run-effect codemod lifts it" }); refusedHere = true; continue; }
        if (givesEffect(src, target, converted)) {
          edits.push({ from: n.getStart(src), to: target.getStart(src), text: "yield* " });
          continue;
        }
        errors.add("CannotRun");
        const what = JSON.stringify(`${target.expression.getText(src)} failed`);
        edits.push({ from: n.getStart(src), to: target.getStart(src), text: "yield* Effect.tryPromise({ try: () => " });
        edits.push({ from: target.end, to: target.end, text: `, catch: (cause) => new CannotRun({ message: ${what}, cause }) })` });
      }
      if (refusedHere) { refusals.push({ file, line: 0, what: "the file", why: "an await or a use it cannot rewrite, so none of it is rewritten" }); continue; }
      for (const a of asyncs) {
        const asyncKeyword = (ts.getModifiers(a.fn) ?? []).find((m) => m.kind === ts.SyntaxKind.AsyncKeyword);
        if (asyncKeyword !== undefined) edits.push({ from: asyncKeyword.getFullStart(), to: asyncKeyword.end, text: "" });
        const declared = a.fn.type;
        const value = declared !== undefined && ts.isTypeReferenceNode(declared) && declared.typeName.getText(src) === "Promise" ? declared.typeArguments?.[0] : undefined;
        if (declared !== undefined && value === undefined) { refusals.push({ file, line: lineOf(src, a.decl.getStart(src)), what: a.name, why: "its declared return type is not Promise<...>, so the codemod cannot name the value it gives" }); refusedHere = true; continue; }
        const made = convertFunction(src, a, { errors, services: [], prelude: [], wasAsync: true, valueType: value?.getText(src) });
        if ("refuse" in made) { refusals.push({ file, line: lineOf(src, a.decl.getStart(src)), what: a.name, why: made.refuse }); refusedHere = true; continue; }
        for (const e of made.edits) edits.push(e);
      }
      if (refusedHere) { refusals.push({ file, line: 0, what: "the file", why: "a function it would convert cannot be, so none of it is rewritten" }); continue; }
      const imports = [...addImport(src, "effect", ["Effect"])];
      if (errors.size > 0) for (const e of addImport(src, importPath(file, ERRORS), [...errors].sort())) imports.push(e);
      const all = applyEdits(text, [...edits, ...imports]);
      if (all.overlap !== undefined) { refusals.push({ file, line: 0, what: "the file", why: `two of its edits overlap at ${all.overlap[0].from}, which is a bug in the codemod` }); continue; }
      files[file] = all.text;
    }
    return Object.keys(files).length === 0 && refusals.length === 0 ? EMPTY : { files, refusals };
  },
};
