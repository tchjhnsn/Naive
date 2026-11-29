// SPDX license expressions (EE-264, reference spdx-license-list). A product card and an artifact may say which licence
// the work is offered under, and they say it the way SPDX does, so the same string reads the same in a package
// manifest, an SBOM and a repository.
//
// The grammar, as the SPDX specification defines it (https://spdx.github.io/spdx-spec/v2.3/SPDX-license-expressions/):
//
//   expression  ::= term ("OR" term)*
//   term        ::= factor ("AND" factor)*
//   factor      ::= "(" expression ")" | simple ("WITH" exception)?
//   simple      ::= license-id | license-id "+" | ["DocumentRef-" idstring ":"] "LicenseRef-" idstring
//
// OR binds loosest, then AND, then WITH, and a trailing + ("or any later version") binds tightest. AND, OR and WITH
// are written in capitals. WITH follows one identifier, never a parenthesised group, as SPDX has it. A LicenseRef
// names a licence the list does not hold, so it is never looked up; everything else must be an identifier of the
// release Naive carries (packages/naive/src/functions/spdx-licenses.json).
//
// Everything here is pure: the identifiers are passed in, nothing is read from disk, and no model is called. The
// caller that reads the committed release is packages/naive/src/checks/check-authorship.ts.

import type { SpdxLicenses } from "../records/types/records.d.ts";

/** The identifiers of one SPDX release, as the parser needs them. */
export interface SpdxIds {
  readonly licenses: ReadonlySet<string>,
  readonly exceptions: ReadonlySet<string>,
  readonly deprecated: ReadonlySet<string>,
}

/**
 * What an expression names, or the one thing wrong with it. Each member names the other's fields as undefined, so a
 * caller reads `error` without narrowing: the repository type-checks without strictNullChecks as well as with it.
 */
export type SpdxParse =
  | { readonly ok: true, readonly licenses: readonly string[], readonly exceptions: readonly string[], readonly deprecated: readonly string[], readonly error?: undefined }
  | { readonly ok: false, readonly error: string, readonly licenses?: undefined, readonly exceptions?: undefined, readonly deprecated?: undefined };

/** The identifier sets of a committed SPDX release record. */
export const licenseIds = (rec: SpdxLicenses): SpdxIds => ({
  licenses: new Set(rec.licenses), exceptions: new Set(rec.exceptions), deprecated: new Set(rec.deprecated ?? []),
});

const OPERATORS = ["AND", "OR", "WITH"] as const;
const LICENSE_REF = /^(?:DocumentRef-[A-Za-z0-9.-]+:)?LicenseRef-[A-Za-z0-9.-]+$/;
const WORD = /[A-Za-z0-9.+:-]/;

type Token = { readonly kind: "word" | "(" | ")", readonly text: string };

/** The expression as tokens: identifiers, operators and parentheses. A character that is none of those is the error. */
function tokens(expression: string): Token[] | string {
  const out: Token[] = [];
  for (let i = 0; i < expression.length;) {
    const c = expression[i];
    if (/\s/.test(c)) { i++; continue; }
    if (c === "(" || c === ")") { out.push({ kind: c, text: c }); i++; continue; }
    if (!WORD.test(c)) return `${JSON.stringify(c)} is not part of a license expression: an expression holds identifiers, AND, OR, WITH and parentheses`;
    let j = i;
    while (j < expression.length && WORD.test(expression[j])) j++;
    out.push({ kind: "word", text: expression.slice(i, j) });
    i = j;
  }
  return out;
}

/** The identifier a word names, or why it names none. A trailing + is an identifier with "or later" on it. */
function identifier(word: string, ids: SpdxIds): { id: string } | { error: string } {
  if (LICENSE_REF.test(word)) return { id: word };
  const stem = word.endsWith("+") ? word.slice(0, -1) : word;
  if (ids.licenses.has(word)) return { id: word };
  if (word !== stem && ids.licenses.has(stem)) return { id: stem };
  const canonical = [...ids.licenses].find((l) => l.toLowerCase() === stem.toLowerCase());
  if (canonical) return { error: `${word} is not how SPDX writes that identifier: it is ${canonical}` };
  return { error: `${word} is not a license identifier of the SPDX release Naive carries; name one from packages/naive/src/functions/spdx-licenses.json, or LicenseRef-<id> for a licence the list lacks` };
}

/**
 * The licences, exceptions and deprecated identifiers an SPDX license expression names, or the first thing wrong with
 * it. Pure: `ids` are the identifiers of the release to check against (licenseIds reads them off the record).
 */
export function parseLicenseExpression(expression: string, ids: SpdxIds): SpdxParse {
  const scanned = tokens(expression);
  if (typeof scanned === "string") return { ok: false, error: scanned };
  if (!scanned.length) return { ok: false, error: "an empty license expression: name the licence, such as Apache-2.0" };

  const licenses: string[] = [], exceptions: string[] = [];
  let at = 0;
  const peek = (): Token | undefined => scanned[at];
  const operator = (word: string) => (peek()?.kind === "word" && peek()?.text === word ? (at++, true) : false);
  /** An operator written in lower case, which SPDX does not allow, as its own error. */
  const miscased = (token: Token | undefined): string | null => {
    const text = token?.kind === "word" ? token.text : "";
    const upper = OPERATORS.find((o) => o !== text && o === text.toUpperCase());
    return upper ? `${text} is not an identifier; write the operator in capitals: ${upper}` : null;
  };

  let error: string | null = null;
  const factor = (): boolean => {
    const token = peek();
    if (!token) { error = error ?? "a license expression ends with an identifier, not an operator"; return false; }
    if (token.kind === ")") { error = error ?? "a ) with no ( before it"; return false; }
    if (token.kind === "(") {
      at++;
      if (!expr()) return false;
      if (peek()?.kind !== ")") { error = error ?? "a ( that is never closed"; return false; }
      at++;
      return true;
    }
    error = error ?? miscased(token);
    if (error) return false;
    if (OPERATORS.some((o) => o === token.text)) { error = `${token.text} where an identifier was expected`; return false; }
    at++;
    const found = identifier(token.text, ids);
    if ("error" in found) { error = found.error; return false; }
    licenses.push(found.id);
    if (!operator("WITH")) return true;
    const next = peek();
    if (!next || next.kind !== "word") { error = "WITH needs a license exception on its right, such as Classpath-exception-2.0"; return false; }
    at++;
    if (ids.exceptions.has(next.text)) { exceptions.push(next.text); return true; }
    const canonical = [...ids.exceptions].find((e) => e.toLowerCase() === next.text.toLowerCase());
    error = canonical
      ? `${next.text} is not how SPDX writes that license exception: it is ${canonical}`
      : `${next.text} is not a license exception of the SPDX release Naive carries; name one from the exceptions in packages/naive/src/functions/spdx-licenses.json`;
    return false;
  };
  const term = (): boolean => { if (!factor()) return false; while (operator("AND")) if (!factor()) return false; return true; };
  const expr = (): boolean => { if (!term()) return false; while (operator("OR")) if (!term()) return false; return true; };

  if (!expr()) return { ok: false, error: error ?? "not a license expression" };
  if (at < scanned.length) {
    const rest = scanned[at];
    if (rest.kind === ")") return { ok: false, error: "a ) with no ( before it" };
    const lower = miscased(rest);
    if (lower) return { ok: false, error: lower };
    if (rest.text === "WITH") return { ok: false, error: "WITH follows one identifier, never a parenthesised expression: write (A WITH E) OR B" };
    return { ok: false, error: `${rest.text} follows a complete expression: join two licences with AND or OR` };
  }
  const unique = (list: readonly string[]) => [...new Set(list)].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));
  return { ok: true, licenses: unique(licenses), exceptions: unique(exceptions), deprecated: unique(licenses.filter((l) => ids.deprecated.has(l))) };
}
