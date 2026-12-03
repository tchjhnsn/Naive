#!/usr/bin/env node
// Checks the language every piece of written content says it is in (EE-295): a BCP 47 language tag (RFC 5646,
// reference ietf-2009-rfc-5646-bcp-47) on the business (venture.json language and languages), on each marketing
// message, on each artifact, and in the front matter of a document's passages. The schemas only keep out what is plainly
// not a tag; this parses the grammar and checks each subtag against the committed IANA Language Subtag Registry subset
// (packages/naive/src/functions/language-subtags.json, reference iana-language-subtag-registry), and reads the
// business's languages as RFC 4647 language ranges (reference ietf-2006-rfc-4647-bcp-47).
//
//   node packages/naive/src/checks/check-language.ts <workspace or venture dir> [--json]
//
// Errors (exit 1):
//   tag        a tag that is not well formed, names a subtag the registry does not hold, or names a variant or an
//              extension twice (packages/naive/src/engine/language-tag.ts)
//   outside    a record whose language no range in venture.json languages matches by basic filtering, or a default
//              language languages does not match; with no languages, the default language alone is the range
//   registry   the committed registry naming a reference no layer holds, or one Naive cannot read
//
// Warnings: a tag that names a deprecated subtag (it is still valid, so it never fails), with the registry's preferred
// value, and a tag not written in RFC 5646's case conventions, with the case it takes.
//
// A language is optional: a business that declares none and records that name none pass, and a record that names one
// in a business that declares none is checked only for its tag. Reading is an Effect through VentureFs (EE-125) and
// the rules are pure (languageProblems), so the test runs them with no venture on disk. It reads and writes nothing
// else, and calls no model. Translation is not built: nothing here says one record translates another.

import { Effect } from "effect";
import { join } from "node:path";
import { CannotRun, type NaiveError } from "../core/effect/errors.ts";
import { VentureFs, readJson } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { basicFilter, subtagRegistry, validateLanguageTag, type SubtagRegistry } from "../engine/language-tag.ts";
import { languageOf } from "../engine/documents.ts";
import { referenceIds } from "./check-activities.ts";
import { venturesIn } from "./check-goals.ts";
import type { LanguageSubtags } from "../records/types/records.d.ts";

/** The committed registry subset: the subtags every language tag is read against. */
export const SUBTAGS_FILE = "packages/naive/src/functions/language-subtags.json";
const LAYERS = "packages/naive/src/records/layers";
// EE_ROOT points the check at another copy of the repository (used by packages/naive/src/checks/test.ts).
const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;

/** One record that names a language: where it is, and the tag it names. */
export interface Tagged { readonly file: string, readonly language: string }
/** What the rules read for one venture. */
export interface LanguageInputs {
  readonly venture: string,
  /** venture.json language, the business's default, when it declares one. */
  readonly language?: string,
  /** venture.json languages, the ranges the business writes in, when it declares them. */
  readonly languages?: readonly string[],
  readonly records: readonly Tagged[],
  readonly registry: SubtagRegistry,
}
/** What is wrong, and what is only worth saying. */
export interface Problems { readonly errors: string[], readonly warnings: string[] }

/** Everything wrong with one venture's language tags. Pure. */
export function languageProblems(i: LanguageInputs): Problems {
  const errors: string[] = [], warnings: string[] = [];
  const tagOk = (at: string, tag: string): boolean => {
    const v = validateLanguageTag(tag, i.registry);
    if (!v.ok) { errors.push(`${at}: ${JSON.stringify(tag)} is not a valid BCP 47 language tag: ${v.error}`); return false; }
    for (const d of v.deprecated) warnings.push(`${at}: ${tag} names the ${d.type} ${d.subtag}, which the IANA registry has deprecated${d.preferred ? `: write ${d.preferred} instead` : ""}`);
    if (v.parts.tag !== tag) warnings.push(`${at}: ${tag} is written ${v.parts.tag} in RFC 5646's case conventions; case carries no meaning, so it still matches`);
    return true;
  };
  const venture = `${i.venture}/venture.json`;
  const defaultOk = i.language !== undefined && tagOk(`${venture} language`, i.language);
  const ranges = (i.languages ?? []).filter((r) => tagOk(`${venture} languages`, r));
  // With no languages, the default alone is what the business writes in; with neither, nothing is outside.
  const scope = i.languages !== undefined ? ranges : defaultOk ? [i.language as string] : [];
  const declared = i.languages !== undefined || defaultOk;
  if (defaultOk && i.languages !== undefined && !ranges.some((r) => basicFilter(r, i.language as string)))
    errors.push(`${venture}: the default language ${i.language} is not one of the languages the business writes in (${(i.languages ?? []).join(", ")}): add it to languages`);
  for (const rec of i.records) {
    const at = `${i.venture}/${rec.file}`;
    if (!tagOk(at, rec.language)) continue;
    if (declared && !scope.some((r) => basicFilter(r, rec.language)))
      errors.push(`${at}: is in ${rec.language}, which is not a language the business writes in (${scope.join(", ") || "none valid"}): add a range that matches it to venture.json languages, or correct the tag`);
  }
  return { errors, warnings };
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** One venture's declared languages and every record that names one, read from disk. */
export const languagesOf = (dir: string, venture: string, registry: SubtagRegistry): Effect.Effect<LanguageInputs, NaiveError, "naive/VentureFs"> =>
  Effect.gen(function* () {
    const fs = yield* VentureFs;
    const records: Tagged[] = [];
    // A marketing message sits in marketing/message/, an artifact in artifacts/; a value of the wrong type is the schema's business.
    for (const folder of ["marketing/message", "artifacts"]) {
      const at = ventureFile(dir, folder);
      for (const name of (yield* fs.list(at)).filter((n) => n.endsWith(".json")).sort()) {
        const body = yield* readJson(join(at, name)).pipe(Effect.orElseSucceed(() => null));
        if (isObject(body) && typeof body.language === "string") records.push({ file: `${folder}/${name}`, language: body.language });
      }
    }
    // A document's passages say their language in front matter (documents/<kind>.md).
    const docs = ventureFile(dir, "documents");
    for (const name of (yield* fs.list(docs)).filter((n) => n.endsWith(".md")).sort()) {
      const language = languageOf(yield* fs.readText(join(docs, name)).pipe(Effect.orElseSucceed(() => "")));
      if (language !== undefined) records.push({ file: `documents/${name}`, language });
    }
    const file = ventureFile(dir, "venture.json");
    const profile = (yield* fs.exists(file)) ? yield* readJson(file).pipe(Effect.orElseSucceed(() => null)) : null;
    const p = isObject(profile) ? profile : {};
    return {
      venture, records, registry,
      ...(typeof p.language === "string" ? { language: p.language } : {}),
      ...(Array.isArray(p.languages) ? { languages: p.languages.filter((x): x is string => typeof x === "string") } : {}),
    };
  });

/** The committed registry subset, with what is wrong with it. */
export const sharedInputs = Effect.gen(function* () {
  const file = join(root, SUBTAGS_FILE);
  const body = yield* readJson(file).pipe(Effect.mapError((e) => new CannotRun({ message: `${SUBTAGS_FILE}: ${describe(e)}`, cause: e })));
  if (!isObject(body)) return yield* new CannotRun({ message: `${SUBTAGS_FILE}: not a JSON object` });
  const subtags = body as unknown as LanguageSubtags;
  const references = yield* referenceIds;
  const errors = references.has(subtags.source) ? [] : [`${SUBTAGS_FILE}: source ${subtags.source} is not a reference id in ${LAYERS}/<layer>/references/references.json`];
  return { subtags, errors, registry: subtagRegistry(subtags) };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const [dir] = args.filter((a) => !a.startsWith("--"));
  const json = args.includes("--json");
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    if (!dir) return yield* new CannotRun({ message: "usage: node packages/naive/src/checks/check-language.ts <workspace or venture dir> [--json]" });
    const roots = yield* venturesIn(dir);
    if (!roots.length) return yield* new CannotRun({ message: `no venture.json in ${dir} or below it` });
    const shared = yield* sharedInputs;
    const errors: string[] = [...shared.errors], warnings: string[] = [];
    const ventures: { venture: string, language: string | null, languages: readonly string[] | null, records: readonly Tagged[] }[] = [];
    for (const vdir of roots) {
      const name = vdir.slice(dir.length).replace(/^\/+/, "") || ".";
      const inputs = yield* languagesOf(vdir, name, shared.registry);
      const found = languageProblems(inputs);
      errors.push(...found.errors);
      warnings.push(...found.warnings);
      ventures.push({ venture: name, language: inputs.language ?? null, languages: inputs.languages ?? null, records: inputs.records });
    }
    const tagged = ventures.reduce((n, v) => n + v.records.length, 0);
    const declared = ventures.filter((v) => v.language !== null || v.languages !== null).length;
    if (json) { console.log(JSON.stringify({ ok: errors.length === 0, errors, warnings, file_date: shared.subtags.file_date, ventures }, null, 2)); if (errors.length) process.exitCode = 1; return; }
    for (const w of warnings) console.warn(`warning: ${w}`);
    if (errors.length) { console.error(errors.join("\n")); process.exitCode = 1; return; }
    for (const v of ventures.filter((x) => x.language !== null || x.languages !== null || x.records.length))
      console.log(`${v.venture}: writes in ${(v.languages ?? (v.language ? [v.language] : [])).join(", ") || "no declared language"}${v.language ? ` (default ${v.language})` : ""}; ${v.records.map((r) => `${r.file} ${r.language}`).join(", ") || "no record names its own"}`);
    console.log(`ok  ${declared} of ${roots.length} ${roots.length === 1 ? "venture declares" : "ventures declare"} a language and ${tagged} ${tagged === 1 ? "record names" : "records name"} one: every tag is a valid BCP 47 language tag against the IANA Language Subtag Registry of ${shared.subtags.file_date}, and every record is in a language its business writes in.`);
  });
  await runMain(program);
}
