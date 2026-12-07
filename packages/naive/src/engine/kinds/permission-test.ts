// Tests the permission kind (EE-308, permission.ts) over every status, event and actor, against the invariants of
// the checked model Permission.tla of the plugin setup design: WithinCeiling (the reach never passes
// the ceiling) and OnlyWhatWasGranted (the reach is never more than was granted, so only a person's allow widens
// it). Then the door, permissionAdmission, on writes of a business's permission record. The three fields the record
// holds are reach: the write globs, the decision rights (EE-309) and the tooling (EE-311), so each is in the active
// state's never_widens and each goes through a person to widen.
//
//   node packages/naive/src/engine/kinds/permission-test.ts

import { kindProblems } from "../../platform/graph/machine.ts";
import { actorOf } from "../../platform/graph/admit.ts";
import {
  ACTORS, EVENTS, PHASES, REGISTERED, type ReachCheck, eventBetween, holdsReach, holdsRights, holdsTooling, permission,
  permissionAdmission, reachOf, rightsAdded, sameRights, sameTooling, statusOf, storedIntents, toolingAdded, transition,
} from "./permission.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };
const all = PHASES.flatMap((p) => EVENTS.flatMap((e) => ACTORS.map((a) => ({ p, e, a, r: transition(p, e, a) }))));

// The machine, over every status, event and actor.
expect("the machine is total: every status, event and actor gives a status", all.length === 70 && all.every((x) => PHASES.includes(x.r.to)));
expect("a refused move leaves the status as it was, with a reason", all.every((x) => x.r.refused === null || (x.r.to === x.p && x.r.refused.length > 0)));
expect("only a person moves a record into active, by activate, allow or deny", all.filter((x) => x.p !== "active" && x.r.to === "active").every((x) => x.a === "person" && ["activate", "allow", "deny"].includes(x.e))
  && all.some((x) => x.p !== "active" && x.r.to === "active"));
expect("superseded is absorbing: nothing moves a superseded record", all.filter((x) => x.p === "superseded").every((x) => x.r.to === "superseded" && x.r.refused !== null));
expect("an agent's activate and allow are refused, not held, because both grant reach",
  transition("drafted", "activate", "agent").to === "drafted" && /only a person activates/.test(transition("drafted", "activate", "agent").refused ?? "")
  && transition("widening", "allow", "agent").to === "widening" && /only a person allows/.test(transition("widening", "allow", "agent").refused ?? ""));
expect("an agent drafts a record, tightens one and asks to widen one", transition("absent", "draft", "agent").to === "drafted"
  && transition("active", "tighten", "agent").to === "active" && transition("active", "ask-to-widen", "agent").to === "widening");
expect("a person's allow and deny both leave the record active", transition("widening", "allow", "person").to === "active" && transition("widening", "deny", "person").to === "active");
expect("a drafted record is not superseded and a widening one is not tightened", transition("drafted", "supersede", "person").refused !== null
  && transition("widening", "tighten", "person").refused !== null);
expect("eventBetween names the one event of each move, and null where two acts share a pair", eventBetween("absent", "drafted") === "draft"
  && eventBetween("drafted", "active") === "activate" && eventBetween("active", "widening") === "ask-to-widen"
  && eventBetween("active", "superseded") === "supersede" && eventBetween("widening", "active") === null && eventBetween("superseded", "active") === null);
expect("only an active record gives a role reach", reachOf("active", ["a/*"]).join() === "a/*"
  && PHASES.filter((p) => p !== "active").every((p) => reachOf(p, ["a/*"]).length === 0));
expect("the reach never widens in place while a record is active", holdsReach("active") && PHASES.filter((p) => p !== "active").every((p) => !holdsReach(p)));
// The decision rights the record carries (EE-309): more authority is a widening, like a wider glob.
expect("the decision rights never widen in place while a record is active", holdsRights("active") && PHASES.filter((p) => p !== "active").every((p) => !holdsRights(p)));
const RIGHT = { class: "security-loosening", level: "escalate", approver: null };
expect("a level with more authority is added, and a class named at escalate is not, because escalate grants nothing",
  rightsAdded({ decision_rights: [] }, { decision_rights: [RIGHT] }).length === 0
  && rightsAdded({ decision_rights: [] }, { decision_rights: [{ ...RIGHT, level: "decide-inform" }] }).join() === "security-loosening at decide-inform"
  && rightsAdded({ decision_rights: [RIGHT] }, { decision_rights: [{ ...RIGHT, level: "decide" }] }).join() === "security-loosening at decide"
  && rightsAdded({ decision_rights: [] }, { decision_rights: [{ ...RIGHT, level: "no-such-level" }] }).join() === "security-loosening at no-such-level"
  && rightsAdded({ decision_rights: [{ ...RIGHT, level: "decide" }] }, { decision_rights: [{ ...RIGHT, level: "recommend-approve" }] }).length === 0
  && rightsAdded({ decision_rights: [RIGHT] }, { decision_rights: [] }).length === 0
  && rightsAdded({ decision_rights: [RIGHT] }, { decision_rights: [{ ...RIGHT, approver: "founder" }] }).length === 0);
// The tooling the record carries (EE-311): one more tool is a widening, like a wider glob.
expect("the tooling never widens in place while a record is active", holdsTooling("active") && PHASES.filter((p) => p !== "active").every((p) => !holdsTooling(p)));
expect("a connection the stored record did not reach is added, and a record that named none adds nothing",
  toolingAdded({ tooling: { connections: ["bank"] } }, { tooling: { connections: ["bank", "crm"] } }).join() === "crm"
  && toolingAdded({ tooling: { connections: [] } }, { tooling: { connections: ["bank"] } }).join() === "bank"
  && toolingAdded({}, { tooling: { connections: ["bank"] } }).length === 0
  && toolingAdded({ tooling: {} }, { tooling: { connections: ["bank"] } }).length === 0
  && toolingAdded({ tooling: { connections: ["bank", "crm"] } }, { tooling: { connections: ["bank"] } }).length === 0);
expect("the same connections read as the same, whatever their order",
  sameTooling({ tooling: { connections: ["bank", "crm"] } }, { tooling: { connections: ["crm", "bank"] } })
  && sameTooling({}, { tooling: { connections: [] } })
  && !sameTooling({ tooling: { connections: ["bank"] } }, { tooling: { connections: [] } }));
expect("the same rights read as the same, whatever their order",
  sameRights({ decision_rights: [RIGHT, { class: "domain-fact", level: "decide" }] }, { decision_rights: [{ class: "domain-fact", level: "decide", approver: null }, RIGHT] })
  && !sameRights({ decision_rights: [RIGHT] }, { decision_rights: [{ ...RIGHT, approver: "founder" }] }));

// The kind itself.
const described = REGISTERED[0]!;
expect("the kind's table breaks none of the machine's rules", kindProblems(new Map([[described.id, described]])).length === 0, kindProblems(new Map([[described.id, described]])));
expect("every status reads as a stage, and superseded is gone and absorbing", described.stageOf("drafted") === "proposed" && described.stageOf("active") === "open"
  && described.stageOf("widening") === "open" && described.stageOf("superseded") === "gone" && described.table.states.find((s) => s.s === "superseded")?.absorbing === true);
expect("the record it projects is the permission record, and the status is the field it writes", permission.stored?.record === "permission"
  && JSON.stringify(permission.stored?.write({ s: "active", data: { role: "it-agent", decision: null }, causes: [] }, { at: "" as never, actor: actorOf("person", "Ana") })) === '{"status":"active"}');
expect("a record whose status the kind does not know reads as nothing", statusOf({ id: "x", status: "retired" }) === null && statusOf({ id: "x" }) === null && statusOf("not a record") === null);
expect("the widening decision is the data the record carries", permission.stored?.read({ id: "x", role: "x", status: "widening", writes: [], widening: { decision: "widen-x", why: "w" } })?.data.decision === "widen-x");

// storedIntents: which event one write is.
const activeRec = { id: "it-agent", role: "it-agent", status: "active", writes: ["it/connections/*"], activated_by: "Ana" };
const wideningRec = { ...activeRec, status: "widening", widening: { decision: "widen-it-agent", why: "it needs the spend register" } };
const named = (before: unknown, after: unknown, names: string[] = []) => { const out = storedIntents(before, after, names); return "refuse" in out ? `refuse: ${out.refuse}` : out.map((e) => e.kind).join(","); };
expect("a write with nothing changed is no event", named(activeRec, activeRec) === "");
expect("a narrower write while active is tighten", named(activeRec, { ...activeRec, writes: [] }) === "tighten");
expect("a person's answer that lists a new glob is allow, and one that lists none is deny",
  named(wideningRec, { ...activeRec, writes: ["it/connections/*", "finance/spend/*"] }) === "allow" && named(wideningRec, activeRec) === "deny");
expect("a caller may name the event, and a name the pair does not hold is refused",
  named(wideningRec, activeRec, ["allow"]) === "allow" && named(wideningRec, activeRec, ["supersede"]).startsWith("refuse:"));
expect("a move the table lacks is refused, and so is a status the kind does not know",
  named(activeRec, { ...activeRec, status: "drafted" }).startsWith("refuse:") && named(activeRec, { ...activeRec, status: "retired" }).startsWith("refuse:"));

// The door, on writes of a business's permission record.
const person = actorOf("person", "Ana");
const itAgent = actorOf("agent", "it-agent");
const within: ReachCheck = { wider: [], added: [], unknown: false, why: null };
const drafted = { id: "it-agent", role: "it-agent", status: "drafted", writes: ["it/connections/*"] };
expect("an agent drafts a permission configuration", permissionAdmission(null, drafted, itAgent, within).then === "pass");
expect("an agent may not activate it: refused, naming the person's write", (() => {
  const a = permissionAdmission(drafted, activeRec, itAgent, within);
  return a.then === "refuse" && a.rule === "grants-reach" && a.why.includes("mentura it/permissions/it-agent write --as person");
})());
expect("a person activates it", permissionAdmission(drafted, activeRec, person, within).then === "pass");
expect("WithinCeiling: a record wider than the ceiling is not activated, for a person either", (() => {
  const a = permissionAdmission(drafted, activeRec, person, { wider: ["finance/spend/*"], added: [], unknown: false, why: null });
  return a.then === "refuse" && a.rule === "guard" && a.why.includes("finance/spend/*");
})());
expect("a ceiling that could not be read fails closed, with its reason", (() => {
  const a = permissionAdmission(drafted, activeRec, person, { wider: [], added: [], unknown: true, why: "it-agent is not a role an agent is deployed as" });
  return a.then === "refuse" && a.why === "it-agent is not a role an agent is deployed as";
})());
expect("OnlyWhatWasGranted: an active record's reach never widens in place, for a person either", (() => {
  const wider = { ...activeRec, writes: ["it/connections/*", "finance/spend/*"] };
  const added: ReachCheck = { wider: [], added: ["finance/spend/*"], unknown: false, why: null };
  const a = permissionAdmission(activeRec, wider, person, added), b = permissionAdmission(activeRec, wider, itAgent, added);
  return a.then === "refuse" && a.rule === "never-widens" && a.why.includes("status widening") && b.then === "refuse";
})());
expect("asking to widen is anyone's, and grants nothing", permissionAdmission(activeRec, wideningRec, itAgent, within).then === "pass");
expect("only a person allows the wider reach the asking asked for", (() => {
  const allowed = { ...activeRec, writes: ["it/connections/*", "finance/spend/*"] };
  const added: ReachCheck = { wider: [], added: ["finance/spend/*"], unknown: false, why: null };
  return permissionAdmission(wideningRec, allowed, itAgent, added).then === "refuse" && permissionAdmission(wideningRec, allowed, person, added).then === "pass";
})());
expect("a person's allow still sits under the ceiling", permissionAdmission(wideningRec, { ...activeRec, writes: ["it/connections/*", "money/*"] }, person,
  { wider: ["money/*"], added: ["money/*"], unknown: false, why: null }).then === "refuse");
expect("only a person denies it, and the record keeps the reach it had", permissionAdmission(wideningRec, activeRec, itAgent, within).then === "refuse"
  && permissionAdmission(wideningRec, activeRec, person, within).then === "pass");
expect("a tightening write is anyone's", permissionAdmission(activeRec, { ...activeRec, writes: [] }, itAgent, within).then === "pass");
// OnlyWhatWasGranted over the decision rights (EE-309): the door measures them itself, so no caller has to.
expect("an active record's decision rights never widen in place, for a person either", (() => {
  const more = { ...activeRec, decision_rights: [{ class: "security-loosening", level: "decide" }] };
  const a = permissionAdmission(activeRec, more, itAgent, within), b = permissionAdmission(activeRec, more, person, within);
  return a.then === "refuse" && a.rule === "never-widens" && a.why.includes("security-loosening at decide") && a.why.includes("status widening") && b.then === "refuse";
})());
expect("a person allows the wider rights the asking asked for, and an agent does not", (() => {
  const allowed = { ...activeRec, decision_rights: [{ class: "security-loosening", level: "decide" }] };
  return permissionAdmission(wideningRec, allowed, itAgent, within).then === "refuse" && permissionAdmission(wideningRec, allowed, person, within).then === "pass";
})());
expect("giving a right away or lowering it is a tightening write anyone may make", (() => {
  const held = { ...activeRec, decision_rights: [{ class: "security-loosening", level: "decide" }] };
  return permissionAdmission(held, { ...held, decision_rights: [{ class: "security-loosening", level: "escalate" }] }, itAgent, within).then === "pass"
    && permissionAdmission(held, { ...held, decision_rights: [] }, itAgent, within).then === "pass";
})());
// OnlyWhatWasGranted over the tooling (EE-311): the door measures it itself, as it does the rights.
expect("an active record's tooling never widens in place, for a person either", (() => {
  const some = { ...activeRec, tooling: { connections: ["bank"] } };
  const more = { ...some, tooling: { connections: ["bank", "crm"] } };
  const a = permissionAdmission(some, more, itAgent, within), b = permissionAdmission(some, more, person, within);
  return a.then === "refuse" && a.rule === "never-widens" && a.why.includes("connection crm") && a.why.includes("status widening") && b.then === "refuse";
})());
expect("a person allows the tooling the asking asked for, and an agent does not", (() => {
  const asking = { ...wideningRec, tooling: { connections: ["bank"] } };
  const allowed = { ...activeRec, tooling: { connections: ["bank", "crm"] } };
  return permissionAdmission(asking, allowed, itAgent, within).then === "refuse" && permissionAdmission(asking, allowed, person, within).then === "pass";
})());
expect("taking a tool away is a tightening write anyone may make, and naming them for the first time narrows", (() => {
  const some = { ...activeRec, tooling: { connections: ["bank", "crm"] } };
  return permissionAdmission(some, { ...some, tooling: { connections: ["bank"] } }, itAgent, within).then === "pass"
    && permissionAdmission(activeRec, { ...activeRec, tooling: { connections: ["bank"] } }, itAgent, within).then === "pass";
})());
expect("a tool outside the role's own declaration is refused in every status and by a person too", (() => {
  const beyond = { ...within, tooling: ["tooling names connection crm, of cluster messaging-delivery, which it-agent's tools do not name (identity-and-secrets)"] };
  const some = { ...activeRec, tooling: { connections: ["crm"] } };
  const refusals = [
    permissionAdmission(null, { ...drafted, tooling: { connections: ["crm"] } }, person, beyond),
    permissionAdmission(activeRec, some, person, beyond),
    permissionAdmission({ ...wideningRec, tooling: { connections: [] } }, some, person, beyond),
  ];
  return refusals.every((r) => r.then === "refuse" && r.rule === "beyond-ceiling" && r.why.includes("messaging-delivery"));
})());
expect("the same write is admitted once the role's tools cover it", (() => {
  const some = { ...activeRec, tooling: { connections: ["crm"] } };
  return permissionAdmission(null, { ...drafted, tooling: { connections: ["crm"] } }, person, within).then === "pass"
    && permissionAdmission(activeRec, some, person, within).then === "pass";
})());
expect("a superseded record stays superseded, for a person too", (() => {
  const gone = { ...activeRec, status: "superseded", superseded_by: "it-agent-2" };
  return permissionAdmission(activeRec, gone, itAgent, within).then === "pass" && permissionAdmission(gone, activeRec, person, within).then === "refuse";
})());
expect("a stored record the kind cannot read is refused before anything else", permissionAdmission({ id: "x", status: "retired" }, drafted, person, within).then === "refuse");

console.log(failed ? `\n${failed} failed` : "\npermission kind: all passed");
process.exit(failed ? 1 : 0);
