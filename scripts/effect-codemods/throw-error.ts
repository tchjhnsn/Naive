// throw-error: `throw new Error(msg)` becomes one of Naive's tagged errors (packages/naive/src/core/effect/errors.ts),
// so a caller can catch it by tag and a CLI can map it to an exit code.
//
//   inside an Effect    throw new Error(m)  ->  return yield* new CannotRun({ message: m })   a failure
//   anywhere else       throw new Error(m)  ->  throw new CannotRun({ message: m })           still a defect, tagged
//
// The tag comes from the message, by the table in TAGS below: a message that reads as a refusal becomes `Refused`,
// with the enclosing function's name in kebab case as its rule, and everything else becomes `CannotRun`, which is
// exactly "a check or command cannot run at all". Every rewrite outside an Effect is listed, because a thrown
// tagged error is a step and not the end: that function still has to become an Effect for the throw to be a
// failure. A message the table has no line for is listed too, with the tag it was given.
//
// It refuses a throw whose argument it cannot carry over: more than one argument to `Error`, or an `Error` subclass,
// which is a type of its own and not this codemod's to replace.

import ts from "typescript";
import { addImport, applyEdits, type Codemod, declaredType, type Edit, EMPTY, enclosingFn, identifierCalls, importPath, inEffect, isTest, lineOf, namedFunctions, nodes, parse, type Refusal } from "./ast.ts";
import { widenErrors } from "./to-effect.ts";

const ERRORS = "packages/naive/src/core/effect/errors.ts";

/** Which tagged error a message reads as. The first line that matches wins; nothing matching is CannotRun. */
export const TAGS: readonly { readonly tag: "Refused" | "CannotRun"; readonly when: RegExp }[] = [
  { tag: "Refused", when: /refus|\bmay not\b|\bnot allowed\b|forbidden|\bonly a person\b|\brejected\b/i },
  { tag: "CannotRun", when: /./ },
];

export const kebab = (name: string): string => name.replace(/([a-z0-9])([A-Z])/g, "$1-$2").toLowerCase();

/** The tagged error one `throw new Error(...)` becomes, given the text of its message and the rule to name. */
export function tagFor(message: string, rule: string): { readonly tag: string; readonly fields: string } {
  const tag = TAGS.find((t) => t.when.test(message))?.tag ?? "CannotRun";
  return tag === "Refused" ? { tag, fields: `{ rule: ${JSON.stringify(rule)}, message: ${message} }` } : { tag, fields: `{ message: ${message} }` };
}

export const throwError: Codemod = {
  id: "throw-error",
  says: "`throw new Error(msg)` becomes a tagged error from core/effect/errors.ts, yielded as a failure inside an Effect and thrown as a tagged defect outside one",
  run: (unit) => {
    const files: Record<string, string> = {};
    const refusals: Refusal[] = [];
    for (const file of Object.keys(unit).sort()) {
      if (isTest(file)) continue; // the ratchet does not read a test, so rewriting one is churn
      const text = unit[file];
      const src = parse(file, text);
      const named = namedFunctions(src);
      const edits: Edit[] = [];
      const tags = new Set<string>();
      // Per already-Effect function, the tags a throw inside it becomes, so its declared error set can take them in.
      const widen = new Map<string, Set<string>>();
      for (const n of nodes(src)) {
        if (!ts.isThrowStatement(n) || n.expression === undefined || !ts.isNewExpression(n.expression)) continue;
        const made = n.expression;
        if (!ts.isIdentifier(made.expression) || made.expression.text !== "Error") continue;
        const args = made.arguments ?? [];
        if (args.length !== 1) { refusals.push({ file, line: lineOf(src, n.getStart(src)), what: "throw new Error", why: `it is given ${args.length} arguments, and a tagged error takes its message as one` }); continue; }
        const fn = enclosingFn(n);
        const holder = [...named.values()].find((x) => x.fn === fn);
        const { tag, fields } = tagFor(args[0].getText(src), kebab(holder?.name ?? file.split("/").pop()?.replace(/\.ts$/, "") ?? "naive"));
        tags.add(tag);
        const start = n.getStart(src);
        if (inEffect(n)) {
          edits.push({ from: start, to: made.end, text: `return yield* new ${tag}(${fields})` });
          if (holder !== undefined) { const have = widen.get(holder.name) ?? new Set<string>(); have.add(tag); widen.set(holder.name, have); }
        }
        else {
          edits.push({ from: start, to: made.end, text: `throw new ${tag}(${fields})` });
          refusals.push({ file, line: lineOf(src, start), what: `throw new ${tag}`, why: `note: it is tagged now, but the function it sits in is not an Effect, so it is still a thrown defect and not a failure` });
        }
      }
      if (edits.length === 0) continue;
      // A failure the function can now have belongs in the error set it declares, and in every caller's in this
      // file that yields it, or the type says less than the code does. A caller elsewhere is named in a refusal.
      for (let again = true; again;) {
        again = false;
        for (const [name, have] of [...widen]) {
          for (const { call, name: callee } of identifierCalls(src)) {
            if (callee !== name || !inEffect(call)) continue;
            const up = [...named.values()].find((x) => x.fn === enclosingFn(call));
            if (up === undefined || up.name === name) continue;
            const mine = widen.get(up.name) ?? new Set<string>();
            const before = mine.size;
            for (const e of have) mine.add(e);
            if (mine.size !== before || !widen.has(up.name)) { widen.set(up.name, mine); again = true; }
          }
        }
      }
      for (const [name, have] of widen) {
        const holder = named.get(name);
        if (holder === undefined) continue;
        const made = widenErrors(src, declaredType(holder), have);
        for (const e of made.edits) edits.push(e);
        for (const n of made.names) tags.add(n);
      }
      const all = applyEdits(text, [...edits, ...addImport(src, importPath(file, ERRORS), [...tags].sort())]);
      if (all.overlap !== undefined) { refusals.push({ file, line: 0, what: "the file", why: "two of its edits overlap, which is a bug in the codemod" }); continue; }
      files[file] = all.text;
    }
    return Object.keys(files).length === 0 && refusals.length === 0 ? EMPTY : { files, refusals };
  },
};
