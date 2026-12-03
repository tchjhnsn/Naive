// Tests the one document to record resolver (document-sources.ts): what a section reads, which paths of a business a
// `from` reads, and which record types of the data model it reads.
//
//   node packages/naive/src/engine/document-sources-test.ts
//
// The last case is the reason the resolver exists: every section of the shipped catalog resolves to the same record
// types under the rule the element graph used and the rule check-documents used, so the one rule replaces both.

import { catalog } from "./documents.ts";
import { gathered, kindRecordTypes, passagePath, readsOf, reads, recordPaths, recordTypesOf, sourceOf } from "./document-sources.ts";
import { globRegExp, readDataModel, venturePaths } from "../records/index.ts";

let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 900)}`}`); if (!ok) failed++; };

// What a section reads.
t("a bound section reads its from", JSON.stringify(sourceOf({ from: "foundation/problem.json" }, "memo")) === JSON.stringify({ from: "foundation/problem.json", gathers: false, passage: false }), sourceOf({ from: "foundation/problem.json" }, "memo"));
t("a from with a * gathers", sourceOf({ from: "service-delivery/offers/*.json" }, "memo")?.gathers === true);
t("a hole reads the document's own passages", JSON.stringify(sourceOf({ hole: "the market's size" }, "memo")) === JSON.stringify({ from: "documents/memo.md", gathers: false, passage: true }));
t("a written section reads the same passages", sourceOf({ write: "say what changed" }, "memo")?.from === passagePath("memo"));
t("a section with no from, hole or write reads nothing", sourceOf({}, "memo") === null);

// Which paths of a business a from reads.
t("a plain from reads exactly its path", reads("foundation/problem.json", "foundation/problem.json") && !reads("foundation/problem.json", "foundation/problems.json"));
t("a * reads the records of its folder and nothing below it", reads("money/*.json", "money/card.json") && !reads("money/*.json", "money/old/card.json"));
t("a * never gathers a summary that sits beside the records", !reads("money/*.json", "money/_summary.json") && !gathered("money/_summary.json") && gathered("money/card.json") && !gathered("_summary.json"));
t("a plain from still reads a path a _ starts, because nothing was gathered", reads("money/_summary.json", "money/_summary.json"));
t("a * in the middle of a name reads only the names around it", reads("decisions/*.decision.json", "decisions/d1.decision.json") && !reads("decisions/*.decision.json", "decisions/d1.json"));
t("readsOf keeps the order it was given", JSON.stringify(readsOf("money/*.json", ["money/b.json", "money/_summary.json", "money/a.json", "other/c.json"])) === JSON.stringify(["money/b.json", "money/a.json"]));

// Which record types of the data model a from reads.
const types = recordPaths();
t("a from reads the record type whose path it names", recordTypesOf("foundation/problem.json", types).includes("validation-problem"), recordTypesOf("foundation/problem.json", types));
t("a from no record type names reads none", recordTypesOf("nowhere/at/all.json", types).length === 0);
t("the record types are sorted and each named once", recordTypesOf("decisions/*.decision.json", types).every((id, i, all) => i === 0 || all[i - 1] < id));

const c = catalog();
const byKind = kindRecordTypes(c, types);
t("every document kind of the catalog has an entry", c.kinds.every((k) => Array.isArray(byKind[k.id])), Object.keys(byKind).length);
t("a kind reads the record types its bound sections read", c.kinds.every((k) => k.sections.every((s) => s.from === undefined || recordTypesOf(s.from, types).every((id) => byKind[k.id].includes(id)))));
t("a hole adds no record type", (() => {
  const holes = c.kinds.filter((k) => k.sections.every((s) => s.from === undefined));
  return holes.every((k) => byKind[k.id].length === 0);
})());

// The one rule gives what both rules it replaces gave, over every path the shipped catalog names.
const literal = (from: string): string[] => types.filter((x) => x.paths.some((p) => globRegExp(p).test(from))).map((x) => x.id).sort();
const froms = new Set<string>([
  ...c.kinds.flatMap((k) => k.sections.flatMap((s) => (s.from === undefined ? [] : [s.from]))),
  ...c.ladder.rungs.flatMap((r) => r.requires?.records ?? []),
]);
const drift = [...froms].filter((f) => JSON.stringify(recordTypesOf(f, types)) !== JSON.stringify(literal(f)));
t(`the one rule agrees with the rule check-documents used, on all ${froms.size} paths the catalog names`, drift.length === 0, drift);
t("every path the catalog names reads at least one record type", [...froms].every((f) => recordTypesOf(f, types).length > 0), [...froms].filter((f) => !recordTypesOf(f, types).length));
t("a record type with no venture path is left out", recordPaths(readDataModel().records).length === readDataModel().records.filter((r) => venturePaths(r).length).length);

console.log(failed ? `${failed} failed` : "all passed");
process.exitCode = failed ? 1 : 0;
