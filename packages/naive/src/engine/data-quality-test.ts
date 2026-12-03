#!/usr/bin/env node
// Tests the data quality measures (EE-294). The pure measures run on facts made here, so each condition is seen to
// move its ratio and nothing else; the model check runs on broken copies of the committed model; and the whole report
// runs on the coaching example business and on a copy of it with a goal edited outside the router into a status its
// schema refuses, through the command a person runs.
//
//   node packages/naive/src/engine/data-quality-test.ts

import { spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { countsOf, declaredOf, filled, MEASURES, qualityReport, readModel, type QualityFacts, type QualityReport, type RecordFacts } from "./data-quality.ts";
import { ISO_25012, modelProblems } from "../checks/check-data-quality.ts";

const CMD = new URL("./data-quality.ts", import.meta.url).pathname;
const EXAMPLE = new URL("../records/examples/coaching/ventures/steadfast", import.meta.url).pathname;
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };

const good: RecordFacts = { file: "foundation/goals/g1.json", type: "goal", body: { id: "g1", statement: "Ship", owner: "p" }, valid: true, evidenced: true,
  proof: "proven", blob: true, writer: "person", confidence: null, fresh: true, findings: [] };
const declared = { goal: { fields: ["id", "statement", "owner", "due"], required: ["id", "statement"] } };
const facts = (records: RecordFacts[]): QualityFacts => ({ venture: "t", records, declared });
const model = readModel();
const report = (records: RecordFacts[]): QualityReport => qualityReport(facts(records), model);

// --- pure measures ---
t("filled: missing, null, empty string, empty list and empty object are not filled; zero and false are", !filled(undefined) && !filled(null) && !filled(" ") && !filled([]) && !filled({}) && filled(0) && filled(false));
t("declaredOf reads the top-level properties and required", JSON.stringify(declaredOf({ properties: { a: {}, b: {} }, required: ["a"] })) === JSON.stringify({ fields: ["a", "b"], required: ["a"] }));
const c = countsOf(good, declared.goal);
t("a sound record counts in every record measure, and fills 3 of 4 declared fields", MEASURES.filter((m) => m !== "completeness").every((m) => c[m].a === 1 && c[m].b === 1) && c.completeness.a === 3 && c.completeness.b === 4, c);
const flips: [keyof RecordFacts, unknown, (typeof MEASURES)[number]][] = [
  ["evidenced", false, "accuracy"], ["valid", false, "compliance"], ["proof", "changed", "traceability"], ["proof", "unrecorded", "traceability"],
  ["writer", "agent", "credibility"], ["fresh", false, "currentness"], ["findings", ["./x: broken"], "consistency"],
];
for (const [field, value, measure] of flips) {
  const n = countsOf({ ...good, [field]: value }, declared.goal);
  t(`${field} = ${JSON.stringify(value)} lowers ${measure} alone`, n[measure].a === 0 && n[measure].b === 1 && MEASURES.filter((m) => m !== measure && m !== "completeness").every((m) => n[m].a === 1), n);
}
const out = countsOf({ ...good, findings: null, fresh: null, writer: null }, declared.goal);
t("out of scope is not counted: consistency for a type no cross-file check reads, currentness freshness does not judge, credibility with no line", out.consistency.b === 0 && out.currentness.b === 0 && out.credibility.b === 0);
t("adopted (a person's baseline) counts as traced", countsOf({ ...good, proof: "adopted" }, declared.goal).traceability.a === 1);

const r = report([good, { ...good, file: "foundation/goals/g2.json", body: { id: "g2", statement: "", owner: "p" }, writer: "agent", confidence: 0.6, evidenced: false }]);
const goal = r.types.find((x) => x.type === "goal");
t("per type: a ratio is items over scope", goal?.ratios.accuracy.a === 1 && goal.ratios.accuracy.b === 2 && goal.ratios.accuracy.x === 0.5 && goal.ratios.completeness.a === 5 && goal.ratios.completeness.b === 8, goal);
t("per type: a declared field no record fills is a hole", JSON.stringify(goal?.holes) === JSON.stringify(["due"]), goal?.holes);
t("agents' confidence is the mean of what they gave on the records they wrote last", goal?.agent_confidence === 0.6);
t("a record that fails a measure is listed with the measures it fails", JSON.stringify(r.records.find((x) => x.file.endsWith("g2.json"))?.fails) === JSON.stringify(["accuracy", "completeness", "credibility"]), r.records);
const two = qualityReport({ venture: "t", declared: { ...declared, bug: { fields: ["id"], required: ["id"] } },
  records: [good, { ...good, type: "bug", file: "product/bugs/b1.json", body: { id: "b1" }, evidenced: false }, { ...good, type: "bug", file: "product/bugs/b2.json", body: { id: "b2" }, evidenced: false }] }, model);
t("the business ratio is the sum of items over the sum of scope, not the mean of the types (1 of 3, not 50%)", two.business.ratios.accuracy.a === 1 && two.business.ratios.accuracy.b === 3, two.business.ratios.accuracy);
t("a measure with nothing in scope has no ratio", report([]).business.ratios.accuracy.x === null);
t("the report lists the 7 built measures and the 8 not built, each not built with why", r.measures.length === 7 && r.not_built.length === 8 && r.not_built.every((n) => n.why.length > 0));

// --- the model against the standard and the code ---
const refs = new Set([model.standard, model.measures_standard]);
const ok = () => true;
t("the committed model holds", modelProblems(model, refs, MEASURES, ok).length === 0, modelProblems(model, refs, MEASURES, ok));
t("the model holds the standard's 15, under their points of view", Object.keys(ISO_25012).length === 15 && model.characteristics.length === 15);
const drop = { ...model, characteristics: model.characteristics.filter((x) => x.id !== "precision") };
t("a characteristic missing is refused", modelProblems(drop, refs, MEASURES, ok).some((e) => e.includes("precision is missing")));
const moved = { ...model, characteristics: model.characteristics.map((x) => (x.id === "accuracy" ? { ...x, point_of_view: "system-dependent" as const } : x)) };
t("a characteristic under the wrong point of view is refused", modelProblems(moved, refs, MEASURES, ok).some((e) => e.includes("accuracy is inherent")));
const invented = { ...model, characteristics: [...model.characteristics, { ...model.characteristics[0], id: "beauty" }] };
t("a characteristic the standard lacks is refused", modelProblems(invented, refs, MEASURES, ok).some((e) => e.includes("beauty is not a characteristic")));
t("a built measure the code does not measure is refused", modelProblems(model, refs, MEASURES.filter((m) => m !== "accuracy"), ok).some((e) => e.includes("accuracy is marked built")));
t("a measure the code builds that the model marks not built is refused", modelProblems(model, refs, [...MEASURES, "precision"], ok).some((e) => e.includes("measures precision")));
t("a reference the layers lack is refused", modelProblems(model, new Set(), MEASURES, ok).some((e) => e.includes("is not a reference id")));
t("code that is not in the repository is refused", modelProblems(model, refs, MEASURES, () => false).some((e) => e.includes("which is not in the repository")));

// --- the command, on the coaching example and on a copy made worse ---
const run = (dir: string) => spawnSync("node", [CMD, dir, "--json"], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
const ex = run(EXAMPLE);
const q = ex.status === 0 ? JSON.parse(ex.stdout) as QualityReport : null;
t("the coaching example: every record is valid against its schema and traced, completeness is measured over declared fields", q !== null && q.business.ratios.compliance.x === 1 && q.business.ratios.completeness.b > q.business.records && q.business.records > 100, q?.business ?? ex.stderr);
t("the coaching example: consistency is measured only over the types the cross-file checks read", q !== null && q.types.filter((x) => x.ratios.consistency.b > 0).every((x) => ["goal", "requirement", "product-capability", "bet", "pre-registration", "exit-criteria", "product", "artifact"].includes(x.type)), q?.types.filter((x) => x.ratios.consistency.b > 0).map((x) => x.type));

const tmp = mkdtempSync(join(tmpdir(), "data-quality-test-"));
const copy = join(tmp, "steadfast");
cpSync(EXAMPLE, copy, { recursive: true });
const goalFile = "foundation/goals/first-ten.json";
const before = q?.types.find((x) => x.type === "goal");
// Edited outside the router (traceability, accuracy), with a schema error (compliance).
const g = JSON.parse(readFileSync(join(copy, goalFile), "utf8")) as Record<string, unknown>;
writeFileSync(join(copy, goalFile), JSON.stringify({ ...g, status: "not-a-status" }, null, 2) + "\n");
const worse = run(copy);
const w = worse.status === 0 ? JSON.parse(worse.stdout) as QualityReport : null;
const after = w?.types.find((x) => x.type === "goal");
t("a goal edited outside the router with a bad status: compliance, traceability and accuracy of goals each drop by one record", before !== undefined && after !== undefined
  && after.ratios.compliance.a === before.ratios.compliance.a - 1 && after.ratios.traceability.a === before.ratios.traceability.a - 1 && after.ratios.accuracy.a === before.ratios.accuracy.a - 1,
  { before: before?.ratios, after: after?.ratios, err: worse.stderr });
t("the edited goal is listed with the measures it fails", (w?.records.find((x) => x.file === goalFile)?.fails ?? []).includes("compliance"), w?.records.find((x) => x.file === goalFile));
const text = spawnSync("node", [CMD, copy], { encoding: "utf8" });
t("the text report has a row per record type, the business row and the not built list", text.status === 0 && /^goal\s+\d+/m.test(text.stdout) && /^business\s+\d+/m.test(text.stdout) && text.stdout.includes("Not built (8 of 15)"), text.stdout.slice(0, 400) + text.stderr);
const none = spawnSync("node", [CMD, tmp], { encoding: "utf8" });
t("a folder with no venture.json is refused", none.status !== 0 && none.stderr.includes("no venture.json"), none.stderr);
rmSync(tmp, { recursive: true, force: true });

console.log(failed ? `\n${failed} failed` : "\nall passed");
process.exitCode = failed ? 1 : 0;
