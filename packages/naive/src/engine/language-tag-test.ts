// Tests the BCP 47 language tag parser and matcher (EE-295, packages/naive/src/engine/language-tag.ts): every shape
// RFC 5646's grammar allows parses into its parts in canonical case, every shape it does not is refused with one plain
// reason, validity reads the registry passed in (a handful of subtags, then the committed registry subset), and basic
// filtering matches as RFC 4647 section 3.3.1 says.
//
//   node packages/naive/src/engine/language-tag-test.ts

import { readFileSync } from "node:fs";
import { basicFilter, GRANDFATHERED, parseLanguageTag, subtagRegistry, validateLanguageTag } from "./language-tag.ts";
import type { LanguageSubtags } from "../records/types/records.d.ts";

let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const parts = (tag: string) => { const r = parseLanguageTag(tag); return r.ok ? r.parts : null; };
const why = (tag: string) => { const r = parseLanguageTag(tag); return r.ok ? "" : r.error; };

// Well formed.
t("a language alone parses", parts("en")?.language === "en" && parts("en")?.form === "langtag", parts("en"));
t("language and region parse, the region upper case", parts("en-us")?.region === "US" && parts("en-us")?.tag === "en-US", parts("en-us"));
t("a script is title case, between language and region", parts("ZH-hant-tw")?.tag === "zh-Hant-TW" && parts("zh-Hant-TW")?.script === "Hant", parts("ZH-hant-tw"));
t("a UN M.49 region is three digits", parts("es-419")?.region === "419", parts("es-419"));
t("extended language subtags follow a two or three letter language", parts("zh-yue-HK")?.extlang.join() === "yue" && parts("zh-yue-HK")?.region === "HK", parts("zh-yue-HK"));
t("variants of five to eight characters, or a digit and three, parse", parts("de-CH-1901")?.variants.join() === "1901" && parts("sl-rozaj-biske")?.variants.join() === "rozaj,biske", [parts("de-CH-1901"), parts("sl-rozaj-biske")]);
t("an extension is a singleton and its subtags", JSON.stringify(parts("en-US-u-ca-gregory")?.extensions) === JSON.stringify([{ singleton: "u", subtags: ["ca", "gregory"] }]), parts("en-US-u-ca-gregory"));
t("private use comes last, after x", parts("en-x-twain")?.privateuse.join() === "twain", parts("en-x-twain"));
t("a tag that is only private use parses as privateuse", parts("x-whatever")?.form === "privateuse", parts("x-whatever"));
t("a grandfathered tag parses whole, in its registered case", parts("I-KLINGON")?.form === "grandfathered" && parts("en-gb-oed")?.tag === "en-GB-oed", [parts("I-KLINGON"), parts("en-gb-oed")]);
t("RFC 5646 lists 26 grandfathered tags", GRANDFATHERED.length === 26, GRANDFATHERED.length);
t("a four letter language parses, and takes no extlang", parts("abcd")?.language === "abcd", parts("abcd"));

// Not well formed.
t("an empty tag is refused", /not empty/.test(why("")), why(""));
t("spaces around a tag are refused", /no spaces/.test(why(" en")), why(" en"));
t("an underscore is refused, as in en_US", /not a subtag/.test(why("en_US")), why("en_US"));
t("two hyphens are refused", /empty subtag/.test(why("en--US")), why("en--US"));
t("a one letter language is refused", /not a language subtag/.test(why("e")), why("e"));
t("a subtag of nine characters is refused", /not a subtag/.test(why("en-abcdefghi")), why("en-abcdefghi"));
t("a region before a script is out of place", /out of place/.test(why("en-US-Latn")), why("en-US-Latn"));
t("an extension with no subtag is refused", /extension u/.test(why("en-u")), why("en-u"));
t("x with nothing after it is refused", /private use/.test(why("en-x")), why("en-x"));
t("a language with digits is refused", /not a language subtag/.test(why("e1")), why("e1"));

// Valid against a registry.
const small = subtagRegistry({ file_date: "2026-11-30", source: "iana-language-subtag-registry", language: ["en", "de", "zh", "iw", "qaa..qtz"], extlang: ["yue"], script: ["Latn", "Hant"], region: ["US", "GB", "BU", "419"], variant: ["1901"], grandfathered: ["i-klingon"],
  deprecated: [{ type: "language", subtag: "iw", preferred: "he" }, { type: "region", subtag: "BU", preferred: "MM" }] } as LanguageSubtags);
const valid = (tag: string) => validateLanguageTag(tag, small);
t("a tag of registered subtags is valid", valid("en-Latn-US").ok && valid("de-1901").ok && valid("zh-yue").ok, [valid("en-Latn-US"), valid("de-1901"), valid("zh-yue")]);
t("an unregistered language is invalid, naming it", /zz is not a language subtag/.test(valid("zz").error ?? ""), valid("zz"));
t("an unregistered region is invalid", /XY is not a region/.test(valid("en-XY").error ?? ""), valid("en-XY"));
t("a private use language range is valid", valid("qab").ok, valid("qab"));
t("a variant named twice is invalid", /appears twice/.test(valid("de-1901-1901").error ?? ""), valid("de-1901-1901"));
t("an extension named twice is invalid", /appears twice/.test(valid("en-a-bbb-a-ccc").error ?? ""), valid("en-a-bbb-a-ccc"));
t("extension and private use subtags are not looked up", valid("en-u-zz-x-anything").ok, valid("en-u-zz-x-anything"));
t("a deprecated subtag is valid and named with its preferred value",
  valid("iw-BU").ok && JSON.stringify(valid("iw-BU").deprecated) === JSON.stringify([{ type: "language", subtag: "iw", preferred: "he" }, { type: "region", subtag: "BU", preferred: "MM" }]), valid("iw-BU"));
t("a registered grandfathered tag is valid, an unregistered one is not", valid("i-klingon").ok && !valid("i-ami").ok, [valid("i-klingon"), valid("i-ami")]);

// The committed registry subset.
const committed = JSON.parse(readFileSync(new URL("../functions/language-subtags.json", import.meta.url), "utf8")) as LanguageSubtags;
const real = subtagRegistry(committed);
for (const tag of ["en", "en-US", "en-GB", "pt-BR", "es-419", "zh-Hant-TW", "sr-Latn-RS", "de-CH-1901", "yue-HK", "i-klingon"])
  t(`${tag} is valid against the committed registry`, validateLanguageTag(tag, real).ok, validateLanguageTag(tag, real));
t("the committed registry knows en is not deprecated and iw is, for he", validateLanguageTag("en", real).deprecated?.length === 0 && validateLanguageTag("iw", real).deprecated?.[0]?.preferred === "he", validateLanguageTag("iw", real));
t("the committed registry refuses a made-up region", !validateLanguageTag("en-YY", real).ok, validateLanguageTag("en-YY", real));

// Basic filtering.
t("a range matches itself, ignoring case", basicFilter("en-US", "en-us"), "");
t("a range matches a longer tag at a hyphen", basicFilter("en", "en-Latn-GB") && basicFilter("de-CH", "de-CH-1996"), "");
t("a range does not match a tag that only starts with its letters", !basicFilter("en", "eng") && !basicFilter("de-CH", "de"), "");
t("the range * matches every tag", basicFilter("*", "zh-Hant"), "");

console.log(failed ? `${failed} failed` : "all passed");
process.exitCode = failed ? 1 : 0;
