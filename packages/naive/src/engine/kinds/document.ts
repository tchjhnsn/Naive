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
//   rungEdges(catalog, "product-roadmap", read)    the binds and requires edges its rungs hang on
//   boundViews(catalog, "product-roadmap", read)   the records those edges depend on, with the hash each has now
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
// Which records have moved, and whether the rung below has gone stale, now come from propagation over the rung's
// own edges (platform/graph/propagate.ts) and not from a rule written here. `rungEdges` hangs each rung on the
// records it was built from with a `binds` edge pinned to the hash it was built against, and on the rung below it
// with a `requires` edge; `boundViews` gives each record the hash it has now. `EDGE_RULES.binds` raises `stale`
// when the two differ and `EDGE_RULES.requires` raises `blocked` once the rung below is no longer done, and
// `rungStates` fires `bound-record-changed` for each. The guards `below-approved` and `publicly-committed` are
// still answered from the rungs pass one already read, because a rung's own status is the first stratum and
// propagation is the third.
//
// Not built. The door does not admit an artifact write through this kind yet, so `stored.intents` is not built and
// `check-documents.ts` still holds the ladder at rest. A `superseded` state, for a rung a newer document replaces,
// is not built. Nothing reads `requires.status` at a write: `unmetStatus` is the rule, written once, and a
// venture's section requirements are checked at rest by `check-documents.ts`.

import type {
  Actor, EdgeKind, Effective, EventOf, EventSpec, Instant, KindId, NodeId, NodeKind, NodeState, Parsed,
  RegisteredKind, Sha, StepCtx,
} from "../../platform/graph/machine.ts";
import { describe, nodeId, step } from "../../platform/graph/machine.ts";
import { EDGE_RULES, propagate, type Edge, type OwnView } from "../../platform/graph/propagate.ts";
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
  // Pass two: staleness, from propagation over the rungs' own edges. A `binds` edge pinned to the hash the rung
  // was built against raises `stale` once the record's bytes have moved, and a `requires` edge to the rung below
  // raises `blocked` once that rung has gone stale, both by `EDGE_RULES` in platform/graph/propagate.ts and not
  // by a rule written here. The walk goes up the ladder, settling each rung before the rung above reads it,
  // because a rung going stale is a change to its own state and not a cause, so the round after it is the one
  // that sees it; the rungs are a chain, so one pass up is the whole fixpoint.
  const edges = rungEdges(c, kindId, read);
  const views = new Map<NodeId, OwnView>(boundViews(c, kindId, read).map((v) => [v.id, v]));
  const out = new Map<string, NodeState<RungStatus, RungData>>();
  for (const r of rungs) {
    const node = rungNode(kindId, r.id);
    let state = own.get(r.id) as NodeState<RungStatus, RungData>;
    const settle = (): NodeState<RungStatus, RungData> => {
      views.set(node, { id: node, own: state, stage: described.stageOf(state.s), level: null, version: null });
      return state;
    };
    settle();
    const seen = propagate([...views.values()], edges, EDGE_RULES, NO_CLOCK).get(node);
    const stale = (record: string): void => {
      state = step(document, state, { kind: "bound-record-changed", payload: { record } }, ctxOf(PROJECTOR, () => [])).to;
    };
    for (const cause of seen?.causes ?? []) {
      if (cause.kind === "stale" && cause.about.startsWith("binds:")) stale(recordOf(cause.about));
      if (cause.kind === "blocked" && cause.about.startsWith("requires:")) stale(artifactPath(kindId, r.after as string));
    }
    out.set(r.id, settle());
  }
  return out;
}

/** The node of a record a rung binds, as `platform/graph/timeline.ts` names one. */
const recordNode = (path: string): NodeId => nodeId(id("record"), path);
/** The logical path a `binds:record/<path>` cause was raised about. */
const recordOf = (about: string): string => about.slice("binds:record/".length);

/**
 * The edges one document kind's rungs hang on, as data: a `binds` edge to each record a rung was built from,
 * pinned to the hash it was built against, and a `requires` edge to the rung below it. These are the rung's
 * guard inputs and its staleness, in the one shape propagation reads. Pure.
 */
export function rungEdges(c: DocumentCatalog, kindId: string, read: (_rung: string) => RungInput): readonly Edge[] {
  const k: Kind | null = documentKind(c, kindId);
  if (!k) return [];
  const out: Edge[] = [];
  for (const r of climbTo(c, k.highest_rung)) {
    const at = artifactPath(kindId, r.id);
    const dependent = rungNode(kindId, r.id);
    for (const b of read(r.id).artifact?.built_from ?? []) {
      if (typeof b.sha256 !== "string") continue;
      out.push({ kind: "binds", dependent, on: recordNode(b.record), pin: b.sha256 as Sha, valid: null, source: { from: "catalog", at } });
    }
    if (r.after !== null) {
      out.push({ kind: "requires", dependent, on: rungNode(kindId, r.after), pin: null, valid: null, source: { from: "catalog", at } });
    }
  }
  return out;
}

/**
 * The records a kind's rungs bind, as the graph sees them: present with the hash they have now, or gone. A record
 * with no hash is gone, which a `binds` edge reads as moved past its pin. Pure.
 */
export function boundViews(c: DocumentCatalog, kindId: string, read: (_rung: string) => RungInput): readonly OwnView[] {
  const k: Kind | null = documentKind(c, kindId);
  if (!k) return [];
  const out = new Map<NodeId, OwnView>();
  for (const r of climbTo(c, k.highest_rung)) {
    const input = read(r.id);
    for (const b of input.artifact?.built_from ?? []) {
      const now = input.hashes.get(b.record) ?? null;
      const id_ = recordNode(b.record);
      out.set(id_, {
        id: id_, own: { s: now === null ? "gone" : "live", data: {}, causes: [] },
        stage: now === null ? "gone" : "done", level: null, version: now as Sha | null,
      });
    }
  }
  return [...out.values()];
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
