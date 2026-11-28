// Tests for customer case triage (packages/naive/src/engine/case-triage.ts, EE-258): the request asks severity, reason,
// what the case concerns, each candidate case, each escalation rule and the route; decideCase sets a field only from a
// sure label, leaves the rest for the agent or the founder, and sends an escalation rule that is not a clear no to a
// person; triageCase asks through the judge seam with a stand-in judge, writes nothing, and with no judge proposes no
// change and sends every escalation rule to a person.
//   node packages/naive/src/engine/case-triage-test.ts

import { mkdtempSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { requestErrors, type JudgeAnswer } from "../core/judge-protocol.ts";
import { caseRequest, decideCase, DEFAULT_REASONS, triageCase, type CaseContext } from "./case-triage.ts";
import type { SupportCase } from "../records/types/records.d.ts";

let fails = 0;
const ok = (name: string, cond: boolean, detail?: unknown) => { console.log(`${cond ? "pass" : "FAIL"}  ${name}`); if (!cond) { fails++; if (detail !== undefined) console.log(JSON.stringify(detail, null, 2)); } };

const c: SupportCase = { id: "c3", opened: "2026-11-27T10:00:00Z", channel: "email", kind: "problem", customer: "ana-cafe", summary: "The weekend reorder draft is empty again", status: "new" };
const ctx: CaseContext = {
  reasons: { "reorder-drafts": "reorder drafts", billing: "billing" }, reasons_from: "policy",
  capabilities: [{ id: "reorder-draft", name: "Reorder draft", summary: "Drafts the weekly reorder" }],
  bugs: [{ id: "empty-draft", title: "The weekend reorder draft comes back empty", capability: "reorder-draft" }],
  cases: [
    { id: "c1", summary: "The weekend reorder draft is empty", customer: "ana-cafe", status: "resolved" },
    { id: "c2", summary: "Invoice shows the wrong plan", customer: "bo-bakery", status: "open" },
    { id: "c0", summary: "Unrelated thanks", customer: "cy", status: "closed" },
  ],
  escalate_when: ["complaint", "legal-threat"],
};

// --- request ---
const req = caseRequest(c, ctx);
const q = req.questions;
ok("the request is one the judge protocol carries", requestErrors(req).length === 0, requestErrors(req));
ok("severity is a Score of four levels on the bug scale", q.severity?.type === "score" && (q.severity as { criteria: unknown[] }).criteria.length === 4);
ok("the reason is a Choice over the policy's reasons", q.reason?.type === "choice" && Object.keys((q.reason as { criteria: object }).criteria).join() === "reorder-drafts,billing");
ok("what it concerns is a Choice over capabilities, open bugs and none", Object.keys((q.concerns as { criteria: object }).criteria).join() === "capability:reorder-draft,bug:empty-draft,none");
ok("a same, related or different Choice for the same customer's case and an open case that shares terms, none for an unrelated closed one",
  "earlier-case:c1" in q && !("earlier-case:c0" in q) && Object.keys((q["earlier-case:c1"] as { criteria: object }).criteria).join() === "same issue,related,different", Object.keys(q));
ok("one escalation Noul per policy rule, and the route Choice", q["escalate:complaint"]?.type === "noul" && q["escalate:legal-threat"]?.type === "noul" && q.route?.type === "choice");
ok("the customer's id is never sent", !JSON.stringify(req.state).includes("ana-cafe") && !JSON.stringify(req.state).includes("bo-bakery"));

// --- decide ---
const choice = (choice: string, confidence = 0.9): JudgeAnswer => ({ type: "choice", choice, confidence });
const sure: Record<string, JudgeAnswer> = {
  severity: { type: "score", score: 2, confidence: 0.85 }, reason: choice("reorder-drafts"), concerns: choice("bug:empty-draft"), route: choice("defect"),
  "earlier-case:c1": choice("same issue", 0.92), "escalate:complaint": { type: "noul", noul: 0.05 }, "escalate:legal-threat": { type: "noul", noul: 0.02 },
};
const d = decideCase(c, sure, ctx);
ok("sure labels set the reason, severity, bug and repeat_of on the proposed record", d.proposed.reason === "reorder-drafts" && d.proposed.severity === "P1" && d.proposed.bug === "empty-draft" && d.proposed.repeat_of === "c1", d.proposed);
ok("it lists what changed and leaves the input case untouched", d.changed.sort().join() === "bug,reason,repeat_of,severity" && c.reason === undefined);
ok("the route is read, and clear no escalation answers send nothing to a person", d.route === "defect" && d.escalate.length === 0 && !d.toPerson && d.left.length === 0);
const cap = decideCase(c, { ...sure, concerns: choice("capability:reorder-draft") }, ctx);
ok("a capability answer sets capability and no bug", cap.proposed.capability === "reorder-draft" && cap.proposed.bug === undefined);
const low = decideCase(c, { ...sure, reason: choice("billing", 0.5), route: choice("buying interest", 0.6) }, ctx);
ok("a Choice below the yes line sets nothing and is left for the agent or the founder", low.proposed.reason === undefined && low.route === null && low.left.join() === "reason,route", low.left);
const esc = decideCase(c, { ...sure, "escalate:complaint": { type: "noul", noul: 0.35 } }, ctx);
ok("an escalation rule at or above the no line goes to a person, who decides it", esc.escalate.join() === "complaint" && esc.toPerson);
const missing = { ...sure }; delete missing["escalate:legal-threat"];
ok("an escalation rule the judge did not answer goes to a person", decideCase(c, missing, ctx).escalate.join() === "legal-threat");
ok("a related answer is no repeat", decideCase(c, { ...sure, "earlier-case:c1": choice("related", 0.95) }, ctx).proposed.repeat_of === undefined);

// --- through the seam, in a venture ---
const v = mkdtempSync(join(tmpdir(), "case-triage-"));
const put = (rel: string, body: unknown) => { mkdirSync(join(v, rel, ".."), { recursive: true }); writeFileSync(join(v, rel), JSON.stringify(body, null, 2)); };
put("venture.json", { id: "acme" });
put("support/cases/c3.json", c);
put("support/cases/c1.json", { id: "c1", opened: "2026-11-20T10:00:00Z", channel: "email", kind: "problem", customer: "ana-cafe", summary: "The weekend reorder draft is empty", status: "resolved" });
put("product/capabilities/reorder-draft.json", { id: "reorder-draft", name: "Reorder draft", status: "live" });
put("product/bugs/empty-draft.json", { id: "empty-draft", title: "The weekend reorder draft comes back empty", severity: "P1", status: "open" });
put("product/bugs/old.json", { id: "old", title: "Fixed long ago", severity: "P3", status: "fixed" });
const before = readFileSync(join(v, "support/cases/c3.json"), "utf8");
const script = join(v, "judge.mjs");
writeFileSync(script, `let s = ""; for await (const c of process.stdin) s += c;
const req = JSON.parse(s);
const fixed = ${JSON.stringify(sure)};
const answer = (k, q) => fixed[k] ?? (q.type === "noul" ? { type: "noul", noul: 0.01 } : q.type === "score" ? { type: "score", score: 0, confidence: 0.9 } : { type: "choice", choice: Object.keys(q.criteria)[0], confidence: 0.9 });
console.log(JSON.stringify({ model: "stand-in", answers: Object.fromEntries(Object.entries(req.questions).map(([k, q]) => [k, answer(k, q)])) }));
`);
const r = await triageCase(v, "c3", { cmd: ["node", script], send: true });
ok("with no policy it asks the default reasons and says so", r.reasons_from === "default" && "how-to" in DEFAULT_REASONS);
ok("triageCase proposes the bug and repeat from the stand-in judge, skipping the fixed bug", r.model === "stand-in" && r.proposed.bug === "empty-draft" && r.proposed.repeat_of === "c1" && r.proposed.reason === undefined, r);
ok("it writes no record", readFileSync(join(v, "support/cases/c3.json"), "utf8") === before);
put("support/policy.json", { channels: [{ channel: "email" }], targets: [{ first_response_hours: 24 }], refunds: { rule: "none" }, escalate_when: ["complaint"], reasons: ["reorder-drafts"] });
const off = await triageCase(v, "c3", { cmd: "", send: true });
ok("with no judge it proposes no change, sends every escalation rule to a person and says why", off.model === null && off.changed.length === 0 && off.escalate.join() === "complaint" && off.toPerson && /no-judge/.test(off.withheld ?? ""), off);
ok("the policy's reasons replace the default", off.reasons_from === "policy");

if (fails) { console.log(`${fails} failed`); process.exit(1); }
console.log("case-triage: all pass");
