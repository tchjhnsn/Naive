// Checks the system's nouns (EE-014). Fails when a retired noun from packages/naive/src/terms/ontology.json
// reappears in the checked files, when a noun cites a reference id that no layer's
// references/references.json holds, or when the ontology breaks the membership rules
// (a noun with no standard, a function that is not a department, a capability a function
// does not own). A noun's standard is an id in packages/naive/src/terms/standards/ (EE-150) or one of the
// words in RESERVED_STANDARDS: a live noun naming an id is listed under that standard's used_by.nouns, and the
// standard is adopted or mapped. A reference's standard is an id in that catalog. With --md, prints the
// glossary as Markdown instead. With --package, prints one membership verdict for that handoff.
//
//   node packages/naive/src/checks/check-nouns.ts
//   node packages/naive/src/checks/check-nouns.ts --md
//   node packages/naive/src/checks/check-nouns.ts --package <file> --function <id> [--record]
//
// A line that names a retired noun on purpose (to say what replaced it) carries "(was"
// or "retired" and is skipped.
//
// The ontology, the checked files and every layer's references are read through VentureFs (EE-125), which lists a
// folder in name order, and the CLI runs one Effect at the edge. The membership gate itself is still
// packages/naive/src/terms/ontology-gate.ts.

import { Effect } from "effect";
import { join, resolve } from "node:path";
import { CannotRun, IoError, NotFound } from "../core/effect/errors.ts";
import { readJson, VentureFs } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import { checkOntology, decidePackage } from "../terms/ontology-gate.ts";
import type { OntologyMetamodelNoun, OntologyMetamodelOntology, Reference, Standard } from "../records/types/records.d.ts";

// EE_ROOT points the check at another copy of the repository (used by packages/naive/src/checks/test.ts).
const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;
const LAYERS = "packages/naive/src/records/layers", FUNCTIONS = "packages/naive/src/functions", STANDARDS = "packages/naive/src/terms/standards";

/** A noun's standard when no standard in the catalog fits: coined here, an established usage no catalog standard
 * sets (named in the noun's usage), or none. */
export const RESERVED_STANDARDS: readonly string[] = ["ours", "established", "none"];

/** One reference, with the file that holds it. */
type HeldReference = { file: string, id: string, standard?: string };

/** Every noun whose standard is neither a catalog id nor a reserved word, every live noun its standard does not list,
 * every noun resting on a standard that is only considered or rejected, and every reference naming a standard the
 * catalog lacks. Pure. */
export function standardProblems(nouns: readonly OntologyMetamodelNoun[], standards: readonly Standard[], references: readonly HeldReference[]): string[] {
  const byId = new Map(standards.map((s) => [s.id, s]));
  const out: string[] = [];
  for (const n of nouns) {
    const s = byId.get(n.standard);
    if (!s) {
      if (!RESERVED_STANDARDS.includes(n.standard)) out.push(`packages/naive/src/terms/ontology.json: ${n.noun}: standard ${JSON.stringify(n.standard)} is not a standard in ${STANDARDS} nor one of ${RESERVED_STANDARDS.join(", ")}`);
      continue;
    }
    if (n.status === "retired") continue;
    if (!s.used_by.nouns.includes(n.noun)) out.push(`packages/naive/src/terms/ontology.json: ${n.noun}: standard ${s.id} does not list it under used_by.nouns in ${STANDARDS}/${s.id}.json`);
    if (s.status !== "adopted" && s.status !== "mapped") out.push(`packages/naive/src/terms/ontology.json: ${n.noun}: standard ${s.id} is ${s.status}, and a noun rests only on an adopted or mapped standard`);
  }
  for (const r of references) if (r.standard !== undefined && !byId.has(r.standard)) out.push(`${r.file}: reference ${r.id} names standard ${r.standard}, which is not in ${STANDARDS}`);
  return out;
}

/** The glossary as Markdown, one table per level and one for the retired nouns. Pure. */
export function glossary(nouns: readonly OntologyMetamodelNoun[]): string {
  const caps = (n: OntologyMetamodelNoun) => n.level === "function" && n.capabilities?.length ? ` Capabilities: ${n.capabilities.join(", ")}.` : "";
  const standard = (n: OntologyMetamodelNoun) => n.usage ? `${n.standard}: ${n.usage}` : n.standard;
  const row = (n: OntologyMetamodelNoun) => `| ${n.noun} | ${n.meaning}${caps(n)} | ${standard(n)} | ${(n.references ?? []).join(", ")} | ${n.function ?? ""} | ${n.handoff_type ? "yes" : ""} |`;
  const lines: string[] = [];
  for (const level of [...new Set(nouns.filter((n) => n.status !== "retired").map((n) => n.level))]) {
    lines.push(`\n### ${level[0].toUpperCase() + level.slice(1)}\n\n| Noun | Meaning | Standard | References | Function | Handoff type |\n| --- | --- | --- | --- | --- | --- |`);
    nouns.filter((n) => n.level === level && n.status !== "retired").forEach((n) => lines.push(row(n)));
  }
  lines.push(`\n### Retired\n\n| Noun | Status |\n| --- | --- |`);
  nouns.filter((n) => n.status === "retired").forEach((n) => lines.push(`| ${n.noun} | retired; use ${n.replaced_by} |`));
  return `${lines.join("\n")}\n`;
}

/** The ontology, read from the copy of the repository at dir. */
export const ontologyAt = Effect.fn("readOntology")(function* (dir: string): Effect.fn.Return<OntologyMetamodelOntology, CannotRun, "naive/VentureFs"> {
  const file = join(dir, "packages/naive/src/terms/ontology.json");
  return (yield* readJson(file).pipe(Effect.mapError((e) => new CannotRun({ message: describe(e), cause: e })))) as OntologyMetamodelOntology;
});

/** Every file the ontology's `check` list covers: a folder is walked, a file is taken as it is. */
const checkedFiles = Effect.fnUntraced(function* (dir: string, check: readonly string[]): Effect.fn.Return<string[], never, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const walk = Effect.fnUntraced(function* (p: string): Effect.fn.Return<string[], never, "naive/VentureFs"> {
    if (yield* fs.isDirectory(p)) {
      const out: string[] = [];
      for (const e of yield* fs.list(p).pipe(Effect.orElseSucceed((): string[] => []))) out.push(...(yield* walk(join(p, e))));
      return out;
    }
    return /\.(mdx?|json|mjs)$/.test(p) ? [p] : [];
  });
  const out: string[] = [];
  for (const c of check) {
    const at = join(dir, c);
    if (!(yield* fs.exists(at))) continue;
    out.push(...(yield* walk(at)));
  }
  return out;
});

/** Every reference the layers and the function kits hold, with the file it is in. */
const knownReferences = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<HeldReference[], CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const sub = (d: string) => fs.list(join(dir, d)).pipe(Effect.orElseSucceed((): string[] => []));
  const refFiles = [...(yield* sub(LAYERS)).map((l) => join(LAYERS, l, "references/references.json"))];
  for (const f of yield* sub(FUNCTIONS)) for (const k of yield* sub(join(FUNCTIONS, f, "kits"))) refFiles.push(join(FUNCTIONS, f, "kits", k, "references/references.json"));
  const known: HeldReference[] = [];
  for (const f of refFiles) {
    if (!(yield* fs.exists(join(dir, f)))) continue;
    const body = (yield* readJson(join(dir, f)).pipe(Effect.mapError((e) => new CannotRun({ message: describe(e), cause: e })))) as Reference;
    for (const r of body.references) known.push({ file: f, id: r.id, standard: r.standard });
  }
  return known;
});

/** Every standard in the catalog of standards, in file name order. */
const catalogStandards = Effect.fnUntraced(function* (dir: string): Effect.fn.Return<Standard[], CannotRun, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const files = (yield* fs.list(join(dir, STANDARDS)).pipe(Effect.mapError((e) => new CannotRun({ message: describe(e), cause: e })))).filter((f) => f.endsWith(".json"));
  const out: Standard[] = [];
  for (const f of files) out.push((yield* readJson(join(dir, STANDARDS, f)).pipe(Effect.mapError((e) => new CannotRun({ message: describe(e), cause: e })))) as Standard);
  return out;
});

/** Every retired noun in use, every unknown reference a noun cites, and the membership rules. */
export const checkNouns = Effect.fn("checkNouns")(function* (dir: string): Effect.fn.Return<{ errors: string[], files: number, nouns: readonly OntologyMetamodelNoun[] }, CannotRun | IoError | NotFound, "naive/VentureFs"> {
  const fs = yield* VentureFs;
  const { check, nouns } = yield* ontologyAt(dir);
  const files = (yield* checkedFiles(dir, check))
    .filter((f) => !f.endsWith("packages/naive/src/terms/ontology.json") && !f.endsWith("check-nouns.ts"));
  const errors: string[] = [];
  // Every checked file is read once, and then each retired noun reads them all, so the findings come noun by noun.
  const texts: { file: string, lines: string[] }[] = [];
  for (const f of files) {
    const text = yield* fs.readText(f).pipe(Effect.mapError((e) => new CannotRun({ message: describe(e), cause: e })));
    texts.push({ file: f, lines: text.split("\n") });
  }
  for (const n of nouns) {
    if (!n.retired_pattern) continue;
    const re = new RegExp(n.retired_pattern, "i");
    for (const { file, lines } of texts) lines.forEach((line, i) => {
      if (re.test(line) && !/\(was|retired/i.test(line)) errors.push(`${file.slice(dir.length)}:${i + 1}: retired noun "${n.noun}" (use ${n.replaced_by})`);
    });
  }
  const references = yield* knownReferences(dir);
  const known = new Set(references.map((r) => r.id));
  for (const n of nouns) for (const r of n.references ?? []) if (!known.has(r)) errors.push(`packages/naive/src/terms/ontology.json: ${n.noun} cites unknown reference ${r}`);
  errors.push(...standardProblems(nouns, yield* catalogStandards(dir), references));
  errors.push(...(yield* checkOntology(dir)));
  return { errors, files: files.length, nouns };
});

const program: Effect.Effect<void, CannotRun | IoError | NotFound, "naive/VentureFs"> = Effect.gen(function* () {
  if (process.argv.includes("--md")) {
    const { nouns } = yield* ontologyAt(root);
    // Stdout to a pipe is asynchronous, so process.exit right after console.log drops what the reader has not taken
    // yet: test.mjs then compared a cut render with ontology.md and failed at random. Exit only once it is written.
    yield* Effect.promise(() => new Promise((done) => process.stdout.write(glossary(nouns), done)));
    return;
  }
  const packageAt = process.argv.indexOf("--package");
  if (packageAt !== -1) {
    const file = process.argv[packageAt + 1];
    const functionAt = process.argv.indexOf("--function");
    const functionId = functionAt === -1 ? "" : process.argv[functionAt + 1];
    if (!file || !functionId) {
      console.error("usage: node packages/naive/src/checks/check-nouns.ts --package <file> --function <id> [--record]");
      process.exitCode = 2;
      return;
    }
    const problems = yield* checkOntology(root);
    if (problems.length) { console.error(problems.join("\n")); process.exitCode = 1; return; }
    const verdict = yield* decidePackage(resolve(file), functionId, { root, record: process.argv.includes("--record") });
    console.log(JSON.stringify(verdict, null, 2));
    process.exitCode = verdict.verdict === "admit" ? 0 : 1;
    return;
  }
  const { errors, files, nouns } = yield* checkNouns(root);
  if (errors.length) { console.error(errors.join("\n")); process.exitCode = 1; return; }
  console.log(`${nouns.length} nouns (${nouns.filter((n) => n.status === "retired").length} retired), ${files} files checked: no retired noun in use, every reference resolves, every standard is in the catalog.`);
});

await runMain(program.pipe(Effect.catchTag("CannotRun", (e) => Effect.sync(() => { console.error(e.message); process.exitCode = 2; }))));
