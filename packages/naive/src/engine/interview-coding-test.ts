#!/usr/bin/env node
// Tests interview coding down the problem tree (packages/naive/src/engine/interview-coding.ts, EE-262): one Choice per
// level, the forms under the current one and none or this one; a sure answer descends and an unsure one leaves the
// interview uncoded; three Nouls code the form reached, a raised answer in the band leaves it uncoded and the other
// two in the band are left out and named; codeInterview asks through the judge seam with a stand-in judge, sends
// nothing without the interview's consent, and with no judge says so; it writes nothing.
//   node packages/naive/src/engine/interview-coding-test.ts

import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { requestErrors, type JudgeAnswer } from "../core/judge-protocol.ts";
import { codeInterview, codesRequest, decideCodes, descend, NONE, stepRequest, THIS } from "./interview-coding.ts";
import { nodesOf } from "./problems.ts";

let fails = 0;
const ok = (name: string, cond: boolean, detail?: unknown) => { console.log(`${cond ? "pass" : "FAIL"}  ${name}`); if (!cond) { fails++; if (detail !== undefined) console.log(JSON.stringify(detail, null, 2)); } };

const problem = { venture: "cafe", statement: "Cafes lose sales when stock runs out.", segment: "independent cafes", evidence: [], forms: [
  { id: "rush", statement: "Stock runs out during the weekend rush." },
  { id: "oat", statement: "Oat milk runs out first.", parent: "rush" },
  { id: "price", statement: "Suppliers change prices without notice." },
] };
const nodes = nodesOf(problem as Parameters<typeof nodesOf>[0]);
const choice = (c: string, confidence: number): JudgeAnswer => ({ type: "choice", choice: c, confidence });
const noul = (p: number): JudgeAnswer => ({ type: "noul", noul: p });

const root = stepRequest(nodes, null, "transcript");
ok("the root step offers the forms under the root statement and none", requestErrors(root).length === 0 && root.questions.pick.type === "choice" && Object.keys(root.questions.pick.criteria).sort().join() === ["none", "price", "rush"].join(), root.questions.pick);
const below = stepRequest(nodes, "rush", "transcript");
ok("a lower step offers the forms under the one picked and this one", below.questions.pick.type === "choice" && Object.keys(below.questions.pick.criteria).sort().join() === ["oat", THIS].join() && (below.state.problems as Record<string, string>)[THIS] === nodes[0].statement, below);
ok("a sure pick with forms under it descends", JSON.stringify(descend(nodes, null, choice("rush", 0.8))) === JSON.stringify({ next: "rush" }));
ok("a sure pick with nothing under it is the form reached", JSON.stringify(descend(nodes, null, choice("price", 0.8))) === JSON.stringify({ reached: "price" }));
ok("this one reaches the form above, and none reaches nothing", JSON.stringify(descend(nodes, "rush", choice(THIS, 0.9))) === JSON.stringify({ reached: "rush" }) && JSON.stringify(descend(nodes, null, choice(NONE, 0.9))) === JSON.stringify({ reached: null }));
ok("an unsure pick leaves the interview uncoded", "left" in descend(nodes, null, choice("rush", 0.5)));

const oat = nodes[1];
ok("the codes request is three Nouls on the form reached", requestErrors(codesRequest(oat, "t")).length === 0 && Object.keys(codesRequest(oat, "t").questions).join() === "unprompted,ranked-first,workaround");
const coded = decideCodes(oat, { unprompted: noul(0.9), "ranked-first": noul(0.5), workaround: noul(0.85) });
ok("a sure raised is coded, a sure workaround is coded, and ranked first in the band is left out and named", "entry" in coded && coded.entry.raised === "unprompted" && coded.entry.pays_for_workaround === true && coded.entry.ranked_first === undefined && coded.unsure.join() === "ranked_first", coded);
const prompted = decideCodes(oat, { unprompted: noul(0.1), "ranked-first": noul(0.1), workaround: noul(0.1) });
ok("a clear no codes prompted and leaves nothing unsure", "entry" in prompted && prompted.entry.raised === "prompted" && prompted.unsure.length === 0 && !prompted.entry.ranked_first, prompted);
ok("raised in the band leaves the entry uncoded", "left" in decideCodes(oat, { unprompted: noul(0.5) }));

// Through the seam, in a venture.
const v = mkdtempSync(join(tmpdir(), "interview-coding-"));
const put = (rel: string, body: unknown) => { mkdirSync(join(v, rel, ".."), { recursive: true }); writeFileSync(join(v, rel), typeof body === "string" ? body : JSON.stringify(body, null, 2)); };
put("venture.json", { id: "cafe", name: "Cafe", phase: "discovery" });
put("foundation/problem.json", problem);
put("raw/sources/i1/text.md", "Q: Tell me about last week.\nA: Saturday we ran out of oat milk again, so I pay a runner to fetch more.\n");
const interview = { id: "i1", person: "p1", icp: "owner", consent: { given: true, at: "2026-11-20T10:00:00Z", method: "written" }, transcript: { source: "i1" }, bottlenecks: ["oat milk"] };
put("validation/interviews/i1.json", interview);
put("validation/interviews/i2.json", { ...interview, id: "i2", consent: { given: false, at: "2026-11-20T10:00:00Z", method: "written" } });
const before = readFileSync(join(v, "validation/interviews/i1.json"), "utf8");

const off = await codeInterview(v, "i1", { cmd: "", send: true });
ok("with no judge the interview stays uncoded and it says why", "withheld" in off && /no-judge/.test(off.withheld), off);
const refused = await codeInterview(v, "i2", { cmd: ["node", "-e", "process.exit(9)"], send: true });
ok("an interview with no consent given is never sent", "withheld" in refused && /no consent/.test(refused.withheld), refused);
const script = join(v, "judge.mjs");
writeFileSync(script, `let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
const answer = (k, q) => {
  if (k === "pick") { const o = Object.keys(q.criteria); return { type: "choice", choice: o.includes("oat") ? "oat" : o.includes("rush") ? "rush" : "none", confidence: 0.9 }; }
  return { type: "noul", noul: k === "unprompted" ? 0.92 : k === "workaround" ? 0.88 : 0.2 };
};
console.log(JSON.stringify({ model: "stand-in", answers: Object.fromEntries(Object.entries(req.questions).map(([k, q]) => [k, answer(k, q)])) }));
`);
const on = await codeInterview(v, "i1", { cmd: ["node", script], send: true });
ok("codeInterview descends the tree and codes the form reached from the stand-in judge", "entry" in on && on.path.join(">") === "rush>oat" && on.entry.problem === "oat" && on.entry.raised === "unprompted" && on.entry.pays_for_workaround === true && on.model === "stand-in", on);
ok("it writes nothing", readFileSync(join(v, "validation/interviews/i1.json"), "utf8") === before);

if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log("interview coding: all pass");
