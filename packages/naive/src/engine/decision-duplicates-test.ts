// Tests for duplicate decisions (packages/naive/src/engine/decision-duplicates.ts, EE-262): code lists only pairs whose
// questions share words, the request is one Choice per pair, a same answer at the line proposes a withdrawal a person
// runs, related and unsure pairs propose nothing, and findDuplicates asks through the judge seam with a stand-in judge,
// writes nothing, and with no judge proposes nothing and says so.
//   node packages/naive/src/engine/decision-duplicates-test.ts

import { mkdirSync, mkdtempSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { requestErrors, type JudgeAnswer } from "../core/judge-protocol.ts";
import { decideDuplicates, duplicatesRequest, findDuplicates, pairsOf } from "./decision-duplicates.ts";

let fails = 0;
const ok = (name: string, cond: boolean, detail?: unknown) => { console.log(`${cond ? "pass" : "FAIL"}  ${name}`); if (!cond) { fails++; if (detail !== undefined) console.log(JSON.stringify(detail, null, 2)); } };

const open = [
  { id: "pick-bank", question: "Which bank holds the operating account?" },
  { id: "choose-bank", question: "Choose the bank for the operating account" },
  { id: "hire-designer", question: "Hire a contract designer for the launch?" },
];
const pairs = pairsOf(open);
ok("only pairs whose questions share two terms are listed", pairs.length === 1 && pairs[0].a.id === "pick-bank" && pairs[0].b.id === "choose-bank", pairs);
const req = duplicatesRequest(pairs);
ok("the request is one the judge protocol carries, one Choice per pair", requestErrors(req).length === 0 && Object.keys(req.questions).join() === "pair:pick-bank:choose-bank", requestErrors(req));
ok("the state holds each listed question and nothing else", JSON.stringify(req.state) === JSON.stringify({ decisions: { "pick-bank": open[0].question, "choose-bank": open[1].question } }));

const choice = (c: string, confidence: number): JudgeAnswer => ({ type: "choice", choice: c, confidence });
const same = decideDuplicates(pairs, { "pair:pick-bank:choose-bank": choice("same question", 0.9) });
ok("a same answer at the line proposes withdrawing the second as a duplicate of the first, with the command", same.same.length === 1 && same.same[0].withdraw === "choose-bank" && same.same[0].command === "mentura withdraw choose-bank --by <person> --duplicate-of pick-bank", same);
ok("a same answer below the line proposes nothing and is left", decideDuplicates(pairs, { "pair:pick-bank:choose-bank": choice("same question", 0.6) }).same.length === 0 && decideDuplicates(pairs, { "pair:pick-bank:choose-bank": choice("same question", 0.6) }).left.length === 1);
const rel = decideDuplicates(pairs, { "pair:pick-bank:choose-bank": choice("related", 0.8) });
ok("a related answer is listed as related and proposes nothing", rel.related.length === 1 && rel.same.length === 0 && rel.left.length === 0);
ok("a sure different answer is neither proposed nor left", (() => { const d = decideDuplicates(pairs, { "pair:pick-bank:choose-bank": choice("different", 0.9) }); return !d.same.length && !d.related.length && !d.left.length; })());

// --- through the seam, in a venture ---
const v = mkdtempSync(join(tmpdir(), "decision-duplicates-"));
const put = (rel: string, body: unknown) => { mkdirSync(join(v, rel, ".."), { recursive: true }); writeFileSync(join(v, rel), JSON.stringify(body, null, 2)); };
put("venture.json", { id: "acme", name: "Acme", phase: "discovery" });
for (const d of open) put(`decisions/${d.id}.decision.json`, { ...d, status: "open" });
put("decisions/old-bank.decision.json", { id: "old-bank", question: "Which bank holds the operating account today?", status: "decided" });
const before = readdirSync(join(v, "decisions")).map((f) => readFileSync(join(v, "decisions", f), "utf8")).join();
const script = join(v, "judge.mjs");
writeFileSync(script, `let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
console.log(JSON.stringify({ model: "stand-in", answers: Object.fromEntries(Object.keys(req.questions).map((k) => [k, { type: "choice", choice: "same question", confidence: 0.92 }])) }));
`);
const off = await findDuplicates(v, { cmd: "", send: true });
ok("with no judge it proposes nothing, keeps the short list and says why", off.model === null && off.same.length === 0 && off.pairs.length === 1 && /no-judge/.test(off.withheld ?? ""), off);
const r = await findDuplicates(v, { cmd: ["node", script], send: true });
ok("findDuplicates asks the stand-in judge about the open pair only, never a decided decision", r.model === "stand-in" && r.pairs.length === 1 && r.same.length === 1 && [r.same[0].keep, r.same[0].withdraw].sort().join() === "choose-bank,pick-bank", r);
ok("it writes and withdraws nothing", readdirSync(join(v, "decisions")).map((f) => readFileSync(join(v, "decisions", f), "utf8")).join() === before);
const again = await findDuplicates(v, { cmd: "", send: true });
ok("a repeat is answered from the judgment cache with no judge", again.same.length === 1 && !again.withheld, again);

if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log("decision-duplicates: all pass");
