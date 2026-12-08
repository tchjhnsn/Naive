// Per-function anatomy cells (EE-302, A4). A level 4 cell cites the inherited rule from the shipped profiles.
// A parent whose own cells are complete stays not complete while a child is not.
//   node packages/naive/src/engine/anatomy/function-cells-test.ts
import { buildGraph, shippedInput, type GraphInput } from "../element-graph.ts";
import { runSync } from "../../core/effect/run.ts";
import type { AnatomyProfiles } from "../../records/types/records.d.ts";
import { ruleFor, type Level } from "./cells.ts";
import { frameworkCells } from "./framework.ts";
import { anatomyOf, formatRollup, functionAnatomy, readParts, readProfiles } from "./function-cells.ts";
import { spawnSync } from "node:child_process";

const profiles = runSync(readProfiles());
const parts = runSync(readParts());

let fails = 0;
const t = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok || detail === undefined ? "" : `  ${JSON.stringify(detail)}`}`);
  if (!ok) fails++;
};

const ruleId = (part: string, level: Level) => {
  const found = ruleFor(profiles, part, level, "agent");
  if (found._tag !== "Rule") throw new Error(`${part} at ${level} has no rule`);
  return found.rule;
};

const purpose4 = ruleId("purpose", 4);
const purpose5 = ruleId("purpose", 5);
t("level 4 and level 5 purpose are the same inherited rule", purpose4.outcome === "inherited" && purpose5.outcome === "inherited" && purpose4.id === "purpose.4-5" && purpose5.id === purpose4.id);

const skills4 = ruleId("skills", 4);
t("an agent-performed level 4 skill is inherited", skills4.outcome === "inherited" && skills4.id === "skills.4.agent");

const chain = (task: boolean): GraphInput => ({
  elements: [
    { id: "9.0", name: "Category", level: 1, parent: null },
    { id: "9.1", name: "Group", level: 2, parent: "9.0" },
    { id: "9.1.1", name: "Process", level: 3, parent: "9.1" },
    { id: "9.1.1.1", name: "Activity", level: 4, parent: "9.1.1" },
    ...(task ? [{ id: "9.1.1.1.1", name: "Task", level: 5, parent: "9.1.1.1" }] : []),
  ],
  functions: [{ id: "plan", category: "9.0" }],
  workflows: [{
    id: "work", function: "plan", title: "Work", trigger: { kind: "schedule", cadence: "weekly" }, reads: [],
    steps: [{ id: "do", do: "Do the work.", engine: "generate", activity: task ? "9.1.1.1.1" : "9.1.1.1" }],
  }],
  records: {},
  skills: [{ id: "plan-skill", function: "plan", elements: ["9.1.1.1"] }],
});

const withTask = buildGraph(chain(true));
const activityReport = frameworkCells(withTask, "9.1.1.1", parts, profiles, "agent");
const taskReport = frameworkCells(withTask, "9.1.1.1.1", parts, profiles, "agent");
const activityPurpose = activityReport?.cells.find((cell) => cell.part === "purpose");
const taskPurpose = taskReport?.cells.find((cell) => cell.part === "purpose");
const activitySkill = activityReport?.cells.find((cell) => cell.part === "skills");
t("a level 4 cell cites the inherited rule", activityPurpose !== undefined && activityPurpose.state === "not-applicable" && activityPurpose.reason.kind === "inherited" && activityPurpose.reason.rule === purpose4.id, activityPurpose);
t("a level 5 cell cites the inherited rule", taskPurpose !== undefined && taskPurpose.state === "not-applicable" && taskPurpose.reason.kind === "inherited" && taskPurpose.reason.rule === purpose5.id, taskPurpose);
t("the level 4 skill cell cites its inherited rule and keeps the element's own skill", activitySkill !== undefined && activitySkill.state === "not-applicable" && activitySkill.reason.kind === "inherited" && activitySkill.reason.rule === skills4.id && activitySkill.members.some((member) => member.id === "plan-skill"), activitySkill);

const fromGraph = anatomyOf(withTask, profiles, parts, "plan", "agent");
const graphActivity = fromGraph.elements.find((row) => row.element === "9.1.1.1");
const graphTask = fromGraph.elements.find((row) => row.element === "9.1.1.1.1");
t("the activity's cells are the framework cells", activityReport !== null && graphActivity !== undefined && JSON.stringify(graphActivity.cells) === JSON.stringify(activityReport.cells));
t("the task's cells are the framework cells", taskReport !== null && graphTask !== undefined && JSON.stringify(graphTask.cells) === JSON.stringify(taskReport.cells));
t("the graph roll-up contains the task under the activity", graphActivity !== undefined && graphActivity.children.includes("9.1.1.1.1") && graphTask !== undefined, graphActivity && { children: graphActivity.children });
const order = fromGraph.elements.map((row) => row.element);
const index = (id: string) => order.indexOf(id);
t("the roll-up walks the task, then the activity, then the process, then the process group, then the category", index("9.1.1.1.1") < index("9.1.1.1") && index("9.1.1.1") < index("9.1.1") && index("9.1.1") < index("9.1") && index("9.1") < index("9.0"), order);

// Identity is required, and frameworkCells grades a member it holds as built, so a shipped element is not complete.
// A level 4 copy of each required rule is inherited. Rules that also cover the task stay required there.
const inheritedAt4: AnatomyProfiles = {
  ...profiles,
  rules: profiles.rules.flatMap((rule) => {
    if (!rule.levels.includes(4) || rule.outcome !== "required") return [rule];
    const rest = rule.levels.filter((level) => level !== 4);
    const inherited = { ...rule, id: `${rule.id}.level-4`, levels: [4], outcome: "inherited" as const };
    return rest.length === 0 ? [inherited] : [{ ...rule, levels: rest }, inherited];
  }),
};
const held = anatomyOf(withTask, inheritedAt4, parts, "plan", "agent");
const heldActivity = held.elements.find((row) => row.element === "9.1.1.1");
const heldTask = held.elements.find((row) => row.element === "9.1.1.1.1");
const heldProcess = held.elements.find((row) => row.element === "9.1.1");
const heldGroup = held.elements.find((row) => row.element === "9.1");
const heldCategory = held.elements.find((row) => row.element === "9.0");
t("the task is not complete", heldTask !== undefined && heldTask.complete === false, heldTask && { complete: heldTask.complete, own: heldTask.own });
t("the activity's own cells are complete and it contains the task", heldActivity !== undefined && heldActivity.own === "complete" && heldActivity.children.includes("9.1.1.1.1"), heldActivity && { own: heldActivity.own, children: heldActivity.children });
t("a parent with an incomplete child is not complete", heldActivity !== undefined && heldActivity.complete === false && heldProcess !== undefined && heldProcess.complete === false && heldGroup !== undefined && heldGroup.complete === false && heldCategory !== undefined && heldCategory.complete === false, { activity: heldActivity?.complete, process: heldProcess?.complete, group: heldGroup?.complete, category: heldCategory?.complete });

const alone = anatomyOf(buildGraph(chain(false)), inheritedAt4, parts, "plan", "agent");
const activityAlone = alone.elements.find((row) => row.element === "9.1.1.1");
t("the same activity with no child is complete", activityAlone !== undefined && activityAlone.children.length === 0 && activityAlone.complete === true && activityAlone.own === "complete", activityAlone && { own: activityAlone.own, complete: activityAlone.complete, children: activityAlone.children });

const live = runSync(functionAnatomy("marketing-and-sales"));
const liveActivity = live.elements.find((row) => row.element === "3.5.1.6");
const livePurpose = liveActivity?.cells.find((cell) => cell.part === "purpose");
const liveReport = frameworkCells(buildGraph(runSync(shippedInput())), "3.5.1.6", parts, profiles, "agent");
t("marketing and sales reads 3.5.1.6 from frameworkCells and its purpose cites the inherited rule", live.defects.length === 0 && liveActivity !== undefined && liveActivity.level === 4 && livePurpose !== undefined && livePurpose.state === "not-applicable" && livePurpose.reason.kind === "inherited" && livePurpose.reason.rule === "purpose.4-5" && liveReport !== null && JSON.stringify(liveActivity.cells) === JSON.stringify(liveReport.cells), livePurpose ?? live.defects);
const deep = live.elements.filter((row) => row.level === 4 || row.level === 5);
t("every level 4 and level 5 cell the profiles mark inherited cites that rule", deep.length > 0 && deep.every((row) => row.cells.every((cell) => {
  const found = ruleFor(profiles, cell.part, row.level, "agent");
  if (found._tag !== "Rule" || found.rule.outcome !== "inherited") return cell.state !== "not-applicable" || cell.reason.kind !== "inherited";
  return cell.state === "not-applicable" && cell.reason.kind === "inherited" && cell.reason.rule === found.rule.id;
})), deep.filter((row) => row.cells.some((cell) => {
  const found = ruleFor(profiles, cell.part, row.level, "agent");
  return found._tag !== "Rule" || found.rule.outcome !== "inherited" || cell.state !== "not-applicable" || cell.reason.kind !== "inherited" || cell.reason.rule !== found.rule.id;
})).map((row) => row.element));
const byId = new Map(live.elements.map((row) => [row.element, row]));
t("no parent of an incomplete child is complete", live.elements.every((row) => !row.children.some((id) => byId.get(id)?.complete === false) || row.complete === false));

const cli = (...args: string[]) => spawnSync("node", ["packages/naive/src/interfaces/cli/naive.ts", "anatomy", ...args], { encoding: "utf8", cwd: new URL("../../../../../", import.meta.url).pathname, maxBuffer: 64 * 1024 * 1024 });
const rolled = cli("rollup", "strategy");
const strategyCells = runSync(functionAnatomy("strategy"));
t("naive anatomy rollup strategy prints the tree from 1.0, each element's counts, and how many are complete", rolled.status === 0 && rolled.stdout.split("\n")[3]?.startsWith("1.0  own ") === true && rolled.stdout.includes("\n  1.1  own ") && rolled.stdout.includes("(absent ") && rolled.stdout.includes(`of ${strategyCells.elements.length} elements complete`) && rolled.stdout === `${formatRollup(strategyCells)}\n`, rolled.stderr || rolled.stdout.slice(0, 400));
const rolledJson = cli("rollup", "strategy", "--json");
t("naive anatomy rollup --json is functionAnatomy's report", rolledJson.status === 0 && JSON.stringify(JSON.parse(rolledJson.stdout)) === JSON.stringify(strategyCells), rolledJson.stderr);
t("an unknown function or a stray flag cannot run", cli("rollup", "nope").status !== 0 && cli("rollup").status !== 0 && cli("rollup", "strategy", "--bogus").status !== 0);

console.log(fails ? `${fails} failed` : "element anatomy function cells: all pass");
process.exitCode = fails ? 1 : 0;
