// Tests packages/naive/src/checks/check-judges.ts: the shipped question files and judge steps pass, and a copy broken
// on each rule fails with that rule's message. Also tests the option-order helpers in
// packages/naive/src/core/judge-questions.ts against stand-in judges.
//
//   node packages/naive/src/checks/check-judges-test.ts

import { cpSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { spawnSync } from "node:child_process";
import { optionOrderStable, question, reverseOptions, questionsBeside } from "../core/judge-questions.ts";
import type { ChoiceQuestion } from "../core/judge-protocol.ts";
import { repeatedKeys } from "./check-judges.ts";

const repo = new URL("../../../..", import.meta.url).pathname;
const CHECK = join(repo, "packages/naive/src/checks/check-judges.ts");
let fails = 0;
const ok = (name: string, pass: unknown, detail = "") => { console.log(`${pass ? "ok  " : "FAIL"}  ${name}${pass || !detail ? "" : `\n      ${detail}`}`); if (!pass) fails++; };
const run = (root?: string) => spawnSync(process.execPath, [CHECK, ...(root ? ["--root", root] : [])], { encoding: "utf8" });

// The shipped files pass.
const shipped = run();
ok("the shipped question files and judge steps pass", shipped.status === 0, shipped.stdout + shipped.stderr);

// A copy holding what the check reads: every question file and the module it names, the default detectors, the workflows.
const files = (dir: string): string[] => readdirSync(dir).flatMap((n) => { const p = join(dir, n); return n === "node_modules" ? [] : statSync(p).isDirectory() ? files(p) : [p]; });
const src = join(repo, "packages/naive/src");
const questionFiles = files(src).filter((p) => p.endsWith(".questions.json")).map((p) => p.slice(repo.length));
function copy(): string {
  const d = mkdtempSync(join(tmpdir(), "check-judges-"));
  const put = (rel: string) => { mkdirSync(dirname(join(d, rel)), { recursive: true }); cpSync(join(repo, rel), join(d, rel)); };
  for (const q of questionFiles) { put(q); const m = JSON.parse(readFileSync(join(repo, q), "utf8")).module; if (m) put(m); }
  cpSync(join(repo, "packages/naive/template/governance/detectors"), join(d, "packages/naive/template/governance/detectors"), { recursive: true });
  for (const fn of readdirSync(join(src, "functions"))) {
    const w = join(src, "functions", fn, "workflows");
    try { if (statSync(w).isDirectory()) cpSync(w, join(d, "packages/naive/src/functions", fn, "workflows"), { recursive: true }); } catch { /* a folder with no workflows */ }
  }
  return d;
}
/** A question file and a workflow as the cases edit them. */
type Q = { site: string; module?: string; detector: string; line: { yes: number; no?: number; reason?: string }; state?: unknown; fills: Record<string, string>; questions: Record<string, { criteria: Record<string, string> | string[] }> };
type W = { steps: { judge?: { questions: unknown; detector: string } }[] };
const edit = <T>(d: string, rel: string, f: (j: T) => void) => { const p = join(d, rel); const j = JSON.parse(readFileSync(p, "utf8")) as T; f(j); writeFileSync(p, JSON.stringify(j, null, 2)); };
const VT = "packages/naive/src/engine/venture-type.questions.json";
const FR = "packages/naive/src/engine/feedback-route.questions.json";
const CT = "packages/naive/src/engine/case-triage.questions.json";
const WF = "packages/naive/src/functions/customer-service/workflows/case-triage.json";

const clean = copy();
const base = run(clean);
ok("an untouched copy passes", base.status === 0, base.stdout + base.stderr);
rmSync(clean, { recursive: true, force: true });

const cases: [string, (d: string) => void, RegExp][] = [
  ["a question file that is not JSON fails", (d) => writeFileSync(join(d, VT), "{ not json"), /venture-type\.questions\.json: not JSON/],
  ["a repeated key fails, since JSON keeps only its last value", (d) => { const p = join(d, FR); writeFileSync(p, readFileSync(p, "utf8").replace('"inbox": "None of these fits, so a person reads it"', '"inbox": "None of these fits, so a person reads it",\n        "decisions": "twice"')); }, /the key decisions is repeated inside one object/],
  ["a file that breaks the schema fails", (d) => edit<Q>(d, VT, (j) => { delete j.state; }), /venture-type\.questions\.json: .*state/],
  ["a site that is not the file's name fails", (d) => edit<Q>(d, VT, (j) => { j.site = "venture-kind"; }), /its site is venture-kind, but the file is named for venture-type/],
  ["a module that does not exist fails", (d) => edit<Q>(d, VT, (j) => { j.module = "packages/naive/src/engine/nowhere.ts"; }), /its module packages\/naive\/src\/engine\/nowhere\.ts is not a file/],
  ["a module that does not name the site fails", (d) => edit<Q>(d, VT, (j) => { j.module = "packages/naive/src/engine/feedback-route.ts"; }), /does not name the site "venture-type"/],
  ["a detector Naive does not ship fails", (d) => edit<Q>(d, VT, (j) => { j.detector = "no-such-detector"; }), /its detector no-such-detector is not one of Naive's default detectors/],
  ["a line that differs from its detector's fails", (d) => edit<Q>(d, VT, (j) => { j.line.yes = 0.55; }), /its line \(yes 0\.55\) differs from detector venture-type's \(yes 0\.5\)/],
  ["a line other than Typesafe's default with no reason fails", (d) => edit<Q>(d, VT, (j) => { delete j.line.reason; }), /its line is not Typesafe's default \(yes 0\.7, no 0\.3\), so it names a reason/],
  ["a Choice with no options fails", (d) => edit<Q>(d, FR, (j) => { j.questions.destination.criteria = {}; }), /feedback-route\.questions\.json: .*destination|criteria/],
  ["a Choice with more than 255 options fails", (d) => edit<Q>(d, FR, (j) => { j.questions.destination.criteria = Object.fromEntries(Array.from({ length: 256 }, (_, i) => [`o${i}`, "x"])); }), /destination/],
  ["a Choice whose options differ only in case fails", (d) => edit<Q>(d, FR, (j) => { (j.questions.destination.criteria as Record<string, string>).Inbox = "again"; }), /names the options inbox and Inbox, which differ only in case or spacing/],
  ["a Score with one level fails", (d) => edit<Q>(d, "packages/naive/src/functions/strategy/frameworks/idea-map/idea-graph.questions.json", (j) => { j.questions.concrete.criteria = ["only one"]; }), /concrete/],
  ["a Score with eleven levels fails", (d) => edit<Q>(d, "packages/naive/src/functions/strategy/frameworks/idea-map/idea-graph.questions.json", (j) => { j.questions.concrete.criteria = Array.from({ length: 11 }, (_, i) => `level ${i}`); }), /concrete/],
  ["a question with null instructions fails, since it maps to no Decision", (d) => edit<Q>(d, VT, (j) => { Object.assign(j.questions.type, { instructions: null }); }), /question type: a noul question with null instructions is no decision.*cannot be asked as a Decision/],
  ["a Score level with no description fails, since it maps to no Decision", (d) => edit<Q>(d, "packages/naive/src/functions/strategy/frameworks/idea-map/idea-graph.questions.json", (j) => { (j.questions.concrete.criteria as unknown[])[0] = null; }), /question concrete: score level 0 has no description.*cannot be asked as a Decision/],
  ["criteria that need a date fail", (d) => edit<Q>(d, CT, (j) => { (j.questions.route.criteria as Record<string, string>).defect = "The defect was reported before the due date"; }), /question route has criteria that need arithmetic or a date \("before the due"\)/],
  ["a placeholder fills does not list fails", (d) => edit<Q>(d, VT, (j) => { delete j.fills.examples; }), /question type uses the placeholder \{examples\}, which fills does not list/],
  ["an open choice whose options fill is not listed fails", (d) => edit<Q>(d, CT, (j) => { delete j.fills.reasons; }), /question reason takes its options from \{reasons\}, which fills does not list/],
  ["a fill no question uses fails", (d) => edit<Q>(d, VT, (j) => { j.fills.unused = "nothing"; }), /fills lists \{unused\}, which no question uses/],
  ["a step whose questions path is no question file fails", (d) => edit<W>(d, WF, (j) => { j.steps[0].judge!.questions = "packages/naive/src/engine/nowhere.questions.json"; }), /step classify names its questions as packages\/naive\/src\/engine\/nowhere\.questions\.json, which is not a question file/],
  ["a step whose detector is not its question file's fails", (d) => edit<W>(d, WF, (j) => { j.steps[0].judge!.detector = "feed-decisions"; }), /step classify names the detector feed-decisions, but its question file packages\/naive\/src\/engine\/case-triage\.questions\.json names case-triage/],
  ["a step whose detector Naive does not ship fails", (d) => edit<W>(d, WF, (j) => { j.steps[4].judge = { questions: [{ id: "q", type: "Noul", criteria: "Is it a defect?" }], detector: "customer-service-route" }; }), /step route names the detector customer-service-route, which is not one of Naive's default detectors/],
  ["an inline Choice whose options differ only in spacing fails", (d) => edit<W>(d, WF, (j) => { j.steps[4].judge = { questions: [{ id: "q", type: "Choice", options: ["buying interest", "buying  interest"], criteria: "Which?" }], detector: "case-triage" }; }), /asks question q with the options buying interest and buying {2}interest/],
];
for (const [name, breakIt, expect] of cases) {
  const d = copy();
  try {
    breakIt(d);
    const r = run(d);
    ok(name, r.status === 1 && expect.test(r.stdout + r.stderr), `exit ${r.status}: ${(r.stdout + r.stderr).slice(0, 600)}`);
  } finally { rmSync(d, { recursive: true, force: true }); }
}

// repeatedKeys reads the raw text.
ok("repeatedKeys finds a key written twice in one object and not one written in two", JSON.stringify(repeatedKeys('{"a": {"x": 1, "x": 2}, "b": {"x": 3}, "c": ["x", "x"]}')) === '["x"]');

// Placeholders: a missing fill is named.
let named = "";
try { question(questionsBeside(new URL("../engine/venture-type.ts", import.meta.url).href, "venture-type"), "type", { label: "shop" }); } catch (e) { named = (e as Error).message; }
ok("a placeholder with no fill throws, naming it", /placeholder \{about\} has no fill/.test(named), named);

// Option order: a judge that reads the labels picks the same in either order; one that takes the first option does not.
const destination = question(questionsBeside(new URL("../engine/feedback-route.ts", import.meta.url).href, "feedback-route"), "destination") as ChoiceQuestion;
ok("reverseOptions keeps every label and description and reverses their order", JSON.stringify(Object.entries(reverseOptions(destination).criteria)) === JSON.stringify(Object.entries(destination.criteria).reverse()));
const byLabel = (q: ChoiceQuestion) => Object.keys(q.criteria).find((k) => k === "product/bugs") ?? "";
const firstOption = (q: ChoiceQuestion) => Object.keys(q.criteria)[0] ?? "";
ok("a stand-in judge that reads the labels is stable under option order", await optionOrderStable(destination, byLabel));
ok("a stand-in judge that takes the first option is caught leaning on order", !(await optionOrderStable(destination, firstOption)));

console.log(fails ? `\n${fails} failing` : "\ncheck-judges: all pass");
process.exitCode = fails ? 1 : 0;
