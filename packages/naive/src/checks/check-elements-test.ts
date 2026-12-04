// Tests the document elements check (EE-283): the shipped registries pass, and each rule breaks on a copy.
//   node packages/naive/src/checks/check-elements-test.ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { elementErrors, type Context } from "./check-elements.ts";
import { readDataModel, recordPath } from "../records/index.ts";
import type { DocumentElements } from "../records/types/records.d.ts";

const repo = new URL("../../../..", import.meta.url).pathname;
const read = (f: string): unknown => JSON.parse(readFileSync(join(repo, f), "utf8"));
let fails = 0;
const t = (name: string, ok: unknown) => { console.log(`${ok ? "pass" : "FAIL"}  ${name}`); if (!ok) fails++; };

const strategy = read("packages/naive/src/functions/strategy/elements.json") as DocumentElements;
const model = readDataModel();
const ctx: Context = {
  functions: new Map((read("packages/naive/src/functions/departments.json") as { departments: { id: string; apqc: { id: string } }[] }).departments.map((d) => [d.id, d.apqc.id])),
  schemas: new Map(model.records.filter((r) => r.schema).map((r) => [r.id, JSON.parse(readFileSync(recordPath(r.schema as string), "utf8")) as object])),
  kinds: new Set((read("packages/naive/src/functions/documents.json") as { kinds: { id: string }[] }).kinds.map((k) => k.id)),
};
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

console.log(fails ? `${fails} failed` : "document elements check: all pass");
process.exitCode = fails ? 1 : 0;
