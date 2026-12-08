// What every Effect codemod reads and writes: a file parsed with the TypeScript compiler API, a list of text edits
// by byte offset, and a refusal when the file cannot be rewritten safely. Nothing here reads a file: a codemod is a
// pure function from the unit's text to the unit's text, so a test runs it on fixtures and the driver
// (scripts/effect-codemods/run.ts) is the one place that touches disk.
//
// The two rules every codemod keeps:
//   - it refuses rather than guesses. A shape it cannot rewrite safely is a Refusal naming the file, the line, what
//     it found and why it stopped, and the file is left exactly as it was.
//   - it is idempotent. The patterns it rewrites are gone afterwards, so a second run makes no edit.

import ts from "typescript";

/** A replacement of the bytes from `from` to `to` with `text`. */
export type Edit = { readonly from: number; readonly to: number; readonly text: string };

/** Why one file, or one place in it, was left alone. */
export type Refusal = { readonly file: string; readonly line: number; readonly what: string; readonly why: string };

/** What a codemod did: the files it changed, by path, and everything it refused. */
export type Outcome = { readonly files: Readonly<Record<string, string>>; readonly refusals: readonly Refusal[] };

/** A codemod: the whole unit's text in, the files it changed and its refusals out. Pure. */
export type Codemod = {
  readonly id: string;
  readonly says: string;
  readonly run: (unit: Readonly<Record<string, string>>, outside?: Readonly<Record<string, string>>) => Outcome;
};

export const EMPTY: Outcome = { files: {}, refusals: [] };

/** One file parsed, with parent links, so a visitor can walk up to the function a call sits in. */
export const parse = (file: string, text: string): ts.SourceFile =>
  ts.createSourceFile(file, text, ts.ScriptTarget.ESNext, true, /\.(mjs|cjs)$/.test(file) ? ts.ScriptKind.JS : ts.ScriptKind.TS);

/** The 1-based line a position sits on. */
export const lineOf = (src: ts.SourceFile, pos: number): number => src.getLineAndCharacterOfPosition(pos).line + 1;

/** The text with every edit applied, or the first pair that overlap, which is a bug in the codemod. */
export function applyEdits(text: string, edits: readonly Edit[]): { readonly text: string; readonly overlap?: readonly [Edit, Edit] } {
  const sorted = [...edits].sort((a, b) => a.from - b.from || a.to - b.to);
  for (let i = 1; i < sorted.length; i++) if (sorted[i].from < sorted[i - 1].to) return { text, overlap: [sorted[i - 1], sorted[i]] };
  let out = "";
  let at = 0;
  for (const e of sorted) { out += text.slice(at, e.from) + e.text; at = e.to; }
  return { text: out + text.slice(at) };
}

/** Every node of a file, parents before children. */
export function walk(node: ts.Node, visit: (n: ts.Node) => void): void {
  visit(node);
  ts.forEachChild(node, (child) => walk(child, visit));
}

/** Every node of a file as a list. */
export function nodes(src: ts.SourceFile): ts.Node[] {
  const out: ts.Node[] = [];
  walk(src, (n) => { out.push(n); });
  return out;
}

export type Fn = ts.FunctionDeclaration | ts.FunctionExpression | ts.ArrowFunction | ts.MethodDeclaration;

/** A test file. The ratchet does not read one, so no codemod rewrites a test except to keep it running (fs-sync). */
export const isTest = (file: string): boolean => /-test\.(ts|mts|mjs|cjs|js)$|(^|\/)test\.ts$|\.steps\.(ts|mjs)$/.test(file);

export const isFn = (n: ts.Node): n is Fn =>
  ts.isFunctionDeclaration(n) || ts.isFunctionExpression(n) || ts.isArrowFunction(n) || ts.isMethodDeclaration(n);

/** The function a node sits in, nearest first, or undefined at the top level of the module. */
export function enclosingFn(node: ts.Node): Fn | undefined {
  for (let p: ts.Node | undefined = node.parent; p !== undefined; p = p.parent) if (isFn(p)) return p;
  return undefined;
}

/** The call to Effect.gen, Effect.fn or Effect.fnUntraced that a generator was handed to, when it was. */
export function effectWrapper(fn: Fn): ts.CallExpression | undefined {
  for (let p: ts.Node | undefined = fn.parent; p !== undefined; p = p.parent) {
    if (ts.isCallExpression(p)) {
      const e = p.expression;
      // Effect.fn("name")(function* ...): the inner call's own expression is the Effect.fn call.
      const target = ts.isCallExpression(e) ? e.expression : e;
      if (ts.isPropertyAccessExpression(target) && ts.isIdentifier(target.expression) && target.expression.text === "Effect"
        && ["gen", "fn", "fnUntraced"].includes(target.name.text)) return p;
      return undefined;
    }
    if (!ts.isParenthesizedExpression(p)) return undefined;
  }
  return undefined;
}

/** True when the node already sits inside an Effect generator, so a `yield*` there is legal. */
export function inEffect(node: ts.Node): boolean {
  const fn = enclosingFn(node);
  return fn !== undefined && "asteriskToken" in fn && fn.asteriskToken !== undefined && effectWrapper(fn) !== undefined;
}

/** A named function of the module: the name it is reached by, the function itself, and the statement that declares it. */
export type Named = {
  readonly name: string;
  readonly fn: Fn;
  readonly decl: ts.FunctionDeclaration | ts.VariableStatement;
  readonly exported: boolean;
  /** True when it is already an Effect generator, so no codemod converts it again. */
  readonly effectful: boolean;
};

/** Every function the module declares at its top level, by name. A method or a nested function is not one. */
export function namedFunctions(src: ts.SourceFile): Map<string, Named> {
  const out = new Map<string, Named>();
  const exported = (n: ts.Node): boolean =>
    ts.canHaveModifiers(n) && (ts.getModifiers(n)?.some((m) => m.kind === ts.SyntaxKind.ExportKeyword) ?? false);
  for (const st of src.statements) {
    if (ts.isFunctionDeclaration(st) && st.name !== undefined) {
      out.set(st.name.text, { name: st.name.text, fn: st, decl: st, exported: exported(st), effectful: st.asteriskToken !== undefined });
      continue;
    }
    if (!ts.isVariableStatement(st) || st.declarationList.declarations.length !== 1) continue;
    const d = st.declarationList.declarations[0];
    if (!ts.isIdentifier(d.name) || d.initializer === undefined) continue;
    const init = d.initializer;
    if (ts.isArrowFunction(init) || ts.isFunctionExpression(init)) {
      out.set(d.name.text, { name: d.name.text, fn: init, decl: st, exported: exported(st), effectful: init.asteriskToken !== undefined });
      continue;
    }
    // const f = Effect.fnUntraced(function* (...) {...}): already an Effect, named here so a caller is seen as one.
    if (ts.isCallExpression(init)) {
      const inner = init.arguments[0] ?? (ts.isCallExpression(init.expression) ? undefined : undefined);
      if (inner !== undefined && isFn(inner) && effectWrapper(inner) !== undefined) {
        out.set(d.name.text, { name: d.name.text, fn: inner, decl: st, exported: exported(st), effectful: true });
      }
    }
  }
  return out;
}

/**
 * The type written on a named function: its return type, or, for a value such as
 * `const program: Effect.Effect<...> = Effect.gen(...)`, the type on the declaration.
 */
export function declaredType(named: Named): ts.TypeNode | undefined {
  if (named.fn.type !== undefined) return named.fn.type;
  if (!ts.isVariableStatement(named.decl)) return undefined;
  return named.decl.declarationList.declarations[0]?.type;
}

/** Every call in the file whose callee is a plain identifier, with the name it calls. */
export function identifierCalls(src: ts.SourceFile): { readonly call: ts.CallExpression; readonly name: string }[] {
  const out: { call: ts.CallExpression; name: string }[] = [];
  walk(src, (n) => { if (ts.isCallExpression(n) && ts.isIdentifier(n.expression)) out.push({ call: n, name: n.expression.text }); });
  return out;
}

/** Every mention of a name that is not the callee of a call and not a declaration: the name used as a value. */
export function valueUses(src: ts.SourceFile, name: string): ts.Identifier[] {
  const out: ts.Identifier[] = [];
  walk(src, (n) => {
    if (!ts.isIdentifier(n) || n.text !== name) return;
    const p = n.parent;
    if (ts.isCallExpression(p) && p.expression === n) return;
    if (ts.isFunctionDeclaration(p) || ts.isVariableDeclaration(p) || ts.isParameter(p) || ts.isBindingElement(p)) return;
    if (ts.isPropertyAccessExpression(p) && p.name === n) return;
    if (ts.isImportSpecifier(p) || ts.isExportSpecifier(p)) return;
    // A name written as a key, not read as a value: `{ scopes: string[] }`, `{ scopes: x }`, `o.scopes`, `type T = scopes`.
    if ((ts.isPropertySignature(p) || ts.isPropertyAssignment(p) || ts.isMethodSignature(p) || ts.isPropertyDeclaration(p) || ts.isEnumMember(p)) && p.name === n) return;
    if (ts.isQualifiedName(p) || ts.isTypeReferenceNode(p)) return;
    out.push(n);
  });
  return out;
}

/** The module's own command line: the top-level `if (import.meta.url === ...)` block. */
export function mainGuard(src: ts.SourceFile): ts.IfStatement | undefined {
  return src.statements.find((st): st is ts.IfStatement =>
    ts.isIfStatement(st) && /import\.meta\.url|process\.argv\[1\]/.test(st.expression.getText(src)));
}

export type ImportLine = { readonly node: ts.ImportDeclaration; readonly from: string; readonly names: readonly ts.ImportSpecifier[] };

/** Every `import { a, b } from "x"` of the module. A default or namespace import has no names. */
export function imports(src: ts.SourceFile): ImportLine[] {
  const out: ImportLine[] = [];
  for (const st of src.statements) {
    if (!ts.isImportDeclaration(st) || !ts.isStringLiteral(st.moduleSpecifier)) continue;
    const bindings = st.importClause?.namedBindings;
    const names = bindings !== undefined && ts.isNamedImports(bindings) ? [...bindings.elements] : [];
    out.push({ node: st, from: st.moduleSpecifier.text, names });
  }
  return out;
}

/** The import path from one repository file to another, as Naive writes it: relative, with the .ts kept. */
export function importPath(fromFile: string, toFile: string): string {
  const from = fromFile.split("/").slice(0, -1);
  const to = toFile.split("/");
  let i = 0;
  while (i < from.length && i < to.length - 1 && from[i] === to[i]) i++;
  const up = from.length - i;
  const rest = to.slice(i).join("/");
  return up === 0 ? `./${rest}` : `${"../".repeat(up)}${rest}`;
}

/**
 * Edits that add `names` imported from `from`, merged into an existing import of that module when there is one and
 * added after the last import otherwise. A name already imported adds nothing.
 */
export function addImport(src: ts.SourceFile, from: string, names: readonly string[]): Edit[] {
  const line = imports(src).find((l) => l.from === from);
  const have = new Set(line?.names.map((n) => n.name.text) ?? []);
  const missing = names.filter((n) => !have.has(n));
  if (missing.length === 0) return [];
  if (line !== undefined && line.names.length > 0) {
    const last = line.names[line.names.length - 1];
    return [{ from: last.end, to: last.end, text: `, ${missing.join(", ")}` }];
  }
  const after = [...src.statements].filter(ts.isImportDeclaration).pop();
  const at = after === undefined ? 0 : after.end;
  const text = `${after === undefined ? "" : "\n"}import { ${missing.join(", ")} } from "${from}";${after === undefined ? "\n" : ""}`;
  return [{ from: at, to: at, text }];
}

/** Edits that drop `names` from the import of `from`, and the whole line when nothing is left on it. */
export function dropImport(src: ts.SourceFile, from: string, names: ReadonlySet<string>): Edit[] {
  const line = imports(src).find((l) => l.from === from);
  if (line === undefined || line.names.length === 0) return [];
  const kept = line.names.filter((n) => !names.has(n.name.text));
  if (kept.length === line.names.length) return [];
  if (kept.length === 0) {
    const end = line.node.end;
    const nl = src.text.indexOf("\n", end);
    return [{ from: line.node.pos, to: nl < 0 ? end : nl, text: "" }];
  }
  const first = line.names[0], last = line.names[line.names.length - 1];
  return [{ from: first.pos, to: last.end, text: ` ${kept.map((n) => n.getText(src)).join(", ")}` }];
}

/** The indentation of the line a position sits on. */
export function indentAt(src: ts.SourceFile, pos: number): string {
  const start = src.text.lastIndexOf("\n", pos - 1) + 1;
  return /^[\t ]*/.exec(src.text.slice(start, pos))?.[0] ?? "";
}
