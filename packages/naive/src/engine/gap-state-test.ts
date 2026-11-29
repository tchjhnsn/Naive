// Tests the gap statechart and the baseline rules (EE-267, EE-269; gap-state.ts and the pure half of gap.ts) over every
// state and event: only a person's decision leaves open, changing the target needs a reason, target_changed is
// absorbing, met reopens only on differing evidence; the state a decision and the evidence now give; what counts as a
// match; and the baseline of a value part and a linked part, with no venture on disk.
//
//   node packages/naive/src/engine/gap-state-test.ts

import { CHANGE_THE_TARGET, CHANGE_THE_THING, EVENTS, STATES, compare, holds, normalize, readValues, stateOf, transition, type GapEvent } from "./gap-state.ts";
import { changeTargetCandidate, decisionOf, gapId, linkedBaseline, personBacked, supporting, valueBaseline, type PartGap } from "./gap.ts";
import type { Entry } from "../core/provenance.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };
const all = STATES.flatMap((s) => EVENTS.map((e) => ({ s, e, r: transition(s, e) })));
const decides = (e: GapEvent) => (e.kind === "change-the-thing" && e.by === "person") || (e.kind === "change-the-target" && e.by === "person" && e.reason.trim() !== "");

// The statechart.
expect("the machine is total: 4 states by 9 events, each giving a state", all.length === 36 && all.every((x) => STATES.includes(x.r.to)));
expect("a refused move leaves the state as it was, with a reason", all.every((x) => x.r.refused === null ? x.r.to !== x.s : x.r.to === x.s && x.r.refused.length > 0));
expect("only a person's decision leaves open", all.filter((x) => x.s === "open" && x.r.to !== "open").every((x) => decides(x.e)));
expect("evidence that matches does not close an open gap by itself", transition("open", { kind: "evidence-matches" }).to === "open");
expect("changing the target needs a reason", all.filter((x) => x.r.to === "target_changed" && x.s !== "target_changed").every((x) => x.e.kind === "change-the-target" && x.e.reason.trim() !== "")
  && /needs a reason/.test(transition("open", { kind: "change-the-target", by: "person", reason: "  " }).refused ?? ""));
expect("an agent's choice is refused, naming the person", /only a person chooses to change the thing/.test(transition("open", { kind: "change-the-thing", by: "agent" }).refused ?? "")
  && /only a person chooses to change the target/.test(transition("open", { kind: "change-the-target", by: "agent", reason: "x" }).refused ?? ""));
expect("target_changed is absorbing", all.filter((x) => x.s === "target_changed").every((x) => x.r.to === "target_changed"));
expect("met reopens only on evidence that differs", all.filter((x) => x.s === "met" && x.r.to !== "met").every((x) => x.e.kind === "evidence-differs" && x.r.to === "open"));
expect("changing_thing reaches met only on evidence that matches", all.filter((x) => x.s === "changing_thing" && x.r.to === "met").every((x) => x.e.kind === "evidence-matches"));

// The state a decision and the evidence now give.
const decided = (answer: string, reason: string | null = null) => ({ status: "decided", answer, by: "person" as const, reason });
expect("with no decision the evidence decides: met on a match, open otherwise", stateOf("matches", null) === "met" && stateOf("differs", null) === "open" && stateOf("unknown", null) === "open");
expect("an open decision keeps the gap open, even when the evidence now matches", stateOf("matches", { status: "open", answer: null, by: null, reason: null }) === "open");
expect("a decided change-the-thing is changing_thing until the evidence matches", stateOf("differs", decided(CHANGE_THE_THING)) === "changing_thing" && stateOf("unknown", decided(CHANGE_THE_THING)) === "changing_thing" && stateOf("matches", decided(CHANGE_THE_THING)) === "met");
expect("a decided change-the-target with a reason is target_changed whatever the evidence", (["matches", "differs", "unknown"] as const).every((r) => stateOf(r, decided(CHANGE_THE_TARGET, "we sell to consumers now")) === "target_changed"));
expect("a decided change-the-target with no reason leaves the gap open", stateOf("differs", decided(CHANGE_THE_TARGET)) === "open");
expect("a withdrawn decision counts as none", stateOf("matches", { status: "withdrawn", answer: null, by: null, reason: null }) === "met");
expect("a gap holds the gate while open or changing the thing", holds("open") && holds("changing_thing") && !holds("met") && !holds("target_changed"));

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
expect("a requirement and the telos keep no status, so are unknown; a missing record too", linkedBaseline({ route: "foundation/requirements/r", kind: "requirement", status: null, exists: true }).reading === "unknown"
  && /not built/.test(linkedBaseline({ route: "foundation/requirements/r", kind: "requirement", status: null, exists: true }).why)
  && linkedBaseline({ route: "foundation/telos", kind: "telos", status: null, exists: true }).reading === "unknown" && linkedBaseline({ route: "foundation/goals/x", kind: "goal", status: "met", exists: false }).reading === "unknown");
expect("only supporting evidence items cite", supporting([{ id: "a", source: { path: "notes/a.md" } }, { id: "b", supports: false }], "f").join("|") === "f evidence a (notes/a.md)");
const line = (agent: string, sha: string, activity = "write"): Entry => ({ entity: "f.json", activity, sha256: sha, at: "2026-11-29T00:00:00Z", agent: { kind: agent, id: agent === "person" ? "Torian" : "strategy-agent" }, hash: "abcdef0123456789" } as Entry);
expect("a record is person-backed when its bytes are its last settling line and a person wrote it", personBacked("f.json", "s1", [line("person", "s1")]) !== null && personBacked("f.json", "s1", [line("agent", "s1")]) === null
  && personBacked("f.json", "s2", [line("person", "s1")]) === null && personBacked("f.json", "s1", [line("person", "s1"), line("person", "s9", "draft")]) !== null);
expect("gap decision ids name the level and the part", gapId({}, "x") === "gap-business-x" && gapId({ product: "shop" }, "x") === "gap-product-shop-x");
expect("decisionOf reads the answer, the approver and the reasons", JSON.stringify(decisionOf({ status: "decided", answer: CHANGE_THE_TARGET, provenance: { approved_by: "Torian" }, reasons: [{ kind: "for", claim: "consumers buy" }] } as never)) === JSON.stringify({ status: "decided", answer: CHANGE_THE_TARGET, by: "person", reason: "consumers buy" }));
const part = { id: "buyer", slot: { anatomy: "customer", cell: "customer_type" }, value: "business", origin: { kind: "original" as const }, accepted_by: "Torian", accepted_at: "2026-11-29T00:00:00Z" };
const gap = (reading: PartGap["reading"], baseline: string | null): PartGap => ({ part: "buyer", slot: "", reads: ["icp"], target: "business", baseline, reading, why: "w", evidence: ["e"], state: "open", gated: true, blocking: true, decision: null });
const patched = changeTargetCandidate(part, gap("differs", "consumer"), {});
const patchedPart = (patched as { patch?: { field: string; value: { value?: string; accepted_by?: string }[] }[] }).patch?.[0]?.value?.[0];
expect("change-the-target patches the part to the evidenced baseline, unaccepted, when it differs", patchedPart?.value === "consumer" && patchedPart.accepted_by === undefined, patched);
expect("change-the-target is a label when the baseline is unknown", !("patch" in changeTargetCandidate(part, gap("unknown", null), {})));

if (failed) { console.error(`\n${failed} failing`); process.exit(1); }
console.log("\nall passing");
