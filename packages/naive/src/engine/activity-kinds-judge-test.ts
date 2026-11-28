// Tests the judged kind of an activity (packages/naive/src/engine/activity-kinds.ts, EE-262): the request asks a kind
// Choice and a person-kind Noul per activity and sends only statements; a person-kind answer at or above the no line
// makes a person the default, with the judge's sure kind or the rule's; a clear no with a sure other makes an agent
// the default; anything else keeps the verb rule; judgeKinds asks through the seam in batches with a stand-in judge,
// and with no judge every default is the rule's and it says so.
//   node packages/naive/src/engine/activity-kinds-judge-test.ts

import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { requestErrors, type JudgeAnswer } from "../core/judge-protocol.ts";
import { assignedIn, judgedKind, judgeKinds, kindOf, kindsRequest, OTHER, type Activity, type Kind } from "./activity-kinds.ts";
import { readCatalog } from "./activity-proposals.ts";
import { runPromise } from "../core/effect/run.ts";

let fails = 0;
const ok = (name: string, cond: boolean, detail?: unknown) => { console.log(`${cond ? "pass" : "FAIL"}  ${name}`); if (!cond) { fails++; if (detail !== undefined) console.log(JSON.stringify(detail, null, 2)); } };

const kinds = ((await runPromise(readCatalog())).kinds ?? []) as Kind[];
const act = (id: string, statement: string): Activity => ({ id, from: "catalog", function: "strategy", process_group: "1.1", statement });
// The verb rule reads "Approve" as a decision and misses "Reassure" and "Tidy".
const items = [act("approve", "Approve the annual budget"), act("reassure", "Reassure a key account after an outage"), act("tidy", "Tidy the shared drive folders")];
ok("the verb rule reads the first as a person's and misses the other two", kindOf(kinds, items[0].statement) !== null && kindOf(kinds, items[1].statement) === null && kindOf(kinds, items[2].statement) === null);

const req = kindsRequest(kinds, items);
ok("the request is one the judge protocol carries: a kind Choice and a person-kind Noul per activity", requestErrors(req).length === 0 && Object.keys(req.questions).length === 6 && "kind:2" in req.questions && "person:2" in req.questions, requestErrors(req));
const kq = req.questions["kind:1"];
ok("the kind Choice offers each person kind and other", kq.type === "choice" && ["decision", "value", "commitment", "relationship", OTHER].every((k) => k in kq.criteria), kq);
ok("the state holds the statements alone", JSON.stringify(req.state) === JSON.stringify({ activities: { 1: items[0].statement, 2: items[1].statement, 3: items[2].statement } }));

const noul = (p: number): JudgeAnswer => ({ type: "noul", noul: p });
const choice = (c: string, confidence: number): JudgeAnswer => ({ type: "choice", choice: c, confidence });
const relationship = judgedKind(kinds, items[1], 2, { "person:2": noul(0.8), "kind:2": choice("relationship", 0.85) });
ok("a sure yes makes a person the default with the judge's kind", relationship.performer === "person" && relationship.kind === "relationship" && relationship.by === "judge" && relationship.rule === null, relationship);
const band = judgedKind(kinds, items[1], 2, { "person:2": noul(0.35), "kind:2": choice("relationship", 0.5) });
ok("a Noul at the no line or above fails toward the person, naming no kind when none was sure", band.performer === "person" && band.kind === null && band.by === "judge", band);
const agent = judgedKind(kinds, items[2], 3, { "person:3": noul(0.05), "kind:3": choice(OTHER, 0.9) });
ok("a clear no with a sure other makes an agent the default", agent.performer === "agent" && agent.kind === null && agent.by === "judge", agent);
const keeps = judgedKind(kinds, items[0], 1, { "person:1": noul(0.1), "kind:1": choice("decision", 0.6) });
ok("a clear no without a sure other keeps the verb rule", keeps.performer === "person" && keeps.by === "rule" && keeps.kind === keeps.rule, keeps);
ok("no answer keeps the verb rule", judgedKind(kinds, items[2], 3, {}).by === "rule" && judgedKind(kinds, items[2], 3, {}).performer === "agent");

// Through the seam, in a venture.
const v = mkdtempSync(join(tmpdir(), "activity-kinds-"));
const put = (rel: string, body: unknown) => { mkdirSync(join(v, rel, ".."), { recursive: true }); writeFileSync(join(v, rel), JSON.stringify(body, null, 2)); };
put("venture.json", { id: "acme", name: "Acme", phase: "discovery" });
put("operations/activity-assignments.json", { activities: { approve: { performer: "agent" } } });
ok("the venture's own assignments are read so no default replaces them", assignedIn(v).has("approve") && assignedIn(v).size === 1);
const off = await judgeKinds(v, kinds, items, { cmd: "", send: true });
ok("with no judge every default is the rule's and it says why", off.kinds.every((k) => k.by === "rule") && off.kinds[0].performer === "person" && /no-judge/.test(off.withheld ?? ""), off);
const script = join(v, "judge.mjs");
writeFileSync(script, `let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
const answer = (k) => { const t = req.state.activities[k.split(":")[1]];
  if (k.startsWith("person:")) return { type: "noul", noul: /Reassure|Approve/.test(t) ? 0.9 : 0.05 };
  return { type: "choice", choice: /Reassure/.test(t) ? "relationship" : /Approve/.test(t) ? "decision" : "other", confidence: 0.9 }; };
console.log(JSON.stringify({ model: "stand-in", answers: Object.fromEntries(Object.keys(req.questions).map((k) => [k, answer(k)])) }));
`);
const on = await judgeKinds(v, kinds, items, { cmd: ["node", script], send: true, batch: 2 });
const by = (id: string) => on.kinds.find((k) => k.id === id);
ok("judgeKinds asks in batches and the stand-in judge's answers decide", on.model === "stand-in" && on.kinds.length === 3 && by("reassure")?.performer === "person" && by("reassure")?.kind === "relationship" && by("tidy")?.performer === "agent" && by("tidy")?.by === "judge" && by("approve")?.kind === "decision", on);

if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log("activity-kinds judge: all pass");
