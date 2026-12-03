// Checks the NAPCS reference as Naive carries it, packages/naive/src/functions/napcs.json (EE-293), and, given a
// folder, every NAPCS classification a business records against it.
//
//   node packages/naive/src/checks/check-napcs.ts [<workspace or venture dir>] [--json]
//
// The reference fails when:
//   - the file does not match napcs.schema.json;
//   - the source is not an id in any packages/naive/src/records/layers/<layer>/references/references.json;
//   - a code is listed twice;
//   - a code's level does not agree with the code (2, 3, 5, 7, 9 or 11 digits for levels 1 to 6);
//   - a code's level is not one of the levels the file says it holds;
//   - a code's parent is missing while the parent's level is one the file holds (its first digits at the level above,
//     as packages/naive/src/engine/napcs.ts gives it).
// Titles are not required to be unique.
//
// Given a folder, it reads every venture at or below it and fails each product card (product/ or products/) and each
// service offer (service-delivery/offers/) whose classification names a code the reference does not hold, and warns on
// a label that is not the code's title. A record with no classification passes, and a venture with none passes.
// --json prints the counts per level and the classifications found.
//
// It reads files through VentureFs (EE-125) and calls no model. Findings exit 1; napcs.json or a references file that
// cannot be read exits 2.

import { join } from "node:path";
import { Effect } from "effect";
import { CannotRun, type NaiveError } from "../core/effect/errors.ts";
import { VentureFs, readJson } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import { ventureFile } from "../core/venture-paths.ts";
import { LEVELS, findCode, levelOf, parentOf } from "../engine/napcs.ts";
import { validateValue } from "../records/validate.ts";
import type { Napcs, ProductClassification } from "../records/types/records.d.ts";
import { referenceIds } from "./check-activities.ts";
import { venturesIn } from "./check-goals.ts";

// EE_ROOT points the check at another copy of the repository (used by check-napcs-test.ts).
const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;
export const NAPCS = "packages/naive/src/functions/napcs.json";
/** Where a business keeps the records that carry a classification, as venture paths. */
export const CLASSIFIED = ["product", "products", "service-delivery/offers"] as const;

const schemaErrors = (value: unknown): string[] => {
  const v = validateValue("napcs.schema.json", value);
  return v.status === 0 ? [] : (v.stdout + v.stderr).trim().split("\n").filter((l: string) => l && !/checked against/.test(l));
};

/** Every finding for a NAPCS file that already matches its schema. Pure, so the test can call it on copies. */
export function napcsErrors(napcs: Napcs, references: ReadonlySet<string>): string[] {
  const out: string[] = [];
  if (!references.has(napcs.source)) out.push(`source ${napcs.source} is not a reference id in packages/naive/src/records/layers/<layer>/references/references.json`);
  const held = new Set<number>(napcs.levels);
  const codes = new Set<string>();
  for (const c of napcs.codes) { if (codes.has(c.code)) out.push(`code ${c.code} is listed twice`); codes.add(c.code); }
  for (const c of napcs.codes) {
    const level = levelOf(c.code);
    if (level !== c.level) out.push(`${c.code} is level ${c.level}, but its code is level ${level}`);
    if (!held.has(c.level)) out.push(`${c.code} is level ${c.level}, which levels does not list`);
    const parent = parentOf(c.code), parentLevel = parent === null ? null : levelOf(parent);
    if (parent !== null && parentLevel !== null && held.has(parentLevel) && !codes.has(parent)) out.push(`${c.code} has no parent: ${parent} is not in the file`);
  }
  return out;
}

/** One classification a record carries, where it sits. */
export interface Classified { readonly file: string, readonly classification: ProductClassification }

/** Errors and warnings for the classifications one venture records. Pure. */
export function classificationProblems(napcs: Napcs, venture: string, records: readonly Classified[]) {
  const errors: string[] = [], warnings: string[] = [];
  for (const { file, classification: { code, label } } of records) {
    const at = `${venture}/${file}`;
    const entry = findCode(napcs, code);
    if (!entry) { errors.push(`${at}: classification code ${code} is not in NAPCS ${napcs.version} as Naive carries it (${NAPCS})`); continue; }
    if (label !== undefined && label !== entry.title) warnings.push(`${at}: classification label "${label}" is not the title of ${code}, "${entry.title}"`);
  }
  return { errors, warnings };
}

/** The number of codes at each level the file holds. */
export const counts = (napcs: Napcs) => Object.fromEntries(LEVELS.filter((l) => napcs.levels.includes(l.level)).map((l) => [l.name, napcs.codes.filter((c) => c.level === l.level).length]));

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);
const read = (file: string) => readJson(join(root, file)).pipe(Effect.mapError((e) => new CannotRun({ message: `${file}: ${describe(e)}`, cause: e })));

/** Reads napcs.json and the references, and checks the reference. */
export const checkNapcs = Effect.gen(function* () {
  const raw = yield* read(NAPCS);
  const references = yield* referenceIds;
  const bad = schemaErrors(raw);
  if (bad.length) return { errors: bad.map((e) => `${NAPCS}: ${e}`), napcs: null };
  const napcs = raw as Napcs;
  return { errors: napcsErrors(napcs, references).map((e) => `${NAPCS}: ${e}`), napcs };
});

/** The classifications one venture's product cards and service offers record. A value of the wrong shape is the schema's business. */
export const classifiedIn = (dir: string): Effect.Effect<Classified[], NaiveError, "naive/VentureFs"> => Effect.gen(function* () {
  const fs = yield* VentureFs;
  const out: Classified[] = [];
  for (const folder of CLASSIFIED) {
    const at = ventureFile(dir, folder);
    if (!(yield* fs.isDirectory(at))) continue;
    for (const name of (yield* fs.list(at)).filter((n) => n.endsWith(".json")).sort()) {
      const body = yield* readJson(join(at, name)).pipe(Effect.orElseSucceed(() => null));
      if (!isObject(body) || !isObject(body.classification) || typeof body.classification.code !== "string") continue;
      out.push({ file: `${folder}/${name}`, classification: body.classification as ProductClassification });
    }
  }
  return out;
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const [dir] = args.filter((a) => !a.startsWith("--"));
  const json = args.includes("--json");
  await runMain(Effect.gen(function* () {
    const { errors, napcs } = yield* checkNapcs;
    const warnings: string[] = [];
    const found: { venture: string, file: string, code: string }[] = [];
    let ventures = 0;
    if (napcs && dir) {
      const roots = yield* venturesIn(dir);
      if (!roots.length) return yield* new CannotRun({ message: `no venture.json in ${dir} or below it` });
      ventures = roots.length;
      for (const vdir of roots) {
        const venture = vdir.slice(dir.length).replace(/^\/+/, "") || ".";
        const records = yield* classifiedIn(vdir);
        const p = classificationProblems(napcs, venture, records);
        errors.push(...p.errors); warnings.push(...p.warnings);
        found.push(...records.map((r) => ({ venture, file: r.file, code: r.classification.code })));
      }
    }
    if (json) {
      console.log(JSON.stringify({ ok: !errors.length, errors, warnings, version: napcs?.version, levels: napcs ? counts(napcs) : {}, classifications: found }, null, 2));
      if (errors.length) process.exitCode = 1;
      return;
    }
    for (const w of warnings) console.warn(`warning: ${w}`);
    if (errors.length) { for (const e of errors) console.error(`FAIL  ${e}`); process.exitCode = 1; return; }
    if (!napcs) return;
    const levels = Object.entries(counts(napcs)).map(([name, n]) => `${n} ${name}s`).join(", ");
    console.log(`NAPCS ${napcs.version}: ${levels}. Every code has a level that agrees with it and every parent the file's levels call for.`);
    if (dir) console.log(`ok  ${found.length} ${found.length === 1 ? "classification" : "classifications"} in ${ventures} ${ventures === 1 ? "venture" : "ventures"}: every code is in the reference.`);
  }));
}
