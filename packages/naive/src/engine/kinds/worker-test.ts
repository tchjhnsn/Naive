// Tests the digital worker kind (EE-235, EE-300, worker.ts) over every status, event and actor: ended absorbing,
// only a person moving a worker into active, an expiry ending every live status, and reach only while active. The
// rules are the ones the hand-written statechart shipped; this file is that test, rewritten on the one machine.
//
//   node packages/naive/src/engine/kinds/worker-test.ts

import type { FieldPath, Instant } from "../../platform/graph/machine.ts";
import { kindProblems } from "../../platform/graph/machine.ts";
import { ACTORS, EVENTS, PHASES, REGISTERED, eventBetween, fieldRules, reachOf, transition, worker } from "./worker.ts";

const at = "2026-01-01T00:00:00Z" as Instant;
const names = (fields: readonly FieldPath[] | undefined): string => (fields ?? []).join(" ");

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };
const all = PHASES.flatMap((p) => EVENTS.flatMap((e) => ACTORS.map((a) => ({ p, e, a, r: transition(p, e, a) }))));

expect("the machine is total: every status, event and actor gives a status", all.length === 60 && all.every((x) => PHASES.includes(x.r.to)));
expect("a refused move leaves the status as it was, with a reason", all.every((x) => x.r.refused === null || (x.r.to === x.p && x.r.refused.length > 0)));
expect("ended is absorbing", all.filter((x) => x.p === "ended").every((x) => x.r.to === "ended"));
expect("only a person moves a worker into active", all.filter((x) => x.p !== "active" && x.r.to === "active").every((x) => x.a === "person"));
expect("an agent's activate and resume are refused, naming the person", /only a person activates/.test(transition("proposed", "activate", "agent").refused ?? "") && /only a person resumes/.test(transition("suspended", "resume", "agent").refused ?? ""));
expect("an expiry ends every status but absent, whoever causes it", all.filter((x) => x.e === "expire" && x.p !== "absent").every((x) => x.r.to === "ended"));
expect("a worker is born only by propose", all.filter((x) => x.p === "absent" && x.r.to !== "absent").every((x) => x.e === "propose" && x.r.to === "proposed"));
expect("suspend is from active only, and resume from suspended only", all.filter((x) => x.e === "suspend" && x.r.refused === null).every((x) => x.p === "active") && all.filter((x) => x.e === "resume" && x.r.refused === null).every((x) => x.p === "suspended"));
expect("eventBetween names the event of each move and null for none", eventBetween("proposed", "active") === "activate" && eventBetween("active", "ended") === "end" && eventBetween("ended", "active") === null && eventBetween("absent", "active") === null);
expect("reach is the writes while active and nothing otherwise", reachOf("active", ["a/*"]).join() === "a/*" && PHASES.filter((p) => p !== "active").every((p) => reachOf(p, ["a/*"]).length === 0));

// The kind itself: the rules every kind is held to, the stages the rest of the graph reads, and the record it shows in.
const described = REGISTERED[0]!;
expect("the kind's table breaks none of the machine's rules", kindProblems(new Map([[described.id, described]])).length === 0, kindProblems(new Map([[described.id, described]])));
expect("every status reads as a stage, and ended is gone", described.stageOf("proposed") === "proposed" && described.stageOf("active") === "open" && described.stageOf("suspended") === "open" && described.stageOf("ended") === "gone" && described.stageOf("absent") === "absent");
expect("the record's bytes say which status they claim, and anything else claims none", JSON.stringify(worker.stored?.read({ status: "active", role: "r", sponsor: "s", writes: ["a/*"], deployed_by: "d" })) === JSON.stringify({ s: "active", data: { role: "r", sponsor: "s", writes: ["a/*"], expires: null, deployed_by: "d" } }) && worker.stored?.read({ status: "deployed" }) === null && worker.stored?.read("not a record") === null);
expect("the projection the kind owns is the status", JSON.stringify(worker.stored?.write({ s: "ended", data: worker.initial.data, causes: [] }, { at, actor: { kind: "person", id: "p", verified: true } })) === JSON.stringify({ status: "ended" }));
expect("what a worker was deployed with, what never widens and what only a person moves are named once", JSON.stringify(fieldRules("active")) === JSON.stringify(fieldRules("proposed")) && names(fieldRules("active")?.frozen) === "id role mode level sponsor started_at deployed_by task skills plan team element" && names(fieldRules("active")?.never_widens) === "writes" && names(fieldRules("active")?.person_only?.fields) === "expires" && fieldRules("ended") === undefined);

console.log(failed ? `\n${failed} failed` : "\nworker kind: all passed");
process.exit(failed ? 1 : 0);
