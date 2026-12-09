// Framework cells as queries over the element graph (EE-302, A3b).
// A part's members are the element's neighbours along the edges anatomy-parts.json names, graded by cellOf.
// One case drops a single edge and the cell changes. The command matches a committed fixture.
//   node packages/naive/src/engine/anatomy/framework-test.ts
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { buildGraph } from "../element-graph.ts";
import type { GraphInput, GraphRole, GraphWorkflow } from "../element-graph.ts";
import { grade, type Cell } from "./cells.ts";
import { formatFramework, frameworkCells } from "./framework.ts";
import type { AnatomyParts, AnatomyProfiles } from "../../records/types/records.d.ts";

const repo = new URL("../../../../../", import.meta.url).pathname;
const parts = JSON.parse(readFileSync(join(repo, "packages/naive/src/functions/anatomy-parts.json"), "utf8")) as AnatomyParts;
const profiles = JSON.parse(readFileSync(join(repo, "packages/naive/src/functions/anatomy-profiles.json"), "utf8")) as AnatomyProfiles;

let fails = 0;
const t = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok || detail === undefined ? "" : `  ${JSON.stringify(detail).slice(0, 800)}`}`);
  if (!ok) fails++;
};

const step = (id: string, extra: Partial<GraphWorkflow["steps"][number]> = {}): GraphWorkflow["steps"][number] => ({ id, do: id, engine: "generate", ...extra });
const elements: GraphInput["elements"] = [
  { id: "2.0", name: "Sell", level: 1, parent: null },
  { id: "2.1", name: "Sell group", level: 2, parent: "2.0" },
  { id: "2.1.1", name: "Sell process", level: 3, parent: "2.1" },
  { id: "2.1.1.1", name: "Work the pipeline", level: 4, parent: "2.1.1" },
];
const roles: GraphRole[] = [
  { id: "seller", name: "Seller", kind: "agent", pcf: [{ id: "2.1", raci: "responsible" }], reads: [], artifacts: [{ record_type: "deal" }] },
  { id: "advisor", name: "Advisor", kind: "person", pcf: [{ id: "2.1", raci: "consulted" }], reads: [], artifacts: [] },
  { id: "editor", name: "Editor", kind: "agent", pcf: [], reads: [], artifacts: [{ document_kind: "plan-memo" }] },
];
const base = (writes: string[] | undefined, skills: GraphInput["skills"]): GraphInput => ({
  elements,
  functions: [{ id: "sell", category: "2.0" }],
  workflows: [{
    id: "pipeline", function: "sell", title: "Pipeline", trigger: { kind: "schedule", cadence: "weekly" }, reads: ["goals"],
    steps: [step("work", { activity: "2.1.1.1", writes, skill: "pipeline" })],
  }],
  records: { "goals": ["goal"], "deals/[id]": ["deal"] },
  roles,
  documents: { "plan-memo": ["deal"] },
  skills,
  measures: [{ id: "revenue", elements: ["2.1.1.1"] }],
});

const withSkill = base(["deals/[id]"], [{ id: "pipeline", function: "sell", elements: ["2.1", "2.1.1.1"] }]);
const reportOf = (input: GraphInput, ref: string) => frameworkCells(buildGraph(input), ref, parts, profiles, "agent");
const cell = (cells: readonly Cell[], id: string) => cells.find((c) => c.part === id);

const group = reportOf(withSkill, "2.1");
if (!group) throw new Error("2.1 is in the fixture graph");
const skills = cell(group.cells, "skills");
const rolesCell = cell(group.cells, "roles");
const stakeholders = cell(group.cells, "stakeholders");
t("a uses edge makes the skills cell built, and cellOf is the grade", skills?.state === "built" && skills.members.map((m) => m.id).join() === "pipeline" && skills.members[0]?.state === "built" && group.grade.grade === grade(group.cells).grade && group.defects.length === 0, skills);
t("roles are the raci neighbours and stakeholders are consulted and informed only", rolesCell?.state === "built" && rolesCell.members.map((m) => m.id).sort().join() === "advisor,seller" && stakeholders?.members.map((m) => m.id).join() === "advisor", { roles: rolesCell?.members, stakeholders: stakeholders?.members });
t("with no element-anatomy record, practice has no members and the source is no longer called not built", !group.not_built.includes("practices") && !group.not_built.includes("controls") && cell(group.cells, "practices")?.members.length === 0 && cell(group.cells, "practices")?.state === "absent" && cell(group.cells, "controls")?.state === "not-applicable", { practices: cell(group.cells, "practices"), controls: cell(group.cells, "controls"), not_built: group.not_built });

const governed: GraphInput = {
  ...withSkill,
  practices: [{ id: "frameworks/telos/framework.json", elements: ["2.1"] }],
  controls: [{ id: "router", elements: ["2.0", "2.1"], built: true }, { id: "harness", elements: ["2.0", "2.1"], built: false }],
};
const followed = reportOf(governed, "2.1");
const practices = followed && cell(followed.cells, "practices");
t("a follows edge from the element-anatomy record makes the practices cell built", practices?.state === "built" && practices.members.map((m) => m.id).join() === "frameworks/telos/framework.json", practices);
const category = reportOf(governed, "2.0");
const controls = category && cell(category.cells, "controls");
t("a control the catalog has not built is a declared member, so the controls cell is declared", controls?.state === "declared" && controls.members.map((m) => `${m.id}:${m.state}`).join() === "harness:declared,router:built", controls);
const routerOnly = reportOf({ ...governed, controls: [{ id: "router", elements: ["2.0"], built: true }] }, "2.0");
t("only built controls make the controls cell built", routerOnly !== null && cell(routerOnly.cells, "controls")?.state === "built", routerOnly && cell(routerOnly.cells, "controls"));

const dropped = reportOf(base(["deals/[id]"], []), "2.1");
const droppedSkills = dropped && cell(dropped.cells, "skills");
t("dropping the uses edge changes the skills cell from built to absent", droppedSkills?.state === "absent" && droppedSkills.members.length === 0, droppedSkills);

const activity = reportOf(withSkill, "2.1.1.1");
if (!activity) throw new Error("2.1.1.1 is in the fixture graph");
const records = cell(activity.cells, "record-types");
const documents = cell(activity.cells, "document-kinds");
const flows = cell(activity.cells, "workflows");
t("the activity's workflows, the record a step writes, and a document that reads it are members", flows?.state === "built" && flows.members.map((m) => m.id).join() === "sell/pipeline" && records?.members.map((m) => m.id).join() === "deal" && documents?.members.map((m) => m.id).join() === "plan-memo", { flows: flows?.members, records: records?.members, documents: documents?.members, recordsState: records?.state });

const unwritten = reportOf(base(undefined, withSkill.skills), "2.1.1.1");
const unwrittenRecords = unwritten && cell(unwritten.cells, "record-types");
t("a copy that drops the writes edge changes the record-types cell", records?.members.some((m) => m.id === "deal") === true && unwrittenRecords?.members.some((m) => m.id === "deal") !== true, { before: records?.members, after: unwrittenRecords?.members });

t("the text names the element, says business cells are count and gaps, and grades practice and control", (() => {
  const text = formatFramework(group);
  return text.startsWith("2.1 Sell group") && text.includes("Business cells are naive anatomy count and naive anatomy gaps.") && text.includes("practices  absent") && text.includes("controls  not-applicable");
})());
t("an unknown element has no report", frameworkCells(buildGraph(withSkill), "9.9", parts, profiles, "agent") === null);

const proved = frameworkCells(buildGraph(withSkill), "2.1.1.1", parts, profiles, "agent", new Set(["record:deal", "workflow:sell/pipeline"]));
const provedRecords = proved && cell(proved.cells, "record-types");
const provedFlows = proved && cell(proved.cells, "workflows");
t("a member code exercises reads verified, and its cell with it", provedRecords?.state === "verified" && provedFlows?.state === "verified" && proved?.ceiling === "verified", { records: provedRecords, flows: provedFlows });
t("with no evidence built is the ceiling and nothing is verified", records?.state === "built" && activity.ceiling === "built");

const naive = (...args: string[]) => spawnSync("node", ["packages/naive/src/interfaces/cli/naive.ts", "anatomy", ...args], { encoding: "utf8", cwd: repo, maxBuffer: 64 * 1024 * 1024 });
const shown = naive("show", "3.5.1.6", "--json");
const want = JSON.parse(readFileSync(join(repo, "packages/naive/src/engine/fixtures/anatomy-3.5.1.6.json"), "utf8")) as unknown;
const got = shown.status === 0 ? JSON.parse(shown.stdout) as { element?: { id?: string }, not_built?: string[], cells?: { part: string, state: string, members: { id: string }[] }[] } : null;
t("naive anatomy show 3.5.1.6 --json matches the committed fixture", shown.status === 0 && JSON.stringify(got) === JSON.stringify(want), shown.stderr || got);
const text = naive("show", "3.5.1.6");
t("naive anatomy show 3.5.1.6 prints its cells, practice and control among them", text.status === 0 && text.stdout.includes("3.5.1.6") && text.stdout.includes("Business cells are naive anatomy count and naive anatomy gaps.") && text.stdout.includes("practices") && text.stdout.includes("controls"), text.stderr);
t("an unknown element or a stray flag cannot run", naive("show", "99.9").status === 2 && naive("show").status === 2 && naive("bogus").status === 2 && naive("show", "3.5.1.6", "--venture", repo).status === 2);

console.log(fails ? `${fails} failed` : "framework cells: all pass");
process.exitCode = fails ? 1 : 0;
