// Tests the role kind (EE-300, role.ts) over every status, event and actor, against the invariants of the checked
// model docs/design/statecharts/plugin-setup/role/Role.tla: only a person makes a role durable (DurableNeedsPerson),
// retired is absorbing (RetiredStays), and an agent's promote, retire or drop is refused rather than held. Then the
// door, roleAdmission, on writes of a business's role record.
//
//   node packages/naive/src/engine/kinds/role-test.ts

import { kindProblems } from "../../platform/graph/machine.ts";
import { actorOf } from "../../platform/graph/admit.ts";
import { ACTORS, EVENTS, PHASES, REGISTERED, eventBetween, role, roleAdmission, statusOf, transition } from "./role.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };
const all = PHASES.flatMap((p) => EVENTS.flatMap((e) => ACTORS.map((a) => ({ p, e, a, r: transition(p, e, a) }))));

// The machine, over every status, event and actor.
expect("the machine is total: every status, event and actor gives a status", all.length === 50 && all.every((x) => PHASES.includes(x.r.to)));
expect("a refused move leaves the status as it was, with a reason", all.every((x) => x.r.refused === null || (x.r.to === x.p && x.r.refused.length > 0)));
expect("DurableNeedsPerson: only a person moves a role into durable", all.filter((x) => x.p !== "durable" && x.r.to === "durable").every((x) => x.a === "person")
  && all.some((x) => x.p !== "durable" && x.r.to === "durable"));
expect("RetiredStays: a retired role stays retired whatever happens", all.filter((x) => x.p === "retired").every((x) => x.r.to === "retired" && x.r.refused !== null));
expect("only a person moves a role into retired", all.filter((x) => x.p !== "retired" && x.r.to === "retired").every((x) => x.a === "person"));
expect("an agent's promote is refused, naming the person's command", /only a person makes a role durable/.test(transition("temporary", "promote", "agent").refused ?? "")
  && /naive workers promote/.test(transition("temporary", "promote", "agent").refused ?? ""));
expect("an agent's retire and drop are refused", transition("temporary", "retire", "agent").to === "temporary" && transition("durable", "retire", "agent").to === "durable"
  && transition("proposed", "drop", "agent").to === "proposed" && /only a person retires/.test(transition("durable", "retire", "agent").refused ?? ""));
expect("a lead (an agent) or a person adopts a proposed role as temporary", transition("proposed", "adopt", "agent").to === "temporary" && transition("proposed", "adopt", "person").to === "temporary");
expect("a person promotes a temporary role and retires a temporary or durable one", transition("temporary", "promote", "person").to === "durable"
  && transition("temporary", "retire", "person").to === "retired" && transition("durable", "retire", "person").to === "retired");
expect("a person drops a proposal, which retires it", transition("proposed", "drop", "person").to === "retired");
expect("a proposed role is not promoted straight to durable, and a durable one is not made temporary", transition("proposed", "promote", "person").refused !== null && eventBetween("durable", "temporary") === null);
expect("eventBetween names the event of each move", eventBetween("absent", "temporary") === "adopt" && eventBetween("temporary", "durable") === "promote"
  && eventBetween("proposed", "retired") === "drop" && eventBetween("durable", "retired") === "retire" && eventBetween("retired", "durable") === null);

// The kind itself.
const described = REGISTERED[0]!;
expect("the kind's table breaks none of the machine's rules", kindProblems(new Map([[described.id, described]])).length === 0, kindProblems(new Map([[described.id, described]])));
expect("an agent's promote, retire and drop refuse, never hold", described.table.events.filter((e) => ["promote", "retire", "drop"].includes(e.kind)).every((e) => e.by.who === "person" && e.agent === "refuse"));
expect("every status reads as a stage, and retired is gone and absorbing", described.stageOf("proposed") === "proposed" && described.stageOf("temporary") === "open"
  && described.stageOf("durable") === "open" && described.stageOf("retired") === "gone" && described.table.states.find((s) => s.s === "retired")?.absorbing === true);
expect("a library role starts durable: a record with no status reads as durable", statusOf({ id: "architect" }) === "durable" && role.stored?.read({ id: "architect" })?.s === "durable"
  && statusOf({ status: "deployed" }) === null && statusOf("not a record") === null);

// The door, on writes of a business's role record.
const person = actorOf("person", "Ana");
const lead = actorOf("agent", "strategy-lead");
const temp = { id: "pricing-analyst", status: "temporary" };
expect("a lead writes a new temporary role", roleAdmission(null, temp, lead).then === "pass");
expect("a lead may not promote it: refused with the command", (() => { const a = roleAdmission(temp, { ...temp, status: "durable" }, lead); return a.then === "refuse" && a.rule === "door-elsewhere" && a.why.includes("naive workers promote pricing-analyst --by <person>"); })());
expect("dropping the status is promoting it, so a lead is refused that too", roleAdmission(temp, { id: "pricing-analyst" }, lead).then === "refuse");
expect("a person promotes it", roleAdmission(temp, { ...temp, status: "durable" }, person).then === "pass");
expect("a lead may not retire a durable role", (() => { const a = roleAdmission({ id: "x", status: "durable" }, { id: "x", status: "retired" }, lead); return a.then === "refuse" && a.rule === "person-originates"; })());
expect("a person retires one, and then nobody brings it back", roleAdmission({ id: "x", status: "durable" }, { id: "x", status: "retired" }, person).then === "pass"
  && roleAdmission({ id: "x", status: "retired" }, { id: "x", status: "durable" }, person).then === "refuse"
  && roleAdmission({ id: "x", status: "retired" }, { id: "x", status: "temporary" }, person).then === "refuse");
expect("a write that keeps the status passes for anyone", roleAdmission(temp, { ...temp, name: "Pricing" }, lead).then === "pass");
expect("a move the table lacks is refused for a person too", roleAdmission({ id: "x", status: "durable" }, { id: "x", status: "temporary" }, person).then === "refuse");
expect("a lead creating a durable role outright is refused, and a person may", roleAdmission(null, { id: "y", status: "durable" }, lead).then === "refuse" && roleAdmission(null, { id: "y", status: "durable" }, person).then === "pass");

console.log(failed ? `\n${failed} failed` : "\nrole kind: all passed");
process.exit(failed ? 1 : 0);
