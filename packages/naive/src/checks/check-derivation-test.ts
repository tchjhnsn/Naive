#!/usr/bin/env node
// Breaks check-derivation on records and on venture folders made here (EE-264). A venture with no spec records
// passes, a sound chain passes, and each rule of the table fails or warns with the link named. The pure rules run
// directly on records, the whole checker on folders, and the table itself is held to the refs the data model
// declares, so the chain cannot drift from packages/naive/src/records/data-model.json.
//
//   node packages/naive/src/checks/check-derivation-test.ts

import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DERIVATION, derivationProblems, foldersOf, refsAt, stageOf, SPEC_TYPES, type SpecRecord, type SpecType } from "./check-derivation.ts";
import { readDataModel } from "../records/index.ts";

const CHECK = new URL("./check-derivation.ts", import.meta.url).pathname;
let failed = 0;
const t = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "ok  " : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 600)}`}`); if (!ok) failed++; };
const tmp = mkdtempSync(join(tmpdir(), "check-derivation-test-"));
let n = 0;

const folderOf = (type: SpecType): string => foldersOf(type)[0];
/** One record for the rules, filed where its record type's files sit. */
const spec = (type: SpecType, record: Record<string, unknown> & { id: string }, draft = false): SpecRecord =>
  ({ type, id: record.id, file: `${folderOf(type)}/${record.id}.json`, draft, record });
const problems = (records: SpecRecord[]) => derivationProblems({ venture: "v", records });
const errors = (records: SpecRecord[]) => problems(records).errors.join("\n");
const warnings = (records: SpecRecord[]) => problems(records).warnings.join("\n");

const goal = (id: string, over: Record<string, unknown> = {}) => spec("goal", { id, statement: `the goal ${id}`, kind: "venture", ...over });
const adopted = (id: string, over: Record<string, unknown> = {}) =>
  goal(id, { status: "active", status_by: "Torian", owner: "Torian", measures: [{ id: `${id}-count`, statement: "How many" }], ...over });
const need = (id: string, from: string[]) => spec("requirement", { id, statement: `requirement ${id}`, derives_from: from });
const cap = (id: string, over: Record<string, unknown> = {}) =>
  spec("product-capability", { id, name: id, product: "cli", kind: "capability", parent: "releasing", owner: `${id}-agent`, status: "building", ...over });
const bet = (id: string, over: Record<string, unknown> = {}) => spec("bet", { id, kind: "premise", statement: `the bet ${id}`, ...over });

/** A venture holding these records, run through the checker. */
function venture(records: SpecRecord[], args: string[] = []) {
  const dir = join(tmp, `v-${++n}`);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "t", name: "T", phase: "discovery" }));
  for (const r of records) {
    const file = r.draft ? join(dir, "_drafts", `${r.file.replace(/\//g, "__")}.draft`) : join(dir, r.file);
    mkdirSync(join(file, ".."), { recursive: true });
    writeFileSync(file, JSON.stringify(r.record, null, 2));
  }
  const run = spawnSync(process.execPath, [CHECK, dir, ...args], { encoding: "utf8" });
  return { status: run.status, out: run.stdout + run.stderr };
}

try {
  // The table is the one place the chain is written down, and it says only what the data model declares.
  const refs = readDataModel().records;
  const undeclared = DERIVATION.filter((l) => !(refs.find((r) => r.id === l.child)?.refs ?? []).some((ref) => ref.field === l.field && ref.to === l.parent));
  t("every link in the table is a reference the data model declares, with the same parent type", undeclared.length === 0, undeclared);
  t("every link names record types the table knows", DERIVATION.every((l) => SPEC_TYPES[l.child] && SPEC_TYPES[l.parent]));
  t("every record type in the table has a folder in a venture", (Object.keys(SPEC_TYPES) as SpecType[]).every((type) => foldersOf(type).length === 1),
    (Object.keys(SPEC_TYPES) as SpecType[]).map((type) => [type, foldersOf(type)]));

  // Reading a field: a string, an array, and the same field inside an array of objects.
  t("refsAt reads a string, an array and a field inside an array",
    refsAt({ parent: "end" }, "parent").join() === "end"
    && refsAt({ goals: ["end", "price/paying"] }, "goals").join() === "end,price/paying"
    && refsAt({ criteria: [{ serves: ["m1"] }, { serves: ["m2"] }] }, "criteria.serves").join() === "m1,m2"
    && refsAt({ parent: null }, "parent").length === 0
    && refsAt({}, "parent").length === 0);
  t("a held draft stands at proposed whatever it says", stageOf(goal("end", { status: "active" })) === "open" && stageOf(spec("goal", { id: "end", status: "active" }, true)) === "proposed");
  t("a record type with no status words of its own is always open", stageOf(need("r1", ["end"])) === "open" && stageOf(spec("requirement", { id: "r2", status: "dropped" })) === "open");

  // A sound chain.
  const sound = [adopted("end"), adopted("price", { kind: "function", parent: "end" }), need("r1", ["end"]),
    cap("releasing", { kind: "category", parent: null, status: "live", goals: ["end"] }), cap("changelog", { goals: ["end/end-count"], requirements: ["r1"] })];
  t("a sound chain has nothing to report", problems(sound).errors.length === 0 && problems(sound).warnings.length === 0, problems(sound));
  t("a venture with no spec records has nothing to report", problems([]).errors.length === 0 && problems([]).warnings.length === 0);

  // missing: a parent this venture does not have.
  const noRequirement = errors([cap("changelog", { parent: null, requirements: ["r9"] })]);
  t("a capability that meets a requirement the venture lacks fails", /meets r9, which is no requirement of this venture/.test(noRequirement), noRequirement);
  t("a capability that sits under a category the venture lacks fails",
    /sits under nope, which is no capability of this venture/.test(errors([cap("changelog", { parent: "nope" })])));
  t("a capability that serves a goal the venture lacks fails",
    /serves gone-goal, which is no goal of this venture/.test(errors([cap("changelog", { parent: null, goals: ["gone-goal"] })])));

  // gone: a parent dropped, superseded, refuted, withdrawn or retired under a child that is not.
  const dropped = errors([goal("end", { status: "dropped", status_by: "T" }), adopted("price", { kind: "function", parent: "end" })]);
  t("a goal that serves a dropped goal fails", /serves the goal end, which is dropped: nothing is left for it to serve/.test(dropped), dropped);
  const superseded = errors([goal("end", { status: "superseded", status_by: "T", superseded_by: "end-2" }), adopted("end-2"), cap("changelog", { parent: null, goals: ["end"] })]);
  t("a capability that serves a superseded goal fails, naming the successor", /serves the goal end, which is superseded: point it at end-2 or drop it/.test(superseded), superseded);
  t("a retired capability under a retired category is no finding",
    problems([cap("releasing", { kind: "category", parent: null, status: "retired", goals: ["end"] }), adopted("end"), cap("changelog", { status: "retired", goals: ["end"] })]).errors.length === 0);

  // ahead: a child past proposed whose every parent is still only proposed.
  const ahead = warnings([goal("end"), cap("changelog", { status: "live", goals: ["end"] })]);
  t("a live capability whose every goal is only proposed warns", /capability changelog serves end, which nobody has adopted yet/.test(ahead), ahead);
  t("a capability with one adopted goal is no finding",
    warnings([goal("end"), adopted("growth"), cap("changelog", { status: "live", goals: ["end", "growth"] })]).length === 0);
  t("a registered bet whose every premise is only proposed warns",
    /bet b1 rests on p1, which nobody has adopted yet/.test(warnings([bet("p1"), bet("b1", { status: "registered", premises: ["p1"] })])));
  const onDraft = [spec("goal", { id: "end", statement: "s", kind: "venture" }, true), cap("changelog", { status: "live", parent: null, goals: ["end"] })];
  t("a capability that serves a goal still held as a draft warns and does not fail",
    /serves end, which nobody has adopted yet/.test(warnings(onDraft)) && errors(onDraft).length === 0, problems(onDraft));

  // orphan: a record that should derive from something and names nothing.
  t("a capability that serves no goal warns",
    /capability changelog serves no goal: a capability serves at least one goal/.test(warnings([cap("changelog")])));
  t("a category that serves no goal is no finding", warnings([cap("releasing", { kind: "category", parent: null })]).length === 0);
  t("a product goal with no parent warns",
    /goal price serves no goal: a product or a function goal serves a venture goal/.test(warnings([adopted("price", { kind: "product" })])));
  t("a venture goal with no parent is no finding", warnings([adopted("end")]).length === 0);

  // cycle: a derivation that runs in a circle.
  const cycle = errors([goal("a", { parent: "b" }), goal("b", { parent: "a" })]);
  t("a derivation that runs in a circle fails, naming the ring", /runs in a circle: goal:(a|b) -> goal:(b|a) -> goal:(a|b)/.test(cycle), cycle);
  t("a circle is reported once", cycle.split("\n").filter((l) => l.includes("runs in a circle")).length === 1, cycle);
  t("a capability that sits under itself fails", /runs in a circle/.test(errors([cap("changelog", { parent: "changelog" })])));

  // The requirement-to-goal link is check-goals' own rule, called from here: its wording is the proof.
  const derived = errors([goal("end", { status: "dropped", status_by: "T" }), need("r1", ["end"])]);
  t("a requirement that derives from a dropped goal fails in check-goals' words", /derives from end, which was dropped: it has no live goal to serve/.test(derived), derived);
  t("a requirement that derives from nothing here warns, as check-goals has it",
    /is no goal and no goal measure of this venture/.test(warnings([need("r1", ["gone"])])));
  t("a requirement with no derives_from is no crash", problems([spec("requirement", { id: "r1" })]).errors.length === 0);

  // The checker on folders.
  const none = venture([]);
  t("a venture with no spec records passes", none.status === 0 && /ok {2}0 spec records/.test(none.out), none);
  const whole = venture(sound);
  t("a sound chain passes, counting the records and the links", whole.status === 0 && /ok {2}5 spec records in 1 venture: every one of the 8 links holds\./.test(whole.out), whole);
  const broken = venture([cap("changelog", { parent: null, requirements: ["r9"] })]);
  t("a broken link exits 1 and names the file", broken.status === 1 && /product\/capabilities\/changelog\.json: meets r9/.test(broken.out), broken);
  const warned = venture([goal("end"), cap("changelog", { status: "live", parent: null, goals: ["end"] })]);
  t("a warning alone passes", warned.status === 0 && /warning: .*nobody has adopted yet/.test(warned.out), warned);
  const draft = venture([spec("goal", { id: "end", statement: "the goal end", kind: "venture" }, true), cap("changelog", { parent: null, status: "live", goals: ["end"] })]);
  t("a goal waiting as a held draft is read, so the capability on it warns and does not fail",
    draft.status === 0 && /nobody has adopted yet/.test(draft.out) && /ok {2}2 spec records/.test(draft.out), draft);
  const json = venture([cap("changelog", { parent: null, requirements: ["r9"] })], ["--json"]);
  const parsed = JSON.parse(json.out) as { ok: boolean, errors: string[], warnings: string[], records: number, links: number };
  t("--json gives ok, the counts, the errors and the warnings",
    json.status === 1 && !parsed.ok && parsed.errors.length === 1 && parsed.records === 1 && parsed.links === DERIVATION.length, json.out.slice(0, 300));
  const missing = spawnSync(process.execPath, [CHECK, join(tmp, "not-a-venture")], { encoding: "utf8" });
  t("a folder with no venture cannot be checked", missing.status === 2 && /no venture.json/.test(missing.stdout + missing.stderr), missing.stdout + missing.stderr);
} finally { rmSync(tmp, { recursive: true, force: true }); }

if (failed) { console.log(`\n${failed} failed`); process.exit(1); }
console.log("\nall passed");
