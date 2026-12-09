// Tests the element anatomy records (EE-302): strategy's category and process groups read built on all
// seven parts, and each new edge of a cell breaks on a copy.
//   node packages/naive/src/checks/check-element-anatomy-test.ts
import { runSync } from "../core/effect/run.ts";
import { cellsOf, loadAnatomy, missingRecords, recordErrors, type AnatomyRow, type CellWorld } from "../engine/element-anatomy.ts";
import { checkElementAnatomy, schemaErrors } from "./check-element-anatomy.ts";
import type { ElementAnatomy } from "../records/types/records.d.ts";

let fails = 0;
const t = (name: string, ok: unknown) => { console.log(`${ok ? "pass" : "FAIL"}  ${name}`); if (!ok) fails++; };
const has = (errs: string[], s: string) => errs.some((e) => e.includes(s));

const loaded = runSync(loadAnatomy);
const strategy = ["1.0", "1.1", "1.2", "1.3", "1.4"];
const row = (id: string) => loaded.rows.find((r) => r.record.element === id) as AnatomyRow;
const built = (record: ElementAnatomy, world: CellWorld = loaded.world) => cellsOf(record, world).every((c) => c.state === "built");
const copy = (id: string): ElementAnatomy => structuredClone(row(id).record);

t("the check passes on the shipped records", runSync(checkElementAnatomy).length === 0);
for (const id of strategy) {
  t(`${id} matches its schema`, schemaErrors(row(id).record).length === 0);
  t(`${id} seven cells read built`, built(row(id).record) && cellsOf(row(id).record, loaded.world).length === 7);
}

const world = loaded.world;
const errorsOf = (record: ElementAnatomy, path = row(record.element).path, w: CellWorld = world) =>
  recordErrors([{ path, record }], loaded.pcf, loaded.departments, w);

let rec = copy("1.0"); rec.purpose = "";
t("an empty purpose reads absent", cellsOf(rec, world).find((c) => c.part === "purpose")?.state === "absent");

rec = copy("1.1"); rec.outcome = " ";
t("a blank outcome reads absent", cellsOf(rec, world).find((c) => c.part === "outcome")?.state === "absent");

rec = copy("1.2"); rec.service_offered = "";
t("an empty service reads absent", cellsOf(rec, world).find((c) => c.part === "service-offered")?.state === "absent");

rec = copy("1.4"); rec.practices = [{ name: "Missing", ref: "no/such.json" }];
t("a practice whose file is missing reads absent", cellsOf(rec, world).find((c) => c.part === "practices")?.state === "absent");
t("a practice whose file is missing fails the check", has(errorsOf(rec), "which is not a file"));

rec = copy("1.2"); rec.external_links = [{ framework: "onet", code: "00-0000.00", name: "Nobody" }];
t("an O*NET code the catalog lacks reads absent", cellsOf(rec, world).find((c) => c.part === "external-links")?.state === "absent");
t("an O*NET code the catalog lacks fails the check", has(errorsOf(rec), "does not resolve"));

rec = copy("1.3"); rec.external_links = [{ framework: "scor", code: "sP1", name: "Plan" }];
t("a framework Naive does not ship reads absent", cellsOf(rec, world).find((c) => c.part === "external-links")?.state === "absent");

rec = copy("1.1"); rec.skills = [{ id: "no-such-skill", fact: "This skill is not a file." }];
t("a skill with no file reads absent", cellsOf(rec, world).find((c) => c.part === "skills")?.state === "absent");
t("a skill with no file fails the check", has(errorsOf(rec), "has no SKILL.md"));

rec = copy("1.0"); rec.controls = rec.controls.map((c) => ({ ...c, state: "not-built" }));
t("no built control reads absent", cellsOf(rec, world).find((c) => c.part === "controls")?.state === "absent");
t("a control state the catalog disagrees with fails", has(errorsOf(rec), "control router says not-built"));

rec = copy("1.0"); rec.element = "1.9";
t("an element the PCF lacks fails", has(errorsOf(rec, "packages/naive/src/functions/strategy/anatomy/1.9.json"), "is not in pcf.json"));

rec = copy("1.0"); rec.name = "Something else";
t("a name that is not the PCF name fails", has(errorsOf(rec), "name is not the PCF name"));

rec = copy("1.1"); rec.function = "finance";
t("a function that does not own the element fails", has(errorsOf(rec, "packages/naive/src/functions/finance/anatomy/1.1.json"), "does not own the element"));

rec = copy("1.0"); rec.provenance = { ...rec.provenance, decision: "EE-1" };
t("a draft that does not cite EE-302 fails", has(errorsOf(rec), "not EE-302"));

const extra: ElementAnatomy = copy("1.2");
t("the same element in two files fails", has(recordErrors([row("1.2"), { path: "packages/naive/src/functions/strategy/anatomy/also.json", record: extra }], loaded.pcf, loaded.departments, world), "is also in"));

t("every function's category and process groups have a record", missingRecords(loaded.rows, loaded.pcf, loaded.departments).length === 0);
const without = loaded.rows.filter((r) => r.record.element !== "9.3");
const gone = missingRecords(without, loaded.pcf, loaded.departments);
t("a missing process group record is named", gone.length === 1 && gone[0].includes("has no element-anatomy record for 9.3"));
t("a function with no records is named element by element", missingRecords([], loaded.pcf, loaded.departments).length === loaded.rows.length);

if (fails) { console.error(`${fails} failed`); process.exit(1); }
console.log("element anatomy records: every function's records read built, and each broken copy fails.");
