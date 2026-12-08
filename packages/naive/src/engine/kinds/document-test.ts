// Tests the document kind (EE-218, EE-300, EE-312, document.ts) over every state, event and actor, then the ladder
// and the staleness that cascades up it, and then the real example venture: the coaching business's one-pager
// reading copy reads stale, because a record it binds moved under it after it was built.
//
//   node packages/naive/src/engine/kinds/document-test.ts
//
// The properties are the TLC-checked model's (docs/design/models/plugin-setup/document/Document.tla): LadderHolds,
// so a rung above the first stands only on an approved rung below, and PublishedNeedsDecision, so a rung is
// published only with a decided public-commitment decision.

import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { kindProblems } from "../../platform/graph/machine.ts";
import { catalog } from "../documents.ts";
import {
  EVENTS, REGISTERED, STATUSES, boundViews, claimedStatus, document, rungEdges, rungEvents, rungNode, rungStates,
  transition, unmetStatus, unreadySections, type ArtifactFacts, type RungInput,
} from "./document.ts";

const repo = new URL("../../../../../", import.meta.url).pathname;
let failed = 0;
const expect = (name: string, ok: boolean, detail: unknown = ""): void => { console.log(`${ok ? "pass" : "FAIL"}  ${name}${ok ? "" : `  ${JSON.stringify(detail).slice(0, 500)}`}`); if (!ok) failed++; };
const ACTORS = ["person", "agent"] as const;
const all = STATUSES.flatMap((s) => EVENTS.flatMap((e) => ACTORS.flatMap((a) =>
  [true, false].flatMap((below) => [true, false].map((committed) =>
    ({ s, e, a, below, committed, r: transition(s, e, a, { below_approved: below, publicly_committed: committed }) }))))));

// The table, and the machine over it.
const described = REGISTERED[0]!;
expect("the table breaks no rule every kind is held to", kindProblems(new Map([[described.id, described]])).length === 0, kindProblems(new Map([[described.id, described]])));
expect("the machine is total: every state, event and actor gives a state", all.length === 160 && all.every((x) => (STATUSES as readonly string[]).includes(x.r.to)));
expect("a held or refused event leaves the state as it was", all.every((x) => (!x.r.held && x.r.refused === null) || x.r.to === x.s));
expect("the five states are the model's, with none absorbing", STATUSES.join() === "missing,drafted,approved,stale,published" && described.table.states.every((s) => !s.absorbing));
expect("every state reads as a stage, and an approved or published rung is done", described.stageOf("missing") === "absent" && described.stageOf("drafted") === "proposed" && described.stageOf("stale") === "open" && described.stageOf("approved") === "done" && described.stageOf("published") === "done");

// Who may do what.
expect("anyone drafts a rung from records", ACTORS.every((a) => transition("missing", "draft", a).to === "drafted" && transition("stale", "draft", a).to === "drafted"));
expect("only a person approves a rung: no agent's event ever reaches approved", all.filter((x) => x.a === "agent").every((x) => x.r.to !== "approved" || x.s === "approved"));
expect("an agent's approve is held as a draft for a person, never refused", transition("drafted", "approve", "agent").held && transition("drafted", "approve", "agent").refused === null);
const agentPublish = transition("approved", "publish", "agent", { publicly_committed: true });
expect("an agent's publish is refused, because publishing is a person's", agentPublish.to === "approved" && agentPublish.refused?.refuse_rule === "person-originates" && /public commitment a person makes/.test(agentPublish.refused.why), agentPublish);
expect("person-originates is the refuse rule publish names", described.table.events.find((e) => e.kind === "publish")?.refuse_rule === "person-originates");
const byHand = (actor: Parameters<typeof described.stepRaw>[3]["actor"]) =>
  described.stepRaw({ s: "approved", data: document.initial.data, causes: [] }, "bound-record-changed", { record: "a.json" }, { actor, at: "" as never, depends: () => [], override: null, party: () => false, admitted: false });
expect("staleness is the projector's reaction", described.table.events.find((e) => e.kind === "bound-record-changed")?.class === "reaction");
expect("the projector fires it and nobody else does", byHand({ kind: "system", id: "projector" }).moved
  && byHand({ kind: "person", id: "p", verified: true }).refused?.refuse_rule === "wrong-party"
  && byHand({ kind: "agent", id: "a", session: null }).refused?.refuse_rule === "wrong-party", byHand({ kind: "person", id: "p", verified: true }));

// LadderHolds: a rung is drafted only once the rung below it is approved.
expect("a rung whose rung below is not approved is not drafted", transition("missing", "draft", "person", { below_approved: false }).to === "missing"
  && /the rung below is not approved yet/.test(transition("missing", "draft", "person", { below_approved: false }).refused?.why ?? ""));
expect("the ladder holds for a person too: no override passes it", transition("stale", "draft", "person", { below_approved: false }).refused?.rule === "guard");

// PublishedNeedsDecision: a rung is published only with a decided public-commitment decision.
expect("a person publishes an approved rung once the decision is decided", transition("approved", "publish", "person", { publicly_committed: true }).to === "published");
const undecided = transition("approved", "publish", "person", { publicly_committed: false });
expect("a person's publish with no decided decision is refused", undecided.to === "approved" && /waits on a decided public-commitment decision/.test(undecided.refused?.why ?? ""), undecided);
expect("nothing but an approved rung is published", all.filter((x) => x.r.to === "published").every((x) => x.s === "approved" || x.s === "published"));
expect("a bound record moving makes a published page stale", transition("published", "bound-record-changed", "person").to === "stale");

// What an artifact's bytes claim, and what they cannot.
expect("no artifact is a missing rung", claimedStatus(null) === "missing");
expect("an artifact with no approver is drafted", claimedStatus({ built_from: [{ record: "venture.json" }] }) === "drafted");
expect("an artifact a person approved is approved", claimedStatus({ approved_by: "p-maya" }) === "approved");
expect("an artifact that went out is published", claimedStatus({ approved_by: "p-maya", published: true }) === "published");
expect("the bytes never claim stale: the bound records say that", STATUSES.filter((s) => s !== "stale").some((s) => s === claimedStatus({ approved_by: "x" })) && !document.stored?.read({ approved_by: "x" })?.s.includes("stale"));
expect("the projection the kind owns is the approver and whether it went out",
  JSON.stringify(document.stored?.write({ s: "published", data: { approved_by: "p-maya", built_from: [], changed: [] }, causes: [] }, { at: "" as never, actor: { kind: "person", id: "p", verified: true } })) === JSON.stringify({ approved_by: "p-maya", published: true }));
expect("an artifact that is not a record claims nothing", document.stored?.read("not a record") === null);
expect("a rung with no artifact fires nothing", rungEvents({ artifact: null, hashes: new Map() }).length === 0);

// Staleness, as the edges and the records propagation reads them. The rung hangs on each record it was built
// from by a `binds` edge pinned to the hash it was built against, and the record's own view carries the hash it
// has now; `EDGE_RULES.binds` is what compares the two, so nothing here compares a hash.
const built: ArtifactFacts = { approved_by: "p-maya", built_from: [{ record: "a.json", sha256: "aa" }, { record: "b.json", sha256: "bb" }] };
const one = (artifact: ArtifactFacts, hashes: ReadonlyMap<string, string>) =>
  (r: string): RungInput => (r === "reading-copy" ? { artifact, hashes } : { artifact: null, hashes: new Map() });
{
  const edges = rungEdges(catalog(), "site-copy", one(built, new Map([["a.json", "aa"], ["b.json", "bb"]])));
  const binds = edges.filter((e) => e.kind === "binds");
  expect("a rung binds each record it was built from, pinned to the hash it was built against",
    binds.map((e) => `${e.on}=${e.pin}`).join() === "record/a.json=aa,record/b.json=bb", binds);
  expect("and requires the rung below it, which the first rung has none of",
    edges.filter((e) => e.kind === "requires").map((e) => `${e.dependent}>${e.on}`).join()
      === "document/site-copy#interactive>document/site-copy#reading-copy,document/site-copy#live>document/site-copy#interactive",
    edges.filter((e) => e.kind === "requires"));
  expect("an entry with no hash hangs on nothing, because nothing recorded what it was",
    rungEdges(catalog(), "site-copy", one({ built_from: [{ record: "a.json" }] }, new Map())).filter((e) => e.kind === "binds").length === 0);
}
{
  const views = boundViews(catalog(), "site-copy", one(built, new Map([["a.json", "zz"], ["b.json", "bb"]])));
  expect("a record's own view carries the hash it has now",
    views.map((v) => `${v.id}=${v.version}`).join() === "record/a.json=zz,record/b.json=bb", views);
  expect("a record that is gone is gone, with no hash to compare",
    boundViews(catalog(), "site-copy", one(built, new Map([["a.json", "aa"]]))).map((v) => `${v.id}=${v.stage}`).join()
      === "record/a.json=done,record/b.json=gone");
}

// The ladder of one kind, and the cascade. site-copy climbs reading-copy, interactive, live.
const c = catalog();
const approved = (records: readonly [string, string][]): ArtifactFacts => ({ approved_by: "p-maya", built_from: records.map(([record, sha256]) => ({ record, sha256 })) });
const ladder = (rungs: Record<string, RungInput>) => rungStates(c, "site-copy", (r) => rungs[r] ?? { artifact: null, hashes: new Map() });
const fresh = new Map([["marketing/message/hero.json", "11"]]);
const bound: readonly [string, string][] = [["marketing/message/hero.json", "11"]];
{
  const states = ladder({ "reading-copy": { artifact: approved(bound), hashes: fresh } });
  expect("a kind's rungs are its whole climb, first rung first", [...states.keys()].join() === "reading-copy,interactive,live", [...states.keys()]);
  expect("an approved reading copy with nothing moved is approved, and the rungs above are missing", states.get("reading-copy")?.s === "approved" && states.get("interactive")?.s === "missing" && states.get("live")?.s === "missing");
}
{
  const moved = new Map([["marketing/message/hero.json", "99"]]);
  const states = ladder({
    "reading-copy": { artifact: approved(bound), hashes: moved },
    interactive: { artifact: approved([]), hashes: new Map() },
  });
  expect("a bound record moving marks the rung stale", states.get("reading-copy")?.s === "stale");
  expect("and every rung above it with it", states.get("interactive")?.s === "stale", [...states].map(([k, v]) => [k, v.s]));
  expect("the rung names the record that moved", states.get("reading-copy")?.data.changed.join() === "marketing/message/hero.json");
  expect("a rung above names the rung below's artifact as what moved under it", states.get("interactive")?.data.changed.join() === "artifacts/site-copy-reading-copy.json");
}
{
  const states = ladder({ "reading-copy": { artifact: { built_from: [] }, hashes: new Map() }, interactive: { artifact: approved([]), hashes: new Map() } });
  expect("a rung above a reading copy nobody approved is refused and stays missing", states.get("reading-copy")?.s === "drafted" && states.get("interactive")?.s === "missing");
}
{
  const states = ladder({
    "reading-copy": { artifact: approved(bound), hashes: fresh },
    interactive: { artifact: approved([]), hashes: new Map() },
    live: { artifact: { approved_by: "p-maya", published: true, built_from: [] }, hashes: new Map(), publicly_committed: true },
  });
  expect("a published live page stands on two approved rungs and a decided decision", states.get("live")?.s === "published", [...states].map(([k, v]) => [k, v.s]));
}
{
  const states = ladder({
    "reading-copy": { artifact: approved(bound), hashes: fresh },
    interactive: { artifact: approved([]), hashes: new Map() },
    live: { artifact: { approved_by: "p-maya", published: true, built_from: [] }, hashes: new Map() },
  });
  expect("the same page with no decided decision is approved and not published", states.get("live")?.s === "approved", [...states].map(([k, v]) => [k, v.s]));
}
expect("a rung is its own node, named by its kind and its rung", rungNode("site-copy", "live") === "document/site-copy#live");

// A section's own requires (EE-312): the roadmap waits for a committed version scope.
const roadmap = c.kinds.find((k) => k.id === "product-roadmap")!;
const versions = roadmap.sections.find((s) => s.id === "versions")!;
expect("a proposed version scope does not satisfy the roadmap's scope section", unmetStatus(versions, [{ path: "product/versions/v1.json", status: "proposed" }]).length === 1);
expect("a committed one does", unmetStatus(versions, [{ path: "product/versions/v1.json", status: "committed" }]).length === 0);
expect("so does a shipped one", unmetStatus(versions, [{ path: "product/versions/v1.json", status: "shipped" }]).length === 0);
expect("a record with no status cannot meet the requirement", unmetStatus(versions, [{ path: "product/versions/v1.json", status: null }]).length === 1);
expect("a section with no requires allows every record it binds", unmetStatus(roadmap.sections.find((s) => s.id === "products")!, [{ path: "products/one.json", status: "idea" }]).length === 0);
const unready = unreadySections(roadmap, (s) => (s === "versions" ? [{ path: "product/versions/v1.json", status: "proposed" }] : []));
expect("the sections that are not ready are named with what holds them", unready.length === 1 && unready[0]!.section === "versions", unready);

// The real example: the coaching business's one-pager reading copy.
const venture = "packages/naive/src/records/examples/coaching/ventures/steadfast";
const artifact = JSON.parse(readFileSync(join(repo, venture, "artifacts/one-pager-reading-copy.json"), "utf8")) as ArtifactFacts;
const sha = (path: string): string => createHash("sha256").update(readFileSync(join(repo, venture, path))).digest("hex");
const now = new Map((artifact.built_from ?? []).map((b) => [b.record, sha(b.record)] as const));
const asBuilt = new Map((artifact.built_from ?? []).flatMap((b) => (typeof b.sha256 === "string" ? [[b.record, b.sha256] as const] : [])));
const read = (hashes: ReadonlyMap<string, string>) => rungStates(c, "one-pager", (r) => (r === "reading-copy" ? { artifact, hashes } : { artifact: null, hashes: new Map() }));
expect("the example's one-pager reads approved against the hashes it was built from", read(asBuilt).get("reading-copy")?.s === "approved");
const live = read(now).get("reading-copy");
expect("and stale against the records as they stand, because one of them moved since", live?.s === "stale" && live.data.changed.length > 0, { changed: live?.data.changed });
expect("the record that moved is named", live?.data.changed.join() === "venture.json", live?.data.changed);

console.log(failed ? `\n${failed} failed` : "\ndocument kind: all passed");
process.exit(failed ? 1 : 0);
