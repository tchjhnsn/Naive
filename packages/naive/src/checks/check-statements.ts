#!/usr/bin/env node
// Checks the statement catalog (EE-299): the standard financial statements Naive ships and the document kinds that
// lay a statement out. A statement's lines and their order come from the US GAAP taxonomy's statement presentation,
// so this checks that every line resolves against the concept catalog (EE-290) and that nothing in the document
// catalog names a statement that is not here.
//
//   node packages/naive/src/checks/check-statements.ts [--json]
//
// Errors (exit 1):
//   schema       packages/naive/src/functions/finance/statements.json does not match statement-catalog.schema.json
//   catalog      a statement or a line id listed twice, a source that is not a reference id in any layer's
//                references.json, a heading (no concept) that carries a role, or a statement whose every line is a
//                heading, which would report nothing
//   concept      a line whose concept the concept catalog lacks, or whose concept's period type is not the
//                statement's. A period-start or period-end line is the exception: it reads an instant bounding the
//                statement's duration, so its concept is an instant on a duration statement
//   repeated     two lines of one statement reporting the same concept in the same role, which would read the same
//                fact twice under two labels
//   documents    a section of packages/naive/src/functions/documents.json with as "statement" naming a statement this
//                catalog does not have
//
// The rules are pure (catalogProblems, documentProblems), so the test runs them on records with no repository on
// disk. Reading is an Effect through VentureFs (EE-125). It writes nothing and calls no model.

import { Effect } from "effect";
import { join } from "node:path";
import { CannotRun, type NaiveError } from "../core/effect/errors.ts";
import { VentureFs, readJson } from "../core/effect/fs.ts";
import { describe, runMain } from "../core/effect/run.ts";
import { validateValue } from "../records/validate.ts";
import { referenceIds } from "./check-activities.ts";
import { CONCEPTS } from "./check-financial-facts.ts";
import { STATEMENTS } from "../engine/statements.ts";
import { CATALOG as DOCUMENTS } from "./check-documents.ts";
import type { ConceptCatalog, DocumentCatalog, StatementCatalog } from "../records/types/records.d.ts";

// EE_ROOT points the check at another copy of the repository (used by check-statements-test.ts).
const root = process.env.EE_ROOT?.replace(/\/?$/, "/") ?? new URL("../../../..", import.meta.url).pathname;

type Statement = StatementCatalog["statements"][number];
type Line = Statement["lines"][number];

/** The roles that read an instant at one end of a duration, so their concept's period type is not the statement's. */
const BOUNDING = new Set(["period-start", "period-end"]);

/** Everything wrong with the catalog itself. Pure. */
export function catalogProblems(catalog: StatementCatalog, concepts: ConceptCatalog, references: ReadonlySet<string>): string[] {
  const out: string[] = [];
  const periodOf = new Map(concepts.concepts.map((c) => [c.qname, c.period_type]));
  const seen = new Set<string>();
  for (const s of catalog.statements) {
    if (seen.has(s.id)) out.push(`${STATEMENTS}: statement ${s.id} is listed twice`);
    seen.add(s.id);
    for (const r of s.sources) {
      if (!references.has(r)) out.push(`${STATEMENTS}: statement ${s.id} names source ${r}, which is not a reference id in any layer's references.json`);
    }
    out.push(...lineProblems(s, periodOf));
  }
  return out;
}

/** Everything wrong with one statement's lines. Pure. */
function lineProblems(s: Statement, periodOf: ReadonlyMap<string, "instant" | "duration">): string[] {
  const out: string[] = [];
  const ids = new Set<string>();
  const reported = new Set<string>();
  let reports = 0;
  for (const l of s.lines) {
    if (ids.has(l.id)) out.push(`${STATEMENTS}: statement ${s.id} lists line ${l.id} twice`);
    ids.add(l.id);
    if (!l.concept) {
      if (l.role !== undefined) out.push(`${STATEMENTS}: ${s.id}/${l.id} is a heading and carries the role ${l.role}; a heading reports nothing, so no label role applies`);
      continue;
    }
    reports += 1;
    const key = `${l.concept}@${l.role ?? "standard"}`;
    if (reported.has(key)) out.push(`${STATEMENTS}: ${s.id} reports ${l.concept} as ${l.role ?? "standard"} twice, at ${l.id}; one fact would fill two lines`);
    reported.add(key);
    const period = periodOf.get(l.concept);
    if (period === undefined) { out.push(`${STATEMENTS}: ${s.id}/${l.id} reports ${l.concept}, which the concept catalog (${CONCEPTS}) does not have`); continue; }
    const wanted = l.role !== undefined && BOUNDING.has(l.role) ? "instant" : s.period_type;
    if (period !== wanted) {
      const why = wanted === s.period_type ? `the statement is ${s.period_type}` : `a ${l.role} line reads an instant at one end of the period`;
      out.push(`${STATEMENTS}: ${s.id}/${l.id} reports ${l.concept}, which is ${period}, and ${why}`);
    }
  }
  if (!reports) out.push(`${STATEMENTS}: statement ${s.id} is every line a heading, so it reports nothing`);
  return out;
}

/** Every document section that lays out a statement this catalog does not have. Pure. */
export function documentProblems(documents: DocumentCatalog, catalog: StatementCatalog): string[] {
  const have = new Set(catalog.statements.map((s) => s.id));
  const out: string[] = [];
  for (const k of documents.kinds) {
    for (const s of k.sections ?? []) {
      if (s.as !== "statement" || !s.statement) continue;
      if (!have.has(s.statement)) out.push(`${DOCUMENTS}: ${k.id}/${s.id} lays out the ${s.statement} statement, which ${STATEMENTS} does not have`);
    }
  }
  return out;
}

const schemaErrors = (schema: string, value: unknown, file: string): string[] => {
  const v = validateValue(schema, value);
  return v.status === 0 ? [] : (v.stdout + v.stderr).trim().split("\n").filter((l: string) => l && !/checked against/.test(l)).map((l: string) => `${file}: ${l}`);
};

const read = (path: string) => Effect.gen(function* () {
  const at = join(root, path);
  return yield* readJson(at).pipe(Effect.mapError((e) => new CannotRun({ message: `${path}: ${describe(e)}`, cause: e })));
});

/** Reads the three catalogs and checks them. */
export const check: Effect.Effect<{ errors: string[]; statements: number; lines: number }, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
  const raw = yield* read(STATEMENTS);
  const bad = schemaErrors("statement-catalog.schema.json", raw, STATEMENTS);
  if (bad.length) return { errors: bad, statements: 0, lines: 0 };
  const catalog = raw as StatementCatalog;
  const concepts = (yield* read(CONCEPTS)) as ConceptCatalog;
  const documents = (yield* read(DOCUMENTS)) as DocumentCatalog;
  const references = yield* referenceIds;
  const errors = [...catalogProblems(catalog, concepts, references), ...documentProblems(documents, catalog)];
  const lines = catalog.statements.reduce((n, s) => n + s.lines.length, 0);
  return { errors, statements: catalog.statements.length, lines };
});

if (import.meta.url === `file://${process.argv[1]}`) {
  const json = process.argv.includes("--json");
  const program: Effect.Effect<void, NaiveError, "naive/VentureFs"> = Effect.gen(function* () {
    const { errors, statements, lines } = yield* check;
    if (json) { console.log(JSON.stringify({ ok: errors.length === 0, errors, statements, lines }, null, 2)); if (errors.length) process.exitCode = 1; return; }
    if (errors.length) { console.error(errors.map((e) => `FAIL  ${e}`).join("\n")); process.exitCode = 1; return; }
    console.log(`ok  ${statements} statements, ${lines} lines, every concept and source resolves.`);
  });
  await runMain(program);
}
