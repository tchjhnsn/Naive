// The idea slot kind (EE-279, EE-300): a reading lands as unconfirmed, only a person confirms, sets or clears a slot,
// and a reading never overwrites a confirmed slot, for a person too.
import { test } from "node:test";
import assert from "node:assert/strict";
import { kindProblems, kinds } from "../../platform/graph/machine.ts";
import { registerKinds } from "./index.ts";
import { CONFIRMED_STANDS, EVENTS, LINES, STATUSES, slotStatus, transition } from "./idea-slot.ts";

const sure = { source: "inferred", confidence: 0.8, words: "avocados near Austin" } as const;

test("the table breaks no rule of the machine", () => {
  registerKinds();
  assert.ok(kinds().has("idea-slot" as never));
  assert.deepEqual(kindProblems(kinds()).filter((p) => p.startsWith("idea-slot")), []);
});

test("a reading lands as unconfirmed, and a later reading replaces it", () => {
  assert.equal(transition("empty", "read", "agent", sure).to, "unconfirmed");
  assert.deepEqual(transition("unconfirmed", "read", "agent", sure), { to: "unconfirmed", refused: null });
});

test("an inferred reading quotes its words, and one below the no line is not kept", () => {
  assert.equal(transition("empty", "read", "agent", { source: "inferred", confidence: 0.8 }).refused?.rule, "guard");
  const low = transition("empty", "read", "agent", { ...sure, confidence: LINES.no - 0.01 });
  assert.equal(low.to, "empty");
  assert.match(low.refused?.why ?? "", /too unsure/);
  assert.equal(transition("empty", "read", "agent", { source: "person", confidence: 1 }).to, "unconfirmed");
});

test("only a person confirms, sets or clears: an agent is refused, never held", () => {
  for (const [from, event] of [["unconfirmed", "confirm"], ["empty", "set"], ["unconfirmed", "set"], ["confirmed", "clear"]] as const) {
    const agent = transition(from, event, "agent");
    assert.equal(agent.to, from);
    assert.equal(agent.refused?.refuse_rule, "person-originates");
    assert.equal(transition(from, event, "person").refused, null);
  }
  assert.equal(transition("unconfirmed", "confirm", "person").to, "confirmed");
  assert.equal(transition("confirmed", "clear", "person").to, "empty");
});

test("a reading never overwrites a confirmed slot, for a person too", () => {
  for (const by of ["agent", "person"] as const) {
    const r = transition("confirmed", "read", by, sure);
    assert.equal(r.to, "confirmed");
    assert.equal(r.refused?.why, CONFIRMED_STANDS);
  }
});

test("an empty slot has nothing to confirm", () => {
  assert.equal(transition("empty", "confirm", "person").refused?.rule, "no-row");
});

test("the machine is total over every state, event and actor", () => {
  for (const s of STATUSES) for (const e of EVENTS) for (const by of ["agent", "person"] as const) {
    const r = transition(s, e, by, sure);
    assert.ok(STATUSES.includes(r.to));
    if (r.refused) assert.equal(r.to, s);
  }
});

test("the profile's bytes name the state", () => {
  assert.equal(slotStatus(undefined), "empty");
  assert.equal(slotStatus({}), "unconfirmed");
  assert.equal(slotStatus({ confirmed: false }), "unconfirmed");
  assert.equal(slotStatus({ confirmed: true }), "confirmed");
});
