// Tests the element anatomy's cells, grade and roll-up (EE-302, A2). Pure, over the shipped profiles.
//   node packages/naive/src/engine/anatomy/cells-test.ts
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cellOf, complete, grade, rollUp, ruleFor, type Cell, type GradeName, type Level, type Member } from "./cells.ts";
import type { AnatomyProfiles, AnatomyProfilesPerformer } from "../../records/types/records.d.ts";

const repo = new URL("../../../../../", import.meta.url).pathname;
const profiles = JSON.parse(readFileSync(join(repo, "packages/naive/src/functions/anatomy-profiles.json"), "utf8")) as AnatomyProfiles;

let fails = 0;
const t = (name: string, ok: boolean, detail?: unknown) => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok || detail === undefined ? "" : `  ${JSON.stringify(detail)}`}`);
  if (!ok) fails++;
};

const levelOf = (n: number): Level => {
  if (n === 1 || n === 2 || n === 3 || n === 4 || n === 5) return n;
  throw new Error(`level ${n} is outside 1 to 5`);
};

const ask = (part: string, level: Level, performer: AnatomyProfilesPerformer, members: readonly Member[], off?: { by: "departments" } | { by: "decision"; decision: string }) =>
  cellOf({ element: "3.5.1.6", level, performer, part, layer: "framework", members, profiles, off });

// Every shipped rule, once. A rule that is not required becomes that reason. A required rule with no members is absent.
const reasons = new Map<string, string>();
for (const rule of profiles.rules) {
  const level = levelOf(rule.levels[0] ?? 0);
  const performer = rule.performers[0];
  if (!performer) throw new Error(`rule ${rule.id} names no performer`);
  const cell = ask(rule.part, level, performer, []);
  if ("_tag" in cell) {
    t(`rule ${rule.id} resolves`, false, cell);
    continue;
  }
  if (rule.outcome === "required") {
    t(`rule ${rule.id} with no members is absent and cites nothing`, cell.state === "absent" && !("reason" in cell) && cell.members.length === 0);
  } else {
    const cited = cell.state === "not-applicable" && cell.reason.kind === rule.outcome && cell.reason.rule === rule.id;
    t(`rule ${rule.id} is not-applicable because ${rule.outcome}`, cited, cell);
    if (cell.state === "not-applicable" && "rule" in cell.reason) reasons.set(cell.reason.rule, cell.reason.kind);
  }
}
const expectedReasons = profiles.rules.filter((rule) => rule.outcome !== "required").map((rule) => rule.id).sort();
t("every rule that is not required becomes a reason once", [...reasons.keys()].sort().join() === expectedReasons.join(), [...reasons.keys()].sort());

// The lowest member holds the cell. One declared member holds it at declared.
const held = ask("identity", 1, "agent", [
  { id: "done", state: "verified" },
  { id: "open", state: "declared" },
  { id: "made", state: "built" },
]);
t("the lowest member is the cell, so one declared member holds it at declared", !("_tag" in held) && held.state === "declared" && held.members.length === 3);

const built = ask("identity", 1, "agent", [{ id: "made", state: "built" }, { id: "done", state: "verified" }]);
t("built is below verified", !("_tag" in built) && built.state === "built");

const verified = ask("identity", 1, "agent", [{ id: "done", state: "verified" }]);
t("every member verified leaves the cell verified", !("_tag" in verified) && verified.state === "verified");

// A profile reason beats members and a switch-off. purpose at level 4 is inherited.
const inherited = ask("purpose", 4, "agent", [{ id: "made", state: "built" }], { by: "departments" });
t("a profile reason beats members and a switch-off", !("_tag" in inherited) && inherited.state === "not-applicable" && inherited.reason.kind === "inherited" && inherited.reason.rule === "purpose.4-5");

const byDepartments = ask("identity", 1, "agent", [{ id: "made", state: "built" }], { by: "departments" });
t("a required cell switched off by departments is not-applicable", !("_tag" in byDepartments) && byDepartments.state === "not-applicable" && byDepartments.reason.kind === "switched-off" && byDepartments.reason.by === "departments" && !("decision" in byDepartments.reason));

const byDecision = ask("identity", 1, "person", [], { by: "decision", decision: "drop-identity" });
t("a required cell switched off by a decision cites that decision", !("_tag" in byDecision) && byDecision.state === "not-applicable" && byDecision.reason.kind === "switched-off" && byDecision.reason.by === "decision" && byDecision.reason.decision === "drop-identity");

// Coverage defects are tagged errors, not throws.
const missing = structuredClone(profiles);
missing.rules = missing.rules.filter((rule) => rule.id !== "identity.1-2-3-4-5");
const none = ruleFor(missing, "identity", 1, "agent");
t("no rule is a RuleDefect with found 0", none._tag === "RuleDefect" && none.found === 0);
const noneCell = cellOf({ element: "3.0", level: 1, performer: "agent", part: "identity", layer: "framework", members: [], profiles: missing });
t("cellOf returns that defect", "_tag" in noneCell && noneCell._tag === "RuleDefect" && noneCell.found === 0);

const doubled = structuredClone(profiles);
const identity = doubled.rules.find((rule) => rule.id === "identity.1-2-3-4-5");
if (!identity) throw new Error("the shipped profiles have no identity rule");
doubled.rules.push({ ...identity, id: "identity.1-2-3-4-5.copy" });
const two = ruleFor(doubled, "identity", 1, "agent");
t("two rules are a RuleDefect with found 2", two._tag === "RuleDefect" && two.found === 2);

const one = ruleFor(profiles, "purpose", 4, "person");
t("the one shipped rule is returned", one._tag === "Rule" && one.rule.id === "purpose.4-5" && one.rule.outcome === "inherited");

// Grade and counts. The literals are the requirement, not a second reading of STATE_ORDER.
const cells: Cell[] = [];
if (!("_tag" in held) && held.state !== "not-applicable") cells.push(held);
if (!("_tag" in verified) && verified.state !== "not-applicable") cells.push(verified);
if (!("_tag" in byDepartments)) cells.push(byDepartments);
if (!("_tag" in inherited)) cells.push(inherited);
const graded = grade(cells);
t("the grade is the lowest applicable state", graded.grade === "declared", graded);
t("counts name every state", graded.counts.absent === 0 && graded.counts.declared === 1 && graded.counts.built === 0 && graded.counts.verified === 1 && graded.counts["not-applicable"] === 2);
t("a declared cell is not complete", complete(cells) === false);

const settled = grade([verified, byDecision].filter((cell): cell is Cell => !("_tag" in cell)));
t("verified and not-applicable grade complete", settled.grade === "complete" && settled.counts.verified === 1 && settled.counts["not-applicable"] === 1 && complete([verified, byDecision].filter((cell): cell is Cell => !("_tag" in cell))));

const onlyAbsent = ask("identity", 1, "agent", []);
const absentGrade = grade(!("_tag" in onlyAbsent) ? [onlyAbsent] : []);
t("one absent cell grades absent", absentGrade.grade === "absent" && absentGrade.counts.absent === 1 && complete(!("_tag" in onlyAbsent) ? [onlyAbsent] : []) === false);

const noneGraded = grade([]);
t("no cells grade complete with every count at zero", noneGraded.grade === "complete" && noneGraded.counts.absent === 0 && noneGraded.counts.declared === 0 && noneGraded.counts.built === 0 && noneGraded.counts.verified === 0 && noneGraded.counts["not-applicable"] === 0 && complete([]));

const naOnly = grade(!("_tag" in byDecision) ? [byDecision] : []);
t("a layer of only not-applicable cells grades complete", naOnly.grade === "complete" && complete(!("_tag" in byDecision) ? [byDecision] : []));

// A parent is complete only when it and every child are. Its grade is the lowest.
const up = (own: GradeName, children: GradeName[]) => rollUp({ grade: own }, children.map((name) => ({ grade: name })));
const dropped = up("complete", ["built"]);
t("an incomplete child pulls the parent down and the parent is not complete", dropped.grade === "built" && dropped.complete === false);
const ownLower = up("absent", ["complete", "built"]);
t("the parent's own grade counts, and the lowest wins", ownLower.grade === "absent" && ownLower.complete === false);
const all = up("complete", ["complete", "complete"]);
t("a parent whose own grade and every child are complete is complete", all.grade === "complete" && all.complete === true);
const noChild = up("declared", []);
t("a parent with no children keeps its own grade", noChild.grade === "declared" && noChild.complete === false);
const alone = up("complete", []);
t("a complete parent with no children is complete", alone.grade === "complete" && alone.complete === true);

console.log(fails ? `${fails} failed` : "element anatomy cells: all pass");
process.exitCode = fails ? 1 : 0;
