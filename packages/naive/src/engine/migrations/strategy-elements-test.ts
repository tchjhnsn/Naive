#!/usr/bin/env node
// Migration strategy-elements (EE-283) on a copy of the Steadfast example venture, through the real upgrade context:
// what it folds, what it escalates, that the sources stay as they are, that every record it writes passes its schema,
// and that a rerun writes nothing. The pure fold is tested on hand-made sources beside it.

import { cpSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { validateValue } from "../../records/validate.ts";
import { context } from "../upgrades.ts";
import { apply, fold, goalsServed, type Sources } from "./strategy-elements.ts";

let failed = 0;
const expect = (name: string, ok: unknown, detail: unknown = ""): void => {
  console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${typeof detail === "string" ? detail : JSON.stringify(detail)}`}`);
  if (!ok) failed++;
};

const example = new URL("../../records/examples/coaching/ventures/steadfast", import.meta.url).pathname;
const root = mkdtempSync(join(tmpdir(), "strategy-elements-"));
const run = (dir: string) => { const ctx = context(dir, { dry: false, git: false, cfg: {}, at: "2026-12-08T00:00:00Z", onConfig() {} }); apply(dir, ctx); return ctx; };
const read = (dir: string, rel: string): Record<string, unknown> => JSON.parse(readFileSync(join(dir, rel), "utf8")) as Record<string, unknown>;
const bytes = (dir: string, rel: string): string => readFileSync(join(dir, rel), "utf8");

try {
  // ---- Steadfast as it ships: no mission, vision, values or value proposition; a telos.json and two phases of exit criteria.
  const dir = join(root, "steadfast");
  cpSync(example, dir, { recursive: true });
  const sources = ["venture.json", "foundation/telos.json", "foundation/constraints.json", "foundation/exit-criteria/discovery.json", "foundation/exit-criteria/validation.json"];
  const before = Object.fromEntries(sources.map((f) => [f, bytes(dir, f)]));
  const first = run(dir);
  const wrote = first.writes.map((w) => w.path).sort();
  expect("it writes the mission, the vision and one initiative per phase of exit criteria",
    wrote.join() === "foundation/initiatives/discovery-exit.json,foundation/initiatives/validation-exit.json,foundation/mission.json,foundation/vision.json", wrote);
  const venture = read(dir, "venture.json"), core = venture.core as Record<string, string>;
  const mission = read(dir, "foundation/mission.json");
  expect("the mission takes core.promise and core.promised_to, word for word", mission.statement === core.promise && mission.serves === core.promised_to && mission.venture === "steadfast", mission);
  const telos = read(dir, "foundation/telos.json"), vision = read(dir, "foundation/vision.json");
  expect("the vision takes the unmigrated telos's statement, end state and horizon", vision.statement === telos.statement && vision.end_state === telos.end_state && vision.horizon === telos.horizon, vision);
  const discovery = read(dir, "foundation/initiatives/discovery-exit.json");
  const milestones = discovery.milestones as { name: string; status: string }[];
  expect("the discovery initiative is proposed, serves the goal its criterion's measure belongs to, and its met criterion is a reached milestone",
    discovery.status === "proposed" && (discovery.serves as string[]).join() === "first-ten" && milestones.length === 1 && milestones[0].status === "reached" && /10 of 25 parents/.test(milestones[0].name), discovery);
  expect("every record it wrote passes its schema",
    [["mission", "foundation/mission.json"], ["vision", "foundation/vision.json"], ["strategic-initiative", "foundation/initiatives/discovery-exit.json"], ["strategic-initiative", "foundation/initiatives/validation-exit.json"]]
      .every(([schema, rel]) => validateValue(`${schema}.schema.json`, read(dir, rel)).status === 0));
  expect("with no values record and no value proposition, what would fold into them is escalated, naming the words",
    first.escalated.length === 2 && first.escalated.some((e) => /values\.json does not exist/.test(e) && e.includes(core.must_not)) && first.escalated.some((e) => /value-proposition\.json does not exist/.test(e) && e.includes(core.competence)), first.escalated);
  expect("each write is logged as derived from its source", first.writes.find((w) => w.path === "foundation/vision.json")?.derived_from?.join() === "foundation/telos.json");
  expect("the sources stay as they are", sources.every((f) => bytes(dir, f) === before[f]));
  const again = run(dir);
  expect("a rerun writes nothing", again.writes.length === 0, again.writes);

  // ---- With a values record and a value proposition a person wrote, will_not and advantage are filled, and only once.
  writeFileSync(join(dir, "foundation/values.json"), JSON.stringify({ venture: "steadfast", values: [{ name: "Fit the week", meaning: "A plan bends to the family's week" }] }));
  writeFileSync(join(dir, "foundation/value-proposition.json"), JSON.stringify({ venture: "steadfast", statement: "Strength training that fits three hours a week" }));
  const filled = run(dir);
  const values = read(dir, "foundation/values.json"), vp = read(dir, "foundation/value-proposition.json");
  expect("will_not takes every constraint and core.must_not, and the person's values stay",
    (values.will_not as string[]).length === (read(dir, "foundation/constraints.json").must_not as unknown[]).length + 1 && (values.will_not as string[]).at(-1) === core.must_not && (values.values as unknown[]).length === 1, values);
  expect("advantage takes core.competence", vp.advantage === `${core.competence}.` && vp.statement === "Strength training that fits three hours a week", vp);
  expect("the second run escalates nothing", filled.escalated.length === 0, filled.escalated);
  const third = run(dir);
  expect("a field already filled is never changed, so a third run writes nothing", third.writes.length === 0, third.writes);
} finally {
  rmSync(root, { recursive: true, force: true });
}

// ---- The pure fold.
const none: Sources = { venture: null, goals: [], telos: null, constraints: null, exits: [], mission: null, vision: null, values: null, valueProposition: null, initiatives: [] };
expect("nothing to fold writes nothing", fold(none).writes.length === 0 && fold(none).escalations.length === 0);
const migrated: Sources = { ...none, venture: { id: "v", core: { promise: "We help." } },
  goals: [{ path: "foundation/goals/telos.json", value: { id: "telos", kind: "venture", statement: "The end", horizon: "open", measures: [{ id: "m1" }] } }],
  exits: [{ path: "foundation/exit-criteria/scale.json", value: { phase: "scale", criteria: [{ id: "c", statement: "It runs without the founder", serves: ["unknown-measure"] }] } }] };
const m = fold(migrated);
expect("a migrated venture's vision comes from the goal of kind venture", m.writes.find((w) => w.path === "foundation/vision.json")?.body.statement === "The end");
expect("criteria that serve no goal fall back to the goal of kind venture", (m.writes.find((w) => w.path === "foundation/initiatives/scale-exit.json")?.body.serves as string[] | undefined)?.join() === "telos");
expect("an existing mission or initiative is never overwritten",
  fold({ ...migrated, mission: { statement: "Ours" }, initiatives: ["foundation/initiatives/scale-exit.json"] }).writes.every((w) => w.path !== "foundation/mission.json" && w.path !== "foundation/initiatives/scale-exit.json"));
expect("criteria with no goal to serve and no venture goal are escalated, not written",
  fold({ ...migrated, goals: [] }).escalations.some((e) => /serve no goal/.test(e)) && !fold({ ...migrated, goals: [] }).writes.some((w) => w.schema === "strategic-initiative"));
const goals = [{ path: "a", value: { id: "a", measures: [{ id: "x" }] } }, { path: "b", value: { id: "b", measures: [{ id: "x" }, { id: "y" }] } }];
expect("a goal/measure id names its goal, and a bare id every goal holding that measure", goalsServed(["b/x"], goals).join() === "b" && goalsServed(["x"], goals).join() === "a,b" && goalsServed(["z"], goals).length === 0);

if (failed) { console.error(`\n${failed} failing`); process.exit(1); }
console.log("\nall passing");
