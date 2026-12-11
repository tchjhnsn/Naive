// Tests the gap kind and the baseline rules (EE-267, EE-269, EE-300; kinds/gap.ts, gap-state.ts and the pure half of
// gap.ts) over every state and event: the table holds, only a person's decision leaves open, changing the target
// needs a reason, target_changed is absorbing, met reopens only on differing evidence; the state a decision and the
// evidence now give, with the readings that did not match counted; what counts as a match; and the baseline of a
// value part and a linked part, with no venture on disk.
//
//   node packages/naive/src/engine/gap-state-test.ts

import { kindProblems, type Actor, type Instant, type NodeState, type StepCtx } from "../platform/graph/machine.ts";
import { step } from "../platform/graph/machine.ts";
import { CHANGE_THE_TARGET, CHANGE_THE_THING, compare, normalize, readValues, type GapDecision } from "./gap-state.ts";
import { changeTargetCandidate, decisionOf, gapId, linkedBaseline, personBacked, supporting, valueBaseline, type PartGap } from "./gap.ts";
import { GAP, gap, gapStateOf, holds, type GapData, type GapEvents, type GapState } from "./kinds/gap.ts";
import type { Entry } from "../core/provenance.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };

const AT = "2026-11-29T00:00:00Z" as Instant;
const PERSON: Actor = { kind: "person", id: "Torian", verified: true };
const AGENT: Actor = { kind: "agent", id: "strategy-agent", session: null };
const EVIDENCE: Actor = { kind: "system", id: "evidence" };
const ctx = (actor: Actor): StepCtx => ({ actor, at: AT, depends: () => [], override: null, party: () => false, admitted: false });
const from = (s: GapState): NodeState<GapState, GapData> => ({ s, data: { decision: null, reason: null, differed: 0 }, causes: [] });
const fire = (s: GapState, kind: keyof GapEvents, payload: unknown, actor: Actor = EVIDENCE) =>
  step(gap, from(s), { kind, payload } as { kind: keyof GapEvents; payload: never }, ctx(actor));

const STATES: readonly GapState[] = ["unread", "met", "open", "changing_thing", "target_changed"];
const KINDS: readonly (keyof GapEvents)[] = ["evidence-matches", "evidence-differs", "change-the-thing", "change-the-target"];
const ACTS: readonly Actor[] = [PERSON, AGENT, EVIDENCE];
const payloadOf = (kind: keyof GapEvents, reason: string) => (kind === "change-the-target" ? { decision: "d", reason } : kind === "change-the-thing" ? { decision: "d" } : { why: "w" });
const all = STATES.flatMap((s) => KINDS.flatMap((k) => ACTS.flatMap((a) => ["a reason", ""].map((reason) => ({ s, k, a, reason, out: fire(s, k, payloadOf(k, reason), a) })))));

// The table.
expect("the gap table breaks no rule of the machine", kindProblems(new Map([[GAP.id, GAP]])).length === 0, kindProblems(new Map([[GAP.id, GAP]])));
expect("every state has a stage, and target_changed is the one that is gone and absorbing",
  GAP.table.states.length === 5 && GAP.stageOf("unread") === "absent" && GAP.stageOf("met") === "done" && GAP.stageOf("changing_thing") === "open"
  && GAP.table.states.filter((x) => x.absorbing).map((x) => x.s).join() === "target_changed");
expect("evidence arrives as a reaction and the two choices are a person's act, refused for anyone else",
  GAP.table.events.filter((e) => e.class === "reaction").length === 2
  && GAP.table.events.filter((e) => e.class === "act").every((e) => e.by.who === "person" && e.agent === "refuse" && e.refuse_rule === "door-elsewhere"), GAP.table.events);
expect("no record projects a gap: it is read on every call and stored nowhere", GAP.stored === null);

// The machine over every state, event and actor.
expect("the machine is total: 5 states by 4 events by 3 actors by a reason or none, each giving a state",
  all.length === 120 && all.every((x) => STATES.includes(x.out.to.s)));
expect("an event that did not move leaves the state as it was, with a reason or held",
  all.every((x) => (x.out.moved ? x.out.to.s !== undefined : x.out.to.s === x.s && (x.out.held || (x.out.refused?.why.length ?? 0) > 0))));
expect("only a person's decision leaves open",
  all.filter((x) => x.s === "open" && x.out.to.s !== "open").every((x) => x.a === PERSON && (x.k === "change-the-thing" || (x.k === "change-the-target" && x.reason !== ""))));
expect("evidence that matches does not close an open gap by itself", fire("open", "evidence-matches", { why: "w" }).to.s === "open");
expect("changing the target needs a reason, and the refusal says so",
  fire("open", "change-the-target", { decision: "d", reason: "  " }, PERSON).refused?.why === "changing the target needs a reason"
  && fire("open", "change-the-target", { decision: "d", reason: "we sell to consumers now" }, PERSON).to.s === "target_changed");
expect("an agent's choice is refused on the door's rule, naming the person",
  fire("open", "change-the-thing", { decision: "d" }, AGENT).refused?.refuse_rule === "door-elsewhere"
  && /a person chooses change-the-thing/.test(fire("open", "change-the-thing", { decision: "d" }, AGENT).refused?.why ?? ""));
expect("target_changed is absorbing: every event is refused with no row", all.filter((x) => x.s === "target_changed").every((x) => x.out.to.s === "target_changed" && x.out.refused?.rule === "no-row"));
expect("met reopens only on evidence that differs", all.filter((x) => x.s === "met" && x.out.to.s !== "met").every((x) => x.k === "evidence-differs" && x.out.to.s === "open"));
expect("changing_thing reaches met only on evidence that matches", all.filter((x) => x.s === "changing_thing" && x.out.to.s === "met").every((x) => x.k === "evidence-matches"));
expect("evidence that differs counts, whether it opens the gap or leaves it where it is",
  fire("met", "evidence-differs", { why: "w" }).to.data.differed === 1 && fire("changing_thing", "evidence-differs", { why: "w" }).to.data.differed === 1
  && fire("unread", "evidence-matches", { why: "w" }).to.data.differed === 0);

// The state a decision and the evidence now give.
const of = (reading: "matches" | "differs" | "unknown", decision: GapDecision | null) => gapStateOf({ reading, decision, id: "gap-business-x", at: AT });
const decided = (answer: string, reason: string | null = null): GapDecision => ({ status: "decided", answer, by: "person", who: "Torian", reason });
expect("with no decision the evidence decides: met on a match, open otherwise", of("matches", null).s === "met" && of("differs", null).s === "open" && of("unknown", null).s === "open");
expect("an open decision keeps the gap open, even when the evidence now matches", of("matches", { status: "open", answer: null, by: null, who: null, reason: null }).s === "open");
expect("a decided change-the-thing is changing_thing until the evidence matches",
  of("differs", decided(CHANGE_THE_THING)).s === "changing_thing" && of("unknown", decided(CHANGE_THE_THING)).s === "changing_thing" && of("matches", decided(CHANGE_THE_THING)).s === "met");
expect("a decided change-the-target with a reason is target_changed whatever the evidence",
  (["matches", "differs", "unknown"] as const).every((r) => of(r, decided(CHANGE_THE_TARGET, "we sell to consumers now")).s === "target_changed"));
expect("a decided change-the-target with no reason leaves the gap open", of("differs", decided(CHANGE_THE_TARGET)).s === "open");
expect("a decision an agent answered moves nothing, because the machine judges who fired the choice",
  of("differs", { status: "decided", answer: CHANGE_THE_THING, by: "agent", who: null, reason: null }).s === "open");
expect("a withdrawn decision counts as none", of("matches", { status: "withdrawn", answer: null, by: null, who: null, reason: null }).s === "met");
expect("a gap with a decision filed and evidence that still differs counts both readings",
  of("differs", decided(CHANGE_THE_THING)).data.differed === 2 && of("differs", null).data.differed === 1, of("differs", decided(CHANGE_THE_THING)).data);
expect("the decision a person answered is kept in the gap's data", of("differs", decided(CHANGE_THE_THING)).data.decision === "gap-business-x");
expect("a gap holds the gate while open or changing the thing", holds("open") && holds("changing_thing") && !holds("met") && !holds("target_changed") && !holds("unread"));

// What counts as a match.
expect("normalize trims, makes white space one space, drops a final period and lower-cases", normalize("  A cheap\n base. ") === "a cheap base");
expect("numbers compare as numbers, with thousands separators", compare("1,000", 1000) && compare("500", 500.0) && !compare("500", 501));
expect("an object, an array, an empty string and null are not one value, so never match", normalize({}) === null && normalize([]) === null && normalize("") === null && !compare(null, null));
expect("readValues: matches when one evidenced value is the target, differs when none is, unknown with none", readValues("b2b", ["B2C", "b2b"]) === "matches" && readValues("b2b", ["b2c"]) === "differs" && readValues("b2b", []) === "unknown");

// The baseline rules of gap.ts.
const v = valueBaseline("business", { evidenced: [{ value: "consumer", file: "foundation/icp/teams.json", cites: ["c1"] }], notes: [] });
expect("a value part with an evidenced baseline that differs reads differs and names the file", v.reading === "differs" && v.baseline === "consumer" && /foundation\/icp\/teams.json/.test(v.why) && v.evidence[0] === "c1", v);
const u = valueBaseline("business", { evidenced: [], notes: ["foundation/icp/teams.json holds customer_type \"business\" but cites no evidence, so it counts as unknown"] });
expect("a value with no evidence is unknown, and says so", u.reading === "unknown" && u.baseline === null && /cites no evidence/.test(u.why), u);
expect("a goal met matches, missed differs and active is unknown", linkedBaseline({ route: "foundation/goals/g", kind: "goal", status: "met", exists: true }).reading === "matches"
  && linkedBaseline({ route: "foundation/goals/g", kind: "goal", status: "missed", exists: true }).reading === "differs"
  && linkedBaseline({ route: "foundation/goals/g", kind: "goal", status: "active", exists: true }).reading === "unknown");
expect("a bet supported matches and refuted differs", linkedBaseline({ route: "foundation/bets/b", kind: "bet", status: "supported", exists: true }).reading === "matches" && linkedBaseline({ route: "foundation/bets/b", kind: "bet", status: "refuted", exists: true }).reading === "differs");
expect("a requirement keeps no satisfaction status and an unmigrated telos no status, so both are unknown; a missing record too", linkedBaseline({ route: "foundation/requirements/r", kind: "requirement", status: null, exists: true }).reading === "unknown"
  && /not built/.test(linkedBaseline({ route: "foundation/requirements/r", kind: "requirement", status: null, exists: true }).why)
  && linkedBaseline({ route: "foundation/telos", kind: "telos", status: null, exists: true }).reading === "unknown" && linkedBaseline({ route: "foundation/goals/x", kind: "goal", status: "met", exists: false }).reading === "unknown");
expect("the telos reads the venture goal's status: met matches, missed differs, proposed is unknown", linkedBaseline({ route: "foundation/telos", kind: "telos", status: "met", exists: true }).reading === "matches"
  && linkedBaseline({ route: "foundation/telos", kind: "telos", status: "missed", exists: true }).reading === "differs"
  && linkedBaseline({ route: "foundation/telos", kind: "telos", status: "proposed", exists: true }).reading === "unknown");
expect("only supporting evidence items cite", supporting([{ id: "a", source: { path: "notes/a.md" } }, { id: "b", supports: false }], "f").join("|") === "f evidence a (notes/a.md)");
const line = (agent: string, sha: string, activity = "write"): Entry => ({ entity: "f.json", activity, sha256: sha, at: "2026-11-29T00:00:00Z", agent: { kind: agent, id: agent === "person" ? "Torian" : "strategy-agent" }, hash: "abcdef0123456789" } as Entry);
expect("a record is person-backed when its bytes are its last settling line and a person wrote it", personBacked("f.json", "s1", [line("person", "s1")]) !== null && personBacked("f.json", "s1", [line("agent", "s1")]) === null
  && personBacked("f.json", "s2", [line("person", "s1")]) === null && personBacked("f.json", "s1", [line("person", "s1"), line("person", "s9", "draft")]) !== null);
expect("gap decision ids name the level and the part", gapId({}, "x") === "gap-business-x" && gapId({ product: "shop" }, "x") === "gap-product-shop-x");
expect("decisionOf reads the answer, the approver and the reasons", JSON.stringify(decisionOf({ status: "decided", answer: CHANGE_THE_TARGET, provenance: { approved_by: "Torian" }, reasons: [{ kind: "for", claim: "consumers buy" }] } as never)) === JSON.stringify({ status: "decided", answer: CHANGE_THE_TARGET, by: "person", who: "Torian", reason: "consumers buy" }));
const part = { id: "buyer", slot: { anatomy: "customer", cell: "customer_type" }, value: "business", origin: { kind: "original" as const }, accepted_by: "Torian", accepted_at: "2026-11-29T00:00:00Z" };
const gapOf = (reading: PartGap["reading"], baseline: string | null): PartGap => ({ part: "buyer", slot: "", reads: ["icp"], target: "business", baseline, reading, why: "w", evidence: ["e"], state: "open", differed: 1, gated: true, blocking: true, decision: null });
const patched = changeTargetCandidate(part, gapOf("differs", "consumer"), {});
const patchedPart = (patched as { patch?: { field: string; value: { value?: string; accepted_by?: string }[] }[] }).patch?.[0]?.value?.[0];
expect("change-the-target patches the part to the evidenced baseline, unaccepted, when it differs", patchedPart?.value === "consumer" && patchedPart.accepted_by === undefined, patched);
expect("change-the-target is a label when the baseline is unknown", !("patch" in changeTargetCandidate(part, gapOf("unknown", null), {})));

if (failed) { console.error(`\n${failed} failing`); process.exit(1); }
console.log("\nall passing");
