// Tests scripts/fill-engines.ts: the rules give each kind of step its engine, feed-decisions splits into a match and
// a write-up, words that cite records gain a citation check, each file keeps its layout, and a rerun on a filled copy
// of the repository writes the same bytes.
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { engineOf, fillStep, fillWorkflow, rewrite, type Context, type Step } from "./fill-engines.ts";

const repo = new URL("..", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail = "") => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${detail.slice(0, 600)}`}`); if (!ok) failed++; };

const c: Context = {
  kinds: [{ id: "decision", performer: "person", when: [{ verbs: ["approve"] }], basis: "test" }],
  names: new Map([["9.6.1.4", "Approve payments"], ["9.1.1.1", "Plan the budget"]]),
  oneWayDoors: new Set(["legal-or-terms"]),
};
const step = (s: Partial<Step>): Step => ({ id: "s", do: "Write the note.", ...s });

expect("a step that asks the person is person", engineOf(step({ ask: true }), c) === "person");
expect("a step whose activity is a decision by default is person", engineOf(step({ do: "Prepare the bills.", activity: "9.6.1.4" }), c) === "person");
expect("a step that raises a one-way door is person", engineOf(step({ raises: ["legal-or-terms"] }), c) === "person");
expect("a step only a person may do is person", engineOf(step({ do: "Bring the return to the founder, because only a person files it." }), c) === "person");
expect("a computing verb is code", engineOf(step({ do: "Count the open cases by reason." }), c) === "code");
expect("a check against a date is code", engineOf(step({ do: "Check each lease whose notice date falls this quarter." }), c) === "code");
expect("a check is judge", engineOf(step({ do: "Check each case against the policy's reason list." }), c) === "judge");
expect("a listing that flags is judge", engineOf(step({ do: "Compare the tools in use with the spend and flag anything unused." }), c) === "judge");
expect("a listing with no judgment is generate", engineOf(step({ do: "List the bodies that set standards in the industry." }), c) === "generate");
{
  const [j] = fillStep("finance", "w", step({ id: "flag", do: "Check each case against the policy's reason list." }), c);
  expect("a placeholder judge asks its own sentence under the step-criteria detector", j.judge?.detector === "step-criteria" && Array.isArray(j.judge?.questions) && j.judge.questions[0]?.criteria === j.do, JSON.stringify(j));
}
expect("new words are generate", engineOf(step({ do: "Draft the reply from the help pages." }), c) === "generate");

{
  const out = fillWorkflow("finance", "w", [
    step({ id: "draft", do: "Draft the summary, citing the records behind each figure.", writes: ["purpose/money/summary"] }),
    step({ id: "feed-decisions", do: "Attach each finding to its decision and raise which to act on.", writes: ["decisions/*"], raises: ["set-priorities"], activity: "9.1.1.1", consider: { why: "w" } }),
  ], c);
  const ids = out.flat().map((s) => `${s.id}:${s.engine}`).join(" ");
  expect("a generate step that cites gains a citation check, and feed-decisions splits", ids === "draft:generate draft-check-citations:judge feed-decisions:judge feed-decisions-write:generate", ids);
  const [match, write] = out[1];
  expect("the match keeps the id, writes only decisions and names the feed-decisions detector", match.id === "feed-decisions" && JSON.stringify(match.writes) === '["decisions/*"]' && !match.raises && match.judge?.detector === "feed-decisions" && match.judge?.questions === "packages/naive/src/engine/feed-decisions.questions.json" && !!match.consider);
  expect("the write-up keeps the sentence, the raises and the activity", write.do.startsWith("Attach each finding") && write.raises?.[0] === "set-priorities" && write.activity === "9.1.1.1" && !!write.consider);
  expect("a filled workflow fills to itself", JSON.stringify(fillWorkflow("finance", "w", out.flat(), c).flat()) === JSON.stringify(out.flat()));
  const owd = fillWorkflow("finance", "w", [step({ id: "feed-decisions", do: "Raise the terms.", writes: ["decisions/*"], raises: ["legal-or-terms"] })], c).flat();
  expect("a feed-decisions write-up that raises a one-way door is person", owd[1]?.engine === "person", JSON.stringify(owd));
  const judged = fillWorkflow("finance", "w", [step({ id: "draft", do: "Draft the note, citing its records." }), step({ id: "check", do: "Check each citation against its record." })], c).flat();
  expect("no citation check is added before a step that is already a judge", judged.map((s) => s.id).join(" ") === "draft check", judged.map((s) => s.id).join(" "));
}

{
  const compact = '{\n  "id": "w",\n  "steps": [\n    { "id": "a", "do": "Write it.", "writes": ["x"] },\n    {\n      "id": "b",\n      "do": "Check it.",\n      "raises": ["y"]\n    }\n  ],\n  "done_criteria": []\n}\n';
  const json = JSON.parse(compact) as { steps: Step[] };
  const groups = fillWorkflow("finance", "w", json.steps, c);
  const out = rewrite(compact, groups);
  expect("a hand-written file keeps each step's layout, with the engine after do", out.includes('{ "id": "a", "do": "Write it.", "engine": "generate", "writes": ["x"] }') && out.includes('      "do": "Check it.",\n      "engine": "judge",\n      "judge": {'), out);
  expect("the rewritten file parses to the filled steps", JSON.stringify((JSON.parse(out) as { steps: Step[] }).steps) === JSON.stringify(groups.flat()));
  const pretty = `${JSON.stringify(json, null, 2)}\n`;
  expect("a JSON.stringify file is written by JSON.stringify again", rewrite(pretty, groups) === `${JSON.stringify({ ...json, steps: groups.flat() }, null, 2)}\n`);
}

{
  const d = mkdtempSync(join(tmpdir(), "fill-engines-"));
  try {
    for (const p of ["packages/naive/src/functions", "packages/naive/template/governance/delegation.json"]) cpSync(join(repo, p), join(d, p), { recursive: true });
    const run = () => spawnSync("node", [join(repo, "scripts/fill-engines.ts"), "--root", d, "--json"], { encoding: "utf8" });
    const snapshot = () => readdirSync(join(d, "packages/naive/src/functions"), { recursive: true, encoding: "utf8" }).filter((f) => f.includes("workflows/") && f.endsWith(".json")).sort().map((f) => readFileSync(join(d, "packages/naive/src/functions", f), "utf8")).join("\n");
    const first = run();
    expect("the fill runs on a copy", first.status === 0, first.stderr);
    const before = snapshot();
    const second = run();
    const summary = JSON.parse(second.stdout) as { changed: number };
    expect("a rerun changes no file and writes the same bytes", second.status === 0 && summary.changed === 0 && snapshot() === before, second.stdout + second.stderr);
    const missing = before.split("\n").length && readdirSync(join(d, "packages/naive/src/functions"), { recursive: true, encoding: "utf8" })
      .filter((f) => f.includes("workflows/") && f.endsWith(".json"))
      .flatMap((f) => (JSON.parse(readFileSync(join(d, "packages/naive/src/functions", f), "utf8")) as { steps: Step[] }).steps.filter((s) => !s.engine).map((s) => `${f}:${s.id}`));
    expect("every step of the copy has an engine", Array.isArray(missing) && missing.length === 0, String(missing));
  } finally { rmSync(d, { recursive: true, force: true }); }
}

if (failed) { console.log(`\n${failed} failing`); process.exit(1); }
console.log("fill engines: all passed");
