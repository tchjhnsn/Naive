// Tests the copy element kind (EE-216, EE-300, copy-element.ts) over every state, event and actor, then the two
// rules of the TLC-checked model (docs/design/models/copy/Copy.tla): AdviceWorks, so the step the gate names for an
// element with no record moves it, and the gate itself, so only a live element passes. Then the model's bug paths,
// which the table now refuses or routes: a decided element is merged and never drafted over, and a withdrawn one is
// asked again only when it is named.
//
//   node packages/naive/src/engine/kinds/copy-element-test.ts

import { kindProblems } from "../../platform/graph/machine.ts";
import {
  EVENTS, NEXT, REGISTERED, STATUSES, blocks, copyElement, decisionFor, elementNode, elementStatus, transition, unapproved,
  type ElementFacts,
} from "./copy-element.ts";

let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 500)}`}`); if (!ok) failed++; };
const ACTORS = ["person", "agent", "projector"] as const;
const all = STATUSES.flatMap((s) => EVENTS.flatMap((e) => ACTORS.flatMap((a) => [true, false].map((named) => ({ s, e, a, named, r: transition(s, e, a, { named }) })))));

// The table, and the machine over it.
const described = REGISTERED[0]!;
const problems = kindProblems(new Map([[described.id, described]]));
expect("the table breaks no rule every kind is held to", problems.length === 0, problems);
expect("the machine is total: every state, event and actor gives a state", all.length === STATUSES.length * EVENTS.length * 6 && all.every((x) => (STATUSES as readonly string[]).includes(x.r.to)));
expect("a held or refused event leaves the state as it was", all.every((x) => (!x.r.held && x.r.refused === null) || x.r.to === x.s));
expect("the six states, none absorbing: a withdrawn decision absorbs, its element does not", STATUSES.join() === "missing,held,undecided,decided,withdrawn,live" && described.table.states.every((s) => !s.absorbing));
expect("only a live element is done, so only a live element passes the gate", STATUSES.every((s) => (described.stageOf(s) === "done") === (s === "live")) && STATUSES.every((s) => blocks(s) === (s !== "live")));
expect("the node of an element is copy-element/<element>", elementNode("home-what") === "copy-element/home-what");

// Who may do what. The decision kind holds who decides; this kind only hears that it happened.
expect("anyone drafts a missing element, an agent included", transition("missing", "draft", "agent").to === "undecided" && transition("missing", "draft", "person").to === "undecided");
expect("drafting an undecided element adds options and leaves it undecided", transition("undecided", "draft", "agent").to === "undecided");
for (const e of ["decided", "withdrawn", "reopened", "held", "written", "rejected", "removed"] as const) {
  const byPerson = all.filter((x) => x.e === e && x.a === "person");
  expect(`${e} is the projector's reaction: a person or an agent who fires it is refused`, byPerson.every((x) => x.r.to === x.s && x.r.refused?.refuse_rule === "wrong-party" || x.r.refused?.rule === "no-row")
    && all.filter((x) => x.e === e && x.a === "agent").every((x) => x.r.to === x.s && !x.r.held));
}
expect("no person or agent ever makes an element live by deciding: the decision kind's door does", all.filter((x) => x.a !== "projector" && x.r.to === "live" && x.s !== "live").every((x) => x.e === "merge"));
expect("a decided element is merged by whoever the merge door lets merge", transition("decided", "merge", "person").to === "live" && transition("decided", "merge", "agent").to === "live");

// The gate (Copy.tla GateOK): every planned element is live, unless a person chose the one-shot path.
expect("the gate passes when every planned element is live", unapproved([["a", "live"], ["b", "live"]]).length === 0);
expect("the gate names every element that is not live", unapproved([["a", "live"], ["b", "decided"], ["c", "withdrawn"]]).join() === "b,c");

// AdviceWorks: for every element that is not live, the step the gate names moves it, by the actor who takes it.
for (const s of STATUSES.filter((x) => x !== "live")) {
  const next = NEXT[s];
  const r = transition(s, next.event, next.by, next.payload);
  expect(`the gate's advice for a ${s} element moves it (${next.event} by ${next.by})`, r.to !== s && r.refused === null && !r.held, r);
}

// The model's bug paths, now refused at the table.
const overDecided = transition("decided", "draft", "agent");
expect("a decided element is never drafted over: draft is refused and names mentura merge", overDecided.to === "decided" && /mentura merge/.test(overDecided.refused?.why ?? ""), overDecided);
const unnamed = transition("withdrawn", "draft", "agent", { named: false });
expect("a withdrawn element is not asked again by a blanket draft", unnamed.to === "withdrawn" && /--element/.test(unnamed.refused?.why ?? ""), unnamed);
expect("a withdrawn element named with --element is asked again under a fresh decision", transition("withdrawn", "draft", "agent", { named: true }).to === "undecided");
expect("a live element is not drafted", transition("live", "draft", "person").refused !== null);
expect("a held draft is not drafted over: a person accepts or rejects it first", /mentura accept/.test(transition("held", "draft", "agent").refused?.why ?? ""));

// The decision kind's moves, heard here.
expect("an undecided element goes decided when its decision is decided", transition("undecided", "decided", "projector").to === "decided");
expect("a reopened decision puts a decided element back to undecided", transition("decided", "reopened", "projector").to === "undecided");
expect("a reopened or redecided decision leaves a live element live: the record stands", transition("live", "reopened", "projector").to === "live" && transition("live", "decided", "projector").to === "live");
expect("a withdrawn decision makes an undecided element withdrawn", transition("undecided", "withdrawn", "projector").to === "withdrawn");

// What the business folder says, read as events in order.
const facts = (f: Partial<ElementFacts>): ElementFacts => ({ record: false, held: false, decisions: [], ...f });
expect("nothing at all is missing", elementStatus(facts({})) === "missing");
expect("an open decision is undecided", elementStatus(facts({ decisions: [{ id: "copy-a", status: "open", unmerged: false }] })) === "undecided");
expect("a deferred decision is undecided too", elementStatus(facts({ decisions: [{ id: "copy-a", status: "deferred", unmerged: false }] })) === "undecided");
expect("a decided, unmerged decision is decided", elementStatus(facts({ decisions: [{ id: "copy-a", status: "decided", unmerged: true }] })) === "decided");
expect("a decided, merged decision with its record is live", elementStatus(facts({ record: true, decisions: [{ id: "copy-a", status: "decided", unmerged: false }] })) === "live");
expect("a merged decision whose record is gone is missing", elementStatus(facts({ decisions: [{ id: "copy-a", status: "decided", unmerged: false }] })) === "missing");
expect("a withdrawn decision with nothing after it is withdrawn", elementStatus(facts({ decisions: [{ id: "copy-a", status: "withdrawn", unmerged: false }] })) === "withdrawn");
expect("a withdrawn decision refiled as copy-a-2 is undecided", elementStatus(facts({ decisions: [{ id: "copy-a", status: "withdrawn", unmerged: false }, { id: "copy-a-2", status: "open", unmerged: false }] })) === "undecided");
expect("a draft an agent wrote and the gate holds is held, over an open decision too", elementStatus(facts({ held: true, decisions: [{ id: "copy-a", status: "open", unmerged: false }] })) === "held");
expect("a record a person wrote is live, an open decision over it or not", elementStatus(facts({ record: true })) === "live" && elementStatus(facts({ record: true, decisions: [{ id: "copy-a", status: "open", unmerged: false }] })) === "live");
// A question still asked is read after every closed one, whatever its id or its place in the folder.
const D = (id: string, status: string, unmerged = false) => ({ id, status, unmerged });
expect("an open question of any id listed before a withdrawn one is still undecided",
  elementStatus(facts({ decisions: [D("headline-words", "open"), D("copy-a", "withdrawn")] })) === "undecided");
expect("an open question after a merged one whose record is gone is undecided, not missing",
  elementStatus(facts({ decisions: [D("copy-a", "decided"), D("headline-words", "open")] })) === "undecided");
expect("decisionFor names the decision the status is about",
  decisionFor("undecided", [D("copy-a", "withdrawn"), D("headline-words", "open")])?.id === "headline-words"
  && decisionFor("decided", [D("copy-a", "decided"), D("copy-a-2", "decided", true)])?.id === "copy-a-2"
  && decisionFor("withdrawn", [D("copy-a", "withdrawn"), D("copy-a-2", "withdrawn")])?.id === "copy-a-2"
  && decisionFor("missing", []) === undefined);
expect("the kind owns no record field: the element is a message record and its decision, read together", copyElement.stored === undefined);

if (failed) { console.error(`\n${failed} failed`); process.exit(1); }
console.log("\nall passed");
