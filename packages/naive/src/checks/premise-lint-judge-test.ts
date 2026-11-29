#!/usr/bin/env node
// Tests the premise lint's judge (packages/naive/src/checks/premise-lint.ts, EE-262): the request asks a vague Noul and
// a term Choice per statement and a pair Choice per short-listed pair; the judge adds a vague term the word list
// missed, at most warn in the band; a sure same restates a pair Jaccard missed, a sure contradicts names a
// contradiction, a sure related clears a pair Jaccard flagged; judgePremises asks through the seam with a stand-in
// judge, and with no judge every rule is the word list and Jaccard and the command says so.
//   node packages/naive/src/checks/premise-lint-judge-test.ts

import { mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { requestErrors, type JudgeAnswer } from "../core/judge-protocol.ts";
import { decidePremises, judgePremises, lint, premiseRequest } from "./premise-lint.ts";
import { asked, graph, NO_JUDGE } from "../engine/premise-graph.ts";

let fails = 0;
const ok = (name: string, cond: boolean, detail?: unknown) => { console.log(`${cond ? "pass" : "FAIL"}  ${name}`); if (!cond) { fails++; if (detail !== undefined) console.log(JSON.stringify(detail, null, 2)); } };
const put = (dir: string, rel: string, o: unknown) => { mkdirSync(join(dir, rel, ".."), { recursive: true }); writeFileSync(join(dir, rel), JSON.stringify(o, null, 2)); };

const dir = mkdtempSync(join(tmpdir(), "premise-judge-"));
put(dir, "venture.json", { id: "fixture", name: "Fixture", phase: "discovery" });
put(dir, "naive.config.json", { premise_lint: { rules: { "undefined-term": "error", conflict: "error" } } });
// No word of the VAGUE list, and still vague.
put(dir, "foundation/goals/traction.json", { id: "traction", statement: "Reach product-led traction with cafes.", kind: "venture", why: "w", owner: "T", measures: [{ id: "cafes", statement: "Cafes", target: 10 }] });
// Two bets that say one thing in other words (Jaccard under 0.6), and two that share words and contradict.
put(dir, "foundation/bets/reorder.json", { id: "reorder", kind: "forecast", statement: "Cafe owners will pay for a weekly reorder draft." });
put(dir, "foundation/bets/reorder-pay.json", { id: "reorder-pay", kind: "forecast", statement: "Owners of cafes pay for the reorder draft each week." });
put(dir, "foundation/bets/rush.json", { id: "rush", kind: "forecast", statement: "Cafes run out of oat milk during the weekend rush." });
put(dir, "foundation/bets/no-rush.json", { id: "no-rush", kind: "forecast", statement: "Cafes never run out of oat milk during the weekend rush." });

const g = graph(dir);
const a = asked(g);
const keyOf = (route: string) => a.statements.findIndex((s) => s.record === route) + 1;
const pairOf = (x: string, y: string) => a.pairs.findIndex((p) => p.key === `foundation/bets/${x}|foundation/bets/${y}` || p.key === `foundation/bets/${y}|foundation/bets/${x}`) + 1;
ok("every statement the lint reads is asked once, with its text", a.statements.length === 5 && keyOf("foundation/goals/traction") > 0, a.statements.map((s) => s.record));
ok("pairs at Jaccard 0.3 or more are on the short list, the paraphrase included", pairOf("reorder", "reorder-pay") > 0 && pairOf("rush", "no-rush") > 0, a.pairs.map((p) => `${p.key} ${p.overlap.toFixed(2)}`));
const req = premiseRequest(a.statements, a.pairs);
ok("the request is one the judge protocol carries: a vague Noul and a term Choice per statement, a pair Choice per pair", requestErrors(req).length === 0 && "vague:1" in req.questions && "term:1" in req.questions && "pair:1" in req.questions, requestErrors(req));
ok("the state holds the statements' text and no owner", !JSON.stringify(req.state).includes("\"owner\""));

// With no judge: the word list and Jaccard, as before.
const plain = lint(dir, { judged: NO_JUDGE });
const conflicts = (fs: typeof plain) => fs.filter((f) => f.aspect === "conflict").map((f) => `${f.record}<${f.links[0]}`).sort();
ok("with no judge the vague goal is not flagged and only the high-overlap pair restates", !plain.some((f) => f.aspect === "undefined-term" && f.record === "foundation/goals/traction")
  && conflicts(plain).join() === "foundation/bets/rush<foundation/bets/no-rush", conflicts(plain));

const noul = (p: number): JudgeAnswer => ({ type: "noul", noul: p });
const choice = (c: string, confidence: number): JudgeAnswer => ({ type: "choice", choice: c, confidence });
const t = keyOf("foundation/goals/traction");
const answers: Record<string, JudgeAnswer> = { [`vague:${t}`]: noul(0.9), [`term:${t}`]: choice("traction", 0.85), [`pair:${pairOf("reorder", "reorder-pay")}`]: choice("same", 0.9), [`pair:${pairOf("rush", "no-rush")}`]: choice("contradicts", 0.92) };
const judged = lint(dir, { judged: decidePremises(a.statements, a.pairs, answers) });
const vague = judged.find((f) => f.aspect === "undefined-term" && f.record === "foundation/goals/traction");
ok("a vague term the word list missed is a finding at the rule's level, naming the judge's term", vague?.severity === "error" && vague.term === "traction" && vague.by === "judge", vague);
ok("a sure same restates the paraphrase Jaccard missed", judged.some((f) => f.aspect === "conflict" && /restates/.test(f.question) && [f.record, f.links[0]].sort().join() === "foundation/bets/reorder,foundation/bets/reorder-pay"), judged.filter((f) => f.aspect === "conflict"));
const rushPair = (f: { record: string, links: string[] }) => [f.record, f.links[0]].sort().join() === "foundation/bets/no-rush,foundation/bets/rush";
ok("a sure contradicts names a contradiction instead of a restatement", judged.some((f) => /contradicts/.test(f.question) && rushPair(f)) && !judged.some((f) => /restates/.test(f.question) && rushPair(f)));
const band = lint(dir, { judged: decidePremises(a.statements, a.pairs, { [`vague:${t}`]: noul(0.5) }) }).find((f) => f.aspect === "undefined-term" && f.record === "foundation/goals/traction");
ok("in the band the finding is at most warn and asks which term, since none was sure", band?.severity === "warn" && band.band === true && !band.term && /Which term/.test(band.question), band);
ok("a clear no adds nothing", !lint(dir, { judged: decidePremises(a.statements, a.pairs, { [`vague:${t}`]: noul(0.1) }) }).some((f) => f.aspect === "undefined-term" && f.record === "foundation/goals/traction"));
const related = lint(dir, { judged: decidePremises(a.statements, a.pairs, { [`pair:${pairOf("rush", "no-rush")}`]: choice("related", 0.9) }) });
ok("a sure related clears a pair Jaccard flagged", !related.some((f) => f.aspect === "conflict" && rushPair(f)));
const unsure = lint(dir, { judged: decidePremises(a.statements, a.pairs, { [`pair:${pairOf("rush", "no-rush")}`]: choice("related", 0.5) }) }).find((f) => f.aspect === "conflict" && rushPair(f));
ok("an unsure pair keeps Jaccard's call, at most warn", unsure?.severity === "warn" && unsure.band === true, unsure);

// Through the seam.
const off = await judgePremises(dir, { cmd: "", send: true });
ok("with no judge nothing is judged and it says the word list and Jaccard decided", off.judged === NO_JUDGE && /no-judge/.test(off.withheld ?? "") && /word list and Jaccard/.test(off.withheld ?? ""), off);
const cli = spawnSync(process.execPath, [new URL("./premise-lint.ts", import.meta.url).pathname, dir, "--json"], { encoding: "utf8", env: { ...process.env, NAIVE_JUDGE_CMD: "" } });
ok("the command says when the judge was not asked", /"asked": false/.test(cli.stdout) && /not-consented|no-judge/.test(cli.stdout), cli.stdout.slice(0, 400) + cli.stderr);
const script = join(dir, "judge.mjs");
writeFileSync(script, `let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
const answer = (k, q) => k.startsWith("vague:") ? { type: "noul", noul: req.state.statements[k.slice(6)].text.includes("traction") ? 0.9 : 0.05 }
  : k.startsWith("term:") ? { type: "choice", choice: Object.keys(q.criteria).includes("traction") ? "traction" : Object.keys(q.criteria)[0], confidence: 0.8 }
  : { type: "choice", choice: req.state.pairs[k.slice(5)].b.includes("never") || req.state.pairs[k.slice(5)].a.includes("never") ? "contradicts" : "same", confidence: 0.9 };
console.log(JSON.stringify({ model: "stand-in", answers: Object.fromEntries(Object.entries(req.questions).map(([k, q]) => [k, answer(k, q)])) }));
`);
const on = await judgePremises(dir, { cmd: ["node", script], send: true });
const viaSeam = lint(dir, { judged: on.judged });
ok("judgePremises asks the stand-in judge and its answers reach the lint", on.model === "stand-in" && viaSeam.some((f) => f.record === "foundation/goals/traction" && f.term === "traction" && f.by === "judge"), on);

if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log("premise-lint judge: all pass");
