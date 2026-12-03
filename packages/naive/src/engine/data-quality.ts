#!/usr/bin/env node
// The quality of a business's records, measured by the ISO/IEC 25012:2008 data quality model (EE-294), so quality
// means the same thing in Naive as in any dataset judged by that standard. The model is data,
// packages/naive/src/functions/it/data-quality.json: the 15 characteristics with their points of view, and for each
// whether Naive measures it. Every built measure is a ratio after ISO/IEC 25024:2015, the items that meet a condition
// over the items in scope, read from facts Naive already keeps, so no measure adds a rule of its own:
//
//   accuracy       a record backed by evidence: a supporting evidence item of its own, or its bytes are its last
//                  provenance line's and a person wrote that line (gap.ts's supporting and personBacked, EE-267)
//   completeness   the top-level fields its schema declares that a record fills; a declared field no record of the
//                  type fills is a hole of that type
//   consistency    a record no cross-file check reports, among the types they read: the derivation chain
//                  (check-derivation.ts) and authorship (check-authorship.ts)
//   credibility    a record whose last line that set its bytes names a person, with the agents' confidence beside it
//   currentness    a record the freshness profiles judge fresh (freshness.ts)
//   compliance     a record valid against its schema (check-records.ts)
//   traceability   a record whose bytes are its last provenance line's, proven or adopted (phase-proof.ts's
//                  proofOfFile, EE-227), with how many also have their bytes in the blob store
//
// Accessibility, confidentiality, efficiency, precision, understandability, availability, portability and
// recoverability are not built; the model says why for each, and the report lists them.
//
// A record is a JSON file whose logical path a venture record type of the data model governs (the same rule as
// check-records.ts). The measures are pure over the gathered facts (qualityReport); gathering is an Effect through
// VentureFs (EE-125). A business's ratio is the sum of every type's items over the sum of every type's scope, not
// the mean of the types' ratios, so a type with one record weighs as one record. It writes nothing and calls no model.
//
//   node packages/naive/src/engine/data-quality.ts <venture dir> [--json]      (naive quality [--json], route system/quality)

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { Effect } from "effect";
import { CannotRun, type NaiveError } from "../core/effect/errors.ts";
import { VentureFs, readJson } from "../core/effect/fs.ts";
import { runMain } from "../core/effect/run.ts";
import { entriesEffect, type Entry } from "../core/provenance.ts";
import { hasBlobEffect } from "../core/blobs.ts";
import { logicalFiles, ventureFile } from "../core/venture-paths.ts";
import { readSchema, schemaNameOf } from "../records/index.ts";
import { checkRecords, governing, SKIP } from "../platform/check-records.ts";
import { derivationProblems, recordsOf, SPEC_TYPES } from "../checks/check-derivation.ts";
import { authorshipOf, authorshipProblems, sharedInputs } from "../checks/check-authorship.ts";
import { freshness } from "./freshness.ts";
import { personBacked, supporting } from "./gap.ts";
import { proofOfFile, SETTLES } from "./phase-proof.ts";
import type { DataQualityModel } from "../records/types/records.d.ts";

/** The data quality model's file in the framework. */
export const MODEL = "packages/naive/src/functions/it/data-quality.json";

/** The characteristics Naive measures. The model must mark exactly these built (check-data-quality.ts). */
export const MEASURES = ["accuracy", "completeness", "consistency", "credibility", "currentness", "compliance", "traceability"] as const;
export type MeasureId = typeof MEASURES[number];

/** The record types the cross-file checks read: the derivation chain's and authorship's. Consistency is measured over these. */
export const CONSISTENCY_SCOPE: ReadonlySet<string> = new Set([...Object.keys(SPEC_TYPES), "product", "artifact"]);

/** What a record type's schema declares at the top level. */
export interface Declared { readonly fields: readonly string[], readonly required: readonly string[] }

/** What was gathered about one record: every fact a measure reads, and nothing it does not. */
export interface RecordFacts {
  readonly file: string,
  readonly type: string,
  /** The parsed record, or null when it is not JSON. */
  readonly body: unknown,
  readonly valid: boolean,
  /** Whether a supporting evidence item or a person's provenance line backs the record. */
  readonly evidenced: boolean,
  readonly proof: "proven" | "adopted" | "changed" | "unrecorded",
  /** Whether the blob store holds the record's current bytes. */
  readonly blob: boolean,
  /** Who wrote the last line that set its bytes, and the confidence an agent gave, or null with no such line. */
  readonly writer: "person" | "agent" | null,
  readonly confidence: number | null,
  /** Fresh, or not, as the freshness profiles judge it; null when freshness does not judge the file. */
  readonly fresh: boolean | null,
  /** The cross-file findings against it; null when its type is out of the checks' scope. */
  readonly findings: readonly string[] | null,
}

/** What the measures read for one business. */
export interface QualityFacts {
  readonly venture: string,
  readonly records: readonly RecordFacts[],
  readonly declared: Readonly<Record<string, Declared>>,
}

/** One measure's count: a items meet the condition out of b in scope, and x = a / b, or null with nothing in scope. */
export interface Ratio { readonly a: number, readonly b: number, readonly x: number | null }
export type Ratios = Readonly<Record<MeasureId, Ratio>>;

export interface TypeQuality {
  readonly type: string,
  readonly records: number,
  readonly ratios: Ratios,
  /** Declared fields no record of the type fills. */
  readonly holes: readonly string[],
  /** Blob-backed records among the traced ones, and the agents' mean confidence on the records they wrote last. */
  readonly with_blob: number,
  readonly agent_confidence: number | null,
}

export interface QualityReport {
  readonly venture: string,
  readonly standard: string,
  readonly measures_standard: string,
  readonly measures: readonly { readonly id: MeasureId, readonly name: string, readonly unit: string, readonly counts: string }[],
  readonly not_built: readonly { readonly id: string, readonly name: string, readonly point_of_view: string, readonly why: string }[],
  readonly business: { readonly records: number, readonly ratios: Ratios, readonly with_blob: number, readonly agent_confidence: number | null },
  readonly types: readonly TypeQuality[],
  /** Each record that fails a measure, with the measures it fails, so a person can find what to fix. */
  readonly records: readonly { readonly file: string, readonly type: string, readonly fails: readonly MeasureId[], readonly findings: readonly string[] }[],
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** Whether a value counts as filled: not missing, null, an empty string, an empty list or an empty object. Pure. */
export const filled = (v: unknown): boolean =>
  v !== undefined && v !== null && !(typeof v === "string" && v.trim() === "") && !(Array.isArray(v) && v.length === 0) && !(isObject(v) && Object.keys(v).length === 0);

const ratio = (a: number, b: number): Ratio => ({ a, b, x: b === 0 ? null : a / b });
const zero = (): Record<MeasureId, { a: number, b: number }> => Object.fromEntries(MEASURES.map((m) => [m, { a: 0, b: 0 }])) as Record<MeasureId, { a: number, b: number }>;

/** One record's count toward each measure: how many items it adds to the numerator and to the scope. Pure. */
export function countsOf(r: RecordFacts, d: Declared | undefined): Record<MeasureId, { a: number, b: number }> {
  const one = (meets: boolean, inScope = true) => (inScope ? { a: meets ? 1 : 0, b: 1 } : { a: 0, b: 0 });
  const fields = d?.fields ?? [];
  const body = isObject(r.body) ? r.body : {};
  return {
    accuracy: one(r.evidenced),
    completeness: { a: fields.filter((f) => filled(body[f])).length, b: fields.length },
    consistency: one(r.findings !== null && r.findings.length === 0, r.findings !== null),
    credibility: one(r.writer === "person", r.writer !== null),
    currentness: one(r.fresh === true, r.fresh !== null),
    compliance: one(r.valid),
    traceability: one(r.proof === "proven" || r.proof === "adopted"),
  };
}

const sum = (rows: readonly Record<MeasureId, { a: number, b: number }>[]): Ratios => {
  const t = zero();
  for (const row of rows) for (const m of MEASURES) { t[m].a += row[m].a; t[m].b += row[m].b; }
  return Object.fromEntries(MEASURES.map((m) => [m, ratio(t[m].a, t[m].b)])) as Ratios;
};
const mean = (xs: readonly number[]): number | null => (xs.length ? xs.reduce((s, x) => s + x, 0) / xs.length : null);
const agentConfidence = (rs: readonly RecordFacts[]) => mean(rs.filter((r) => r.writer === "agent" && r.confidence !== null).map((r) => Number(r.confidence)));
const withBlob = (rs: readonly RecordFacts[]) => rs.filter((r) => (r.proof === "proven" || r.proof === "adopted") && r.blob).length;

/** The quality of one business by every built measure, per record type and for the business. Pure. */
export function qualityReport(facts: QualityFacts, model: DataQualityModel): QualityReport {
  const built = model.characteristics.flatMap((c) => (c.measure.status === "built" ? [{ c, m: c.measure }] : []));
  const counted = facts.records.map((r) => ({ r, n: countsOf(r, facts.declared[r.type]) }));
  const types = [...new Set(facts.records.map((r) => r.type))].sort().map((type): TypeQuality => {
    const mine = counted.filter((x) => x.r.type === type);
    const fields = facts.declared[type]?.fields ?? [];
    return {
      type, records: mine.length, ratios: sum(mine.map((x) => x.n)),
      holes: fields.filter((f) => !mine.some((x) => isObject(x.r.body) && filled(x.r.body[f]))),
      with_blob: withBlob(mine.map((x) => x.r)), agent_confidence: agentConfidence(mine.map((x) => x.r)),
    };
  });
  return {
    venture: facts.venture, standard: model.standard, measures_standard: model.measures_standard,
    measures: built.map(({ c, m }) => ({ id: c.id as MeasureId, name: c.name, unit: m.unit, counts: m.counts })),
    not_built: model.characteristics.flatMap((c) => (c.measure.status === "not-built" ? [{ id: c.id, name: c.name, point_of_view: c.point_of_view, why: c.measure.why }] : [])),
    business: { records: facts.records.length, ratios: sum(counted.map((x) => x.n)), with_blob: withBlob(facts.records), agent_confidence: agentConfidence(facts.records) },
    types,
    records: counted.flatMap(({ r, n }) => {
      // A record fails a field measure when it leaves a declared field empty, and a record measure when it is in scope and does not count.
      const fails = MEASURES.filter((m) => n[m].b > 0 && n[m].a < n[m].b);
      return fails.length ? [{ file: r.file, type: r.type, fails, findings: r.findings ?? [] }] : [];
    }),
  };
}

/** The data quality model as committed. */
export const readModel = (): DataQualityModel => JSON.parse(readFileSync(new URL(`../../../../${MODEL}`, import.meta.url), "utf8")) as DataQualityModel;

/** What a schema declares at its top level. Pure. */
export function declaredOf(schema: unknown): Declared {
  const s = isObject(schema) ? schema : {};
  return { fields: isObject(s.properties) ? Object.keys(s.properties) : [], required: Array.isArray(s.required) ? s.required.map(String) : [] };
}

const sha = (bytes: Buffer): string => createHash("sha256").update(bytes).digest("hex");

/** The findings a problem list holds against one file, by the `<venture>/<file>: ` prefix every cross-file check writes. */
const against = (problems: readonly string[], venture: string) => {
  const by = new Map<string, string[]>();
  for (const p of problems) {
    const m = p.startsWith(`${venture}/`) ? /^([^:]+): /.exec(p.slice(venture.length + 1)) : null;
    if (m) by.set(m[1], [...(by.get(m[1]) ?? []), p]);
  }
  return by;
};

/** Gathers every fact the measures read for the business at dir, from the checks and logs Naive already has. */
export const qualityFacts = (dir: string): Effect.Effect<QualityFacts, NaiveError, "naive/VentureFs"> => Effect.gen(function* () {
  const fs = yield* VentureFs;
  if (!(yield* fs.exists(ventureFile(dir, "venture.json")))) return yield* new CannotRun({ message: `${dir} has no venture.json` });
  const venture = String(((yield* readJson(ventureFile(dir, "venture.json"))) as { id?: unknown }).id ?? ".");
  const schemaOf = governing();
  const files = logicalFiles(dir).filter((f) => !SKIP.test(f)).sort().flatMap((file) => {
    const g = schemaOf(file);
    return g && g.form === "json" ? [{ file, type: g.record, schema: schemaNameOf(g.schema) }] : [];
  });
  const invalid = new Set((yield* checkRecords(dir)).findings.map((f) => f.file));
  const lines: Entry[] = yield* entriesEffect(dir);
  const judged = yield* Effect.tryPromise({ try: () => freshness(dir), catch: (cause) => new CannotRun({ message: `freshness: ${cause instanceof Error ? cause.message : String(cause)}`, cause }) });
  const fresh = new Map(judged.items.map((i) => [i.path, i.state === "fresh"]));
  // The cross-file checks name each file as `<venture>/<file>`; "." keeps the logical path after it.
  const shared = yield* sharedInputs;
  const problems = [
    ...derivationProblems(yield* recordsOf(dir, ".")).errors,
    ...authorshipProblems(yield* authorshipOf(dir, ".", shared)).errors,
  ];
  const findings = against(problems, ".");
  const declared: Record<string, Declared> = {};
  const records: RecordFacts[] = [];
  for (const { file, type, schema } of files) {
    declared[type] ??= declaredOf(readSchema(schema));
    const bytes = yield* fs.readBytes(ventureFile(dir, file)).pipe(Effect.orElseSucceed(() => null));
    const hash = bytes ? sha(bytes) : "";
    let body: unknown = null;
    try { body = bytes ? JSON.parse(bytes.toString("utf8")) : null; } catch { body = null; }
    const last = [...lines].reverse().find((l) => l.entity === file && SETTLES.has(l.activity));
    records.push({
      file, type, body,
      valid: bytes !== null && !invalid.has(file),
      evidenced: supporting(isObject(body) ? body.evidence : undefined, file).length > 0 || personBacked(file, hash, lines) !== null,
      proof: bytes ? (proofOfFile(type, file, hash, lines).state as RecordFacts["proof"]) : "unrecorded",
      blob: bytes ? yield* hasBlobEffect(dir, hash) : false,
      writer: last ? (last.agent?.kind === "person" ? "person" : "agent") : null,
      confidence: last && typeof last.confidence === "number" ? last.confidence : null,
      fresh: fresh.get(file) ?? null,
      findings: CONSISTENCY_SCOPE.has(type) ? findings.get(file) ?? [] : null,
    });
  }
  return { venture, records, declared };
});

const pct = (r: Ratio): string => (r.x === null ? "  -  " : `${Math.round(r.x * 100)}%`.padStart(5));
const SHORT: Record<MeasureId, string> = { accuracy: "acc", completeness: "comp", consistency: "cons", credibility: "cred", currentness: "curr", compliance: "compl", traceability: "trace" };

/** The report as text: one row per record type, then the business, then what is not built. Pure. */
export function formatReport(q: QualityReport): string {
  const width = Math.max(12, ...q.types.map((t) => t.type.length));
  const head = `${"record type".padEnd(width)}  ${"n".padStart(4)}  ${MEASURES.map((m) => SHORT[m].padStart(5)).join(" ")}`;
  const row = (name: string, n: number, r: Ratios) => `${name.padEnd(width)}  ${String(n).padStart(4)}  ${MEASURES.map((m) => pct(r[m])).join(" ")}`;
  const out = [`Data quality of ${q.venture} by ISO/IEC 25012 (${q.standard}), measured after ISO/IEC 25024 (${q.measures_standard})`, "", head];
  for (const t of q.types) out.push(row(t.type, t.records, t.ratios));
  out.push("-".repeat(head.length), row("business", q.business.records, q.business.ratios), "");
  for (const m of q.measures) {
    const r = q.business.ratios[m.id];
    out.push(`${m.name.padEnd(13)} ${r.a}/${r.b} ${m.unit}s${r.x === null ? "" : ` (${Math.round(r.x * 100)}%)`}: ${m.counts}`);
  }
  out.push(`  ${q.business.with_blob} traced records also have their bytes in the blob store; agents' mean confidence on what they wrote last: ${q.business.agent_confidence === null ? "none given" : q.business.agent_confidence.toFixed(2)}`);
  const holed = q.types.filter((t) => t.holes.length);
  if (holed.length) out.push("", `Holes (declared fields no record of the type fills) in ${holed.length} of ${q.types.length} record types, e.g. ${holed.slice(0, 3).map((t) => `${t.type}: ${t.holes.slice(0, 4).join(", ")}`).join("; ")}`);
  out.push("", `Not built (${q.not_built.length} of ${q.measures.length + q.not_built.length}):`);
  for (const n of q.not_built) out.push(`  ${n.name} (${n.point_of_view}): ${n.why}`);
  return out.join("\n");
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  const dir = args.find((a) => !a.startsWith("--"));
  if (!dir) { console.error("usage: node packages/naive/src/engine/data-quality.ts <venture dir> [--json]"); process.exit(2); }
  await runMain(Effect.map(qualityFacts(dir), (facts) => {
    const q = qualityReport(facts, readModel());
    console.log(args.includes("--json") ? JSON.stringify(q, null, 2) : formatReport(q));
  }));
}
