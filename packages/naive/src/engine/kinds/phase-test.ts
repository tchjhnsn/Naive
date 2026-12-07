// Tests the phase kind (EE-264, EE-300, phase.ts): the business's lifecycle phase on the venture graph's one machine.
// The reference is the TLC-checked model docs/design/models/phase/Phase.tla: every move is one the person chose
// (an advance through the gate, a skip with an override, a recycle with its decision), every move back has a decided
// recycle decision for exactly that move (BackMovesDecided), and a change decided on a phase the business has since
// left is refused, which is the compare the Fixed config (PhaseLock.cfg, Lock = TRUE) adds.
//
//   node packages/naive/src/engine/kinds/phase-test.ts

import { readFileSync } from "node:fs";
import { kindProblems } from "../../platform/graph/machine.ts";
import { runSync } from "../../core/effect/run.ts";
import { loadPhases } from "../../phases/phases.ts";
import { PHASE_IDS, REGISTERED, phase, transition, type PhaseId } from "./phase.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail)}`}`); if (!ok) failed++; };

const repo = new URL("../../../../../", import.meta.url).pathname;
const schemaEnum = (JSON.parse(readFileSync(`${repo}packages/naive/src/records/venture.schema.json`, "utf8")) as { properties: { phase: { enum: string[] } } }).properties.phase.enum;
expect("the kind's phases are the phase modules' and venture.json's, in order", PHASE_IDS.join() === runSync(loadPhases()).map((p) => p.id).join() && PHASE_IDS.join() === schemaEnum.join(), [PHASE_IDS, schemaEnum]);
expect("the table breaks no rule every kind is held to", kindProblems(new Map(REGISTERED.map((k) => [k.id, k]))).length === 0, kindProblems(new Map(REGISTERED.map((k) => [k.id, k]))));
expect("no phase is absorbing: a recycle leaves even the last", PHASE_IDS.every((p) => phase.states[p].absorbing !== true));

const ahead = (from: PhaseId, to: PhaseId, extra: Record<string, unknown> = {}) => ({ to, read: from, gate: true, ...extra });
const back = (from: PhaseId, to: PhaseId, extra: Record<string, unknown> = {}) => ({ to, read: from, why: "retention fell", by: "Ada", by_refused: null, items: ["retention"], known_items: ["retention", "revenue"], decision: "recycle-1", ...extra });

// Advance.
expect("a person advances one phase through a passed gate", transition("discovery", "advance", "person", ahead("discovery", "validation")).to === "validation");
const agentAdvance = transition("discovery", "advance", "agent", ahead("discovery", "validation"));
expect("an agent's advance is refused, not held: a phase change is a person's", agentAdvance.to === "discovery" && agentAdvance.refused?.rule === "authority" && agentAdvance.refused.refuse_rule === "person-originates", agentAdvance);
const shut = transition("validation", "advance", "person", ahead("validation", "beachhead", { gate: false }));
expect("the gate refuses an advance while it is not passed, and names the gate guard", shut.to === "validation" && shut.refused?.guard === "gate", shut);
expect("a person's override with a reason passes the gate", transition("validation", "advance", "person", ahead("validation", "beachhead", { gate: false, override: "pilot signed" })).to === "beachhead");
expect("a blank override passes nothing", transition("validation", "advance", "person", ahead("validation", "beachhead", { gate: false, override: "  " })).refused?.guard === "gate");
const skip = transition("discovery", "advance", "person", ahead("discovery", "beachhead"));
expect("skipping a phase needs an override, even through a passed gate", skip.to === "discovery" && skip.refused?.guard === "skip", skip);
expect("with an override a person skips to the phase named", transition("discovery", "advance", "person", ahead("discovery", "scale", { override: "acquired a running business" })).to === "scale");
const earlier = transition("beachhead", "advance", "person", ahead("beachhead", "validation"));
expect("an advance never goes back: no row aims at an earlier phase", earlier.to === "beachhead" && earlier.refused?.guard === null && earlier.refused.rule === "guard", earlier);
expect("an advance to the phase the business is in is refused", transition("beachhead", "advance", "person", ahead("beachhead", "beachhead")).to === "beachhead");
expect("an override does not turn an advance back", transition("beachhead", "advance", "person", ahead("beachhead", "discovery", { override: "go back" })).to === "beachhead");
expect("platform has nowhere to advance", transition("platform", "advance", "person", ahead("platform", "platform", { override: "x" })).refused?.rule === "no-row");

// Recycle.
expect("a person recycles back one phase with a reason and the decision", transition("beachhead", "recycle", "person", back("beachhead", "validation")).to === "validation");
expect("a recycle may go back more than one phase", transition("scale", "recycle", "person", back("scale", "discovery")).to === "discovery");
expect("a recycle leaves the last phase", transition("platform", "recycle", "person", back("platform", "scale")).to === "scale");
expect("a recycle with no reason is refused", transition("beachhead", "recycle", "person", back("beachhead", "validation", { why: "" })).refused?.guard === "reason");
expect("a recycle with no decided decision for the move is refused (BackMovesDecided)", transition("beachhead", "recycle", "person", back("beachhead", "validation", { decision: undefined })).refused?.guard === "decided");
expect("a recycle names the person who decided it", transition("beachhead", "recycle", "person", back("beachhead", "validation", { by: "" })).refused?.guard === "named");
const stranger = transition("beachhead", "recycle", "person", back("beachhead", "validation", { by_refused: "Bob is no person of this venture" }));
expect("a recycle in the name of someone who is no person of the venture is refused, with the door's reason", stranger.refused?.guard === "named" && stranger.refused.why.includes("Bob is no person"), stranger);
const unknownItem = transition("beachhead", "recycle", "person", back("beachhead", "validation", { items: ["retention", "churn"] }));
expect("a recycle naming a gate item the phase lacks is refused, naming it", unknownItem.refused?.guard === "items" && unknownItem.refused.why.includes("churn"), unknownItem);
expect("a recycle that names no gate item passes the items guard", transition("beachhead", "recycle", "person", back("beachhead", "validation", { items: [] })).to === "validation");
expect("an agent's recycle is refused", transition("beachhead", "recycle", "agent", back("beachhead", "validation")).refused?.rule === "authority");
expect("a recycle never goes on", transition("validation", "recycle", "person", back("validation", "beachhead")).to === "validation");
expect("discovery has nowhere to recycle to", transition("discovery", "recycle", "person", back("discovery", "discovery")).refused?.rule === "no-row");

// Freshness, the model's bug path: two people read validation; one recycles to discovery, then the other's advance
// (decided from validation, so to beachhead) lands. Without the compare it moved discovery to beachhead, two phases
// at once and with no gate read in discovery. Now the change is judged against the phase it was decided on.
const stale = transition("discovery", "advance", "person", ahead("validation", "beachhead"));
expect("a change decided on a phase the business has since left is refused, and names freshness", stale.to === "discovery" && stale.refused?.guard === "fresh", stale);
expect("an override does not pass a stale read", transition("discovery", "advance", "person", ahead("validation", "beachhead", { override: "go" })).refused?.guard === "fresh");
const lateRecycle = transition("discovery", "recycle", "person", back("validation", "discovery"));
expect("the second of two recycles read on the same phase is refused", lateRecycle.to === "discovery" && lateRecycle.refused !== null, lateRecycle);
expect("an advance read two phases back cannot move the business back", transition("beachhead", "advance", "person", ahead("discovery", "validation")).refused?.guard === "fresh");

// The record.
expect("venture.json's phase is the machine's state", phase.stored?.read({ phase: "scale" })?.s === "scale" && phase.stored?.read({ phase: "launch" }) === null);
expect("an event the kind does not have is refused", transition("discovery", "skip" as "advance", "person", ahead("discovery", "validation")).refused?.rule === "no-event");

console.log(failed ? `\n${failed} failing` : "\nall passing");
process.exit(failed ? 1 : 0);
