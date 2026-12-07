// A document rung as a node kind (EE-218, EE-282, EE-300, EE-312). A document kind climbs a ladder, and each rung of
// it is its own node, `document/<kind>#<rung>`: the printable reading copy, then slides or an interactive page, then
// the live site. Until now a rung had no state at all. Whether it existed was an artifact record on disk, whether a
// person had approved it was that record's `approved_by`, and whether it had gone stale was nothing: the artifact
// kept the hash each record had when it was built and nobody read them back.
//
//   transition("drafted", "approve", "person")      // { to: "approved", held: false, refused: null }
//   transition("drafted", "approve", "agent")       // { to: "drafted", held: true }: a draft for a person
//   rungStates(catalog, "product-roadmap", read)   each rung of one kind with its state
//   claimedStatus(artifact)                        what one artifact's own bytes claim: missing, drafted, approved, published
//   changedRecords(artifact, hashes)               the bound records whose bytes moved since the rung was built
//   unmetStatus(section, bound)                    the records a section binds that its requires.status does not allow
//
// Five states, after the TLC-checked model of the plugin setup thread (docs/design/models/plugin-setup/document/
// Document.tla). A rung is `missing` before anything is rendered, `drafted` once an agent built it from the records,
// `approved` once a person read it and approved it, `stale` once a record it binds has moved under it, and
// `published` once it has gone out. Nothing absorbs: a published page a bound record moves under is stale too, which
// is the model's own row, and the next draft starts the climb again.
//
// The two rules the model checks are the two this table keeps. LadderHolds: a rung above the first stands only on a
// rung below that a person approved, which is the `below-approved` guard on `draft` and the staleness that cascades
// up the ladder in `rungStates`. PublishedNeedsDecision: a rung is published only with a decided public-commitment
// decision, which is the `publicly-committed` guard on `publish`.
//
// Who may do what. Anyone drafts a rung, because an agent rendering from records is the ordinary path. Only a person
// approves one, and an agent's attempt is held as a draft for a person to accept, the way an agent's write that
// settles a decision is held (EE-058): the person accepting the draft is the person's own reading of the copy.
// Publishing is a public commitment a person makes, so an agent is refused rather than held (`person-originates`),
// and the guard still asks for the decided decision: a person at the door is not a substitute for the decision.
//
// Staleness is a reaction: the bound record's own write implies it, and the projector fires it when a write is
// projected onto the graph. It raises no cause and keeps the records that moved in the node's data instead, because
// `clears` is given the event and the target state and never the state, so a cause raised for a record a section no
// longer binds could never be cleared, while the data is read fresh from the artifact's `built_from` every time.
//
// Not built. Nothing feeds the guards their edges at runtime: propagation over edges is the unit after this one, so
// `rungStates` answers the guards from the rungs it has already read, which is the same shape the route kind uses
// (engine/kinds/route.ts). The door does not admit an artifact write through this kind yet, so `stored.intents` is
// not built and `check-documents.ts` still holds the ladder at rest. A `superseded` state, for a rung a newer
// document replaces, is not built. Nothing reads `requires.status` at a write: `unmetStatus` is the rule, written
// once, and a venture's section requirements are checked at rest by `check-documents.ts`.

import type {
  Actor, EdgeKind, Effective, EventOf, EventSpec, Instant, KindId, NodeId, NodeKind, NodeState, Parsed,
  RegisteredKind, StepCtx,
} from "../../platform/graph/machine.ts";
import { describe, nodeId, step } from "../../platform/graph/machine.ts";
import { climbTo, kind as documentKind, type Kind, type Section } from "../documents.ts";
import { artifactPath } from "../documents.ts";
import type { DocumentCatalog } from "../../records/types/records.d.ts";

const id = (s: string): KindId => s as KindId;
const KIND = id("document");
/** No guard of this kind reads the clock, so one step of it answers the same at every instant. */
const NO_CLOCK = "" as Instant;

/** The five states of one rung. */
export const STATUSES = ["missing", "drafted", "approved", "stale", "published"] as const;
export type RungStatus = typeof STATUSES[number];
/** The four events. */
export const EVENTS = ["draft", "approve", "publish", "bound-record-changed"] as const;
export type RungEvent = typeof EVENTS[number];

/** One record a rung was built from, and the hash it had then, as an artifact's `built_from` holds it. */
export interface BuiltFrom { readonly record: string; readonly sha256?: string }
/** What a rung's own events leave behind. */
export interface RungData {
  readonly approved_by: string | null;
  /** The records the rung was built from, and the hash each had then. */
  readonly built_from: readonly BuiltFrom[];
  /** The bound records whose bytes have moved since it was built, in the order they were read. */
  readonly changed: readonly string[];
}
export type RungEvents = {
  draft: { readonly built_from: readonly BuiltFrom[] };
  approve: { readonly by: string };
  publish: { readonly decision: string };
  "bound-record-changed": { readonly record: string };
};

/** The payload a caller hands in is taken as it stands: nothing parses one yet. */
const asIs = <P,>(): ((_raw: unknown) => Parsed<P>) => (raw: unknown): Parsed<P> => ({ ok: true, value: raw as P });
const act = <P,>(spec: Omit<EventSpec<P>, "class" | "parse">): EventSpec<P> => ({ class: "act", parse: asIs<P>(), ...spec });

/** The sentence an agent hears when it tries to publish. */
export const PUBLISH_IS_A_PERSON_S = "publishing is a public commitment a person makes: a person publishes it, and only once a public-commitment decision is decided";

/** The node of one rung of one document kind: `document/<kind>#<rung>`. */
export const rungNode = (kindId: string, rung: string): NodeId => nodeId(KIND, kindId, rung);

export const document: NodeKind<RungStatus, RungData, RungEvents> = {
  id: KIND,
  source: "events",
  states: {
    missing: { stage: "absent" },
    drafted: { stage: "proposed" },
    approved: { stage: "done" },
    stale: { stage: "open" },
    published: { stage: "done" },
  },
  initial: { s: "missing", data: { approved_by: null, built_from: [], changed: [] } },
  events: {
    draft: act({ by: { who: "anyone" }, agent: "hold", refuse_rule: null, why: "anyone drafts a rung from the business's records, once the rung below it is approved" }),
    approve: act({ by: { who: "person" }, agent: "hold", refuse_rule: null, why: "only a person approves a rung, by writing approved_by on its artifact record" }),
    publish: act({ by: { who: "person" }, agent: "refuse", refuse_rule: "person-originates", why: PUBLISH_IS_A_PERSON_S }),
    "bound-record-changed": { class: "reaction", by: { who: "system", id: "projector" }, agent: "refuse", refuse_rule: "wrong-party", why: "a record the rung binds was written, so the rung and every rung above it are stale", parse: asIs() },
  },
  moves: [
    { from: ["missing", "stale"], on: "draft", to: "drafted", when: ["below-approved"] },
    { from: "drafted", on: "approve", to: "approved" },
    { from: "approved", on: "publish", to: "published", when: ["publicly-committed"] },
    { from: ["drafted", "approved", "published"], on: "bound-record-changed", to: "stale" },
  ],
  guards: {
    // The ladder, fail closed: everything this rung requires, the rung below it first, has reached `done`.
    "below-approved": ({ depends }) => {
      const undone = depends("requires").filter((d) => d.stage !== "done");
      return undone.length ? `the rung below is not approved yet: ${undone.map((d) => d.id).join(", ")}` : null;
    },
    // The public commitment: every decision this rung's publication waits on has been decided.
    "publicly-committed": ({ depends }) => {
      const open = depends("decides").filter((d) => d.stage !== "done");
      return open.length ? `publishing waits on a decided public-commitment decision: ${open.map((d) => d.id).join(", ")}` : null;
    },
  },
  reduce: (data, event): RungData => {
    switch (event.kind) {
      case "draft": return { approved_by: null, built_from: event.payload.built_from, changed: [] };
      case "approve": return { ...data, approved_by: event.payload.by };
      case "bound-record-changed": return { ...data, changed: [...data.changed, event.payload.record] };
      default: return data;
    }
  },
  stored: {
    record: "artifact",
    /**
     * What one artifact's own bytes claim. It never claims `stale`: staleness is the bound records' hashes against
     * the ones in `built_from`, which the record alone cannot say, so `rungStates` adds it.
     */
    read: (record: unknown): { s: RungStatus; data: RungData } | null => {
      if (record === null || typeof record !== "object") return null;
      const r = record as Record<string, unknown>;
      const by = typeof r["approved_by"] === "string" && r["approved_by"].trim() ? r["approved_by"] : null;
      const built = Array.isArray(r["built_from"]) ? r["built_from"].filter(isBuiltFrom) : [];
      const s: RungStatus = r["published"] === true ? "published" : by !== null ? "approved" : "drafted";
      return { s, data: { approved_by: by, built_from: built, changed: [] } };
    },
    write: (state: NodeState<RungStatus, RungData>): Readonly<Record<string, unknown>> =>
      ({ ...(state.data.approved_by === null ? {} : { approved_by: state.data.approved_by }), published: state.s === "published" }),
  },
};

const isBuiltFrom = (x: unknown): x is BuiltFrom =>
  x !== null && typeof x === "object" && typeof (x as { record?: unknown }).record === "string";

/** The kind described: its table, its sha and its raw step. The Lean generator and `rungStates` share this one. */
const described: RegisteredKind = describe(document);
/** The kinds this module offers the registry, described. */
export const REGISTERED: readonly RegisteredKind[] = [described];

/** What the rungs and decisions around one rung say, as the guards read them. */
export interface Around {
  /** Whether everything the rung requires, the rung below it first, has reached `done`. Nothing required is ready. */
  readonly below_approved?: boolean;
  /** Whether a public-commitment decision for the rung is decided. */
  readonly publicly_committed?: boolean;
}

/**
 * One step of the machine, as a caller asks it: total, and an event the state has no row for, or one only a person
 * may fire, leaves the state as it was with the reason. This is `step` of the one machine over the table above.
 */
export function transition(from: RungStatus, event: RungEvent, by: "person" | "agent", around: Around = {}): { to: RungStatus; held: boolean; refused: { rule: string; refuse_rule: string | null; why: string } | null } {
  const ready = around.below_approved !== false;
  const depends = (edge: EdgeKind): readonly Effective[] => {
    if (edge === "requires") return ready ? [] : [effective(rungNode("a-kind", "below"), { s: "stale", data: document.initial.data, causes: [] })];
    if (edge === "decides") return [decision("a-kind", from, around.publicly_committed === true)];
    return [];
  };
  const actor = document.events[event].class === "reaction" ? PROJECTOR : by === "person" ? PERSON("a person") : AGENT;
  const out = described.stepRaw({ s: from, data: document.initial.data, causes: [] }, event, {}, ctxOf(actor, depends));
  if (out.moved) return { to: out.to.s as RungStatus, held: false, refused: null };
  if (out.held) return { to: from, held: true, refused: null };
  return { to: from, held: false, refused: { rule: out.refused?.rule ?? "no-row", refuse_rule: out.refused?.refuse_rule ?? null, why: out.refused?.why ?? document.events[event].why } };
}

/** What an artifact record says about its rung, of the little this reads. */
export type ArtifactFacts = {
  readonly approved_by?: string | null;
  readonly published?: boolean;
  readonly built_from?: readonly BuiltFrom[];
};

/** What one artifact's own bytes claim: `missing` when there is none. Pure. */
export function claimedStatus(artifact: ArtifactFacts | null): RungStatus {
  if (artifact === null) return "missing";
  return document.stored?.read(artifact)?.s ?? "drafted";
}

/**
 * The records a rung binds whose bytes have moved since it was built: a `built_from` entry whose hash is not the one
 * the record has now, and one whose record is gone. An entry with no hash is not checked, because nothing recorded
 * what it was. Pure.
 */
export function changedRecords(artifact: ArtifactFacts | null, hashes: ReadonlyMap<string, string>): string[] {
  return (artifact?.built_from ?? []).flatMap((b) => {
    if (typeof b.sha256 !== "string") return [];
    return hashes.get(b.record) === b.sha256 ? [] : [b.record];
  });
}

/** What one rung of a document kind looks like now, as a caller that reads the business folder gathers it. */
export interface RungInput {
  /** The rung's artifact record, or null when nothing was rendered. */
  readonly artifact: ArtifactFacts | null;
  /** The hash each record the rung binds has now, by logical path. A record that is gone is absent. */
  readonly hashes: ReadonlyMap<string, string>;
  /** Whether a public-commitment decision for this rung is decided. A rung is published only when it is. */
  readonly publicly_committed?: boolean;
}

const PERSON = (who: string): Actor => ({ kind: "person", id: who, verified: true });
const AGENT: Actor = { kind: "agent", id: "an agent", session: null };
const PROJECTOR: Actor = { kind: "system", id: "projector" };

const effective = (node: NodeId, state: NodeState<RungStatus, RungData>): Effective => ({
  id: node, own: state, stage: described.stageOf(state.s), causes: state.causes,
  standing: "sound", level: null, capped_by: [],
});
const ctxOf = (actor: Actor, depends: (_edge: EdgeKind) => readonly Effective[]): StepCtx =>
  ({ actor, at: NO_CLOCK, depends, override: null, party: () => false, admitted: false });

/** One event of a rung with the actor who fired it. */
type Fired = { readonly event: EventOf<RungEvents>; readonly actor: Actor };

/**
 * What one rung's artifact says happened to it, in the order it happened: it was drafted, then approved by the
 * person it names, then published. Pure. The staleness a bound record implies is `rungStates`, because it also
 * reaches the rungs above.
 */
export function rungEvents(input: RungInput): readonly Fired[] {
  const a = input.artifact;
  if (a === null) return [];
  const out: Fired[] = [{ event: { kind: "draft", payload: { built_from: a.built_from ?? [] } }, actor: AGENT }];
  const by = typeof a.approved_by === "string" && a.approved_by.trim() ? a.approved_by : null;
  if (by !== null) out.push({ event: { kind: "approve", payload: { by } }, actor: PERSON(by) });
  // Publishing has its own approver, in governance/publications.json, which this does not read: the artifact says
  // it went out, so the person who published it is read as the person who approved the rung.
  if (a.published === true) out.push({ event: { kind: "publish", payload: { decision: "public-commitment" } }, actor: PERSON(by ?? "a person") });
  return out;
}

/**
 * Each rung of one document kind with its state now, first rung first, walked up the kind's climb to its highest
 * rung. One rung's own state is what its artifact claims; then a bound record whose bytes moved marks it stale, and
 * so does a rung below that went stale, which is the ladder's invariant kept as the model keeps it: a rung above an
 * approved rung cannot stand once that approval is stale.
 *
 * The guards are answered from the rungs already read, because nothing feeds the graph its edges at runtime yet
 * (propagation is the unit after this one). `requires` answers with the rung below as its artifact claims it, not as
 * staleness leaves it, because the artifact above exists, so it was built when the rung below was approved; a rung
 * whose artifact claims more than the ladder allows, which `check-documents.ts` reports, is refused and stays
 * missing. `decides` answers from `publicly_committed`. Pure.
 */
export function rungStates(c: DocumentCatalog, kindId: string, read: (_rung: string) => RungInput): Map<string, NodeState<RungStatus, RungData>> {
  const k: Kind | null = documentKind(c, kindId);
  if (!k) throw new Error(`no document kind ${kindId}: ${c.kinds.map((x) => x.id).join(", ")}`);
  const rungs = climbTo(c, k.highest_rung);
  const claimed = new Map<string, RungStatus>();
  const own = new Map<string, NodeState<RungStatus, RungData>>();
  // Pass one: each rung's own state, from its artifact alone.
  for (const r of rungs) {
    const input = read(r.id);
    const below = r.after === null ? null : claimed.get(r.after) ?? null;
    const depends = (edge: EdgeKind): readonly Effective[] => {
      if (edge === "requires") return below === null ? [] : [effective(rungNode(kindId, r.after as string), { s: below, data: document.initial.data, causes: [] })];
      if (edge === "decides") return [decision(kindId, r.id, input.publicly_committed === true)];
      return [];
    };
    let state: NodeState<RungStatus, RungData> = { s: document.initial.s, data: document.initial.data, causes: [] };
    for (const { event, actor } of rungEvents(input)) state = step(document, state, event, ctxOf(actor, depends)).to;
    own.set(r.id, state);
    claimed.set(r.id, state.s);
  }
  // Pass two: staleness, each rung's own bound records first, then the rung below it going stale.
  const out = new Map<string, NodeState<RungStatus, RungData>>();
  for (const r of rungs) {
    let state = own.get(r.id) as NodeState<RungStatus, RungData>;
    const stale = (record: string): void => {
      state = step(document, state, { kind: "bound-record-changed", payload: { record } }, ctxOf(PROJECTOR, () => [])).to;
    };
    for (const record of changedRecords(read(r.id).artifact, read(r.id).hashes)) stale(record);
    const below = r.after === null ? null : out.get(r.after);
    if (below && below.s === "stale") stale(artifactPath(kindId, r.after as string));
    out.set(r.id, state);
  }
  return out;
}

/** The public-commitment decision a rung's publication waits on, as the graph would hand it to the guard. */
const decision = (kindId: string, rung: string, decided: boolean): Effective => ({
  id: nodeId(id("decision"), `publish-${kindId}-${rung}`), own: { s: decided ? "decided" : "open", data: {}, causes: [] },
  stage: decided ? "done" : "open", causes: [], standing: "sound", level: null, capped_by: [],
});

/** One record a section binds, as a caller that read the business folder knows it. */
export interface BoundRecord {
  readonly path: string;
  /** The record's own `status`, or null when it has none. */
  readonly status: string | null;
}

/**
 * The records a section binds that its `requires.status` does not allow (EE-312): a record whose status is not one
 * the section named, and one with no status at all, because the requirement cannot be met by a record that cannot
 * say. A section with no `requires.status` allows every record it binds. Pure.
 */
export function unmetStatus(s: Pick<Section, "requires">, bound: readonly BoundRecord[]): BoundRecord[] {
  const want = s.requires?.status ?? [];
  if (!want.length) return [];
  return bound.filter((b) => b.status === null || !want.includes(b.status));
}

/**
 * The sections of one document kind that are not ready to be drafted, each with the records that hold it back. A
 * kind with no section requirement is always ready. Pure.
 */
export function unreadySections(k: Kind, bound: (_section: string) => readonly BoundRecord[]): { section: string; unmet: BoundRecord[] }[] {
  return k.sections.flatMap((s) => {
    const unmet = unmetStatus(s, bound(s.id));
    return unmet.length ? [{ section: s.id, unmet }] : [];
  });
}
