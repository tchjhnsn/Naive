// Tests the element anatomy check (EE-302): the shipped parts and profiles pass, and each rule breaks on a copy.
//   node packages/naive/src/checks/check-anatomy-test.ts
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { cellOf, type Member } from "../engine/anatomy/cells.ts";
import { completeGaps, gapLines, membersOf } from "../engine/anatomy/query.ts";
import { buildGraph, type GraphInput } from "../engine/element-graph.ts";
import { draft, ruleId } from "../engine/generators/anatomy-profiles.ts";
import type { AnatomyParts, AnatomyProfiles } from "../records/types/records.d.ts";
import { anatomyErrors, schemaErrors, PARTS, PROFILES } from "./check-anatomy.ts";

const repo = new URL("../../../..", import.meta.url).pathname;
const read = (f: string): unknown => JSON.parse(readFileSync(join(repo, f), "utf8"));
let fails = 0;
const t = (name: string, ok: unknown, detail = "") => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok || !detail ? "" : `  ${String(detail).slice(0, 500)}`}`); if (!ok) fails++; };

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

// --complete over the cells. A small graph is a copy, and each break names the cell.
const part = (id: string) => {
  const found = parts.parts.find((p) => p.id === id);
  if (!found) throw new Error(`no part ${id}`);
  return found;
};
const step = (id: string, extra: { activity?: string; writes?: string[] } = {}) => ({ id, do: id, engine: "generate" as const, ...extra });
const graphInput = (): GraphInput => ({
  elements: [
    { id: "1.0", name: "Plan", level: 1, parent: null },
    { id: "1.1", name: "Plan group", level: 2, parent: "1.0" },
    { id: "1.1.1", name: "Plan process", level: 3, parent: "1.1" },
    { id: "1.1.1.1", name: "Set goals", level: 4, parent: "1.1.1" },
    { id: "2.0", name: "Sell", level: 1, parent: null },
  ],
  functions: [{ id: "plan", category: "1.0" }, { id: "sell", category: "2.0" }],
  workflows: [
    { id: "goals", function: "plan", title: "Goals", trigger: { kind: "schedule", cadence: "monthly" }, reads: ["inbox"], steps: [step("set", { activity: "1.1.1.1", writes: ["goals/[id]"] })] },
    { id: "pipeline", function: "sell", title: "Pipeline", trigger: { kind: "schedule", cadence: "weekly" }, reads: ["goals"], steps: [step("work")] },
  ],
  records: { "goals/[id]": ["goal"], goals: ["goal"], inbox: [] },
  skills: [{ id: "plan-skill", function: "plan", elements: ["1.1"] }],
  measures: [{ id: "revenue", elements: ["1.0"] }],
  roles: [{ id: "planner", name: "Planner", kind: "agent", pcf: [{ id: "1.0", raci: "consulted" }, { id: "1.1", raci: "responsible" }], reads: [], artifacts: [{ document_kind: "plan-memo" }] }],
  documents: { "plan-memo": ["goal"] },
  workers: [{ id: "w1", role: "planner", status: "active", element: "1.1.1.1" }],
  practices: [{ id: "stage-gate", elements: ["1.0"] }],
});
const ids = (element: string, id: string) => membersOf(buildGraph(graphInput()), element, part(id)).map((m) => m.id).join();
t("the element itself is the identity member, built", ids("1.0", "identity") === "1.0" && membersOf(buildGraph(graphInput()), "1.0", part("identity"))[0]?.state === "built");
t("a part whose source is new has no members", ids("1.0", "purpose") === "");
t("an unknown element has no members", membersOf(buildGraph(graphInput()), "9.9", part("identity")).length === 0);
t("a skill, a measure and a feed are the neighbours the part's edges name", ids("1.1", "skills") === "plan-skill" && ids("1.0", "measures") === "revenue" && ids("1.0", "feeds-and-depends-on") === "2.0" && ids("2.0", "feeds-and-depends-on") === "1.0");
t("stakeholders keep consulted and informed, and roles keep every link", ids("1.0", "stakeholders") === "planner" && ids("1.1", "stakeholders") === "" && ids("1.1", "roles") === "planner");
t("routes read or written are the inputs, a resolving route is an interface, and the record is what it resolves to", ids("1.0", "inputs-and-outputs") === "goals/[id],inbox" && ids("1.0", "interfaces") === "goals/[id]" && ids("1.0", "record-types") === "goal");
t("a document the attached role produces, which reads the written record, is a document kind", ids("1.0", "document-kinds") === "plan-memo");
t("an active worker deployed for the element is a member, and a practice whose source is not built is not", ids("1.1.1.1", "workers") === "w1" && ids("1.0", "practices") === "");
const opened = { ...part("practices"), framework: "a catalog of practices" };
t("the same practice is a member once the part names a source", membersOf(buildGraph(graphInput()), "1.0", opened).map((m) => `${m.id}:${m.state}`).join() === "stage-gate:built");

const gaps = completeGaps(buildGraph(graphInput()), parts, profiles);
const dropped = completeGaps(buildGraph({ ...graphInput(), skills: [] }), parts, profiles);
const unwound = completeGaps(buildGraph({ ...graphInput(), workers: [] }), parts, profiles);
t("a neighbour holds the cell at built, so --complete names it", gaps.includes("element 1.1 part skills layer framework: built"));
t("a copy that drops the skill names the cell absent", dropped.includes("element 1.1 part skills layer framework: absent") && !dropped.includes("element 1.1 part skills layer framework: built"));
t("a not-applicable cell is not named", !gaps.some((l) => l.startsWith("element 1.0 ") && l.includes("part performer")));
t("a missing source is named absent", gaps.includes("element 1.0 part purpose layer framework: absent"));
t("the agent column names a missing worker, and the person column does not", unwound.includes("element 1.1.1.1 performer agent part workers layer framework: absent") && !unwound.some((l) => l.includes("performer person part workers")));
t("the worker holds that cell at built", gaps.includes("element 1.1.1.1 performer agent part workers layer framework: built"));

const cell = (members: Member[]) => cellOf({ element: "1.0", level: 1, performer: "agent", part: "purpose", layer: "framework", members, profiles });
const performerCell = cellOf({ element: "1.0", level: 1, performer: "agent", part: "performer", layer: "framework", members: [], profiles });
const purpose = cell([{ id: "why", state: "verified" }]);
t("verified and not applicable name nothing", !("_tag" in purpose) && !("_tag" in performerCell) && gapLines("1.0", [purpose, performerCell], profiles.performers, "agent").length === 0);
const absent = cell([]);
const declared = cell([{ id: "why", state: "declared" }]);
const built = cell([{ id: "why", state: "built" }]);
t("no members names the cell absent", !("_tag" in absent) && gapLines("1.0", [absent], profiles.performers, "agent").includes("element 1.0 performer agent part purpose layer framework: absent"));
t("a declared member names the cell declared", !("_tag" in declared) && gapLines("1.0", [declared], profiles.performers, "agent").includes("element 1.0 performer agent part purpose layer framework: declared"));
t("a built member names the cell built", !("_tag" in built) && gapLines("1.0", [built], profiles.performers, "agent").includes("element 1.0 performer agent part purpose layer framework: built"));

const noPurpose = structuredClone(profiles);
noPurpose.rules = noPurpose.rules.filter((r) => r.part !== "purpose");
t("a part no rule covers is named", completeGaps(buildGraph(graphInput()), parts, noPurpose).includes("element 1.0 part purpose layer framework: 0 profile rules"));

const runCheck = (...args: string[]) => spawnSync(process.execPath, [fileURLToPath(new URL("./check-anatomy.ts", import.meta.url)), ...args], { encoding: "utf8", maxBuffer: 20 * 1024 * 1024 });
const plain = runCheck();
t("without --complete the shipped catalog passes", plain.status === 0, plain.stderr);
const full = runCheck("--complete");
t("--complete on the shipped graph fails and names the purpose cell", full.status === 1 && full.stderr.includes("element 1.0 part purpose layer framework: absent"), `status ${full.status}`);

console.log(fails ? `${fails} failed` : "element anatomy check: all pass");
process.exitCode = fails ? 1 : 0;
