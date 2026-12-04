// Tests the element anatomy check (EE-302): the shipped parts and profiles pass, and each rule breaks on a copy.
//   node packages/naive/src/checks/check-anatomy-test.ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { anatomyErrors, completeErrors, frameworkCells, schemaErrors, PARTS, PROFILES } from "./check-anatomy.ts";
import { cellOf, type Cell, type Level } from "../engine/anatomy/cells.ts";
import { draft, ruleId } from "../engine/generators/anatomy-profiles.ts";
import type { AnatomyParts, AnatomyProfiles } from "../records/types/records.d.ts";

const repo = new URL("../../../..", import.meta.url).pathname;
const read = (f: string): unknown => JSON.parse(readFileSync(join(repo, f), "utf8"));
let fails = 0;
const t = (name: string, ok: unknown) => { console.log(`${ok ? "pass" : "FAIL"}  ${name}`); if (!ok) fails++; };

const parts = read(PARTS) as AnatomyParts, profiles = read(PROFILES) as AnatomyProfiles;
const cp = () => structuredClone(parts), cr = () => structuredClone(profiles);
const has = (errs: string[], s: string) => errs.some((e) => e.includes(s));
const rule = (pr: AnatomyProfiles, id: string) => pr.rules.find((r) => r.id === id) as AnatomyProfiles["rules"][number];

t("the parts file matches its schema", schemaErrors("anatomy-parts.schema.json", parts).length === 0);
t("the profiles file matches its schema", schemaErrors("anatomy-profiles.schema.json", profiles).length === 0);
t("the shipped parts and profiles pass", anatomyErrors(parts, profiles).length === 0);
t("24 parts in 8 groups", parts.parts.length === 24 && parts.groups.length === 8);

// Schema rules.
let p = cp(); (p.parts[0] as { extra?: number }).extra = 1; t("a field the schema lacks fails", schemaErrors("anatomy-parts.schema.json", p).length > 0);
p = cp(); p.parts[2].edges = ["Measures"]; t("an edge that is not kebab case fails", schemaErrors("anatomy-parts.schema.json", p).length > 0);
p = cp(); p.parts[2].nodes = ["measure_kind"]; t("a node kind that is not kebab case fails", schemaErrors("anatomy-parts.schema.json", p).length > 0);
let r = cr(); (r.rules[0] as { outcome: string }).outcome = "maybe"; t("an outcome outside the enum fails", schemaErrors("anatomy-profiles.schema.json", r).length > 0);
r = cr(); (r.rules[0] as { performers: string[] }).performers = ["robot"]; t("a performer outside the enum fails", schemaErrors("anatomy-profiles.schema.json", r).length > 0);
r = cr(); r.rules[0].levels = [6]; t("a level outside 1 to 5 fails", schemaErrors("anatomy-profiles.schema.json", r).length > 0);

// Ids listed twice.
p = cp(); p.groups.push({ ...p.groups[0] }); t("a group listed twice fails", has(anatomyErrors(p, profiles), "group identity is listed twice"));
p = cp(); p.parts.push({ ...p.parts[0] }); t("a part listed twice fails", has(anatomyErrors(p, profiles), "part identity is listed twice"));
r = cr(); r.rules.push({ ...r.rules[0], levels: [...r.rules[0].levels] }); t("a rule listed twice fails", has(anatomyErrors(parts, r), "rule identity.1-2-3-4-5 is listed twice"));

// Groups.
p = cp(); p.parts[0].group = "nowhere"; t("a part whose group is not listed fails", has(anatomyErrors(p, profiles), "part identity: group nowhere is not a listed group"));
p = cp(); p.groups.push({ id: "spare", name: "Spare" }); t("a group no part uses fails", has(anatomyErrors(p, profiles), "group spare is used by no part"));

// Rules against the catalog and the profiles' own lists.
r = cr(); r.rules.push({ id: "ghost.1-2-3-4-5", part: "ghost", levels: [1, 2, 3, 4, 5], performers: ["agent", "person"], outcome: "required", why: "x" });
t("a rule naming a part that does not exist fails", has(anatomyErrors(parts, r), "rule ghost.1-2-3-4-5: part ghost is not in anatomy-parts.json"));
r = cr(); r.levels = [1, 2, 3, 4]; t("a rule level outside the profiles' levels fails", has(anatomyErrors(parts, r), "level 5 is not one of the profiles' levels"));
r = cr(); r.performers = ["agent"]; t("a rule performer outside the profiles' performers fails", has(anatomyErrors(parts, r), "performer person is not one of the profiles' performers"));
r = cr(); r.outcomes = ["required", "inherited", "not-at-level"]; t("a rule outcome outside the profiles' outcomes fails", has(anatomyErrors(parts, r), "outcome person-performs is not one of the profiles' outcomes"));

// Derived ids.
r = cr(); rule(r, "purpose.4-5").id = "purpose.activity"; t("an invented rule id fails", has(anatomyErrors(parts, r), "rule purpose.activity: its id must be purpose.4-5"));
r = cr(); rule(r, "workers.4.agent").id = "workers.4"; t("a one-performer rule without its performer in the id fails", has(anatomyErrors(parts, r), "its id must be workers.4.agent"));
t("ruleId sorts levels and adds a lone performer", ruleId({ part: "x", levels: [3, 1], performers: ["person"] }) === "x.1-3.person" && ruleId({ part: "x", levels: [2], performers: ["agent", "person"] }) === "x.2");

// The coverage table.
r = cr(); r.rules = r.rules.filter((x) => x.id !== "outcome.5"); t("a part, level and performer no rule covers fails", has(anatomyErrors(parts, r), "part outcome, level 5, performer agent: uncovered"));
r = cr(); rule(r, "workers.5.agent").performers = ["agent", "person"]; rule(r, "workers.5.agent").id = "workers.5";
t("a part, level and performer two rules cover fails, naming both", has(anatomyErrors(parts, r), "part workers, level 5, performer person: covered twice, by workers.4-5.person and workers.5"));
r = cr(); r.rules = r.rules.filter((x) => x.part !== "external-links"); t("a part with no rules is uncovered at every level", anatomyErrors(parts, r).filter((e) => e.includes("part external-links")).length === 10);

// The generator derives ids and drafts a file that passes.
const g = draft({ ...profiles, rules: profiles.rules.map(({ id: _id, ...rest }) => rest) });
t("the generator derives every rule id the shipped profiles carry", g.ok && JSON.stringify((g as { draft: AnatomyProfiles }).draft.rules.map((x) => x.id)) === JSON.stringify(profiles.rules.map((x) => x.id)));

// Completeness (EE-302). grade and complete decide it. A copy with one cell short of verified names that cell.
const asCell = (cell: Cell | { _tag: string }): Cell => {
  if ("_tag" in cell) throw new Error("expected a cell");
  return cell;
};
const verifiedCells = (element: string, level: Level): Cell[] => parts.parts.map((part) => asCell(cellOf({
  element, level, performer: "agent", part: part.id, layer: "framework", members: [{ id: part.id, state: "verified" }], profiles,
})));
const sound = verifiedCells("3.5.1.6", 4);
t("verified members on the shipped profiles grade complete", completeErrors([{ element: "3.5.1.6", cells: sound }]).length === 0);
const copy = structuredClone(sound);
const identityAt = copy.findIndex((cell) => cell.part === "identity");
const identity = copy[identityAt];
if (!identity || identity.state === "not-applicable") throw new Error("identity is required at level 4 for an agent");
copy[identityAt] = { ...identity, state: "declared" };
const named = completeErrors([{ element: "3.5.1.6", cells: copy }]);
t("a copy that breaks one cell names that cell", named.length === 1 && named[0] === "element 3.5.1.6: cell identity on the framework layer is declared, so the grade is declared");
t("the untouched profiles still pass", anatomyErrors(parts, profiles).length === 0);
const absent = frameworkCells("1.0", 1, parts, profiles);
t("a required cell with no members is named absent", absent.errors.length === 0 && completeErrors([{ element: "1.0", cells: absent.cells }]).includes("element 1.0: cell identity on the framework layer is absent, so the grade is absent"));

const cli = (args: string[]) => spawnSync(process.execPath, [join(repo, "packages/naive/src/checks/check-anatomy.ts"), ...args], { encoding: "utf8", maxBuffer: 32 * 1024 * 1024 });
const plain = cli([]);
t("the check passes without --complete", plain.status === 0);
const full = cli(["--complete"]);
t("--complete on the shipped elements names an absent identity cell", full.status === 1 && full.stderr.includes("element 1.0: cell identity on the framework layer is absent"));

console.log(fails ? `${fails} failed` : "element anatomy check: all pass");
process.exitCode = fails ? 1 : 0;
