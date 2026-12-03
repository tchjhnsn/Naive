#!/usr/bin/env node
// Breaks check-language on venture folders made here (EE-295). A venture that declares no language and names none
// passes, a sound one passes, and each broken rule fails with what is wrong named. The pure rules are run directly on
// records against a small registry, and the whole checker on folders against the committed registry subset, so the
// exit codes and the output are tested too.
//
//   node packages/naive/src/checks/check-language-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { languageProblems, type LanguageInputs, type Tagged } from "./check-language.ts";
import { subtagRegistry } from "../engine/language-tag.ts";
import type { LanguageSubtags } from "../records/types/records.d.ts";

const CHECK = new URL("./check-language.ts", import.meta.url).pathname;
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "check-language-test-"));
let n = 0;

const registry = subtagRegistry({ file_date: "2026-11-30", source: "iana-language-subtag-registry", language: ["en", "es", "fr", "iw"], extlang: [], script: ["Latn"], region: ["US", "GB", "MX", "419"], variant: [], grandfathered: [],
  deprecated: [{ type: "language", subtag: "iw", preferred: "he" }] } as LanguageSubtags);
const problems = (records: Tagged[], over: Partial<LanguageInputs> = {}) => languageProblems({ venture: "v", registry, records, ...over });
const msg = (language: string, file = "marketing/message/home-what.json"): Tagged => ({ file, language });

// The pure rules.
t("no language anywhere passes", !problems([]).errors.length && !problems([]).warnings.length, problems([]));
t("a record in a business that declares no language is checked only for its tag", !problems([msg("fr")]).errors.length, problems([msg("fr")]));
t("a record in the default language passes", !problems([msg("en-US")], { language: "en-US" }).errors.length, problems([msg("en-US")], { language: "en-US" }));
const other = problems([msg("es-MX")], { language: "en-US" });
t("with no languages, a record in another language is outside", other.errors.some((e) => /es-MX, which is not a language the business writes in/.test(e)), other);
t("a range takes every tag under it by basic filtering", !problems([msg("en-GB"), msg("es-419")], { language: "en-US", languages: ["en", "es"] }).errors.length, problems([msg("en-GB")], { language: "en-US", languages: ["en", "es"] }));
const narrow = problems([], { language: "fr", languages: ["en", "es"] });
t("a default the languages do not match fails", narrow.errors.some((e) => /default language fr is not one of the languages/.test(e)), narrow);
const bad = problems([msg("en_US"), msg("zz", "artifacts/one-pager-reading-copy.json")]);
t("a tag that is not well formed fails, naming why", bad.errors.some((e) => /home-what.json: "en_US" is not a valid BCP 47 language tag: "en_US" is not a subtag/.test(e)), bad);
t("a tag naming an unregistered subtag fails", bad.errors.some((e) => /one-pager-reading-copy.json: "zz" is not a valid BCP 47 language tag: zz is not a language subtag/.test(e)), bad);
const badDefault = problems([], { language: "english" });
t("a default language that is not a tag fails", badDefault.errors.some((e) => /venture.json language: "english" is not a valid/.test(e)), badDefault);
const dep = problems([msg("iw")]);
t("a deprecated subtag warns with its preferred value and never fails", !dep.errors.length && dep.warnings.some((w) => /iw, which the IANA registry has deprecated: write he instead/.test(w)), dep);
const cased = problems([msg("en-us")], { language: "en-US" });
t("a tag in the wrong case warns with its canonical case and still matches", !cased.errors.length && cased.warnings.some((w) => /en-us is written en-US/.test(w)), cased);

/** A venture on disk with these files, run through the checker against the committed registry. */
function venture(files: Record<string, unknown>, args: string[] = []) {
  const dir = join(tmp, `v-${++n}`);
  for (const [path, body] of Object.entries(files)) { mkdirSync(dirname(join(dir, path)), { recursive: true }); writeFileSync(join(dir, path), typeof body === "string" ? body : JSON.stringify(body, null, 2)); }
  const r = spawnSync(process.execPath, [CHECK, dir, ...args], { encoding: "utf8" });
  return { status: r.status, out: r.stdout + r.stderr };
}
const base = { id: "v", name: "V", phase: "discovery" };
const message = (id: string, language?: string) => ({ version: "0.1.0", id, kind: "headline", text: "Words.", cites: [{ record: "foundation/problem" }], ...(language ? { language } : {}) });

try {
  const none = venture({ "venture.json": base });
  t("the checker passes a venture that names no language", none.status === 0 && /0 of 1 venture declares/.test(none.out), none.out);
  const good = venture({
    "venture.json": { ...base, language: "en-US", languages: ["en", "es"] },
    "marketing/message/home-what.json": message("home-what"),
    "marketing/message/home-what-es.json": message("home-what-es", "es-MX"),
    "artifacts/one-pager-reading-copy.json": { id: "one-pager-reading-copy", kind: "document", title: "One-pager", language: "en-US" },
    "documents/one-pager.md": "---\nlang: es-419\n---\n# One-pager\n",
  });
  t("the checker passes a business writing in two languages", good.status === 0 && /3 records name one/.test(good.out) && /documents\/one-pager.md es-419/.test(good.out), good.out);
  const outside = venture({ "venture.json": { ...base, language: "en-US" }, "documents/one-pager.md": "---\nlang: fr\n---\n# One-pager\n" });
  t("the checker fails a document whose passages are in a language the business does not write in", outside.status === 1 && /documents\/one-pager.md: is in fr/.test(outside.out), outside.out);
  const invalid = venture({ "venture.json": { ...base, language: "en-YY" } }, ["--json"]);
  const parsed = JSON.parse(invalid.out.slice(invalid.out.indexOf("{"))) as { ok: boolean, errors: string[] };
  t("--json reports an unregistered region and exits 1", invalid.status === 1 && !parsed.ok && parsed.errors.some((e) => /YY is not a region subtag/.test(e)), invalid.out);
} finally {
  rmSync(tmp, { recursive: true, force: true });
}

console.log(failed ? `${failed} failed` : "all passed");
process.exitCode = failed ? 1 : 0;
