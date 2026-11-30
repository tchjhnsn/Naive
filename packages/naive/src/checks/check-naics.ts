// Checks the NAICS reference as Naive carries it, packages/naive/src/functions/naics.json (EE-278).
//
//   node packages/naive/src/checks/check-naics.ts [--json]
//
// It fails when:
//   - the file does not match naics.schema.json;
//   - the source is not an id in any packages/naive/src/records/layers/<layer>/references/references.json;
//   - a code is listed twice;
//   - a code's level does not agree with the code (its number of digits, and 2 for a range such as 31-33);
//   - a code's parent is missing (its code less the last digit, or for a three-digit code the sector whose code is its
//     first two digits or whose range holds them, as packages/naive/src/engine/naics.ts gives it).
// Titles are not required to be unique, because Census gives a five-digit industry with one six-digit code under it
// the same title.
// --json prints the counts per level and per sector.
//
// It reads files through VentureFs (EE-125). Findings exit 1; naics.json or a references file that cannot be read exits 2.

import { join } from "node:path";
import { Effect } from "effect";
import { CannotRun } from "../core/effect/errors.ts";
import { readJson } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import { ancestorsOf, levelOf, parentOf, sectorsOf } from "../engine/naics.ts";
import { validateValue } from "../records/validate.ts";
import type { Naics } from "../records/types/records.d.ts";
import { referenceIds } from "./check-activities.ts";

// EE_ROOT points the check at another copy of the repository (used by check-naics-test.ts).
const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;
export const NAICS = "packages/naive/src/functions/naics.json";
const LEVELS = ["sectors", "subsectors", "industry groups", "NAICS industries", "national industries"] as const;

const schemaErrors = (value: unknown): string[] => {
  const v = validateValue("naics.schema.json", value);
  return v.status === 0 ? [] : (v.stdout + v.stderr).trim().split("\n").filter((l: string) => l && !/checked against/.test(l));
};

/** Every finding for a NAICS file that already matches its schema. Pure, so the test can call it on copies. */
export function naicsErrors(naics: Naics, references: Set<string>): string[] {
  const out: string[] = [];
  if (!references.has(naics.source)) out.push(`source ${naics.source} is not a reference id in packages/naive/src/records/layers/<layer>/references/references.json`);
  const codes = new Set<string>();
  for (const c of naics.codes) { if (codes.has(c.code)) out.push(`code ${c.code} is listed twice`); codes.add(c.code); }
  const sectors = sectorsOf(naics);
  for (const c of naics.codes) {
    if (levelOf(c.code) !== c.level) out.push(`${c.code} is level ${c.level}, but its code is level ${levelOf(c.code)}`);
    const parent = parentOf(c.code, sectors);
    if (parent !== null && !codes.has(parent)) out.push(`${c.code} has no parent: ${parent} is not in the file`);
  }
  return out;
}

/** The number of codes at each level, overall and per sector. */
export const counts = (naics: Naics) => {
  const sectors = sectorsOf(naics);
  const byLevel = (cs: Naics["codes"], from: number) => Object.fromEntries(LEVELS.slice(from - 2).map((name, i) => [name, cs.filter((c) => c.level === from + i).length]));
  return {
    levels: byLevel(naics.codes, 2),
    sectors: naics.codes.filter((c) => c.level === 2).map((s) => ({ code: s.code, title: s.title, ...byLevel(naics.codes.filter((c) => ancestorsOf(c.code, sectors).at(-1) === s.code), 3) })),
  };
};

const read = (file: string) => readJson(join(root, file)).pipe(Effect.mapError((e) => new CannotRun({ message: `${file}: ${describe(e)}`, cause: e })));

/** Reads naics.json and the references, and checks the reference. */
export const checkNaics = Effect.gen(function* () {
  const raw = yield* read(NAICS);
  const references = yield* referenceIds;
  const bad = schemaErrors(raw);
  if (bad.length) return { errors: bad.map((e) => `${NAICS}: ${e}`), naics: null };
  const naics = raw as Naics;
  return { errors: naicsErrors(naics, references).map((e) => `${NAICS}: ${e}`), naics };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const json = process.argv.includes("--json");
  await runMain(Effect.map(checkNaics, ({ errors, naics }) => {
    if (json && naics) console.log(JSON.stringify({ ok: !errors.length, errors, version: naics.version, ...counts(naics) }, null, 2));
    if (errors.length) { if (!json) for (const e of errors) console.error(`FAIL  ${e}`); process.exitCode = 1; return; }
    if (json || !naics) return;
    const { levels } = counts(naics);
    console.log(`NAICS ${naics.version}: ${LEVELS.map((l) => `${levels[l]} ${l}`).join(", ")}. Every code has its parent and a level that agrees with it.`);
  }));
}
