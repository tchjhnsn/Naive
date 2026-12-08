// Turning one named function into an Effect, which fs-sync and async-fn both do.
//
// A function declaration becomes a const bound to Effect.fnUntraced, because a declaration cannot be a generator
// handed to a combinator and keep its name:
//
//   function read(p: string): string { ... }
//   const read = Effect.fnUntraced(function* (p: string): Effect.fn.Return<string, IoError | NotFound, "naive/VentureFs"> { ... });
//
// An arrow or a function expression bound to a const becomes the same thing in place. The return type is rewritten
// only when the source declared one: with none, Effect.fnUntraced infers the value, the error and the services, and
// a wrong guess would be worse than no annotation.
//
// Two things it refuses rather than guess: a function whose name is read at the top level before the line that
// declares it, because a const is not hoisted and that would be a temporal dead zone; and an async function, which
// is the async-fn codemod's work and not this one's.

import ts from "typescript";
import { type Edit, indentAt, type Named } from "./ast.ts";

/** What the converted function needs: the errors it can fail with, the services it asks for, and the lines its body opens with. */
export type Target = {
  readonly errors: ReadonlySet<string>;
  readonly services: readonly string[];
  readonly prelude: readonly string[];
  /** True only for the async-fn codemod, which drops the async keyword itself before calling this. */
  readonly wasAsync?: boolean;
  /** The value the Effect gives, when it is not the declared return type: `Promise<T>` declares T. */
  readonly valueType?: string;
};

export const EMPTY_TARGET: Target = { errors: new Set(), services: [], prelude: [] };

/** `Effect.fn.Return<A, E, R>` for a function that declared the value type A. */
export function returnType(valueType: string, target: Target): string {
  const errors = target.errors.size === 0 ? "never" : [...target.errors].sort().join(" | ");
  const services = target.services.map((s) => JSON.stringify(s)).join(" | ");
  return `Effect.fn.Return<${valueType}, ${errors}${services === "" ? "" : `, ${services}`}>`;
}

const keyword = (src: ts.SourceFile, node: ts.Node, kind: ts.SyntaxKind): ts.Node | undefined =>
  node.getChildren(src).find((c) => c.kind === kind);

/** True when the arrow writes its one parameter without parentheses, as `p => p.length`. */
const bareParam = (src: ts.SourceFile, arrow: ts.ArrowFunction): boolean =>
  arrow.parameters.length === 1 && src.text[arrow.getStart(src)] !== "(" && src.text[arrow.getStart(src)] !== "<";

/** A name read at the module's top level before the line that declares it: a const there would be read too early. */
export function readBeforeDeclared(src: ts.SourceFile, named: Named): boolean {
  const start = named.decl.getStart(src);
  let early = false;
  const visit = (n: ts.Node, inFunction: boolean): void => {
    if (ts.isIdentifier(n) && n.text === named.name && !inFunction && n.end <= start && n.parent !== named.decl) early = true;
    ts.forEachChild(n, (c) => visit(c, inFunction || ts.isFunctionLike(n)));
  };
  for (const st of src.statements) if (st !== named.decl && st.end <= start) visit(st, false);
  return early;
}

/** The edits that make one named function an Effect.fnUntraced, or the reason the codemod will not. */
export function convertFunction(src: ts.SourceFile, named: Named, target: Target): { readonly edits: readonly Edit[] } | { readonly refuse: string } {
  const fn = named.fn;
  if (named.effectful) return { edits: [] };
  if (target.wasAsync !== true && ts.canHaveModifiers(fn) && ts.getModifiers(fn)?.some((m) => m.kind === ts.SyntaxKind.AsyncKeyword)) {
    return { refuse: "it is async; run the async-fn codemod on it first" };
  }
  if (ts.isFunctionDeclaration(named.decl) && readBeforeDeclared(src, named)) {
    return { refuse: `${named.name} is read at the top level above the line that declares it, and a const is not hoisted` };
  }
  const edits: Edit[] = [];
  if (ts.isFunctionDeclaration(fn)) {
    const fnKeyword = keyword(src, fn, ts.SyntaxKind.FunctionKeyword);
    if (fnKeyword === undefined || fn.name === undefined) return { refuse: "the function declaration has no name" };
    edits.push({ from: fnKeyword.getStart(src), to: fn.name.end, text: `const ${named.name} = Effect.fnUntraced(function* ` });
    edits.push({ from: fn.end, to: fn.end, text: ");" });
  } else if (ts.isFunctionExpression(fn)) {
    const fnKeyword = keyword(src, fn, ts.SyntaxKind.FunctionKeyword);
    if (fnKeyword === undefined) return { refuse: "the function expression has no function keyword" };
    edits.push({ from: fn.getStart(src), to: fn.getStart(src), text: "Effect.fnUntraced(" });
    edits.push({ from: fnKeyword.end, to: fnKeyword.end, text: "*" });
    edits.push({ from: fn.end, to: fn.end, text: ")" });
  } else if (ts.isArrowFunction(fn)) {
    const start = fn.getStart(src);
    edits.push({ from: start, to: start, text: "Effect.fnUntraced(function* " });
    if (bareParam(src, fn)) {
      const p = fn.parameters[0];
      edits.push({ from: p.getStart(src), to: p.getStart(src), text: "(" });
      edits.push({ from: p.end, to: p.end, text: ")" });
    }
    const arrowToken = fn.equalsGreaterThanToken;
    edits.push({ from: arrowToken.getFullStart(), to: arrowToken.end, text: "" });
    if (!ts.isBlock(fn.body)) {
      // The prelude goes inside the block this opens, before the return, so it is written here and not below.
      edits.push({ from: fn.body.getStart(src), to: fn.body.getStart(src), text: `{ ${target.prelude.map((l) => `${l} `).join("")}return ` });
      edits.push({ from: fn.body.end, to: fn.body.end, text: "; }" });
    }
    edits.push({ from: fn.end, to: fn.end, text: ")" });
  } else {
    return { refuse: "it is a method; a class is not an Effect program here" };
  }
  if (fn.type !== undefined) {
    edits.push({ from: fn.type.getStart(src), to: fn.type.end, text: returnType(target.valueType ?? fn.type.getText(src), target) });
  }
  if (target.prelude.length > 0) {
    const body = fn.body;
    if (body === undefined) return { refuse: "it has no body" };
    if (ts.isBlock(body)) {
      const indent = `${indentAt(src, named.decl.getStart(src))}  `;
      const at = body.getStart(src) + 1;
      edits.push({ from: at, to: at, text: target.prelude.map((line) => `\n${indent}${line}`).join("") });
    }
  }
  return { edits };
}

/** The edit that makes one call `yield* f(...)`, parenthesised unless the call is a statement of its own. */
export function yieldCall(src: ts.SourceFile, call: ts.CallExpression): readonly Edit[] {
  if (ts.isYieldExpression(call.parent)) return [];
  const start = call.getStart(src);
  if (!needsParens(call)) return [{ from: start, to: start, text: "yield* " }];
  return [{ from: start, to: start, text: "(yield* " }, { from: call.end, to: call.end, text: ")" }];
}

/** `yield` binds looser than almost everything, so a yielded call needs parentheses unless its place takes an
 *  assignment expression whole: a statement, an argument, an array item, a return, an initializer or a property. */
function needsParens(call: ts.CallExpression): boolean {
  const p = call.parent;
  if (ts.isExpressionStatement(p) || ts.isReturnStatement(p) || ts.isParenthesizedExpression(p)) return false;
  if (ts.isVariableDeclaration(p) && p.initializer === call) return false;
  if (ts.isPropertyAssignment(p) && p.initializer === call) return false;
  if (ts.isArrayLiteralExpression(p) || ts.isTemplateSpan(p)) return false;
  if ((ts.isCallExpression(p) || ts.isNewExpression(p)) && p.expression !== call) return false;
  if (ts.isBinaryExpression(p) && p.operatorToken.kind === ts.SyntaxKind.EqualsToken && p.right === call) return false;
  return true;
}

/** Text with every line after the first moved right by `by` spaces. Blank lines stay blank. */
export const reindent = (text: string, by: string): string =>
  text.split("\n").map((line, i) => (i === 0 || line.trim() === "" ? line : `${by}${line}`)).join("\n");

/**
 * The edit that widens the error set of an `Effect.fn.Return<A, E, R>` or an `Effect.Effect<A, E, R>` already
 * written on a function or a value, so a tagged error the codemod adds, or an Effect it now yields, is in its type.
 * It returns no edit when the type is not one of those two, when the errors are already named, or when nothing to
 * add; `widenNames` says which names the type then uses, so the caller imports them.
 */
export function widenErrors(src: ts.SourceFile, type: ts.TypeNode | undefined, errors: ReadonlySet<string>): { readonly edits: Edit[]; readonly names: string[] } {
  if (type === undefined || errors.size === 0 || !ts.isTypeReferenceNode(type)) return { edits: [], names: [] };
  const head = type.typeName.getText(src);
  if (head !== "Effect.fn.Return" && head !== "Effect.Effect") return { edits: [], names: [] };
  const slot = type.typeArguments?.[1];
  if (slot === undefined) return { edits: [], names: [] };
  const had = slot.getText(src).split("|").map((s) => s.trim()).filter((s) => s !== "");
  const names = [...new Set(had.includes("never") ? [...errors] : [...had, ...errors])].sort();
  if (names.length === had.length && names.every((n) => had.includes(n))) return { edits: [], names: [] };
  return { edits: [{ from: slot.getStart(src), to: slot.end, text: names.join(" | ") }], names: names.filter((n) => /^[A-Z]\w*$/.test(n)) };
}
