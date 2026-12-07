// Tests the decision kind (EE-058, EE-300, EE-306, decision.ts) over every status, event and actor, then the door's
// reading of a decision record's write. The properties are the reference model's (docs/design/statecharts/plugin-setup/
// decision/Decision.tla): only a person decides, withdraws or reopens, and a reopen past Validation needs a person's
// override with a reason.
//
//   node packages/naive/src/engine/kinds/decision-test.ts

import { kindProblems } from "../../platform/graph/machine.ts";
import { EVENTS, PHASES, REGISTERED, decision, decisionAdmission, transition } from "./decision.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };
const ACTORS = ["person", "agent"] as const;
const all = PHASES.flatMap((p) => EVENTS.flatMap((e) => ACTORS.flatMap((a) => [false, true].map((late) => ({ p, e, a, late, r: transition(p, e, a, { late }) })))));
const PERSONS = ["decide", "revise", "withdraw", "reopen"];

expect("the table breaks no rule every kind is held to", kindProblems(new Map(REGISTERED.map((k) => [k.id, k]))).length === 0, kindProblems(new Map(REGISTERED.map((k) => [k.id, k]))));
expect("the machine is total: every status, event and actor gives a status", all.every((x) => PHASES.includes(x.r.to)));
expect("only a person decides: no agent's event ever reaches decided", all.filter((x) => x.a === "agent").every((x) => x.r.to !== "decided" || x.p === "decided"));
expect("an agent's decide, revise, withdraw or reopen is held for a person, never moved", all.filter((x) => x.a === "agent" && PERSONS.includes(x.e) && !x.r.refused).every((x) => x.r.held && x.r.to === x.p));
expect("a person decides an open or deferred decision", transition("open", "decide", "person").to === "decided" && transition("deferred", "decide", "person").to === "decided");
expect("withdrawn is absorbing, for a person too", all.filter((x) => x.p === "withdrawn").every((x) => x.r.to === "withdrawn" && x.r.refused !== null));
expect("in Discovery and Validation a person reopens a decided decision", transition("decided", "reopen", "person", { late: false }).to === "open");
const lateNo = transition("decided", "reopen", "person", { late: true });
expect("a late reopen with no override is refused, and says to give one", lateNo.to === "decided" && /override and a reason/.test(lateNo.refused?.why ?? ""), lateNo);
expect("a late reopen passes with a person's override and reason", transition("decided", "reopen", "person", { late: true }, "The market moved").to === "open");
expect("an agent's override passes nothing", transition("decided", "reopen", "agent", { late: true }, "I think so").refused?.rule === "guard");
expect("anyone proposes, rewords, defers and resumes", ["agent", "person"].every((a) => transition("absent", "propose", a as "agent").to === "open" && transition("open", "amend", a as "agent").to === "open" && transition("open", "defer", a as "agent").to === "deferred" && transition("deferred", "resume", a as "agent").to === "open"));
expect("the record's status is the machine's state", decision.stored?.read({ status: "deferred" })?.s === "deferred" && decision.stored?.read({ status: "maybe" }) === null);

// The door, as the router asks it.
const person = { actor: "person", acting: false, id: "Torian" };
const agent = { actor: "agent", acting: false, id: "strategy-agent" };
const open = { id: "price", question: "What price?", status: "open" };
const decided = { ...open, status: "decided", answer: "$20", provenance: { approved_by: "Torian" } };
const fluid = { late: false, override: null };
const late = { late: true, override: null };
expect("an agent's write that decides is held as a draft", decisionAdmission(open, decided, agent, fluid).then === "hold");
expect("a person's write that decides passes", decisionAdmission(open, decided, person, fluid).then === "pass");
expect("an agent's write that names an approver on an open decision is held", decisionAdmission(open, { ...open, provenance: { approved_by: "Torian" } }, agent, fluid).then === "hold");
expect("an agent rewording an open decision passes", decisionAdmission(open, { ...open, question: "What monthly price?" }, agent, fluid).then === "pass");
expect("an agent proposing a new decision passes", decisionAdmission(null, open, agent, fluid).then === "pass");
expect("an agent creating a decision already decided is held", decisionAdmission(null, decided, agent, fluid).then === "hold");
expect("an agent rewriting a decided decision is held", decisionAdmission(decided, { ...decided, answer: "$25" }, agent, fluid).then === "hold");
expect("an agent's write that withdraws is held", decisionAdmission(open, { ...open, status: "withdrawn" }, agent, fluid).then === "hold");
const back = decisionAdmission({ ...open, status: "withdrawn" }, open, person, fluid);
expect("a person's write that brings a withdrawn decision back is refused", back.then === "refuse" && /stays withdrawn|has no reopen/.test(back.why), back);
expect("a person's late reopen with no override is refused", decisionAdmission(decided, open, person, late).then === "refuse");
expect("a person's late reopen with an override and reason passes", decisionAdmission(decided, open, person, { late: true, override: "The market moved" }).then === "pass");
expect("an unchanged write fires nothing and passes", decisionAdmission(open, open, agent, fluid).then === "pass");

if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log("\nall passed");
