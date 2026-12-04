// Tests per-function anatomy cells (EE-302, A4).
// Level 4 and level 5 cells cite the inherited rule from the shipped profiles.
// A parent whose own cells are complete is not complete when a child is not.
// The roll runs from the task up to the category.
//   node packages/naive/src/engine/anatomy/function-cells-test.ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { grade } from "./cells.ts";
import type { Member } from "./cells.ts";
import { elementsUnder, functionCells, hierarchyParent } from "./function-cells.ts";
import type { AnatomyElement, ElementRoll, FunctionCells } from "./function-cells.ts";
import type { AnatomyParts, AnatomyProfiles, AnatomyProfilesPerformer, Pcf } from "../../records/types/records.d.ts";

const repo = new URL("../../../../../", import.meta.url).pathname;
const read = (path: string): unknown => JSON.parse(readFileSync(join(repo, path), "utf8"));
const profiles = read("packages/naive/src/functions/anatomy-profiles.json") as AnatomyProfiles;
const parts = (read("packages/naive/src/functions/anatomy-parts.json") as AnatomyParts).parts.map((part) => part.id);
const pcf = read("packages/naive/src/functions/pcf.json") as Pcf;

let fails = 0;
const t = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok || detail === undefined ? "" : `  ${JSON.stringify(detail)}`}`);
  if (!ok) fails++;
};

const isCells = (result: FunctionCells | { _tag: "RuleDefect" }): result is FunctionCells => !("_tag" in result);

const rollOf = (result: FunctionCells, id: string): ElementRoll | undefined => result.rolls.find((roll) => roll.element === id);

t("a category has no parent", hierarchyParent("1.0") === null && hierarchyParent("12.0") === null);
t("a process group sits under its category", hierarchyParent("1.1") === "1.0" && hierarchyParent("10.2") === "10.0");
t("each deeper id drops its last segment", hierarchyParent("1.1.1") === "1.1" && hierarchyParent("1.1.1.1") === "1.1.1" && hierarchyParent("1.1.5.3.1") === "1.1.5.3");
t("an id with no dot has no parent", hierarchyParent("call-buyers") === null);

const sample = [{ id: "1.0" }, { id: "1.1.1.1" }, { id: "10.1" }, { id: "call-buyers" }];
const under = elementsUnder(sample, "1.0").map((element) => element.id).join();
t("a category keeps its own number and not a longer one", under === "1.0,1.1.1.1", under);

// Every inherited rule at level 4 or 5, for each performer, on one element of that level.
const pair: AnatomyElement[] = [
  { id: "9.1.1.1", level: 4, parent: "9.1.1" },
  { id: "9.1.1.1.1", level: 5, parent: "9.1.1.1" },
];
const performers: AnatomyProfilesPerformer[] = ["agent", "person"];
for (const performer of performers) {
  for (const withMembers of [false, true]) {
    const result = functionCells({
      elements: pair,
      parts,
      profiles,
      performer,
      layer: "framework",
      members: withMembers ? () => [{ id: "made", state: "built" }] : undefined,
    });
    if (!isCells(result)) {
      t(`${performer} cells resolve`, false, result);
      continue;
    }
    let cited = 0;
    for (const rule of profiles.rules) {
      if (rule.outcome !== "inherited" || !rule.performers.includes(performer)) continue;
      for (const level of rule.levels) {
        if (level !== 4 && level !== 5) continue;
        const cell = result.cells.find((item) => item.level === level && item.part === rule.part);
        const ok = cell?.state === "not-applicable" && cell.reason.kind === "inherited" && cell.reason.rule === rule.id
          && (!withMembers || cell.members.length === 1);
        if (!ok) t(`${performer} level ${level} ${rule.part} cites ${rule.id}${withMembers ? " over a member" : ""}`, false, cell);
        else cited++;
      }
    }
    t(`${performer} level 4 and 5 inherited cells cite their rule${withMembers ? ", members included" : ""}`, cited > 0, cited);
  }
}

const identity = functionCells({ elements: pair, parts: ["identity"], profiles, performer: "agent", layer: "framework" });
const identityCell = isCells(identity) ? identity.cells.find((cell) => cell.level === 4 && cell.part === "identity") : undefined;
t("a required level 4 cell with no members is absent and cites nothing", identityCell?.state === "absent" && !("reason" in (identityCell ?? {})));

const broken: AnatomyProfiles = { ...profiles, rules: profiles.rules.filter((rule) => rule.part !== "identity") };
const defect = functionCells({ elements: pair, parts: ["identity"], profiles: broken, performer: "agent", layer: "framework" });
t("a missing rule is a RuleDefect", "_tag" in defect && defect._tag === "RuleDefect" && defect.found === 0 && defect.part === "identity");

// One category, one group, one process, two activities, one task. The gap is the only cell with no members.
const chain: AnatomyElement[] = [
  { id: "9.0", level: 1, parent: null },
  { id: "9.1", level: 2, parent: "9.0" },
  { id: "9.1.1", level: 3, parent: "9.1" },
  { id: "9.1.1.1", level: 4, parent: "9.1.1" },
  { id: "9.1.1.2", level: 4, parent: "9.1.1" },
  { id: "9.1.1.1.1", level: 5, parent: "9.1.1.1" },
];

const ask = (gap: { element: string; part: string } | null) => functionCells({
  elements: chain,
  parts,
  profiles,
  performer: "agent",
  layer: "framework",
  members: (element, part): readonly Member[] =>
    gap && element === gap.element && part === gap.part ? [] : [{ id: `${element}/${part}`, state: "verified" }],
});

const activityGap = ask({ element: "9.1.1.1", part: "identity" });
if (!isCells(activityGap)) {
  t("the activity gap resolves", false, activityGap);
} else {
  const processCells = activityGap.cells.filter((cell) => cell.element === "9.1.1");
  const own = grade(processCells);
  const process = rollOf(activityGap, "9.1.1");
  const group = rollOf(activityGap, "9.1");
  const category = rollOf(activityGap, "9.0");
  const activity = rollOf(activityGap, "9.1.1.1");
  const sibling = rollOf(activityGap, "9.1.1.2");
  const purpose = activityGap.cells.find((cell) => cell.element === "9.1.1.1" && cell.part === "purpose");
  t("the process's own cells are complete", own.grade === "complete");
  t("an incomplete activity is not complete", activity?.complete === false && activity.grade === "absent");
  t("a complete sibling stays complete", sibling?.complete === true && sibling.grade === "complete");
  t("a parent with an incomplete child is not complete", process?.complete === false && process.grade === "absent" && group?.complete === false && category?.complete === false);
  t("the level 4 purpose cell cites the inherited rule", purpose?.state === "not-applicable" && purpose.reason.kind === "inherited" && purpose.reason.rule === "purpose.4-5" && purpose.members.length === 1);
  const levels = activityGap.rolls.map((roll) => roll.level);
  t("rolls are ordered from the task to the category", levels.join() === "5,4,4,3,2,1", levels);
}

const taskGap = ask({ element: "9.1.1.1.1", part: "identity" });
if (!isCells(taskGap)) {
  t("the task gap resolves", false, taskGap);
} else {
  const activityCells = taskGap.cells.filter((cell) => cell.element === "9.1.1.1");
  const own = grade(activityCells);
  const activity = rollOf(taskGap, "9.1.1.1");
  const category = rollOf(taskGap, "9.0");
  t("the activity's own cells are complete", own.grade === "complete");
  t("an incomplete task keeps its activity, process, group and category from complete", activity?.complete === false && rollOf(taskGap, "9.1.1")?.complete === false && rollOf(taskGap, "9.1")?.complete === false && category?.complete === false);
}

const filled = ask(null);
if (!isCells(filled)) {
  t("a filled chain resolves", false, filled);
} else {
  t("a chain whose cells are verified or not applicable is complete at the category", rollOf(filled, "9.0")?.complete === true && rollOf(filled, "9.0")?.grade === "complete" && filled.rolls.every((roll) => roll.complete));
}

const empty = functionCells({ elements: [], parts, profiles, performer: "agent", layer: "framework" });
t("no elements yields no cells and no rolls", isCells(empty) && empty.cells.length === 0 && empty.rolls.length === 0);

const cycle = functionCells({
  elements: [
    { id: "9.1", level: 2, parent: "9.1.1" },
    { id: "9.1.1", level: 3, parent: "9.1" },
  ],
  parts: ["identity"],
  profiles,
  performer: "agent",
  layer: "framework",
  members: () => [{ id: "m", state: "verified" }],
});
t("a parent cycle is not complete", isCells(cycle) && cycle.rolls.length === 2 && cycle.rolls.every((roll) => roll.complete === false));

// The shipped strategy category. Every level 4 and level 5 inherited cell cites its rule.
const strategyElements: AnatomyElement[] = elementsUnder(pcf.elements, "1.0").map((element) => ({
  id: element.id,
  level: element.level,
  parent: hierarchyParent(element.id),
}));
const strategy = functionCells({ elements: strategyElements, parts, profiles, performer: "agent", layer: "framework" });
if (!isCells(strategy)) {
  t("strategy resolves", false, strategy);
} else {
  let cited = 0;
  let missed = 0;
  for (const cell of strategy.cells) {
    if (cell.level !== 4 && cell.level !== 5) continue;
    const rule = profiles.rules.find((item) => item.part === cell.part && item.levels.includes(cell.level) && item.performers.includes("agent"));
    if (rule?.outcome !== "inherited") continue;
    if (cell.state === "not-applicable" && cell.reason.kind === "inherited" && cell.reason.rule === rule.id) cited++;
    else missed++;
  }
  const level4 = strategyElements.filter((element) => element.level === 4).length;
  t("strategy has level 4 elements", level4 > 0, level4);
  t("strategy's level 4 and 5 cells cite the inherited rule", cited > 0 && missed === 0, { cited, missed });
  t("strategy's category is not complete while a child is absent", rollOf(strategy, "1.0")?.complete === false);
}

console.log(fails ? `${fails} failed` : "element anatomy function cells: all pass");
process.exitCode = fails ? 1 : 0;
