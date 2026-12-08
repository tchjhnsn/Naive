// console: a print becomes an Effect, keeping the channel it already wrote to, so no command's output changes.
//
//   console.log(x)    ->  yield* out(x)                 the command's answer, on stdout, through Effect's Console
//   console.warn(x)   ->  yield* Effect.logWarning(x)   a diagnostic, on stderr, through Naive's logger
//   console.error(x)  ->  yield* Effect.logError(x)     a diagnostic, on stderr, through Naive's logger
//
// The two channels are the distinction the codemod keeps: what the person asked for is output and goes to stdout as
// a Console write, and a warning or a failure is a diagnostic and goes to the log. `packages/naive/src/core/effect/print.ts`
// holds `out` and the logger layer that prints a log line as its message alone, so `console.warn("x")` and
// `Effect.logWarning("x")` put the same bytes on stderr.
//
// It refuses a print whose function is not an Effect yet, because nothing there can yield: run fs-sync or async-fn
// on that function first. It leaves an entry point alone, because that is where a program is meant to print and
// check-effect-foundation does not count it there; `--entry-points` rewrites those too. A module's own main guard is
// an edge the same way, and for the same reason, so a print inside one is left as it is whatever the flag says.
// It also refuses a file that already binds a name it would import, because the import would shadow that binding.

import ts from "typescript";
import { isEntry } from "../../packages/naive/src/checks/check-effect-foundation.ts";
import { addImport, applyEdits, type Codemod, type Edit, EMPTY, importPath, inEffect, lineOf, mainGuard, nodes, parse, isTest, type Refusal } from "./ast.ts";

const PRINT = "packages/naive/src/core/effect/print.ts";

/** The Effect each console method becomes: the channel it wrote to, kept. */
export const CHANNEL: Readonly<Record<string, { readonly call: string; readonly from?: string }>> = {
  log: { call: "out", from: PRINT },
  warn: { call: "Effect.logWarning" },
  error: { call: "Effect.logError" },
};

/** Whether the file already declares `name`, as a function, a variable, a parameter or a binding. An import that adds it would shadow it. */
const binds = (src: ts.SourceFile, name: string): boolean => {
  let found = false;
  const visit = (n: ts.Node): void => {
    const declared = (ts.isFunctionDeclaration(n) || ts.isClassDeclaration(n) || ts.isVariableDeclaration(n) || ts.isParameter(n) || ts.isBindingElement(n)) ? n.name : undefined;
    if (declared !== undefined && ts.isIdentifier(declared) && declared.text === name) found = true;
    ts.forEachChild(n, visit);
  };
  visit(src);
  return found;
};

export const consolePrints = (entryPoints = false): Codemod => ({
  id: "console",
  says: "console.log becomes a Console write on stdout and console.warn and console.error become log lines on stderr, so what a command prints does not change",
  run: (unit) => {
    const files: Record<string, string> = {};
    const refusals: Refusal[] = [];
    for (const file of Object.keys(unit).sort()) {
      if (isTest(file)) continue; // the ratchet does not read a test, so rewriting one is churn
      if (!entryPoints && isEntry(file)) { refusals.push({ file, line: 0, what: "the file", why: "it is an entry point, where printing is the design; pass --entry-points to rewrite it anyway" }); continue; }
      const text = unit[file];
      const src = parse(file, text);
      const main = mainGuard(src);
      const edits: Edit[] = [];
      const wanted = new Set<string>();
      let effectUsed = false;
      for (const n of nodes(src)) {
        if (!ts.isCallExpression(n) || !ts.isPropertyAccessExpression(n.expression)) continue;
        const target = n.expression;
        if (!ts.isIdentifier(target.expression) || target.expression.text !== "console") continue;
        const channel = CHANNEL[target.name.text];
        if (channel === undefined) continue;
        if (main !== undefined && n.getStart(src) >= main.pos && n.end <= main.end) continue;
        if (!inEffect(n)) {
          refusals.push({ file, line: lineOf(src, n.getStart(src)), what: `console.${target.name.text}`, why: "the function it sits in is not an Effect yet, so nothing there can yield; run fs-sync or async-fn on it first" });
          continue;
        }
        if (!ts.isExpressionStatement(n.parent)) {
          refusals.push({ file, line: lineOf(src, n.getStart(src)), what: `console.${target.name.text}`, why: "it is used as an expression and not as a statement of its own" });
          continue;
        }
        edits.push({ from: n.getStart(src), to: target.end, text: `yield* ${channel.call}` });
        if (channel.from !== undefined) wanted.add(channel.call); else effectUsed = true;
      }
      if (edits.length === 0) continue;
      const shadowed = [...wanted].filter((n) => binds(src, n)).sort();
      if (shadowed.length > 0) { refusals.push({ file, line: 0, what: "the file", why: `it already declares ${shadowed.join(", ")}, which the import from ${PRINT} would shadow; rename it first` }); continue; }
      const imports: Edit[] = [];
      if (wanted.size > 0) for (const e of addImport(src, importPath(file, PRINT), [...wanted].sort())) imports.push(e);
      if (effectUsed) for (const e of addImport(src, "effect", ["Effect"])) imports.push(e);
      const all = applyEdits(text, [...edits, ...imports]);
      if (all.overlap !== undefined) { refusals.push({ file, line: 0, what: "the file", why: "two of its edits overlap, which is a bug in the codemod" }); continue; }
      files[file] = all.text;
    }
    return Object.keys(files).length === 0 && refusals.length === 0 ? EMPTY : { files, refusals };
  },
});
