// Tests the document elements check (EE-283): the shipped registries pass, and each rule breaks on a copy.
//   node packages/naive/src/checks/check-elements-test.ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { elementErrors, fieldsRead, type Context } from "./check-elements.ts";
import { recordPaths, recordTypesOf } from "../engine/document-sources.ts";
import { readDataModel, recordPath } from "../records/index.ts";
import type { DocumentCatalog, DocumentElements } from "../records/types/records.d.ts";

const repo = new URL("../../../..", import.meta.url).pathname;
const read = (f: string): unknown => JSON.parse(readFileSync(join(repo, f), "utf8"));
let fails = 0;
const t = (name: string, ok: unknown) => { console.log(`${ok ? "pass" : "FAIL"}  ${name}`); if (!ok) fails++; };

const strategy = read("packages/naive/src/functions/strategy/elements.json") as DocumentElements;
const model = readDataModel();
const ctx: Context = {
  functions: new Map((read("packages/naive/src/functions/departments.json") as { departments: { id: string; apqc: { id: string } }[] }).departments.map((d) => [d.id, d.apqc.id])),
  schemas: new Map(model.records.filter((r) => r.schema).map((r) => [r.id, JSON.parse(readFileSync(recordPath(r.schema as string), "utf8")) as object])),
  kinds: new Map((read("packages/naive/src/functions/documents.json") as DocumentCatalog).kinds.map((k) => [k.id, k.sections])),
  typesOf: (from) => recordTypesOf(from, recordPaths(model.records)),
};
type Sec = DocumentCatalog["kinds"][number]["sections"][number];
/** The context with one kind's sections changed. */
const withSections = (id: string, change: (s: Sec[]) => Sec[]): Context => ({ ...ctx, kinds: new Map([...ctx.kinds].map(([k, s]) => [k, k === id ? change(structuredClone([...s])) : s])) });
const copy = (): DocumentElements => structuredClone(strategy);
const has = (errs: string[], part: string) => errs.some((e) => e.includes(part));

t("the strategy registry passes", elementErrors(strategy, "strategy", ctx).length === 0);
t("every one of the 29 elements is used by a document", strategy.elements.length === 29 && strategy.documents.length === 8);

let c = copy(); t("a registry in another function's folder fails", has(elementErrors(c, "products", ctx), "is not the folder"));
c = copy(); c.apqc = "2.0"; t("an apqc that is not the function's category fails", has(elementErrors(c, "strategy", ctx), "APQC category"));
c = copy(); c.elements.push({ ...c.elements[0] }); t("an element listed twice fails", has(elementErrors(c, "strategy", ctx), "listed twice"));
c = copy(); c.elements[1].home.record = "no-such-record"; t("a home that is no record type fails", has(elementErrors(c, "strategy", ctx), "is not a record type"));
c = copy(); c.elements[1].home.fields = ["no_such_field"]; t("a field the schema lacks fails", has(elementErrors(c, "strategy", ctx), "has no field no_such_field"));
c = copy(); c.elements[1].home.fields = ["statement."]; t("a home that is not a field path fails", has(elementErrors(c, "strategy", ctx), "is not a field path"));
c = copy(); c.elements[1].home.fields = ["serves[].nope"]; t("a home naming a field of a list's items the schema lacks fails", has(elementErrors(c, "strategy", ctx), "has no field serves[].nope"));
c = copy(); c.elements[2].home = { record: "mission", fields: ["statement"] }; t("two elements with one home fails", has(elementErrors(c, "strategy", ctx), "is the home of both E2 and E3"));
c = copy(); c.documents[0].elements.push("E99"); t("a document naming a missing element fails", has(elementErrors(c, "strategy", ctx), "names E99"));
c = copy(); c.documents[0].kind = "no-such-kind"; t("a kind the catalog lacks fails", has(elementErrors(c, "strategy", ctx), "kind no-such-kind"));
c = copy(); c.documents = c.documents.map((d) => ({ ...d, elements: d.elements.filter((e) => e !== "E16") })); t("an element no document uses fails", has(elementErrors(c, "strategy", ctx), "E16 (Key partners) is used by no document"));


// Every section names one registry field, and every element of a document is read by a section of its kind.
t("a column reads under its items, and a ^ column from the record an item sits in",
  fieldsRead({ id: "m", title: "M", from: "foundation/initiatives/*.json", as: "table", items: "milestones", columns: [{ title: "I", field: "^name" }, { title: "M", field: "name" }] }).join() === "name,milestones[].name");
let k = withSections("one-pager", (s) => [...s, { id: "old", title: "Old", from: "venture.json", field: "core.promise" }]);
t("a section reading a field no element homes fails", has(elementErrors(strategy, "strategy", k), "one-pager section old reads venture core.promise, which no element of the registry homes"));
k = withSections("swot", (s) => [...s, { id: "all", title: "All", from: "foundation/swot.json" }]);
t("a section reading the whole of a homed record fails", has(elementErrors(strategy, "strategy", k), "swot section all reads the whole of swot"));
k = withSections("swot", (s) => s.filter((x) => x.id !== "threats"));
t("an element of a document no section reads fails", has(elementErrors(strategy, "strategy", k), "no section of swot reads element E24 (Threats)"));
k = withSections("swot", (s) => [...s, { id: "people", title: "People", from: "people/people.json", as: "table", items: "people", columns: [{ title: "Name", field: "name" }] }]);
t("a section reading a record type no element homes is another function's, and passes", elementErrors(strategy, "strategy", k).length === 0);

console.log(fails ? `${fails} failed` : "document elements check: all pass");
process.exitCode = fails ? 1 : 0;
