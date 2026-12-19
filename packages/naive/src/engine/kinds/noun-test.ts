// The noun kind (the Nouns view section 6b, EE-404): build spec `noun-kind`, written before the bodies. One test per
// rule of docs/master/models/noun/Noun.tla, one per bug config, and one per edge case of the spec. Every test drives
// the kind through what its callers use: `transition`, `nounState`, `textHash`, `catalogFindings`, `retireChange`,
// `splitOntology` and the registered table. None reads the kind's internals.
//
// Frozen by build spec noun-kind (docs/master/builds/noun-kind.json): a builder fills the bodies in noun.ts and never
// edits this file.
//
//   node packages/naive/src/engine/kinds/noun-test.ts

import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { Actor, Instant, KindId, NodeState } from "../../platform/graph/machine.ts";
import { kindProblems } from "../../platform/graph/machine.ts";
import { EMPTY, EVENTS, REGISTERED, STATES, catalogFindings, noun, nounState, retireChange, splitOntology, textHash, transition } from "./noun.ts";
import type { Answer, Catalog, NounData, NounEvent, NounFile, NounState, NounText, Verdict } from "./noun.ts";

const AT = "2026-12-18T00:00:00.000Z" as Instant;
const ada: Actor = { kind: "person", id: "ada", verified: true };
const agent: Actor = { kind: "agent", id: "terms-agent", session: null };
const evaluator: Actor = { kind: "system", id: "evaluator" };

const CUSTOMER: NounText = { noun: "customer", meaning: "a party that buys from the business", broader: "party", standard: "APQC" };
const START: NodeState<NounState, NounData> = { s: "absent", data: EMPTY, causes: [] };
const pass = (text: NounText): Verdict => ({ hash: textHash(text), pass: true, failed: [] });

const ask = (state: NodeState<NounState, NounData>, event: NounEvent, payload: unknown, actor: Actor = ada): Answer =>
  transition(state, event, payload, actor, AT);
function walk(steps: readonly [NounEvent, unknown, Actor?][], from = START): NodeState<NounState, NounData> {
  let state = from;
  for (const [event, payload, actor] of steps) {
    const a = ask(state, event, payload, actor ?? ada);
    assert.equal(a.moved, true, `${event} from ${state.s} should move: ${JSON.stringify(a.refused)}`);
    state = a.to;
  }
  return state;
}
const proposed = () => walk([["propose", CUSTOMER]]);
const checked = () => walk([["propose", CUSTOMER], ["check", pass(CUSTOMER), evaluator]]);
const admitted = () => walk([["propose", CUSTOMER], ["check", pass(CUSTOMER), evaluator], ["admit", { admitted_by: "EE-501" }]]);

const file = (over: Partial<NounFile> & { noun: string }): NounFile => ({ meaning: `the ${over.noun}`, broader: "party", standard: "ours", ...over });
/** A passing verdict on each noun's current text, so only what a test breaks is found. */
const passing = (nouns: readonly NounFile[]): Map<string, Verdict> => new Map(nouns.map((n) => [n.noun, pass(n)]));
const catalog = (over: Partial<Catalog> = {}): Catalog => {
  const nouns = over.nouns ?? [file({ noun: "party", admitted_by: "EE-501" }), file({ noun: "customer", admitted_by: "EE-501" })];
  return {
    decisions: new Map([["EE-501", { status: "decided", by_person: true }], ["EE-502", { status: "decided", by_person: true }]]),
    code: [{ noun: "customer", where: "docs/master/C3/kinds/relationship.json" }],
    designs: [{ noun: "party", where: "docs/master/C3/README.md" }],
    allow: new Set(),
    ...over,
    nouns,
    verdicts: over.verdicts ?? passing(nouns),
  };
};
const rules = (c: Catalog) => catalogFindings(c).map((f) => `${f.rule} ${f.noun}`);

test("noun 1: registration-ready: one kind named noun, breaking none of the machine's rules, its table the contract's", () => {
  assert.equal(REGISTERED.length, 1);
  const k = REGISTERED[0]!;
  assert.equal(k.id, "noun");
  assert.deepEqual(kindProblems(new Map([[k.id as KindId, k]])), []);
  const contract = JSON.parse(readFileSync(new URL("../../../../../docs/master/B17-nouns-definitions-and-metrics/kinds/noun.json", import.meta.url), "utf8"));
  const t = contract.machine.table;
  assert.deepEqual(STATES, t.states.map((s: { s: string }) => s.s));
  assert.deepEqual(EVENTS, t.events.map((e: { kind: string }) => e.kind));
  for (const e of t.events) assert.deepEqual(noun.events[e.kind as NounEvent].by, e.by, `${e.kind} is sent by ${JSON.stringify(e.by)}`);
  assert.deepEqual(noun.moves.map((m) => [m.from, m.on, m.to, m.when ?? []]), t.moves.map((m: { from: string; on: string; to: string; when: string[] }) => [m.from, m.on, m.to, m.when]));
  assert.deepEqual(Object.keys(noun.guards ?? {}).sort(), [...t.guards].sort());
});

test("noun 2: the derived state, the contract's five examples, and no status field read", () => {
  assert.equal(nounState(null), "absent");
  assert.equal(nounState(file({ noun: "x" })), "proposed");
  assert.equal(nounState(file({ noun: "x", admitted_by: "EE-401" })), "admitted");
  assert.equal(nounState(file({ noun: "x", admitted_by: "EE-401", retired_by: "EE-402", replaced_by: ["account"] })), "retired");
  assert.equal(nounState(file({ noun: "x", rejected_by: "EE-403" })), "rejected");
  assert.equal(nounState({ ...file({ noun: "x" }), status: "retired" } as NounFile), "proposed", "a stray status field changes nothing");
});

test("noun 3: the text hash covers the words and only the words", () => {
  const h = textHash(CUSTOMER);
  assert.match(h, /^[0-9a-f]{64}$/);
  assert.equal(textHash({ ...CUSTOMER }), h, "stable");
  assert.notEqual(textHash({ ...CUSTOMER, meaning: "a party that pays" }), h, "the meaning is text");
  assert.notEqual(textHash({ ...CUSTOMER, broader: "role" }), h, "the genus is text");
  assert.equal(textHash({ ...CUSTOMER, admitted_by: "EE-501" } as NounText), h, "a decision id is not text");
});

test("noun 4: the main path: propose, check, a person admits, the node keeps the text, its hash and the decision", () => {
  const s = admitted();
  assert.equal(s.s, "admitted");
  assert.deepEqual(s.data.text, CUSTOMER);
  assert.equal(s.data.text_hash, textHash(CUSTOMER));
  assert.equal(s.data.admitted_by, "EE-501");
  assert.equal(s.data.verdict?.pass, true);
});

test("noun 5: agentadmits.cfg: an agent's admit is held for a person, never moved (OnlyPersonAdmits)", () => {
  for (const e of ["admit", "reject", "reopen", "retire"] as const) assert.deepEqual(noun.events[e].by, { who: "person" });
  const a = ask(checked(), "admit", { admitted_by: "EE-501" }, agent);
  assert.equal(a.moved, false);
  assert.equal(a.held, true);
  assert.equal(a.to.s, "proposed");
});

test("noun 6: noengine.cfg: admit with no passing verdict on the current text is refused (AdmittedPassedEngine)", () => {
  const none = ask(proposed(), "admit", { admitted_by: "EE-501" });
  assert.equal(none.moved, false);
  assert.equal(none.refused?.rule, "guard");
  assert.match(none.refused?.why ?? "", /term engine/);
  const failed = walk([["check", { hash: textHash(CUSTOMER), pass: false, failed: ["broader reaches no top category"] }, evaluator]], proposed());
  assert.equal(ask(failed, "admit", { admitted_by: "EE-501" }).refused?.rule, "guard");
  const stale = walk([["amend", { ...CUSTOMER, meaning: "a party that pays" }]], checked());
  assert.equal(stale.data.text_hash, textHash({ ...CUSTOMER, meaning: "a party that pays" }));
  assert.equal(ask(stale, "admit", { admitted_by: "EE-501" }).refused?.rule, "guard", "an amend makes the verdict stale");
});

test("noun 7: only code sends the check; a person or an agent sending it is refused", () => {
  for (const actor of [ada, agent]) {
    const a = ask(proposed(), "check", pass(CUSTOMER), actor);
    assert.equal(a.moved, false);
    assert.equal(a.held, false);
    assert.equal(a.refused?.rule, "authority");
  }
});

test("noun 8: reopencited.cfg: a reopen is refused while code cites the noun or a retired noun points to it", () => {
  const cited = ask(admitted(), "reopen", { cited_in_code: ["docs/master/C3/kinds/relationship.json"], pointed_by: [] });
  assert.equal(cited.refused?.rule, "guard");
  assert.match(cited.refused?.why ?? "", /cited/);
  const pointed = ask(admitted(), "reopen", { cited_in_code: [], pointed_by: ["client"] });
  assert.equal(pointed.refused?.rule, "guard");
  assert.match(pointed.refused?.why ?? "", /points/);
  const free = ask(admitted(), "reopen", { cited_in_code: [], pointed_by: [] });
  assert.equal(free.to.s, "proposed");
  assert.equal(free.to.data.admitted_by, null, "a reopen removes admitted_by");
});

test("noun 9: retire only onto admitted replacements, or none with a reason (ReplacementLive)", () => {
  const onto = (state: NounState) => ask(admitted(), "retire", { retired_by: "EE-502", replaced_by: [{ noun: "client", state }], why: null });
  for (const s of ["absent", "proposed", "retired", "rejected"] as const) {
    assert.equal(onto(s).refused?.rule, "guard", `onto a ${s} noun`);
    assert.match(onto(s).refused?.why ?? "", /replacement/);
  }
  const ok = onto("admitted");
  assert.equal(ok.to.s, "retired");
  assert.deepEqual(ok.to.data.replaced_by, ["client"]);
  assert.equal(ok.to.data.retired_by, "EE-502");
  assert.equal(ask(admitted(), "retire", { retired_by: "EE-502", replaced_by: [], why: null }).refused?.rule, "guard", "none needs a reason");
  assert.equal(ask(admitted(), "retire", { retired_by: "EE-502", replaced_by: [], why: "the concept left the design" }).to.s, "retired");
});

test("noun 10: reject keeps its decision; retired and rejected are absorbing", () => {
  const r = walk([["reject", { rejected_by: "EE-503", why: "a synonym of party" }]], proposed());
  assert.equal(r.s, "rejected");
  assert.equal(r.data.rejected_by, "EE-503");
  for (const e of EVENTS) assert.equal(ask(r, e, {}).moved, false, `${e} on rejected`);
  const gone = walk([["retire", { retired_by: "EE-502", replaced_by: [], why: "gone" }]], admitted());
  for (const e of EVENTS) assert.equal(ask(gone, e, {}).moved, false, `${e} on retired`);
});

test("noun 11: a catalog that keeps every rule has no findings, and each finding names its rule, noun and why", () => {
  assert.deepEqual(catalogFindings(catalog()), []);
  const f = catalogFindings(catalog({ code: [{ noun: "seller", where: "x.json" }] }));
  assert.equal(f.length, 1);
  assert.equal(f[0]!.rule, "CodeUsesAdmitted");
  assert.equal(f[0]!.noun, "seller");
  assert.match(f[0]!.why, /x\.json/);
});

test("noun 12: todaygate.cfg: a proposed noun cited in code breaks CodeUsesAdmitted, unless listed on the shrink-only list", () => {
  const c = catalog({ nouns: [file({ noun: "party", admitted_by: "EE-501" }), file({ noun: "customer" })] });
  assert.deepEqual(rules(c), ["CodeUsesAdmitted customer"]);
  assert.deepEqual(rules({ ...c, allow: new Set(["customer@docs/master/C3/kinds/relationship.json"]) }), []);
  assert.deepEqual(rules({ ...c, code: [], designs: [{ noun: "customer", where: "docs/master/C3/README.md" }] }), [], "designs may cite a proposed noun");
  assert.deepEqual(rules({ ...c, code: [{ noun: "seller", where: "x.json" }] }), ["CodeUsesAdmitted seller"], "a noun with no file is not admitted");
});

test("noun 13: OnlyPersonAdmits and AdmittedPassedEngine over the catalog", () => {
  const agentDecided = catalog({ decisions: new Map([["EE-501", { status: "decided", by_person: false }]]) });
  assert.ok(rules(agentDecided).includes("OnlyPersonAdmits customer"));
  const open = catalog({ decisions: new Map([["EE-501", { status: "open", by_person: true }]]) });
  assert.ok(rules(open).includes("OnlyPersonAdmits party"), "an open decision admits nothing");
  const missing = catalog({ decisions: new Map() });
  assert.ok(rules(missing).includes("OnlyPersonAdmits customer"), "admitted_by names no decision");
  const stale = catalog({ verdicts: new Map([["party", pass(file({ noun: "party" }))], ["customer", { hash: "0".repeat(64), pass: true, failed: [] }]]) });
  assert.deepEqual(rules(stale), ["AdmittedPassedEngine customer"]);
});

test("noun 14: retirekeepsuses.cfg: a retired noun still cited breaks DesignUsesLive and CodeUsesAdmitted; the retiring change moves the uses", () => {
  const base = catalog({ nouns: [...catalog().nouns, file({ noun: "client", admitted_by: "EE-501" })], designs: [{ noun: "customer", where: "docs/master/C3/README.md" }] });
  const kept = { ...base, nouns: base.nouns.map((n) => (n.noun === "customer" ? { ...n, retired_by: "EE-502", replaced_by: ["client"] } : n)) };
  assert.deepEqual(rules(kept), ["CodeUsesAdmitted customer", "DesignUsesLive customer"]);
  const moved = retireChange(base, "customer", ["client"], "EE-502");
  assert.deepEqual(catalogFindings(moved), []);
  assert.deepEqual(moved.code.map((c) => c.noun), ["client"]);
  assert.deepEqual(moved.designs.map((c) => c.noun), ["client"]);
  const c = moved.nouns.find((n) => n.noun === "customer")!;
  assert.equal(nounState(c), "retired");
  assert.deepEqual(c.replaced_by, ["client"]);
});

test("noun 15: norepoint.cfg: retiring a replacement re-points every noun retired onto it", () => {
  const c = catalog({
    nouns: [
      file({ noun: "party", admitted_by: "EE-501" }),
      file({ noun: "client", admitted_by: "EE-501", retired_by: "EE-502", replaced_by: ["customer"] }),
      file({ noun: "customer", admitted_by: "EE-501" }),
      file({ noun: "account", admitted_by: "EE-501" }),
    ],
    code: [], designs: [],
  });
  assert.deepEqual(catalogFindings(c), []);
  const broken = { ...c, nouns: c.nouns.map((n) => (n.noun === "customer" ? { ...n, retired_by: "EE-502", replaced_by: ["account"] } : n)) };
  assert.deepEqual(rules(broken), ["ReplacementLive client"], "a replacement that is no longer admitted");
  const after = retireChange(c, "customer", ["account"], "EE-502");
  assert.deepEqual(after.nouns.find((n) => n.noun === "client")!.replaced_by, ["account"]);
  assert.deepEqual(catalogFindings(after), []);
  assert.deepEqual(rules({ ...c, nouns: [...c.nouns, file({ noun: "buyer", admitted_by: "EE-501", retired_by: "EE-502", replaced_by: ["nobody"] })] }), ["ReplacementLive buyer"], "a replacement with no file");
});

test("noun 16: splitting today's ontology: status dropped, replaced_by a list, no decision migrated", () => {
  const s = splitOntology([
    { noun: "venture", meaning: "the business", broader: "party", standard: "ours", status: "kept" },
    { noun: "seam", meaning: "a boundary", broader: "boundary", standard: "ours", status: "proposed" },
    { noun: "account", meaning: "a ledger", broader: "record", standard: "IFRS", status: "new" },
    { noun: "client", meaning: "a buyer", broader: "party", standard: "ours", status: "retired", replaced_by: "customer" },
    { noun: "lead", meaning: "a prospect", broader: "party", standard: "ours", status: "retired" },
  ]);
  assert.deepEqual(s.files.map((f) => f.noun), ["account", "client", "lead", "seam", "venture"]);
  for (const f of s.files) {
    assert.equal("status" in f, false, `${f.noun} carries no status`);
    assert.equal(nounState(f), "proposed", `${f.noun}: a person's decision is not migrated`);
  }
  assert.deepEqual([...s.to_admit].sort(), ["account", "venture"]);
  assert.deepEqual(s.to_retire, [{ noun: "client", replaced_by: ["customer"] }, { noun: "lead", replaced_by: [] }]);
});
