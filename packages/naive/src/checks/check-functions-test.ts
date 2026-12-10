// Breaks check-functions.ts on copies of the repository: each rule fails when its file is wrong, and the real
// repository passes without --complete.
import { spawn, spawnSync } from "node:child_process";
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { availableParallelism, tmpdir } from "node:os";
import { join } from "node:path";

const repo = new URL("../../../..", import.meta.url).pathname;
const check = join(repo, "packages/naive/src/checks/check-functions.ts");
let failed = 0;
const expect = (name: string, ok: boolean, detail = "") => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${detail.slice(0, 800)}`}`); if (!ok) failed++; };
const run = (root: string, ...a: string[]) => spawnSync("node", [check, "--root", root, ...a], { encoding: "utf8" });

// CI splits the copies across shards (--part 2/3). With no flag the whole file runs, as before.
const partAt = process.argv.indexOf("--part");
const [part, parts] = partAt >= 0 ? (process.argv[partAt + 1] ?? "").split("/").map(Number) : [1, 1];
if (!(Number.isInteger(part) && Number.isInteger(parts) && part >= 1 && part <= parts)) {
  console.error("--part takes <i>/<n>, for example --part 2/3");
  process.exit(2);
}
if (part === 1) {
  const real = run(repo);
  expect("the repository's function modules pass", real.status === 0, real.stdout + real.stderr);
}

const copy = (): string => {
  const d = mkdtempSync(join(tmpdir(), "check-functions-"));
  for (const p of ["packages/naive/src/functions", "packages/naive/src/records", "packages/naive/src/roles", "packages/naive/template/governance", "packages/naive/src/engine/need-now.json"]) cpSync(join(repo, p), join(d, p), { recursive: true });
  // The question files a judge step names, so a copy carries no finding of its own and each case fails only on its rule.
  for (const f of readdirSync(join(repo, "packages/naive/src/engine")).filter((x) => x.endsWith(".questions.json"))) {
    cpSync(join(repo, "packages/naive/src/engine", f), join(d, "packages/naive/src/engine", f));
  }
  return d;
};
type Row = { class: string, level: string, approver?: string, examples: string[] };
type Step = { id?: string, do?: string, engine?: string, judge?: { questions: unknown, detector?: string }, reads?: string[], writes?: string[], raises?: string[], skill?: string, activity?: string, consider?: { why?: string, when?: string } };
type Trigger = { kind: string, cadence?: string, route?: string };
type Subject = { kind?: string, from?: string, list?: string, means?: string };
type Doc = { rows: Row[], steps: Step[], reads?: string[], intake?: string, clusters?: string[], grants: { id: string }[], measures?: string[], trigger?: Trigger, subject?: Subject };
const SUBJECT: Subject = { kind: "experiment", from: "packages/naive/src/functions/strategy/experiments.json", list: "experiments", means: "The run tests the idea with that one experiment." };
const edit = (root: string, rel: string, f: (j: Doc) => void) => { const p = join(root, rel); const j = JSON.parse(readFileSync(p, "utf8")) as Doc; f(j); writeFileSync(p, JSON.stringify(j, null, 2) + "\n"); };
const editText = (root: string, rel: string, f: (t: string) => string) => { const p = join(root, rel); writeFileSync(p, f(readFileSync(p, "utf8"))); };
const CATALOG_ACTIVITY = (JSON.parse(readFileSync(join(repo, "packages/naive/src/functions/activities.json"), "utf8")) as { activities: { id: string, process_group: string }[] }).activities.find((x) => x.process_group.startsWith("3."))?.id ?? "";
const FIN = "packages/naive/src/functions/finance";
const cases: [string, (d: string) => void, RegExp][] = [
  ["a one-way door that is not escalate fails", (d) => edit(d, `${FIN}/decisions.json`, (j) => { const row = j.rows.find((r) => r.class === "ownership-or-control"); if (row) row.level = "decide"; }), /ownership-or-control is a one-way door or never redelegated/],
  ["a class decision-rights does not have fails", (d) => edit(d, `${FIN}/decisions.json`, (j) => { j.rows.push({ class: "made-up", level: "decide", examples: ["x"] }); }), /made-up is not in decision-rights/],
  ["a workflow that reads a route the router does not serve fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.reads = [...(j.reads ?? []), "knowledge/sources"]; }), /reads knowledge\/sources, which no route serves/],
  ["a step that reads a route the router does not serve fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.steps[0].reads = ["finance/nowhere"]; }), /step \S+ reads finance\/nowhere, which no route serves/],
  ["a step that writes outside the function's reach fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.steps[0].writes = ["foundation/problem"]; }), /outside the function's write reach/],
  ["a step that writes the team plan fails, whoever owns its record type", (d) => edit(d, "packages/naive/src/functions/human-capital/workflows/intake.json", (j) => { j.steps[0].writes = ["people/team-plan"]; }), /writes people\/team-plan, outside the function's write reach/],
  ["a step that raises a class with no row fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.steps[0].raises = ["production-ship"]; }), /raises production-ship, which decisions.json has no row for/],
  ["a workflow with two steps of one id fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.steps[1].id = j.steps[0].id; }), /two steps share the id/],
  ["a workflow whose every step is one to consider fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { for (const s of j.steps) s.consider = { why: "It may help." }; }), /every step is one to consider/],
  ["a step to consider that gives no reason fails the schema", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.steps[0].consider = { when: "There is a price." }; }), /consider/],
  ["a required intake step that writes a record type need-now suggests only later fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { delete j.steps[2].consider; }), /intake step ask-spend is required but writes finance\/spend\/\[id\], whose record type spend-register need-now suggests from Beachhead/],
  ["a required intake step that writes master data need-now never suggests fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { delete j.steps[1].consider; }), /intake step ask-accounts is required but writes money\/\[id\], whose record type money-account need-now suggests only when a person asks/],
  ["an intake step to consider whose when does not name the phase its record type starts in fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.steps[2].consider = { why: "Costs renew.", when: "The venture pays for a tool." }; }), /writes finance\/spend\/\[id\], which starts in Beachhead, but its consider\.when does not name Beachhead/],
  ["the strategy intake asking for the legacy telos record as a required step fails", (d) => edit(d, "packages/naive/src/functions/strategy/workflows/intake.json", (j) => { const step = j.steps.find((s) => s.id === "ask-telos"); if (step) step.writes = ["foundation/telos"]; }), /intake step ask-telos is required but writes foundation\/telos, whose record type telos need-now suggests from Validation/],
  ["a step whose activity APQC does not have fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.steps[0].activity = "9.1.1.99"; }), /performs activity 9\.1\.1\.99, which is not a level 4 activity in pcf\.json/],
  ["a step whose activity is an APQC process, not an activity, fails the schema", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.steps[0].activity = "9.1.1"; }), /activity/],
  ["a step whose APQC activity is under another function's category fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.steps[0].activity = "3.5.1.6"; }), /performs activity 3\.5\.1\.6, which is under APQC category 3\.0, not the function's 9\.0/],
  ["a step whose activity the catalog does not have fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.steps[0].activity = "no-such-activity"; }), /performs activity no-such-activity, which is not an activity in activities\.json/],
  ["a step whose catalog activity is under another function's category fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.steps[0].activity = CATALOG_ACTIVITY; }), /which is under APQC category 3\.0, not the function's 9\.0/],
  ["a step that loads a missing skill fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.steps[0].skill = "no-such-skill"; }), /skills\/ does not have/],
  ["an intake that is not a workflow fails", (d) => edit(d, `${FIN}/function.json`, (j) => { j.intake = "missing"; }), /intake missing is not a workflow/],
  ["an unknown capability cluster fails", (d) => edit(d, `${FIN}/function.json`, (j) => { j.clusters = ["vendor-x"]; }), /cluster vendor-x is not in capability-clusters/],
  ["an approver who holds no grant of the class fails", (d) => edit(d, "packages/naive/src/functions/it/decisions.json", (j) => { const row = j.rows.find((r) => r.class === "new-dependency-free"); if (row) row.approver = "product-lead"; }), /class new-dependency-free names approver product-lead, who holds no live grant of new-dependency-free reaching founder/],
  ["an approver whose grants miss a folder of the function's records fails", (d) => edit(d, "packages/naive/template/governance/delegation.json", (j) => { j.grants = j.grants.filter((g) => g.id !== "chief-of-staff-to-finance-lead-priorities-fund"); }), /class set-priorities names approver finance-lead, whose grants of set-priorities do not cover fund, where the function's records sit/],
  ["an agent.md that names another role fails", (d) => writeFileSync(join(d, `${FIN}/agent.md`), "---\nrole: strategy-agent\nfunction: finance\n---\n"), /does not name role: finance-agent/],
  // EE-215: goals, measures, the reach in prose, and the sections an agent reads.
  ["a workflow measure the function does not list fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.measures = ["learning"]; }), /moves measure kind learning, which function\.json does not list for finance/],
  ["a workflow with no goal fails the schema", (d) => editText(d, `${FIN}/workflows/intake.json`, (t) => t.replace(/^ {2}"goal":.*\n/m, "")), /goal/],
  ["a schedule with no cadence fails the schema", (d) => edit(d, `${FIN}/workflows/monthly-spend-review.json`, (j) => { delete j.trigger?.cadence; }), /cadence|trigger/],
  ["a cadence on an intake trigger fails the schema", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { if (j.trigger) j.trigger.cadence = "weekly"; }), /cadence|trigger/],
  ["an event trigger with no route fails the schema", (d) => edit(d, "packages/naive/src/functions/customer-service/workflows/case-triage.json", (j) => { delete j.trigger?.route; }), /route|trigger/],
  ["an event trigger watching a route no route serves fails", (d) => edit(d, "packages/naive/src/functions/customer-service/workflows/case-triage.json", (j) => { if (j.trigger) j.trigger.route = "support/nowhere"; }), /event trigger watches support\/nowhere, which no route serves/],
  ["a step that writes a route the router serves without a write action fails", (d) => edit(d, "packages/naive/src/functions/products/workflows/intake.json", (j) => { j.steps[0].writes = ["product/anatomy-answers"]; }), /writes product\/anatomy-answers, which the router serves without a write action/],
  ["a recommend row whose approver is not in the function's line fails", (d) => edit(d, `${FIN}/decisions.json`, (j) => { const row = j.rows.find((r) => r.class === "set-priorities"); if (row) row.approver = "no-such-role"; }), /recommends to no-such-role, who is not in this function's line/],
  ["an agent.md with no \"When you do not know\" section fails", (d) => editText(d, `${FIN}/agent.md`, (t) => t.replace("## When you do not know", "## Notes")), /has no "## When you do not know" section/],
  ["an agent.md whose sections are out of order fails", (d) => editText(d, `${FIN}/agent.md`, (t) => t.replace("## What you work toward", "## Skills").replace(/## Skills\n\nLoad a skill/, "## What you work toward\n\nLoad a skill")), /sections are out of order/],
  ["an agent.md whose Writes line claims a route outside the reach fails", (d) => editText(d, `${FIN}/agent.md`, (t) => t.replace("Writes: ", "Writes: the team plan (`people/team-plan`), ")), /Writes line claims people\/team-plan, which is outside the function's write reach/],
  ["an agent.md whose Writes line leaves out a route fails", (d) => editText(d, `${FIN}/agent.md`, (t) => t.replace("exits (`governance/exit`) and", "exits and")), /Writes line leaves out governance\/exit/],
  ["an agent.md with no Writes line fails", (d) => editText(d, `${FIN}/agent.md`, (t) => t.replace("\nWrites: ", "\nIt writes ")), /has no "Writes: " line/],
  ["an agent.md that never names a skill the module ships fails", (d) => editText(d, `${FIN}/agent.md`, (t) => t.replaceAll("`exit-planning`", "exit planning")), /never names skill exit-planning, which the module ships/],
  ["an agent.md naming a lead whose portfolio does not hold the function fails", (d) => editText(d, `${FIN}/agent.md`, (t) => t.replace("lead: finance-lead", "lead: growth-lead")), /names lead growth-lead, but finance-lead is the lead whose portfolio holds finance/],
  // A workflow that runs once per thing: the list its subjects come from must resolve.
  ["a subject naming a file this repository does not have fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.subject = { ...SUBJECT, from: "packages/naive/src/functions/strategy/no-such.json" }; }), /its subject names packages\/naive\/src\/functions\/strategy\/no-such\.json, which this repository does not have/],
  ["a subject naming a list the file has not fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.subject = { ...SUBJECT, list: "trials" }; }), /its subject names the list trials in packages\/naive\/src\/functions\/strategy\/experiments\.json, which has no such array/],
  ["a subject naming a path outside this repository fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.subject = { ...SUBJECT, from: "../elsewhere/list.json" }; }), /its subject names \.\.\/elsewhere\/list\.json, which is not a path inside this repository/],
  ["a subject on anything but a request trigger fails, because the loop would start it with none named", (d) => edit(d, "packages/naive/src/functions/finance/workflows/monthly-spend-review.json", (j) => { j.subject = SUBJECT; }), /it runs once per experiment but its trigger is schedule/],
  ["a subject that does not say what naming one means fails the schema", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.subject = { kind: SUBJECT.kind, from: SUBJECT.from, list: SUBJECT.list }; }), /means|subject/],
  // EE-254: the engine of every step.
  ["a step with no engine fails the schema", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { delete j.steps[0].engine; }), /engine/],
  ["a judge step with no detector fails the schema", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.steps[0].engine = "judge"; j.steps[0].judge = { questions: [{ id: "q", type: "Noul", criteria: "Is it a tool?" }] }; }), /detector|judge/],
  ["a code step that names judge questions fails the schema", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.steps[0].engine = "code"; j.steps[0].judge = { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }; }), /judge/],
  ["a judge step whose activity is a person's by default fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.steps[0].engine = "judge"; j.steps[0].judge = { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "feed-decisions" }; j.steps[0].activity = "9.6.1.4"; }), /is judge, but its activity 9\.6\.1\.4 is a decision a person performs by default/],
  ["a generate step that raises a one-way door fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.steps[0].engine = "generate"; j.steps[0].raises = ["ownership-or-control"]; }), /is generate, but it raises ownership-or-control, a one-way door/],
  ["a generate step that cites records with no citation check after it fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.steps[0].engine = "generate"; j.steps[0].do = "Write the summary, citing the record behind each figure."; }), /generates words that cite records, but the step after it is not a judge step that checks the citations/],
  ["a judge step whose questions path names no question file fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.steps[0].engine = "judge"; j.steps[0].judge = { questions: "packages/naive/src/engine/no-such.questions.json", detector: "feed-decisions" }; }), /names its questions as packages\/naive\/src\/engine\/no-such\.questions\.json, which is not a question file/],
  ["a judge step whose detector has a dot fails the schema", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.steps[0].engine = "judge"; j.steps[0].judge = { questions: "packages/naive/src/engine/feed-decisions.questions.json", detector: "finance.intake.x" }; }), /detector|pattern/],
  ["a judge question whose criteria compare dates fails", (d) => edit(d, `${FIN}/workflows/intake.json`, (j) => { j.steps[0].engine = "judge"; j.steps[0].judge = { questions: [{ id: "due", type: "Noul", criteria: "Is the bill due within 30 days?" }], detector: "x" }; }), /asks question due, whose criteria need arithmetic or a date \("days"\)/],
];
// Each case is its own copy and its own check, and the checks do not share a process. Running them one at a time
// is most of this file (about seven minutes for one check of seven seconds, fifty times). They run together, one per core.
const runP = (root: string, ...a: string[]) => new Promise<{ status: number | null, stdout: string, stderr: string }>((resolve, reject) => {
  const child = spawn(process.execPath, [check, "--root", root, ...a]);
  let stdout = "", stderr = "";
  child.stdout.setEncoding("utf8").on("data", (d: string) => { stdout += d; });
  child.stderr.setEncoding("utf8").on("data", (d: string) => { stderr += d; });
  child.on("error", reject);
  child.on("close", (status) => resolve({ status, stdout, stderr }));
});
const selected = cases.filter((_, i) => i % parts === part - 1);
const width = Math.max(1, Math.min(selected.length || 1, availableParallelism()));
let cursor = 0;
const lane = (): Promise<void> => {
  if (cursor >= selected.length) return Promise.resolve();
  const [name, breakIt, want] = selected[cursor++];
  const d = copy();
  try { breakIt(d); }
  catch (e) { rmSync(d, { recursive: true, force: true }); return Promise.reject(e); }
  return runP(d).then((r) => {
    expect(name, r.status === 1 && want.test(r.stdout), r.stdout + r.stderr);
  }).finally(() => { rmSync(d, { recursive: true, force: true }); }).then(lane);
};
await Promise.all(Array.from({ length: width }, lane));
if (part === 1) {
  const complete = run(repo, "--complete");
  expect("every one of the 13 modules is complete", complete.status === 0 && /13 checked, every one complete/.test(complete.stdout), complete.stdout);
  {
    const d = copy();
    try { rmSync(join(d, `${FIN}/agent.md`)); const r = run(d, "--complete"); expect("--complete names a missing piece", r.status === 1 && /finance\/agent.md: missing/.test(r.stdout), r.stdout); }
    finally { rmSync(d, { recursive: true, force: true }); }
  }
}

if (failed) { console.log(`\n${failed} failing`); process.exit(1); }
console.log("function modules check: all passed");
