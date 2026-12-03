// BCP 47 language tags (EE-295): the language a piece of written content is in, written as RFC 5646 writes it
// (reference ietf-2009-rfc-5646-bcp-47) and matched as RFC 4647 matches it (reference ietf-2006-rfc-4647-bcp-47).
//
// The grammar, from RFC 5646 section 2.1:
//
//   Language-Tag  ::= langtag | privateuse | grandfathered
//   langtag       ::= language ["-" script] ["-" region] *("-" variant) *("-" extension) ["-" privateuse]
//   language      ::= 2*3ALPHA ["-" extlang] | 4ALPHA | 5*8ALPHA
//   extlang       ::= 3ALPHA *2("-" 3ALPHA)
//   script        ::= 4ALPHA
//   region        ::= 2ALPHA | 3DIGIT
//   variant       ::= 5*8alphanum | DIGIT 3alphanum
//   extension     ::= singleton 1*("-" 2*8alphanum)       a singleton is one letter or digit other than x
//   privateuse    ::= "x" 1*("-" 1*8alphanum)
//   grandfathered ::= one of the 26 whole tags RFC 5646 lists, which will never change
//
// A tag is well formed when it follows the grammar (parseLanguageTag), and valid when it is well formed, names no
// variant or singleton twice, and every language, extlang, script, region and variant subtag is in the IANA Language
// Subtag Registry (validateLanguageTag, given the committed subset at packages/naive/src/functions/language-subtags.json).
// Case carries no meaning, so a tag in any case is read the same; canonical gives it in RFC 5646's conventions (lower
// case, a title-case script, an upper-case region). Not built: the prefix rules for an extlang or a variant, and
// RFC 5646's canonical form, which replaces a deprecated subtag with its preferred value (the check names it instead).
//
// Everything here is pure: the registry is passed in, nothing is read from disk, and no model is called. The caller
// that reads the committed registry is packages/naive/src/checks/check-language.ts.

import type { LanguageSubtags } from "../records/types/records.d.ts";

/** The 26 grandfathered tags of RFC 5646 section 2.1, the 17 irregular ones and then the 9 regular ones. */
export const GRANDFATHERED = [
  "en-GB-oed", "i-ami", "i-bnn", "i-default", "i-enochian", "i-hak", "i-klingon", "i-lux", "i-mingo", "i-navajo",
  "i-pwn", "i-tao", "i-tay", "i-tsu", "sgn-BE-FR", "sgn-BE-NL", "sgn-CH-DE",
  "art-lojban", "cel-gaulish", "no-bok", "no-nyn", "zh-guoyu", "zh-hakka", "zh-min", "zh-min-nan", "zh-xiang",
] as const;
const GRANDFATHERED_BY_LOWER = new Map<string, string>(GRANDFATHERED.map((t) => [t.toLowerCase(), t]));

/** A language tag's parts, each in canonical case. */
export interface LanguageTagParts {
  /** The tag in canonical case. */
  readonly tag: string,
  /** langtag for an ordinary tag, privateuse for a tag that is only x-..., grandfathered for one of the 26. */
  readonly form: "langtag" | "privateuse" | "grandfathered",
  readonly language?: string,
  readonly extlang: readonly string[],
  readonly script?: string,
  readonly region?: string,
  readonly variants: readonly string[],
  readonly extensions: readonly { readonly singleton: string, readonly subtags: readonly string[] }[],
  readonly privateuse: readonly string[],
}

/**
 * A tag's parts, or the one thing wrong with it. Each member names the other's fields as undefined, so a caller reads
 * `error` without narrowing, as spdx.ts does.
 */
export type LanguageTagParse =
  | { readonly ok: true, readonly parts: LanguageTagParts, readonly error?: undefined }
  | { readonly ok: false, readonly error: string, readonly parts?: undefined };

const ALPHA = /^[a-z]+$/i, DIGIT = /^[0-9]+$/, ALNUM = /^[a-z0-9]+$/i;
const isAlpha = (s: string, min: number, max = min) => s.length >= min && s.length <= max && ALPHA.test(s);
const isVariant = (s: string) => ALNUM.test(s) && ((s.length >= 5 && s.length <= 8) || (s.length === 4 && /^[0-9]/.test(s)));
const isRegion = (s: string) => isAlpha(s, 2) || (s.length === 3 && DIGIT.test(s));
const title = (s: string) => s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();

/** Whether a tag follows RFC 5646's grammar, and its parts when it does. Pure. */
export function parseLanguageTag(input: string): LanguageTagParse {
  const fail = (error: string): LanguageTagParse => ({ ok: false, error });
  const tag = input.trim();
  if (tag !== input) return fail("a language tag has no spaces around it");
  if (!tag) return fail("a language tag is not empty");
  const g = GRANDFATHERED_BY_LOWER.get(tag.toLowerCase());
  if (g) return { ok: true, parts: { tag: g, form: "grandfathered", extlang: [], variants: [], extensions: [], privateuse: [] } };
  const subtags = tag.split("-");
  const bad = subtags.find((s) => !ALNUM.test(s) || s.length > 8);
  if (bad !== undefined) return fail(bad === "" ? "a language tag has no empty subtag: two hyphens, or one at either end" : `${JSON.stringify(bad)} is not a subtag: a subtag is one to eight letters or digits`);

  let i = 0;
  const at = () => subtags[i];
  const privateUse = (): string[] | string => {
    const rest = subtags.slice(i + 1);
    if (!rest.length) return "x must be followed by at least one private use subtag";
    i = subtags.length;
    return rest.map((s) => s.toLowerCase());
  };
  if (at().toLowerCase() === "x") {
    const pu = privateUse();
    if (typeof pu === "string") return fail(pu);
    return { ok: true, parts: { tag: ["x", ...pu].join("-"), form: "privateuse", extlang: [], variants: [], extensions: [], privateuse: pu } };
  }

  const first = at();
  if (!isAlpha(first, 2, 8)) return fail(`${JSON.stringify(first)} is not a language subtag: a tag starts with two to eight letters`);
  const language = first.toLowerCase();
  i++;
  const extlang: string[] = [];
  if (language.length <= 3) while (extlang.length < 3 && i < subtags.length && isAlpha(at(), 3)) { extlang.push(at().toLowerCase()); i++; }
  let script: string | undefined, region: string | undefined;
  if (i < subtags.length && isAlpha(at(), 4)) { script = title(at()); i++; }
  if (i < subtags.length && isRegion(at())) { region = at().toUpperCase(); i++; }
  const variants: string[] = [];
  while (i < subtags.length && isVariant(at())) { variants.push(at().toLowerCase()); i++; }
  const extensions: { singleton: string, subtags: string[] }[] = [];
  while (i < subtags.length && at().length === 1 && at().toLowerCase() !== "x") {
    const singleton = at().toLowerCase();
    i++;
    const body: string[] = [];
    while (i < subtags.length && at().length >= 2) { body.push(at().toLowerCase()); i++; }
    if (!body.length) return fail(`the extension ${singleton} must be followed by at least one subtag of two to eight letters or digits`);
    extensions.push({ singleton, subtags: body });
  }
  let privateuse: string[] = [];
  if (i < subtags.length && at().toLowerCase() === "x") {
    const pu = privateUse();
    if (typeof pu === "string") return fail(pu);
    privateuse = pu;
  }
  if (i < subtags.length) return fail(`${JSON.stringify(at())} is out of place: after the language come an optional script (four letters), region (two letters or three digits), variants, extensions and private use, in that order`);

  const canonical = [language, ...extlang, ...(script ? [script] : []), ...(region ? [region] : []), ...variants,
    ...extensions.flatMap((e) => [e.singleton, ...e.subtags]), ...(privateuse.length ? ["x", ...privateuse] : [])].join("-");
  return { ok: true, parts: { tag: canonical, form: "langtag", language, extlang, ...(script ? { script } : {}), ...(region ? { region } : {}), variants, extensions, privateuse } };
}

/** The registry as validation reads it: each type's subtags in lower case with its ranges, and the deprecated entries. */
export interface SubtagRegistry {
  readonly has: (_type: SubtagType, _subtag: string) => boolean,
  /** The preferred value of a deprecated entry, "" when it names none, or undefined when it is not deprecated. */
  readonly deprecated: (_type: SubtagType, _subtag: string) => string | undefined,
}
export type SubtagType = "language" | "extlang" | "script" | "region" | "variant" | "grandfathered";

/** The lookups of a committed registry subset. A range the registry writes as a..b holds every subtag of its length between them. */
export function subtagRegistry(rec: LanguageSubtags): SubtagRegistry {
  const sets = new Map<SubtagType, { exact: Set<string>, ranges: [string, string][] }>();
  for (const type of ["language", "extlang", "script", "region", "variant", "grandfathered"] as const) {
    const exact = new Set<string>(), ranges: [string, string][] = [];
    for (const s of rec[type]) {
      const [lo, hi] = s.toLowerCase().split("..");
      if (hi === undefined) exact.add(lo); else ranges.push([lo, hi]);
    }
    sets.set(type, { exact, ranges });
  }
  const dep = new Map(rec.deprecated.map((d) => [`${d.type}:${d.subtag.toLowerCase()}`, d.preferred ?? ""]));
  return {
    has: (type, subtag) => {
      const s = sets.get(type), x = subtag.toLowerCase();
      return !!s && (s.exact.has(x) || s.ranges.some(([lo, hi]) => x.length === lo.length && x >= lo && x <= hi));
    },
    deprecated: (type, subtag) => dep.get(`${type}:${subtag.toLowerCase()}`),
  };
}

/** What validation found: the parts of a valid tag with any deprecated subtags, or the one thing that makes it invalid. */
export type LanguageTagCheck =
  | { readonly ok: true, readonly parts: LanguageTagParts, readonly deprecated: readonly { readonly type: SubtagType, readonly subtag: string, readonly preferred?: string }[], readonly error?: undefined }
  | { readonly ok: false, readonly error: string, readonly parts?: undefined, readonly deprecated?: undefined };

/** Whether a tag is valid as RFC 5646 section 2.2.9 has it, against one registry. Pure. */
export function validateLanguageTag(input: string, registry: SubtagRegistry): LanguageTagCheck {
  const parsed = parseLanguageTag(input);
  if (!parsed.ok) return { ok: false, error: parsed.error };
  const p = parsed.parts;
  const named: [SubtagType, string][] = p.form === "grandfathered" ? [["grandfathered", p.tag]]
    : [...(p.language ? [["language", p.language] as [SubtagType, string]] : []), ...p.extlang.map((s) => ["extlang", s] as [SubtagType, string]),
      ...(p.script ? [["script", p.script] as [SubtagType, string]] : []), ...(p.region ? [["region", p.region] as [SubtagType, string]] : []),
      ...p.variants.map((s) => ["variant", s] as [SubtagType, string])];
  for (const [type, subtag] of named) if (!registry.has(type, subtag)) return { ok: false, error: `${subtag} is not a ${type} ${type === "grandfathered" ? "tag" : "subtag"} in the IANA Language Subtag Registry` };
  const twice = (list: readonly string[]) => list.find((s, j) => list.indexOf(s) !== j);
  const variant = twice(p.variants);
  if (variant) return { ok: false, error: `the variant ${variant} appears twice` };
  const singleton = twice(p.extensions.map((e) => e.singleton));
  if (singleton) return { ok: false, error: `the extension ${singleton} appears twice` };
  const deprecated = named.flatMap(([type, subtag]) => {
    const preferred = registry.deprecated(type, subtag);
    return preferred === undefined ? [] : [{ type, subtag, ...(preferred ? { preferred } : {}) }];
  });
  return { ok: true, parts: p, deprecated };
}

/**
 * Basic filtering, RFC 4647 section 3.3.1: whether a language range matches a tag. A range matches a tag equal to it,
 * or one that starts with it followed by a hyphen, ignoring case; the range * matches every tag. So en matches en,
 * en-US and en-Latn-GB, and not eng. Pure.
 */
export function basicFilter(range: string, tag: string): boolean {
  if (range === "*") return true;
  const r = range.toLowerCase(), t = tag.toLowerCase();
  return t === r || t.startsWith(`${r}-`);
}
