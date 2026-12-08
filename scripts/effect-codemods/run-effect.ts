// run-effect: an Effect run away from an entry point.
//
// `runSync` and `runPromise` run an Effect on `run.ts`'s own process runtime, so an Effect run in the middle of a
// program loses the caller's services, its span and its interruption (AGENTS.md, Build and test). The fix is never
// local: the run belongs at the edge, and every function between here and that edge becomes an Effect. So this
// codemod does two things and says which it did.
//
//   lifted   the function the run sits in is already an Effect: `runSync(e)` and `await runPromise(e)` become
//            `yield* e`, which is the same program with the caller's own services.
//   listed   everything else: the run, the function it sits in, and the chain of callers inside the unit up to the
//            first entry point, so the operator can see how far the change reaches before starting it.
//
// Listing is the honest answer for the rest: lifting a run whose caller is not an Effect means converting that
// caller, which is the fs-sync and async-fn codemods' work and not a second copy of it here.

import ts from "typescript";
import { isEntry } from "../../packages/naive/src/checks/check-effect-foundation.ts";
import { applyEdits, type Codemod, type Edit, EMPTY, enclosingFn, identifierCalls, inEffect, lineOf, type Named, namedFunctions, nodes, parse, isTest, type Refusal } from "./ast.ts";

const RUNNERS = new Set(["runSync", "runPromise", "runFork", "runSyncExit", "runPromiseExit"]);
/** The two a lift is sound for: one Effect in, its value out. The Exit and Fork shapes give something else. */
const LIFTABLE = new Set(["runSync", "runPromise"]);

/** The callers of `name` inside the file, nearest first, up to a function nothing in the file calls. */
export function callerChain(src: ts.SourceFile, named: Map<string, Named>, name: string): string[] {
  const chain: string[] = [];
  const seen = new Set<string>([name]);
  for (let at = name; ;) {
    const next = [...named.values()].find((n) => !seen.has(n.name) && identifierCalls(src).some(({ call, name: callee }) => callee === at && enclosingFn(call) === n.fn));
    if (next === undefined) return chain;
    chain.push(next.name);
    seen.add(next.name);
    at = next.name;
  }
}

export const runEffect: Codemod = {
  id: "run-effect",
  says: "an Effect run away from an entry point is lifted to `yield*` where its function is already an Effect, and listed with its caller chain where it is not",
  run: (unit) => {
    const files: Record<string, string> = {};
    const refusals: Refusal[] = [];
    for (const file of Object.keys(unit).sort()) {
      if (isTest(file)) continue; // the ratchet does not read a test, so rewriting one is churn
      if (isEntry(file)) continue;
      const text = unit[file];
      const src = parse(file, text);
      const named = namedFunctions(src);
      const edits: Edit[] = [];
      for (const n of nodes(src)) {
        if (!ts.isCallExpression(n)) continue;
        const e = n.expression;
        const callee = ts.isIdentifier(e) ? e.text : ts.isPropertyAccessExpression(e) ? e.name.text : "";
        if (!RUNNERS.has(callee)) continue;
        const line = lineOf(src, n.getStart(src));
        if (n.arguments.length !== 1) { refusals.push({ file, line, what: callee, why: "it is given more than the Effect, so the codemod leaves it" }); continue; }
        const holder = [...named.values()].find((x) => x.fn === enclosingFn(n));
        if (!LIFTABLE.has(callee) || !inEffect(n)) {
          const chain = holder === undefined ? [] : callerChain(src, named, holder.name);
          const where = holder === undefined ? "the top level of the module" : holder.name;
          refusals.push({ file, line, what: callee, why: `it runs an Effect in ${where}, which is not an Effect itself; the chain to lift is ${[holder?.name, ...chain].filter(Boolean).join(" -> ") || "(none in this file)"}, and then the entry point runs it` });
          continue;
        }
        const awaited = ts.isAwaitExpression(n.parent) ? n.parent : undefined;
        const from = (awaited ?? n).getStart(src);
        edits.push({ from, to: n.arguments[0].getStart(src), text: "yield* " });
        edits.push({ from: n.arguments[0].end, to: n.end, text: "" });
      }
      if (edits.length === 0) continue;
      const all = applyEdits(text, edits);
      if (all.overlap !== undefined) { refusals.push({ file, line: 0, what: "the file", why: "two of its edits overlap, which is a bug in the codemod" }); continue; }
      files[file] = all.text;
    }
    return Object.keys(files).length === 0 && refusals.length === 0 ? EMPTY : { files, refusals };
  },
};
