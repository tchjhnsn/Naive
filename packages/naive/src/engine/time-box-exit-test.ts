// Tests a time box's exit criteria (EE-264): each kind of criterion judged purely from gathered facts, the states a
// time box passes through, the facts read from one venture folder made here, and the listing command.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { runSync } from "../core/effect/run.ts";
import { dueFor } from "./due.ts";
import { boxState, criterionVerdict, exitFacts, exitVerdict, exitsFor, knownRoutes, measuresOf, namingProblems, readTimeBoxes } from "./time-box-exit.ts";
import type { ExitBox, ExitCriterion, ExitFacts } from "./time-box-exit.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = "") => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 700)}`}`); if (!ok) failed++; };

const now = "2026-06-15T00:00:00.000Z";
const facts = (over: Partial<ExitFacts> = {}): ExitFacts => ({ known: new Set(["foundation/problem"]), live: new Set<string>(), measures: new Map<string, number | string | null>([["launch/signups", 120], ["launch/churn", null]]), ...over });
const c = (over: Partial<ExitCriterion>): ExitCriterion => ({ id: "x", statement: "It is true.", judged_by: "person", ...over });
const one = (over: Partial<ExitCriterion>, f: ExitFacts = facts()) => criterionVerdict(c(over), f);

// A person's confirmation.
expect("a criterion judged by a person is unmet until a person confirmed it", one({ judged_by: "person" }).state === "unmet" && /only a person does/.test(one({ judged_by: "person" }).why));
const confirmed = one({ judged_by: "person", confirmed_by: { person: "Ada", at: "2026-06-14T09:00:00.000Z" } });
expect("a person's confirmation meets it and names who and when", confirmed.state === "met" && /Ada confirmed it on 2026-06-14/.test(confirmed.why), confirmed);
expect("a confirmation naming nobody does not count", one({ judged_by: "person", confirmed_by: { person: "  ", at: now } }).state === "unmet");

// A record route.
expect("a record criterion is unmet while no record is live at its route", one({ judged_by: "record", record: "foundation/problem" }).state === "unmet");
expect("and met once one is", one({ judged_by: "record", record: "foundation/problem" }, facts({ live: new Set(["foundation/problem"]) })).state === "met");
const unknown = one({ judged_by: "record", record: "nowhere/at-all" });
expect("a route this install does not serve is unresolved, so the time box stays open", unknown.state === "unresolved" && /no record route this install serves/.test(unknown.why), unknown);

// A goal measure against a threshold.
expect("a measure at or past its threshold is met, and short of it unmet", one({ judged_by: "measure", measure: "launch/signups", threshold: 100 }).state === "met" && one({ judged_by: "measure", measure: "launch/signups", threshold: 500 }).state === "unmet");
expect("at-most reads the other way", one({ judged_by: "measure", measure: "launch/signups", threshold: 100, direction: "at-most" }).state === "unmet" && one({ judged_by: "measure", measure: "launch/signups", threshold: 500, direction: "at-most" }).state === "met");
expect("the threshold is met exactly at it", one({ judged_by: "measure", measure: "launch/signups", threshold: 120 }).state === "met" && one({ judged_by: "measure", measure: "launch/signups", threshold: 120, direction: "at-most" }).state === "met");
const noValue = one({ judged_by: "measure", measure: "launch/churn", threshold: 5, direction: "at-most" });
expect("a measure the venture has but nobody recorded a value for is unmet, and says a person records it", noValue.state === "unmet" && /a person records it/.test(noValue.why), noValue);
const noMeasure = one({ judged_by: "measure", measure: "launch/revenue", threshold: 1 });
expect("a measure the venture lacks is unresolved", noMeasure.state === "unresolved" && /no measure of one of the venture's goals/.test(noMeasure.why), noMeasure);
const words = one({ judged_by: "measure", measure: "launch/signups", threshold: 1 }, facts({ measures: new Map([["launch/signups", "a few"]]) }));
expect("a recorded value that is no number is unresolved, never guessed", words.state === "unresolved" && /is no number/.test(words.why), words);
expect("a numeric string is read as its number", one({ judged_by: "measure", measure: "launch/signups", threshold: 100 }, facts({ measures: new Map([["launch/signups", "120"]]) })).state === "met");
expect("a measure criterion with no threshold is unresolved", one({ judged_by: "measure", measure: "launch/signups" }).state === "unresolved");

// The box's verdict and its state.
const box = (over: Partial<ExitBox> = {}): ExitBox => ({ id: "launch", status: "active", starts: "2026-06-10T00:00:00.000Z", ends: "2026-06-24T00:00:00.000Z", ...over });
const met = box({ exit_criteria: [c({ id: "signed-off", confirmed_by: { person: "Ada", at: now } }), c({ id: "signups", judged_by: "measure", measure: "launch/signups", threshold: 100 })] });
const part = box({ exit_criteria: [c({ id: "signed-off" }), c({ id: "signups", judged_by: "measure", measure: "launch/signups", threshold: 100 })] });
expect("a time box is met only when every criterion is met", exitVerdict(met, facts()).met && !exitVerdict(part, facts()).met && exitVerdict(part, facts()).criteria.length === 2);
expect("a time box with no criteria is never met: its end or a person closes it", !exitVerdict(box(), facts()).met && exitVerdict(box(), facts()).criteria.length === 0);
expect("one unresolved criterion holds the time box open", !exitVerdict(box({ exit_criteria: [c({ id: "a", judged_by: "record", record: "nowhere/at-all" })] }), facts()).met);
expect("a time box waits, opens, ends, and is closed or cancelled by a person", boxState(box(), "2026-06-09T00:00:00.000Z") === "waiting" && boxState(box(), now) === "open" && boxState(box(), "2026-06-24T00:00:00.000Z") === "ended" && boxState(box({ status: "closed" }), now) === "closed" && boxState(box({ status: "cancelled" }), now) === "cancelled");
expect("a time box whose criteria are all met is met, and no longer open", boxState(met, now, exitVerdict(met, facts())) === "met" && boxState(part, now, exitVerdict(part, facts())) === "open");
expect("a person's close still wins over a met verdict", boxState({ ...met, status: "closed" }, now, exitVerdict(met, facts())) === "closed");

// What the criteria name.
expect("only the record routes the route table serves are known", knownRoutes([box({ exit_criteria: [c({ id: "a", judged_by: "record", record: "foundation/problem" }), c({ id: "b", judged_by: "record", record: "nowhere/at-all" })] })]).has("foundation/problem") === true && knownRoutes([box({ exit_criteria: [c({ id: "b", judged_by: "record", record: "nowhere/at-all" })] })]).size === 0);
const named = namingProblems(box({ exit_criteria: [c({ id: "a", judged_by: "record", record: "nowhere/at-all" }), c({ id: "b", judged_by: "measure", measure: "launch/revenue", threshold: 1 }), c({ id: "c" })] }), facts());
expect("the naming problems are the unresolved criteria alone", named.map((v) => v.id).join() === "a,b", named);
expect("a measure's value comes from the goal's result, and a measure with none is null", measuresOf([{ id: "launch", measures: [{ id: "signups", statement: "Sign-ups" }, { id: "churn", statement: "Churn" }], result: { measures: [{ id: "signups", value: 120 }] } }]).get("launch/signups") === 120 && measuresOf([{ id: "launch", measures: [{ id: "churn", statement: "Churn" }] }]).get("launch/churn") === null);

// One venture folder: the facts read from its records, the verdict attached when the time boxes are read, and the command.
const dir = mkdtempSync(join(tmpdir(), "naive-time-box-exit-"));
try {
  const put = (rel: string, body: unknown) => { mkdirSync(join(dir, rel.split("/").slice(0, -1).join("/")), { recursive: true }); writeFileSync(join(dir, rel), JSON.stringify(body, null, 2) + "\n"); };
  writeFileSync(join(dir, "venture.json"), JSON.stringify({ id: "v", name: "V", phase: "discovery", departments: ["marketing-and-sales"] }));
  put("foundation/goals/launch.json", { venture: "v", id: "launch", statement: "Reach the first hundred", kind: "venture", measures: [{ id: "signups", statement: "Sign-ups" }], result: { measures: [{ id: "signups", value: 120 }] } });
  const criteria = [
    { id: "problem-written", statement: "The problem record is written.", judged_by: "record" as const, record: "foundation/problem" },
    { id: "hundred-signups", statement: "A hundred people signed up.", judged_by: "measure" as const, measure: "launch/signups", threshold: 100 },
    { id: "founder-says-so", statement: "The founder says the campaign is done.", judged_by: "person" as const },
  ];
  put("operations/time-boxes/spring.json", { id: "spring", kind: "campaign", title: "Spring", goal: "Sell the first hundred", starts: "2026-06-10T00:00:00.000Z", ends: "2026-06-24T00:00:00.000Z", status: "active", functions: ["marketing-and-sales"], exit_criteria: criteria });

  const read = () => runSync(readTimeBoxes(dir));
  const first = read()[0];
  expect("the verdict is attached when the time boxes are read", first.exit?.criteria.length === 3 && first.exit?.met === false, first.exit);
  expect("the record criterion is unmet while the record is not there, and the measure is met from the goal's result", first.exit?.criteria[0].state === "unmet" && first.exit?.criteria[1].state === "met", first.exit?.criteria);
  const got = runSync(exitFacts(dir, read()));
  expect("the facts hold the route it names and the venture's measure with its value", got.known.has("foundation/problem") && !got.live.has("foundation/problem") && got.measures.get("launch/signups") === 120, { known: [...got.known], live: [...got.live], measures: [...got.measures] });

  // A campaign-daily-review runs only during a campaign, so an open campaign covering marketing-and-sales shows it.
  const covered = () => runSync(dueFor(dir, now)).filter((e) => e.workflow === "marketing-and-sales/campaign-daily-review")[0];
  expect("while the campaign is open it covers the workflow", covered().time_box?.id === "spring" && covered().status !== "not-due", covered());

  put("foundation/problem.json", { venture: "v", problem: "Nobody knows what we sell." });
  put("operations/time-boxes/spring.json", { id: "spring", kind: "campaign", title: "Spring", goal: "Sell the first hundred", starts: "2026-06-10T00:00:00.000Z", ends: "2026-06-24T00:00:00.000Z", status: "active", functions: ["marketing-and-sales"],
    exit_criteria: [criteria[0], criteria[1], { ...criteria[2], confirmed_by: { person: "Ada", at: "2026-06-14T09:00:00.000Z" } }] });
  const after = read()[0];
  expect("once the record is live and the founder has confirmed, every criterion is met", after.exit?.met === true && after.exit?.criteria.every((v) => v.state === "met"), after.exit?.criteria);
  expect("a met campaign is reported as met and stops covering the workflow, as an ended one does", runSync(exitsFor(dir, now))[0].state === "met" && covered().status === "not-due" && covered().time_box === null, covered());

  const run = (args: string[]) => spawnSync("node", [join(import.meta.dirname, "time-box-exit.ts"), dir, ...args], { encoding: "utf8" });
  const listing = run(["list"]);
  expect("the listing gives the state, the goal and every criterion", listing.status === 0 && /^met {6}/m.test(listing.stdout) && /founder-says-so/.test(listing.stdout) && /a person closes it/.test(listing.stdout), listing.stdout || listing.stderr);
  const json = run(["--json", "--at", now]);
  expect("the same as JSON", json.status === 0 && (JSON.parse(json.stdout) as { time_boxes: { state: string }[] }).time_boxes[0].state === "met", json.stdout.slice(0, 200) || json.stderr);
  expect("a bad moment is a usage error", run(["--at", "whenever"]).status === 2);
} finally {
  rmSync(dir, { recursive: true, force: true });
}

if (failed) { console.log(`\n${failed} failing`); process.exit(1); }
console.log("\ntime box exit criteria: all passed");
