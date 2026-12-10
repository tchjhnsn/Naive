// The idea generator's slot engine (EE-278, EE-279): readiness, the next question, the profile after each act, the
// judge's readings at the lines, and the `naive idea` commands end to end in a workspace, with a stand-in judge and
// with none.
import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { IdeaProfile, Naics } from "../records/types/records.d.ts";
import { slots as schemaSlots } from "./generators/idea-profile.ts";
import { ASK_ORDER, NONE, applied, industryOptions, nextQuestion, parseValue, readiness, readingsOf } from "./idea.ts";

const naics = JSON.parse(readFileSync(new URL("../functions/naics.json", import.meta.url), "utf8")) as Naics;
const at = "2026-12-08T12:00:00.000Z";
const empty: IdeaProfile = { idea: "avocados", slots: {} };
const person = (p: IdeaProfile, slot: string, value: unknown): IdeaProfile => applied(p, slot as never, "set", { value, by: "p-1", at });

test("the asking order holds every slot of the schema once", () => {
  assert.deepEqual([...ASK_ORDER].sort(), schemaSlots().map((s) => s.name).sort());
});

test("ready to start: an industry, a place, and an offering or a problem, each confirmed (EE-278)", () => {
  assert.equal(readiness(empty).ready, false);
  assert.equal(readiness(empty).missing.length, 3);
  let p = person(empty, "industry", { system: "naics", code: "1113" });
  p = person(p, "place", { kind: "label", label: "near Austin" });
  assert.deepEqual(readiness(p).missing, ["offering or problem: what it would sell, or the problem it would solve"]);
  assert.equal(readiness(person(p, "problem", "local avocados are scarce")).ready, true);
  const read = applied(p, "offering", "read", { value: ["avocados"], confidence: 0.9, words: "avocados", by: "agent", at });
  assert.equal(readiness(read).ready, false, "a reading nobody confirmed does not make it ready");
});

test("the next question: fill an empty slot, confirm a sure reading, ask again about an unsure one", () => {
  assert.deepEqual(nextQuestion(empty)?.slot, "industry");
  assert.equal(nextQuestion(empty)?.ask, "fill");
  const sure = applied(empty, "industry", "read", { value: { system: "naics", code: "11" }, confidence: 0.8, words: "farm", by: "a", at });
  assert.equal(nextQuestion(sure)?.ask, "confirm");
  const unsure = applied(empty, "industry", "read", { value: { system: "naics", code: "11" }, confidence: 0.5, words: "farm", by: "a", at });
  assert.equal(nextQuestion(unsure)?.ask, "clarify");
  const done = ASK_ORDER.reduce((p, s) => ({ ...p, slots: { ...p.slots, [s]: { value: "x", confidence: 1, source: "person", confirmed: true, confirmed_by: "p-1", confirmed_at: at } } }), empty);
  assert.equal(nextQuestion(done), null);
});

test("each act leaves the profile the schema expects", () => {
  const read = applied(empty, "problem", "read", { value: "scarce", confidence: 0.6, words: "hard to find", by: "a", at });
  assert.deepEqual(read.slots.problem, { value: "scarce", confidence: 0.6, source: "inferred", words: "hard to find" });
  const confirmed = applied(read, "problem", "confirm", { by: "p-1", at });
  assert.deepEqual(confirmed.slots.problem, { value: "scarce", confidence: 0.6, source: "inferred", words: "hard to find", confirmed: true, confirmed_by: "p-1", confirmed_at: at });
  assert.equal(applied(confirmed, "problem", "clear", { by: "p-1", at }).slots.problem, undefined);
  assert.equal(person(empty, "ambition", "lifestyle").slots.ambition?.confidence, 1);
  assert.equal(parseValue('{"kind":"online"}') instanceof Object, true);
  assert.equal(parseValue("near Austin"), "near Austin");
});

test("the industries the judge chooses among are codes a business records: no range sector", () => {
  const o = industryOptions(naics);
  assert.ok(o["11"] && o["311"] && o["441"] && o["481"] && o[NONE]);
  assert.equal(Object.keys(o).some((k) => k.includes("-")), false);
});

test("code reads each answer at the lines, and keeps nothing below the no line", () => {
  const r = readingsOf({
    industry: { type: "choice", choice: "11", confidence: 0.9 },
    customer: { type: "choice", choice: "consumer", confidence: 0.2 },
    ambition: { type: "choice", choice: NONE, confidence: 0.9 },
    online: { type: "noul", noul: 0.1 },
  }, naics);
  assert.deepEqual(r.find((x) => x.slot === "industry"), { slot: "industry", value: { system: "naics", code: "11", label: "Agriculture, Forestry, Fishing and Hunting" }, confidence: 0.9 });
  assert.ok(r.every((x) => x.slot === "industry" || "skipped" in x));
});

// --- the commands, in a workspace ---

const IDEA = join(import.meta.dirname, "idea.ts");
const ws = mkdtempSync(join(tmpdir(), "idea-"));
mkdirSync(join(ws, "people/p-1/ideas"), { recursive: true });
writeFileSync(join(ws, "naive-workspace.json"), JSON.stringify({ schema: "everything-ecosystem", name: "W", ventures: [] }));
writeFileSync(join(ws, "people/p-1/ideas/avocados.json"), JSON.stringify({ id: "avocados", text: "Regenerative avocados near Austin, sold to households", captured: "2026-12-01", status: "open" }));
const env = (agent?: string, judge?: string): NodeJS.ProcessEnv => {
  const e: NodeJS.ProcessEnv = { ...process.env };
  for (const k of ["MENTURA_ACTOR", "MENTURA_ACTOR_ID", "MENTURA_MODEL", "NAIVE_JUDGE_CMD", "NAIVE_RUNTIME"]) Reflect.deleteProperty(e, k);
  return { ...e, ...(agent ? { MENTURA_ACTOR_ID: agent } : {}), ...(judge ? { NAIVE_JUDGE_CMD: judge } : {}) };
};
const idea = (args: string[], o: { agent?: string; judge?: string } = {}) => { const r = spawnSync(process.execPath, [IDEA, ws, ...args], { encoding: "utf8", env: env(o.agent, o.judge) }); return { status: r.status, out: r.stdout + r.stderr }; };
const profile = (): IdeaProfile => JSON.parse(readFileSync(join(ws, "people/p-1/ideas/avocados.profile.json"), "utf8"));
const lines = (): { agent: { kind: string; id?: string } }[] => readFileSync(join(ws, "provenance.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l));

test("listen with no judge fails closed, says so, and writes nothing", () => {
  const r = idea(["listen", "avocados", "--words", "Regenerative avocados near Austin", "--send"]);
  assert.equal(r.status, 2, "a judge that cannot be asked is a command that cannot run");
  assert.match(r.out, /nothing was read and nothing was written/);
  assert.throws(() => profile());
});

test("listen with a judge but no --send sends nothing and writes nothing", () => {
  const judge = join(ws, "judge.mjs");
  writeFileSync(judge, "console.log('{}')");
  const r = idea(["listen", "avocados", "--words", "Regenerative avocados"], { judge: `node ${judge}` });
  assert.equal(r.status, 2);
  assert.match(r.out, /nothing was read/);
});

test("listen writes the sure readings as unconfirmed, in the judge's name, and leaves the rest", () => {
  const judge = join(ws, "judge-sure.mjs");
  writeFileSync(judge, `let s = ""; for await (const c of process.stdin) s += c;
const answers = { industry: { type: "choice", choice: "11", confidence: 0.85 }, customer: { type: "choice", choice: "consumer", confidence: 0.9 }, ambition: { type: "choice", choice: "none", confidence: 0.9 }, online: { type: "noul", noul: 0.05 } };
console.log(JSON.stringify({ model: "stand-in", answers }));`);
  const r = idea(["listen", "avocados", "--words", "Regenerative avocados near Austin, sold to households", "--send", "--json"], { judge: `node ${judge}` });
  assert.equal(r.status, 0, r.out);
  const p = profile();
  assert.equal(p.slots.industry?.confirmed, undefined);
  assert.deepEqual(p.slots.customer?.value, { type: "consumer" });
  assert.equal(p.slots.customer?.words, "Regenerative avocados near Austin, sold to households");
  assert.equal(p.slots.ambition, undefined);
  assert.equal(p.slots.place, undefined);
  assert.ok(lines().every((l) => l.agent.kind === "agent" && l.agent.id === "idea-slots"));
});

test("only the idea's own person confirms, and an acting agent is refused by the table", () => {
  const stranger = idea(["confirm", "avocados", "industry", "--by", "p-2"]);
  assert.equal(stranger.status, 1);
  assert.match(stranger.out, /not the person whose idea/);
  const agent = idea(["confirm", "avocados", "industry", "--by", "p-1"], { agent: "strategy-agent" });
  assert.equal(agent.status, 1);
  assert.match(agent.out, /person-originates/);
  assert.equal(profile().slots.industry?.confirmed, undefined);
  const ok = idea(["confirm", "avocados", "industry", "--by", "p-1"]);
  assert.equal(ok.status, 0, ok.out);
  assert.equal(profile().slots.industry?.confirmed_by, "p-1");
  assert.match(idea(["confirm", "avocados", "industry", "--by", "p-1"]).out, /already, nothing written/);
});

test("a reading never overwrites what the person confirmed", () => {
  const r = idea(["read", "avocados", "industry", "--value", '{"system":"naics","code":"52"}', "--words", "money", "--confidence", "0.9"], { agent: "strategy-agent" });
  assert.equal(r.status, 1);
  assert.match(r.out, /never overwrites/);
  assert.equal(profile().slots.industry?.value?.code, "11");
});

test("a person sets, the schema checks the value, and show says what is ready and what is next", () => {
  assert.equal(idea(["set", "avocados", "place", "--value", '{"kind":"label","label":"near Austin"}', "--by", "p-1"]).status, 0);
  const bad = idea(["set", "avocados", "ambition", "--value", "giant", "--by", "p-1"]);
  assert.equal(bad.status, 1);
  assert.match(bad.out, /idea-profile.schema.json/);
  const s = JSON.parse(idea(["show", "avocados", "--json"]).out);
  assert.equal(s.readiness.ready, false);
  assert.deepEqual(s.next, { slot: "offering", ask: "fill", why: "nobody has said anything for this slot yet" });
  assert.equal(idea(["set", "avocados", "offering", "--value", '["avocados"]', "--by", "p-1"]).status, 0);
  assert.equal(JSON.parse(idea(["show", "avocados", "--json"]).out).readiness.ready, true);
  assert.equal(idea(["clear", "avocados", "place", "--by", "p-1"]).status, 0);
  assert.equal(profile().slots.place, undefined);
});
