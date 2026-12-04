---
type: design
tags: [naive, venture-graph, statecharts, replay, bitemporal, authority, lean, EE-300]
ai-model: claude-opus-5.5
created: 2026-12-03T20:30:00Z
source: hybrid
description: >
  The venture graph: one node kind interface for all 21 lifecycles, one timeline
  under one counter, state derived by replay, edges of one monotone shape with a
  least fixpoint, authority as data at one router point, and definitions as
  stateful nodes. Nothing in it is built (EE-300).
---

# The venture graph

Date: 2026-12-03. Decision: EE-300. **Nothing in this document is built.** It is the design for what gets built, in the order section 13 gives.

Torian, 2026-12-03, about the stateful graph: "it IS WHAT NAIVE IS. It is the whole product." The companion document `docs/design/VENTURE_IN_A_BOX_2026-12-03.md` (EE-301, on branch `claude/project-thread-ao1wja-vib-architecture`, not on main yet) says what Naive is in business words. This document says how the state of it works: what a node is, where its state comes from, how harm travels between nodes, who may move one, and what is proven in Lean.

Every claim about the code today is read from tchjhnsn/naive at main `fe3c97ec`. The ground truth behind it, the 21 lifecycles in four shapes, the event sources, the edge-like relations and the 13 duplications, was written up first and is summarized in section 1.

The eight TypeScript blocks below, concatenated in document order, are one 606 line program that type-checks with zero errors under this repository's own `tsconfig.json` with `strict` on and `types` empty, against the pinned `effect`, with no `any` and with every body `throw new Error("not implemented")`. So the interface is checked as a design even though no file in the repository holds it yet.

## Contents

- [1. What the code does today](#1-what-the-code-does-today)
- [2. One vocabulary, one identity](#2-one-vocabulary-one-identity)
- [3. The node kind](#3-the-node-kind)
- [4. Seven kinds on the one interface](#4-seven-kinds-on-the-one-interface)
- [5. The timeline](#5-the-timeline)
- [6. Edges and propagation](#6-edges-and-propagation)
- [7. Authority as data, at one point](#7-authority-as-data-at-one-point)
- [8. Definitions as stateful nodes](#8-definitions-as-stateful-nodes)
- [9. The relate loop, and the sibling hooks](#9-the-relate-loop-and-the-sibling-hooks)
- [10. The cache](#10-the-cache)
- [11. The Lean plan](#11-the-lean-plan)
- [12. Behaviour changes awaiting Torian's decision](#12-behaviour-changes-awaiting-torians-decision)
- [13. The PR sequence](#13-the-pr-sequence)
- [14. How the design was chosen](#14-how-the-design-was-chosen)
- [15. What is least sure](#15-what-is-least-sure)

## 1. What the code does today

Twenty-one things in Naive have a lifecycle, and they are written in four shapes. No two shapes share an interpreter.

| Shape | What it is | Who uses it |
|---|---|---|
| A | A total transition over a tagged union, state derived by replay | the APQC element (`packages/naive/src/engine/element-state.ts`) |
| B | A total `transition(from, event, actor)` returning a state and a refusal | the digital worker (`packages/naive/src/engine/agents/worker-state.ts`), the target gap (`packages/naive/src/engine/gap-state.ts`) |
| C | An adjacency list of statuses, the status stored in the record, a write rule refusing a bad move | goals, bets, pre-registrations |
| D | No table at all: a stored status enum checked where someone remembered to, or a label computed by a chain of conditionals | decisions, time boxes, version scopes, handoffs, target parts, freshness, position, capabilities, recipes, meetings, and 40 more schemas |

Only shapes A and B are total, and only they have Lean models: `packages/naive/lean/Naive/Elements.lean` is 1040 lines, `Workers.lean` 180, `Gaps.lean` 154, `Subphases.lean` 490. The three variants of shape C disagree with each other about self-moves: pre-registration lists them, goals allow them in code but not in the table, bets forbid them. 55 of the 199 record schemas carry a status, and the data model declares 247 refs on 127 of its 218 record types, each checked for existence only.

The duplications this design removes, each of which exists twice or three times today:

1. Four machine shapes, with one interpreter each.
2. Stored against derived state. Element, gap, position, capability and freshness state are derived; worker, goal, bet, pre-registration, decision, version scope, handoff, meeting and phase are stored, so a stored status can disagree with its own history.
3. "Only a person may" written seven times: `goalWriteRefusal`, `betWriteRefusal`, `preRegistrationRefusal`, `targetWriteRefusal`, `handoffWriteRefusal`, `workerWriteRefusal` and `versionScopeCommits`, plus the decision rule inline in `packages/naive/src/router/router.ts`. Some refuse and some hold as a draft, with no rule saying which.
4. Two status vocabularies normalized separately: `SPEC_TYPES` in `packages/naive/src/checks/check-derivation.ts` maps statuses to four stages, and the docket's `render` in `packages/naive/src/engine/decisions.ts` maps a decision's status to eight labels. Neither knows the other.
5. Retired three ways: the element's `retired`, which no event can reach today, a product's and a capability's stored `retired`, and the ontology's `retired`.
6. Decision history kept twice, in `versions[]` inside the record and in provenance plus blobs. Goals keep it once.
7. The phase logged twice, as a provenance line for `venture.json` and as a `phase` line in `knowledge/freshness.jsonl`.
8. Staleness three ways: freshness `stale`, the element's `record-stale` cause, and the docket's newer-parent `stale`.
9. Unchained side logs: judge answers, freshness, lint findings and telemetry are plain appends, while provenance, runs, detector ledgers, experiment logs and traces are chained.
10. Two resolutions from a document to a record: `documentSources` globbing in `packages/naive/src/engine/element-graph.ts` and the renderer in `packages/naive/src/engine/documents.ts`.
11. Two field path grammars: the data model's refs use `a[].b`, document sections and element homes use `a.b`.
12. Transaction time only, except Venture Anatomy cells, which are bitemporal on their own.
13. Effects drop roles and documents (`effectsGraph` in `packages/naive/src/engine/element-effects.ts` passes `roles: []`), so the one propagating graph sees elements and nothing else.

## 2. One vocabulary, one identity

Every node of every kind has a **stage**, one of `absent`, `proposed`, `open`, `done`, `gone`, and a **standing**, one of `sound`, `note`, `impaired`, `down`, carried by a set of named causes. The stage is where the node is in its own life, and it comes from the node's own events. The standing is what the node's edges bring it, and it comes from propagation. The docket's eight labels, its `firmness` and `SPEC_TYPES`'s four stages all become views over those two, so the docket, the phase gate and the graph read one word for every kind. None of this is built.

A node id is `<kind>/<key>`, with `#<part>` for a node that lives inside a record. It is never a path, because `naive upgrade --layout src` moves every file, and never a content hash, because a hash changes on every write. Records are `goal/revenue-2027`. Parts are `target/business#pricing` and `decision/d1#cand-a`. Definitions are `def/record-type/goal` and `def/pcf/3.5.1.6`. Elements are `element/3.5.1.6`. Documents are `document/memo` and `document/memo#summary`. Facts are `fact/<24 hex>` of their XBRL coordinates. Periods are `period/FY2026-Q3`, computed and never stored. One field path grammar, the data model's `a[].b` extended with `a[key].b` for one item, replaces the two that exist today.

## 3. The node kind

There are three classes of event, and the class settles most of the hard questions. An **act** is what an actor does, and it may be refused or held. An **observation** is what happened, and it is never refused, because it already happened. A **timer** is the clock reaching a time the state itself names, and it is never logged. A **reaction** is an event one node's logged line implies for another node, fired during replay and never logged either.

What is an event today and is not one here: `upstream-down`, `workflow-blocked`, `record-stale` and `cleared` on the element machine. Those are causes that arrive over edges, so they belong to the standing and not to the node's own history.

```ts
// packages/naive/src/platform/graph/ (layer A: machine.ts, timeline.ts, propagate.ts, admit.ts, cache.ts)
// packages/naive/src/engine/kinds/  (layer B: one file per kind, registered with the layer A registry)
// None of these files exists: this is the design, not built.
import type { Effect } from "effect";

const todo = (): never => { throw new Error("not implemented"); };

declare const brand: unique symbol;
type Brand<T, B extends string> = T & { readonly [brand]: B };
export type KindId = Brand<string, "KindId">;
/** `<kind>/<key>` or `<kind>/<key>#<part>`. Never a path, never a content hash. */
export type NodeId = Brand<string, "NodeId">;
/** The sha256 of a node's bytes after an event: a version, never an identity. */
export type Sha = Brand<string, "Sha">;
export type Instant = Brand<string, "Instant">;
/** The position of a line on the venture's one timeline. */
export type Seq = Brand<number, "Seq">;
/** One grammar: `a.b`, `a[].b` for every item, `a[key].b` for one item. */
export type FieldPath = Brand<string, "FieldPath">;

export function nodeId(kind: KindId, key: string, part?: string): NodeId { return todo(); }
export function parseNodeId(raw: string): { readonly kind: KindId; readonly key: string; readonly part: string | null } | null { return todo(); }
export type PathStep = { readonly k: "field"; readonly name: string } | { readonly k: "each" } | { readonly k: "item"; readonly key: string };
export function parseFieldPath(raw: string): readonly PathStep[] | null { return todo(); }

export type SystemId = "clock" | "projector" | "evidence" | "evaluator" | "release" | "sync" | "judge";
export type Actor =
  | { readonly kind: "person"; readonly id: string; readonly verified: boolean }
  | { readonly kind: "agent"; readonly id: string; readonly session: string | null }
  | { readonly kind: "worker"; readonly id: string; readonly role: string; readonly token: string | null }
  | { readonly kind: "system"; readonly id: SystemId };
/** The three principals authority is written in. A worker is an agent. */
export type Principal = "person" | "agent" | "system";
export function principalOf(a: Actor): Principal { return todo(); }

export type Stage = "absent" | "proposed" | "open" | "done" | "gone";
export type Weight = "note" | "impaired" | "down";
export type Standing = "sound" | Weight;
export type CauseKind =
  | "run-failed" | "overdue" | "expired" | "stale" | "upstream" | "blocked" | "undecided"
  | "orphaned" | "unsupported" | "hole" | "deprecated" | "unowned" | "period-closed" | "anomaly" | "held";
export type CauseKey = Brand<string, "CauseKey">;
/** One reason a node is not sound. `roots` are the nodes whose own state started it. */
export interface Cause { readonly key: CauseKey; readonly kind: CauseKind; readonly about: string; readonly weight: Weight; readonly roots: readonly NodeId[] }
export interface CauseSeed { readonly kind: CauseKind; readonly about: string; readonly weight: Weight }
export function causeKey(kind: CauseKind, about: string): CauseKey { return todo(); }

/** A node's own state: its status, its data and the causes its own events raised. Replay gives it. */
export interface NodeState<S extends string, D> { readonly s: S; readonly data: D; readonly causes: readonly Cause[] }
/** A node's effective state: its own state and what its edges bring. Propagation gives it. */
export interface Effective<S extends string = string, D = unknown> {
  readonly id: NodeId;
  readonly own: NodeState<S, D>;
  readonly stage: Stage;
  readonly causes: readonly Cause[];
  readonly standing: Standing;
  readonly level: number | null;
  readonly capped_by: readonly NodeId[];
}

export type EventClass = "act" | "observation" | "timer" | "reaction";
export type Authority =
  | { readonly who: "anyone" }
  | { readonly who: "person" }
  /** The actor a field of the node's data names: a handoff's requester or claimant, a signal's producer. */
  | { readonly who: "party"; readonly field: FieldPath }
  | { readonly who: "system"; readonly id: SystemId };
/** Why an agent's attempt is refused rather than held. Section 7 defines the four. */
export type RefuseRule = "door-elsewhere" | "person-originates" | "grants-reach" | "wrong-party";
export type Parsed<P> = { readonly ok: true; readonly value: P } | { readonly ok: false; readonly why: string };

export interface EventSpec<P> {
  readonly class: EventClass;
  readonly by: Authority;
  /** What an agent's attempt at a person's act becomes. Read only when `by.who` is person or party. */
  readonly agent: "hold" | "refuse";
  readonly refuse_rule: RefuseRule | null;
  /** The rule in one sentence, rendered in refusals and in docs/reference/AUTHORITY.md. */
  readonly why: string;
  /** A person may pass a failed guard with a reason, which the stamp keeps. Never on an absorbing move. */
  readonly overridable?: true;
  /** An admitted event of this kind starts the relate loop for the node. */
  readonly relate?: true;
  readonly parse: (raw: unknown) => Parsed<P>;
}
export type EventOf<M> = { readonly [K in keyof M & string]: { readonly kind: K; readonly payload: M[K] } }[keyof M & string];

export interface StateSpec { readonly stage: Stage; readonly absorbing?: true }
/** One row. The first row matching the state and the event, whose guards hold, wins. `to: "same"` keeps
 *  the status and still runs `reduce`, `raises` and `clears`. */
export interface Move<S extends string, M> {
  readonly from: S | readonly S[];
  readonly on: keyof M & string;
  readonly to: S | "same";
  readonly when?: readonly string[];
}
export interface GuardCtx<S extends string, D> {
  readonly state: NodeState<S, D>;
  readonly payload: unknown;
  readonly actor: Actor;
  readonly at: Instant;
  /** The effective state of what this node depends on over one edge kind, as of the event. */
  readonly depends: (edge: EdgeKind) => readonly Effective[];
}
/** Null when the guard holds, else the reason in one sentence. Pure. */
export type Guard<S extends string, D> = (ctx: GuardCtx<S, D>) => string | null;
export interface Timer<M> { readonly at: Instant; readonly fire: EventOf<M> }
export interface FieldRules {
  readonly frozen?: readonly FieldPath[];
  readonly append_only?: readonly FieldPath[];
  readonly person_only?: { readonly fields: readonly FieldPath[]; readonly agent: "hold" | "refuse"; readonly refuse_rule: RefuseRule | null };
  readonly never_widens?: readonly FieldPath[];
}
/** How a node shows in a record. The record is a projection of the node and never its authority. */
export interface Stored<S extends string, D, M> {
  readonly record: string;
  /** For nodes that are parts of a record: the field path of the list they sit in, keyed by id. */
  readonly parts?: FieldPath;
  /** The state a record's bytes claim, or null when they claim none. Parses: the bytes are untrusted. */
  readonly read: (record: unknown) => { readonly s: S; readonly data: D } | null;
  /** The events a write is. `named` is what the command said, which the diff then verifies. Default:
   *  the one act between the two statuses, then `amend` for every other changed field. Two candidate
   *  acts and no name is a refusal that asks for the event by name. */
  readonly intents?: (before: unknown | null, after: unknown, named: readonly string[]) => readonly EventOf<M>[] | { readonly refuse: string };
  /** The fields the projection owns, written by the router after an admitted event: status, who, when. */
  readonly write: (state: NodeState<S, D>, by: Pick<Stamp, "at" | "actor">) => Readonly<Record<string, unknown>>;
}

/** A node kind whose state is replayed from its own events. */
export interface NodeKind<S extends string, D, M extends Record<string, unknown>> {
  readonly id: KindId;
  readonly source: "events";
  readonly states: Readonly<Record<S, StateSpec>>;
  readonly initial: { readonly s: S; readonly data: D };
  readonly events: { readonly [K in keyof M & string]: EventSpec<M[K]> };
  readonly moves: readonly Move<S, M>[];
  readonly guards?: Readonly<Record<string, Guard<S, D>>>;
  /** The data after an admitted event. Pure. Never changes the status. */
  readonly reduce?: (data: D, event: EventOf<M>, to: S) => D;
  readonly raises?: (event: EventOf<M>, to: S) => readonly CauseSeed[];
  readonly clears?: (event: EventOf<M>, to: S) => readonly CauseKey[];
  /** The clock's events this state is waiting for. Pure in the state. */
  readonly timers?: (state: NodeState<S, D>) => readonly Timer<M>[];
  readonly fields?: Partial<Readonly<Record<S, FieldRules>>>;
  readonly stored?: Stored<S, D, M>;
  readonly level?: (state: NodeState<S, D>) => number;
}
/** A node kind with no events of its own: its state is a pure function of what it depends on.
 *  `after` orders the derived pass, and check-graph fails on a cycle among derived kinds. */
export interface DerivedKind<S extends string, D> {
  readonly id: KindId;
  readonly source: "edges";
  readonly states: Readonly<Record<S, StateSpec>>;
  readonly reads: readonly EdgeKind[];
  readonly after: readonly KindId[];
  readonly derive: (depends: (edge: EdgeKind) => readonly Effective[], on: Instant) => { readonly s: S; readonly data: D };
}

export interface Refusal { readonly rule: string; readonly why: string; readonly run: string | null }
export interface Outcome<S extends string, D> { readonly to: NodeState<S, D>; readonly moved: boolean; readonly refused: Refusal | null }
export interface StepCtx { readonly actor: Actor; readonly at: Instant; readonly depends: (edge: EdgeKind) => readonly Effective[]; readonly override: string | null }

/** One step. Total: every state, event and actor gives a state. A refused act, and an observation or a
 *  reaction with no row, leave the state as it was. Every kind also takes the built-in observation
 *  `baseline`, which sets the state to what `stored.read` says of a record written before the timeline
 *  could explain it. */
export function step<S extends string, D, M extends Record<string, unknown>>(kind: NodeKind<S, D, M>, state: NodeState<S, D>, event: EventOf<M>, ctx: StepCtx): Outcome<S, D> { return todo(); }

export interface Replayed<S extends string, D> {
  readonly state: NodeState<S, D>;
  /** The earliest timer the state still waits for. The state is good for every clock before it. */
  readonly next_timer: Instant | null;
  /** Logged events the table has no row for. Replay keeps going and check-state reports them. */
  readonly anomalies: readonly { readonly stamp: Stamp; readonly refusal: Refusal }[];
}
/** The state after a node's logged events in timeline order, with the clock at `on`. Before each event the
 *  timers due by min(event.at, on) fire, earliest first, and after the last event the timers due by `on`.
 *  Replay does not judge authority again: a logged event was admitted when it was written. */
export function replay<S extends string, D, M extends Record<string, unknown>>(kind: NodeKind<S, D, M>, events: readonly TimelineEvent[], on: Instant, from?: Checkpoint<S, D>): Replayed<S, D> { return todo(); }

/** The table as data: what `naive authority` prints and what the Lean generator reads. */
export interface MachineTable {
  readonly states: readonly { readonly s: string; readonly stage: Stage; readonly absorbing: boolean }[];
  readonly events: readonly { readonly kind: string; readonly class: EventClass; readonly by: Authority; readonly agent: "hold" | "refuse"; readonly refuse_rule: RefuseRule | null; readonly overridable: boolean }[];
  readonly moves: readonly { readonly from: string; readonly on: string; readonly to: string; readonly when: readonly string[] }[];
}
export interface RegisteredKind {
  readonly id: KindId;
  readonly source: "events" | "edges";
  /** The sha256 of the kind's table as canonical JSON. A checkpoint under another table is not read. */
  readonly machine: Sha;
  readonly stageOf: (s: string) => Stage;
  readonly stepRaw: (state: NodeState<string, unknown>, kind: string, payload: unknown, ctx: StepCtx) => Outcome<string, unknown>;
  readonly table: MachineTable;
}
export function register<S extends string, D, M extends Record<string, unknown>>(kind: NodeKind<S, D, M> | DerivedKind<S, D>): RegisteredKind { return todo(); }
export function kinds(): ReadonlyMap<KindId, RegisteredKind> { return todo(); }
/** Rows out of range; a row leaving an absorbing state; a timer whose event has no row in the state that
 *  names it; a status pair reachable by two acts a record write can carry, with no command name to tell
 *  them apart; a state with no stage; a cycle among derived kinds. */
export function kindProblems(all: ReadonlyMap<KindId, RegisteredKind>): readonly string[] { return todo(); }
```

The last of those checks is the one subtlety. Injectivity, which is what makes a diff decodable into one event, is required only among the **acts a record write can carry**. So `end` against `expire` on the worker is fine, because `expire` is a timer and never arrives in a write, and today's `MOVES` in `packages/naive/src/engine/agents/worker-state.ts` can be reproduced row for row. Where two record-carried acts do share a status pair, the command must name the event and the diff verifies the name, which is what `naive goals status` and `mentura decide` already do. An unrestricted injectivity rule would be broken by the first table written under it.

## 4. Seven kinds on the one interface

These are the seven that cover the shapes. None of them is built.

```ts
const id = (s: string) => s as KindId;
const f = (s: string) => s as FieldPath;
const ANYONE: Authority = { who: "anyone" };
const PERSON: Authority = { who: "person" };
const CLOCK: Authority = { who: "system", id: "clock" };
const EVIDENCE: Authority = { who: "system", id: "evidence" };
const parse = <P,>(): ((raw: unknown) => Parsed<P>) => todo;
type None = Record<string, never>;

const act = <P,>(by: Authority, agent: "hold" | "refuse", why: string, rule: RefuseRule | null = null, more: Partial<EventSpec<P>> = {}): EventSpec<P> =>
  ({ class: "act", by, agent, refuse_rule: rule, why, parse: parse<P>(), ...more });
const seen = <P,>(why: string, by: Authority = EVIDENCE): EventSpec<P> => ({ class: "observation", by, agent: "refuse", refuse_rule: "wrong-party", why, parse: parse<P>() });
const tick = <P,>(why: string): EventSpec<P> => ({ class: "timer", by: CLOCK, agent: "refuse", refuse_rule: "wrong-party", why, parse: parse<P>() });
const react = <P,>(why: string): EventSpec<P> => ({ class: "reaction", by: EVIDENCE, agent: "refuse", refuse_rule: "wrong-party", why, parse: parse<P>() });

// 1. APQC element. No degraded state: the causes live in the envelope and arrive over edges.
type ElementS = "absent" | "started" | "operating" | "retired";
interface ElementD { readonly finished: number; readonly due: readonly { readonly workflow: string; readonly at: Instant }[] }
type ElementM = {
  "record-written": { readonly record: string; readonly data: "master" | "reference" | "transactional" | "derived" | null };
  "run-finished": { readonly workflow: string; readonly next_due: Instant | null };
  "run-failed": { readonly workflow: string };
  "run-overdue": { readonly workflow: string };
  retire: { readonly why: string };
};
export const element: NodeKind<ElementS, ElementD, ElementM> = {
  id: id("element"), source: "events",
  states: { absent: { stage: "absent" }, started: { stage: "proposed" }, operating: { stage: "open" }, retired: { stage: "gone", absorbing: true } },
  initial: { s: "absent", data: { finished: 0, due: [] } },
  events: {
    "record-written": seen("the element's own records say this"),
    "run-finished": seen("a verified run of one of its workflows says this"),
    "run-failed": seen("a failed run of one of its workflows says this"),
    "run-overdue": tick("a schedule passed without a run"),
    retire: act(PERSON, "refuse", "a person retires an element on its operations/element-owners entry, with a reason", "door-elsewhere"),
  },
  moves: [
    { from: ["absent", "started", "operating"], on: "retire", to: "retired" },
    { from: ["absent", "started"], on: "record-written", to: "operating", when: ["transactional"] },
    { from: "absent", on: "record-written", to: "started" },
    { from: ["started", "operating"], on: "record-written", to: "same" },
    { from: ["started", "operating"], on: "run-finished", to: "operating" },
    { from: ["started", "operating"], on: "run-failed", to: "same" },
    { from: ["started", "operating"], on: "run-overdue", to: "same" },
  ],
  guards: { transactional: todo },
  reduce: todo, raises: todo, clears: todo, timers: todo, level: todo,
};

// 2. Digital worker. The stored status is a projection.
type WorkerS = "absent" | "proposed" | "active" | "suspended" | "ended";
interface WorkerD { readonly role: string; readonly sponsor: string; readonly writes: readonly string[]; readonly expires: Instant | null; readonly deployed_by: string }
type WorkerM = { propose: WorkerD; activate: { readonly decision: string | null }; suspend: None; resume: None; end: { readonly why: string }; expire: None; amend: { readonly fields: readonly string[] } };
const fixed = { frozen: [f("role"), f("sponsor"), f("deployed_by"), f("team")], never_widens: [f("writes")], person_only: { fields: [f("expires")], agent: "refuse" as const, refuse_rule: "grants-reach" as const } };
export const worker: NodeKind<WorkerS, WorkerD, WorkerM> = {
  id: id("worker"), source: "events",
  states: { absent: { stage: "absent" }, proposed: { stage: "proposed" }, active: { stage: "open" }, suspended: { stage: "open" }, ended: { stage: "gone", absorbing: true } },
  initial: { s: "absent", data: { role: "", sponsor: "", writes: [], expires: null, deployed_by: "" } },
  events: {
    propose: act(ANYONE, "hold", "a function agent deploys only itself, a lead or a person any agent role"),
    activate: act(PERSON, "refuse", "only a person activates a worker, because activation grants it reach", "grants-reach"),
    suspend: act(ANYONE, "hold", "anyone suspends a worker"),
    resume: act(PERSON, "refuse", "only a person resumes a worker, because resuming grants it reach again", "grants-reach"),
    end: act(ANYONE, "hold", "anyone ends a worker"),
    expire: tick("a worker expires when business time passes its expires field"),
    amend: act(ANYONE, "hold", "anyone amends a worker's record within its field rules"),
  },
  moves: [
    { from: "absent", on: "propose", to: "proposed", when: ["deploys-own-role-or-below"] },
    { from: "proposed", on: "activate", to: "active" },
    { from: "active", on: "suspend", to: "suspended" },
    { from: "suspended", on: "resume", to: "active" },
    { from: ["proposed", "active", "suspended"], on: "end", to: "ended" },
    { from: ["proposed", "active", "suspended"], on: "expire", to: "ended" },
    { from: ["proposed", "active", "suspended"], on: "amend", to: "same" },
  ],
  guards: { "deploys-own-role-or-below": todo },
  reduce: todo, timers: todo,
  fields: { proposed: fixed, active: fixed, suspended: fixed },
  stored: { record: "worker", read: todo, write: todo },
};

// 3. Target gap. Evidence arrives as a reaction during replay, never as a write on a read.
type GapS = "unread" | "met" | "open" | "changing_thing" | "target_changed";
interface GapD { readonly decision: string | null; readonly reason: string | null; readonly differed: number }
type GapM = {
  "evidence-matches": { readonly reading: Sha };
  "evidence-differs": { readonly reading: Sha };
  "change-the-thing": { readonly decision: string };
  "change-the-target": { readonly decision: string; readonly reason: string };
};
export const gap: NodeKind<GapS, GapD, GapM> = {
  id: id("gap"), source: "events",
  states: { unread: { stage: "absent" }, met: { stage: "done" }, open: { stage: "open" }, changing_thing: { stage: "open" }, target_changed: { stage: "gone", absorbing: true } },
  initial: { s: "unread", data: { decision: null, reason: null, differed: 0 } },
  events: {
    "evidence-matches": react("the cited baseline equals the accepted part"),
    "evidence-differs": react("the cited baseline differs from the accepted part"),
    "change-the-thing": act(PERSON, "refuse", "a person chooses change-the-thing on the gap's decision", "door-elsewhere"),
    "change-the-target": act(PERSON, "refuse", "a person chooses change-the-target on the gap's decision, with a reason", "door-elsewhere"),
  },
  moves: [
    { from: ["unread", "changing_thing"], on: "evidence-matches", to: "met" },
    { from: ["unread", "met"], on: "evidence-differs", to: "open" },
    { from: ["open", "changing_thing"], on: "evidence-differs", to: "same" },
    { from: "open", on: "change-the-thing", to: "changing_thing" },
    { from: "open", on: "change-the-target", to: "target_changed", when: ["has-reason"] },
  ],
  guards: { "has-reason": todo },
  reduce: todo,
};

// 4. Decision. merge stays an act whose target is `same`, so status === "decided" keeps its meaning.
type DecisionS = "absent" | "open" | "deferred" | "decided" | "withdrawn";
interface DecisionD { readonly answer: string | null; readonly merged: Sha | null; readonly due: Instant | null; readonly until: Instant | null; readonly door: "one-way" | "two-way" }
type DecisionM = {
  propose: { readonly class: string; readonly due: Instant | null; readonly door: "one-way" | "two-way" };
  decide: { readonly answer: string; readonly reasons: readonly string[] };
  defer: { readonly until: Instant };
  resume: None;
  merge: { readonly wrote: readonly NodeId[]; readonly version: Sha };
  withdraw: { readonly duplicate_of: string | null };
  reopen: { readonly why: string | null };
  overdue: None;
};
export const decision: NodeKind<DecisionS, DecisionD, DecisionM> = {
  id: id("decision"), source: "events",
  states: { absent: { stage: "absent" }, open: { stage: "open" }, deferred: { stage: "open" }, decided: { stage: "done" }, withdrawn: { stage: "gone" } },
  initial: { s: "absent", data: { answer: null, merged: null, due: null, until: null, door: "two-way" } },
  events: {
    propose: act(ANYONE, "hold", "anyone files a question", null, { relate: true }),
    decide: act(PERSON, "hold", "only a person settles a decision (EE-058)"),
    defer: act(PERSON, "hold", "only a person defers a decision"),
    resume: tick("a deferred decision comes back when its until passes"),
    merge: act(PERSON, "hold", "a person, or a role a delegation grant allows, applies a decided version"),
    withdraw: act(PERSON, "hold", "only a person withdraws a question"),
    reopen: act(PERSON, "hold", "only a person reopens a decision, and past Validation only with an override", null, { overridable: true }),
    overdue: tick("a due date passed while the decision was open"),
  },
  moves: [
    { from: "absent", on: "propose", to: "open" },
    { from: ["open", "deferred"], on: "decide", to: "decided", when: ["answer-is-an-option", "class-is-delegated-to-actor"] },
    { from: "open", on: "defer", to: "deferred" },
    { from: "deferred", on: "resume", to: "open" },
    { from: "decided", on: "merge", to: "same", when: ["candidate-passes-schema"] },
    { from: ["open", "deferred"], on: "withdraw", to: "withdrawn" },
    { from: "decided", on: "reopen", to: "open", when: ["two-way-or-before-beachhead"] },
    { from: "open", on: "overdue", to: "same" },
  ],
  guards: { "answer-is-an-option": todo, "class-is-delegated-to-actor": todo, "candidate-passes-schema": todo, "two-way-or-before-beachhead": todo },
  reduce: todo, raises: todo, clears: todo, timers: todo,
  fields: { decided: { frozen: [f("provenance.reasons"), f("answer")] } },
  stored: { record: "decision-record", read: todo, write: todo },
};

// 4b. A candidate is a part node, so add and withdraw never widen the decision's own table.
type CandidateS = "absent" | "live" | "withdrawn";
type CandidateM = { add: { readonly body: unknown }; withdraw: None; restore: None };
export const candidate: NodeKind<CandidateS, Record<string, never>, CandidateM> = {
  id: id("candidate"), source: "events",
  states: { absent: { stage: "absent" }, live: { stage: "proposed" }, withdrawn: { stage: "gone" } },
  initial: { s: "absent", data: {} },
  events: {
    add: act(ANYONE, "hold", "anyone adds an idea to an open decision"),
    withdraw: act(PERSON, "hold", "only a person takes an idea off the table"),
    restore: act(PERSON, "hold", "only a person puts a withdrawn idea back"),
  },
  moves: [
    { from: "absent", on: "add", to: "live" },
    { from: "live", on: "withdraw", to: "withdrawn" },
    { from: "withdrawn", on: "restore", to: "live" },
  ],
  stored: { record: "decision-record", parts: f("candidates[]"), read: todo, write: todo },
};

// 5. Goal. Each adjacency pair is a named event; a write that fires none is amend.
type GoalS = "absent" | "proposed" | "active" | "met" | "missed" | "dropped" | "superseded";
interface GoalD { readonly result: { readonly note?: string } | null; readonly superseded_by: string | null; readonly due: Instant | null }
type GoalM = { propose: None; adopt: None; meet: { readonly result: NonNullable<GoalD["result"]> }; miss: { readonly result: NonNullable<GoalD["result"]> }; drop: { readonly why: string | null }; supersede: { readonly by: string }; reopen: { readonly why: string | null }; amend: { readonly fields: readonly string[] }; overdue: None };
const wording = { person_only: { fields: [f("statement"), f("kind"), f("value"), f("end_state")], agent: "refuse" as const, refuse_rule: "door-elsewhere" as const } };
export const goal: NodeKind<GoalS, GoalD, GoalM> = {
  id: id("goal"), source: "events",
  states: { absent: { stage: "absent" }, proposed: { stage: "proposed" }, active: { stage: "open" }, met: { stage: "done" }, missed: { stage: "done" }, dropped: { stage: "gone" }, superseded: { stage: "gone" } },
  initial: { s: "absent", data: { result: null, superseded_by: null, due: null } },
  events: {
    propose: act(ANYONE, "hold", "anyone proposes a goal", null, { relate: true }),
    adopt: act(PERSON, "hold", "only a person adopts a goal"),
    meet: act(PERSON, "hold", "only a person settles a goal as met"),
    miss: act(PERSON, "hold", "only a person settles a goal as missed"),
    drop: act(PERSON, "hold", "only a person drops a goal"),
    supersede: act(PERSON, "hold", "only a person supersedes a goal"),
    reopen: act(PERSON, "hold", "only a person reopens a settled goal, and only to active"),
    amend: act(ANYONE, "hold", "anyone amends a goal within its field rules", null, { relate: true }),
    overdue: tick("a goal's due date passed while it was active"),
  },
  moves: [
    { from: "absent", on: "propose", to: "proposed" },
    { from: "proposed", on: "adopt", to: "active" },
    { from: "active", on: "meet", to: "met" },
    { from: "active", on: "miss", to: "missed" },
    { from: ["proposed", "active"], on: "drop", to: "dropped" },
    { from: ["proposed", "active", "dropped"], on: "supersede", to: "superseded" },
    { from: ["met", "missed", "dropped", "superseded"], on: "reopen", to: "active" },
    { from: ["proposed", "active", "met", "missed", "dropped", "superseded"], on: "amend", to: "same" },
    { from: "active", on: "overdue", to: "same" },
  ],
  reduce: todo, raises: todo, timers: todo,
  fields: { active: wording, met: wording, missed: wording, dropped: wording, superseded: wording },
  stored: { record: "goal", read: todo, write: todo },
};

// 6. Document and section.
type SectionS = "hole" | "to-write" | "filled";
export const section: DerivedKind<SectionS, { readonly sources: readonly NodeId[] }> = {
  id: id("section"), source: "edges",
  states: { hole: { stage: "absent" }, "to-write": { stage: "proposed" }, filled: { stage: "done" } },
  reads: ["binds", "instance-of"], after: [],
  derive: todo,
};
type DocumentS = "absent" | "rendered" | "approved" | "live" | "superseded";
interface DocumentD { readonly rung: string; readonly format: string; readonly rendered: Sha | null; readonly approved: Sha | null }
type DocumentM = { render: { readonly rung: string; readonly format: string; readonly bytes: Sha }; approve: { readonly bytes: Sha }; publish: { readonly decision: string }; supersede: { readonly by: NodeId } };
export const document: NodeKind<DocumentS, DocumentD, DocumentM> = {
  id: id("document"), source: "events",
  states: { absent: { stage: "absent" }, rendered: { stage: "proposed" }, approved: { stage: "open" }, live: { stage: "done" }, superseded: { stage: "gone" } },
  initial: { s: "absent", data: { rung: "", format: "", rendered: null, approved: null } },
  events: {
    render: seen("the renderer wrote these bytes", ANYONE),
    approve: act(PERSON, "hold", "a person approves a rung by writing approved_by on its artifact record"),
    publish: act(PERSON, "refuse", "publishing is a public commitment a person decides", "person-originates"),
    supersede: act(PERSON, "hold", "a person supersedes a document with a newer one"),
  },
  moves: [
    { from: ["absent", "rendered", "approved"], on: "render", to: "rendered" },
    { from: "rendered", on: "approve", to: "approved", when: ["approves-the-rendered-bytes", "rung-below-approved"] },
    { from: "approved", on: "publish", to: "live", when: ["public-commitment-decided", "publication-policy-live"] },
    { from: ["rendered", "approved", "live"], on: "supersede", to: "superseded" },
  ],
  guards: { "approves-the-rendered-bytes": todo, "rung-below-approved": todo, "public-commitment-decided": todo, "publication-policy-live": todo },
  reduce: todo,
  stored: { record: "artifact", read: todo, write: todo },
};

// 7. Member and dimension, on the one definition machine (section 8).
export const member = definitionKind(id("member"), { activate: PERSON });
export const dimension = definitionKind(id("dimension"), { activate: { who: "system", id: "release" } });
```

The remaining machines follow one of those seven. Bet and pre-registration follow goal, with their frozen and append-only fields as `fields` rules. Version scope, handoff, meeting, time box, target part and the venture's phase follow worker. Freshness is the element pattern with its profiles as timers. Position, prerequisites and the capability lock are `DerivedKind`s. Held drafts are a kind of their own whose `accept` fires the held intents as the accepting person, with the stamp's `cause` naming the draft's event. Signals, recipes and runs keep their own chained logs and enter as journals.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> absent
  absent --> proposed : propose (act)
  proposed --> open : adopt, activate (act, person)
  open --> open : amend, run-failed, overdue (same)
  open --> done : meet, decide, publish (act)
  open --> gone : drop, end, expire (act or timer)
  done --> open : reopen (act, person)
  done --> gone : supersede (act, person)
  note right of open
    Standing is a second axis.
    sound, note, impaired, down
    come from edges, never from
    the node's own events.
  end note
```

## 5. The timeline

| Log today | Becomes | Change |
|---|---|---|
| `provenance.jsonl` and the workspace's | journals `provenance` and `workspace` | each line gains `events: [{node, kind, payload}]`; a line without it is decoded by the kind's `intents` over the blob before it and the blob it names |
| `.naive/workflow-runs.jsonl` | journal `runs` | none, already chained |
| `.naive/judge-answers.jsonl` | journal `judge` | chained from now on, by the run chain's rule; existing lines read as before-chain |
| detector trials, experiment logs | journals `detection`, `experiments` | none, already chained |
| `packages/naive/definitions.jsonl` | journal `definitions` | new, generated and committed, section 8 |
| `knowledge/freshness.jsonl` | deleted | `revalidate` and `verify` become provenance activities; the `phase` line goes, because the provenance line for `venture.json` already records the phase |
| signals | not a journal | a signal is content-addressed evidence; the pull's provenance line, with `derived_from` the signal id, is the moment the business took it in |
| traces | not events | a stamp keeps the span id, as provenance does now |
| lint findings, telemetry, instrumentation, trigger state, decision index history | not events | diagnostics and caches, never read by the graph |

The graph trusts only chained or content-addressed sources. One log gets a chain, one is deleted, and the rest stay outside. None of this is built.

```ts
export type JournalId = "provenance" | "workspace" | "runs" | "judge" | "detection" | "experiments" | "definitions";
export interface Stamp {
  readonly journal: JournalId;
  readonly seq: Seq;
  /** The event's place among the events of one line. */
  readonly index: number;
  /** Transaction time: when Naive recorded it. */
  readonly at: Instant;
  /** Application time: when it holds in the world. `at` unless the actor said otherwise. */
  readonly effective: Instant;
  readonly hash: Sha;
  readonly actor: Actor;
  /** The event that caused this one: the draft a person accepted, the decision a merge applied. */
  readonly cause: Sha | null;
  /** The node's bytes after the event, in the blob store. */
  readonly version: Sha | null;
  readonly override: { readonly by: string; readonly why: string } | null;
}
export interface TimelineEvent { readonly stamp: Stamp; readonly node: NodeId; readonly kind: string; readonly payload: unknown }
export interface Journal {
  readonly id: JournalId;
  readonly path: (dir: string) => string;
  /** The events one line is. A line written before `events` existed is read through the kind's `intents`
   *  over the blob before it and the blob it names. */
  readonly decode: (line: unknown, blobs: (sha: Sha) => unknown | null) => Parsed<readonly Omit<TimelineEvent, "stamp">[]>;
}
/** What is read: every line known by `known`, with the clock at `on`. */
export interface AsOf { readonly known: Seq | "head"; readonly on: Instant }

type Fs = "naive/VentureFs";
interface IoError { readonly _tag: "IoError" }
interface ChainBroken { readonly _tag: "ChainBroken"; readonly journal: JournalId; readonly at: Seq }

export declare const readTimeline: (dir: string, asOf: AsOf, nodes?: readonly NodeId[]) => Effect.Effect<readonly TimelineEvent[], IoError | ChainBroken, Fs>;
/** Appends one line to its journal under the venture's one timeline lock: takes the next seq, chains the
 *  line, then moves `.naive/timeline.json`. A retry with the same key returns the line it wrote. */
export declare const appendLine: (dir: string, journal: JournalId, line: Readonly<Record<string, unknown>>, events: readonly Omit<TimelineEvent, "stamp">[], key: string) => Effect.Effect<readonly TimelineEvent[], IoError | ChainBroken, Fs>;
/** Takes a block of sequence numbers under the lock and releases it before the bodies are written. */
export declare const reserve: (dir: string, journal: JournalId, n: number) => Effect.Effect<readonly Seq[], IoError, Fs>;
```

**Order.** The venture has one timeline lock, today's provenance lock made general. `appendLine` takes the next `seq` from `.naive/timeline.json`, chains the line in its own journal, then moves the counter. A crash between the two leaves a line the counter has not passed, and the next append repairs the counter from the journals' tails, so the step is idempotent. Total order is `(seq, index)`. Lines written before the counter have no seq and are ordered by `(at, journal rank, line number)`, a fixed rule, and the first new append records where counted lines begin. `reserve(dir, journal, n)` takes a block of sequence numbers under the lock and releases it before the bodies are written, so a judge call does not queue behind a record write.

One counter is the reason the cache can be exactly keyed. Each log has its own lock today (`withLockFileEffect` in `packages/naive/src/core/provenance.ts`, and again in `packages/naive/src/engine/due.ts`) and provenance stamps `at: new Date().toISOString()` from the wall clock, so a run line or a judge line can be appended with an `at` earlier than another log's tip. Merging across logs by `at` therefore folds a late-arriving earlier line out of order, and nothing detects it. A counter taken under one lock makes `(seq, index)` a total order and the chain hash an exact cache key.

**Time.** Every stamp has `at`, when Naive recorded it, and `effective`, when it holds in the world. A read names both, `AsOf = { known, on }`. Machines replay in transaction order, always, because reordering by application time would make a later event's legality depend on a line not yet written and no cache would survive it. Application time enters three ways: in event data, where a timer fires the move when the clock reaches it; in `Edge.valid`, which generalizes the Venture Anatomy cell's `valid_from` and `valid_to`; and in a fact's period. So `{ known: lastMonth, on: lastMonth }` is what the business believed then, and `{ known: "head", on: lastMonth }` is what it now knows to have been true then. The two fields are already distinct in the code, because provenance stamps the wall clock while the engine reads business time through `packages/naive/src/platform/clock.ts`, which `NAIVE_NOW` pins. The stamp only names them.

**Actors.** One `Actor` replaces the scattered `actor === "person" && !actingAgent(...)` tests. It is parsed once at the door, from the provenance agent block, `MENTURA_ACTOR_ID`, a worker token or a system caller. `principalOf` reduces it to person, agent or system, and authority is written only in those three. Whether an unverified person may fire a person-only act is one setting, `authority.unverified` in `naive.config.json`, on by default as today and off in hosted mode, read in `admit` and nowhere else.

## 6. Edges and propagation

Every edge reads one way: the `dependent` depends on `on`, and harm flows from `on` to the dependent.

| Edge | Dependent, then what it depends on | Declared in | Raises | Level | Link |
|---|---|---|---|---|---|
| `feeds` | element, an element that feeds it | workflow reads and writes, as today | `upstream`, impaired, when the dependency is absent, gone or at least impaired | plus 1 | declared-only |
| `requires` | workflow or checkpoint, a record, meeting or decision | workflow `requires`, phase checkpoints | `blocked`, down, while the dependency's stage is not done | none | declared-only |
| `derives` | requirement, capability, bet, a parent | data-model refs | `orphaned`, impaired, when the parent is gone and the child is not; `unsupported`, note, when the parent is only proposed | none | person |
| `cites` | any node, a node it quotes, with a pin | evidence, message `cites`, a fact's source | `stale`, note, past the pin; `unsupported`, impaired, when gone | none | auto |
| `binds` | section, the record field it reads, with a pin | `documents.json` sections, element homes | `stale`, note, past the pin; the hole is the section's derived state | none | declared-only |
| `contains` | parent, a child | catalogs | `hole`, note, per required child whose stage is absent | none | declared-only |
| `instance-of` | instance, its definition | the record's type, a document's kind, a fact's concept | `deprecated`, note; `orphaned`, impaired, when retired | none | declared-only |
| `decides` | record or field, an open decision over it | decision `applies_to`, candidates | `undecided`, note, while open | none | person |
| `follows` | subphase or rung, the one before it | phase modules, the document ladder | nothing; read by derived kinds and guards | none | declared-only |
| `supersedes` | the old node, the new node | `superseded_by` | nothing; check-graph fails when the old one is not gone | none | person |
| `accountable` | element, the worker or role answering for it | element owners, RACI | `unowned`, note, when no active worker or person holds it | none | declared-only |
| `on` | fact, a member or a period | dimensions (EE-290), period | `deprecated`, note | none | person |
| `relates` | any two nodes | link events only | nothing | none | auto |

`accountable` raises only a note on purpose. Effects drop roles today, and putting them on the graph at a note changes no verdict; raising the weight later is one word of data and one decision. Staleness collapses to one rule: freshness's changed dependency, the element's `record-stale` and the docket's newer-parent stale are each a `cites` or `binds` edge past its pin, and time-based staleness stays a timer on the freshness kind.

Evaluation has three strata, as in stratified Datalog. First, the own state of every `NodeKind`, by replay, reading no edges. Second, the derived kinds in `after` order, which `kindProblems` keeps a DAG, so this is one pass and never a loop. Third, causes and levels, by iteration to the least fixpoint, where cycles are allowed because `feeds` has them.

The third stratum terminates and has one answer because of the shape of `Raise`. A rule's condition reads the dependency's own stage and its pin, which the stratum never changes, or its effective standing as at least this bad, which only grows. So the round function is monotone and inflationary on a finite lattice: for each node a set of cause keys out of a finite universe, and a level that only falls. Each round reads only the round before, as `propagate` does today in `packages/naive/src/engine/element-state.ts`, so visiting order cannot change the result, and the bound is the height of the lattice. A rule that is not of this shape cannot be written, because `Raise` has no field for it. That is the point of making the rules data: monotonicity is not a property someone has to remember.

```ts
export type EdgeKind =
  | "contains" | "instance-of" | "feeds" | "requires" | "derives" | "cites" | "binds"
  | "decides" | "follows" | "supersedes" | "accountable" | "on" | "relates";
/** `dependent` depends on `on`. Harm flows from `on` to `dependent`, whatever the kind. */
export interface Edge {
  readonly kind: EdgeKind;
  readonly dependent: NodeId;
  readonly on: NodeId;
  /** The version of `on` the dependent was written against, for cites and binds. */
  readonly pin: Sha | null;
  /** When the edge holds in the world. Null is always. */
  readonly valid: { readonly from: Instant; readonly to: Instant | null } | null;
  readonly source: { readonly from: "ref" | "workflow" | "catalog" | "phase" | "link"; readonly at: string };
}
export interface OwnView { readonly id: NodeId; readonly stage: Stage; readonly causes: readonly Cause[]; readonly level: number | null; readonly version: Sha | null }
/** One line of a rule: when the dependency is so, the dependent has this cause. */
export interface Raise {
  readonly when: { readonly stage?: readonly Stage[]; readonly standing?: Weight; readonly moved_past_pin?: true };
  readonly cause: CauseKind;
  readonly weight: Weight;
}
export interface EdgeRule {
  readonly kind: EdgeKind;
  readonly raises: readonly Raise[];
  readonly level_slack: number | null;
  readonly link: "declared-only" | "auto" | "person";
  readonly acyclic: boolean;
}
/** The least fixpoint of the edge rules over the own states. Pure, deterministic, terminating on cycles. */
export function propagate(own: readonly OwnView[], edges: readonly Edge[], rules: Readonly<Record<EdgeKind, EdgeRule>>, on: Instant): ReadonlyMap<NodeId, Effective> { return todo(); }
export function whatIf(own: readonly OwnView[], edges: readonly Edge[], rules: Readonly<Record<EdgeKind, EdgeRule>>, on: Instant, change: OwnView): readonly { readonly id: NodeId; readonly now: Effective; readonly then: Effective }[] { return todo(); }
export declare const EDGE_RULES: Readonly<Record<EdgeKind, EdgeRule>>;
/** Every edge of a venture as of a cut: the declared edges from the catalogs and the records, and link events. */
export declare const edgesOf: (dir: string, asOf: AsOf) => Effect.Effect<readonly Edge[], IoError | ChainBroken, Fs>;
```

## 7. Authority as data, at one point

`authorityTable(kinds())` is the table, derived from the event specs so no second copy can drift, printed by `naive authority` and generated into `docs/reference/AUTHORITY.md` with a `--check`. `admitWrite` runs in `writeRecord` where the hooks sit now, after agent reach and before the gate and the schema, and it replaces `goalWriteRefusal`, `betWriteRefusal`, `preRegistrationRefusal`, `targetWriteRefusal`, `handoffWriteRefusal`, `workerWriteRefusal`, `versionScopeCommits` and the inline decision rule in `packages/naive/src/router/router.ts`. A new check, `check-authority.ts`, then fails when any code under `packages/naive/src/router/`, or any guard, reads the actor's kind outside `admit`, so the rule cannot be written an eighth time. None of this is built.

Three rules, in order.

1. No row for the event in this state: **refuse, for a person too.** Nobody breaks a machine. A failed guard refuses as well, unless the event is `overridable` and a person passes a reason, which the stamp keeps.
2. The row exists and the actor may fire it: **pass.**
3. The row exists and only a person or a named party may fire it: the event's `agent` column decides, and `refuse_rule` says which of four reasons applies.
   - `door-elsewhere`: another door does the act and keeps its record, so the refusal names that door. A gap choice and a target acceptance are the decision's merge. An adopted goal's wording is a supersede. An element's retirement is its owner's entry.
   - `person-originates`: the value is the person's own testimony, so a draft would put words in their mouth. A bet's confidence and verdict, a pre-registration's judgment, a publication, a phase recycle.
   - `grants-reach`: the event widens what an agent may do. Activating or resuming a worker, moving its expiry, issuing a token.
   - `wrong-party`: the `who` is a party or a system, so no person's acceptance makes it right. A claim by a role the handoff is not addressed to, a verify by someone who is not the requester, the projector's and the clock's events.
   - Otherwise **hold.** The write becomes a draft node that depends on its target, and a person's `accept` fires the held intents as that person, with `cause` naming the draft's event, so the log says who drafted and who acted.

```ts
export interface AuthorityRow { readonly kind: KindId; readonly event: string; readonly by: Authority; readonly agent: "hold" | "refuse"; readonly refuse_rule: RefuseRule | null; readonly overridable: boolean; readonly why: string }
/** The person-only rules of every kind as one table, derived from the kinds, so no second copy can drift. */
export function authorityTable(all: ReadonlyMap<KindId, RegisteredKind>): readonly AuthorityRow[] { return todo(); }

export interface Intent { readonly node: NodeId; readonly kind: string; readonly payload: unknown }
export interface AdmitInput {
  readonly intents: readonly Intent[];
  readonly states: ReadonlyMap<NodeId, NodeState<string, unknown>>;
  readonly depends: (node: NodeId, edge: EdgeKind) => readonly Effective[];
  readonly actor: Actor;
  readonly at: Instant;
  readonly override: string | null;
  readonly unverified_counts: boolean;
}
export type Admission =
  | { readonly then: "pass"; readonly events: readonly Intent[] }
  | { readonly then: "hold"; readonly events: readonly Intent[]; readonly rule: string; readonly why: string }
  | { readonly then: "refuse"; readonly rule: string; readonly why: string; readonly run: string | null };
/** For each intent, in order: the table has a row, the guards hold, the actor may fire it. One refusal
 *  refuses the write; one hold holds the whole write. Pure. */
export function admit(input: AdmitInput, all: ReadonlyMap<KindId, RegisteredKind>): Admission { return todo(); }
/** The router's call: finds the nodes a write touches, replays them, reads the intents and admits them.
 *  `head` is the timeline tip the verdict was read at, which the append must still find. */
export declare const admitWrite: (dir: string, write: {
  readonly record: string; readonly file: string; readonly before: unknown | null; readonly after: unknown;
  readonly actor: Actor; readonly named: readonly string[]; readonly override: string | null;
}) => Effect.Effect<{ readonly admission: Admission; readonly head: Sha | null }, IoError | ChainBroken, Fs>;
```

The migration ships today's column values unchanged. Every flip is a decision in section 12.

## 8. Definitions as stateful nodes

A definition is a node of one machine: `absent`, `proposed`, `active`, `deprecated`, `retired`, with `revise` for a change of content. Record types, document kinds, sections, document elements, APQC elements, workflows, roles, functions, node kinds, edge rules, dimensions, concepts and experiment catalog entries all run it. `active` never goes straight to `retired`: an entry is deprecated first, naming what replaces it, which is the lever that stops a silent disappearance.

What Naive ships replays from a generated, chained ledger, `packages/naive/definitions.jsonl`, committed, written by `node scripts/definitions-ledger.ts`, which compares the catalogs at the working tree with the ledger's replayed state and appends `propose`, `activate`, `deprecate`, `retire` or `revise` lines stamped with the package version. `--check` fails when the ledger is stale, as `scripts/decisions.ts --check` already does for the decision log. The generator refuses to append `retire` for an entry that is not already deprecated, and reports it as an unretired disappearance, so the safety a lock file would give is a move the table does not have. Catalogs gain no status field, with one exception: an entry may carry `lifecycle: "proposed"` or `"deprecated"` with `replaced_by`, because the generator cannot guess an intent. Absent means active. The repository keeps no provenance and does not need one: git is its history and the ledger is its event log. None of this is built.

What a business defines, a member, a venture role, an extension element, is a record, so its events are provenance lines like any other, and `activate` is a person's.

```ts
export type DefinitionStatus = "absent" | "proposed" | "active" | "deprecated" | "retired";
export interface DefinitionData { readonly replaced_by: NodeId | null; readonly until: Instant | null; readonly since: string | null; readonly content: Sha | null }
export interface DefinitionEvents extends Record<string, unknown> {
  readonly propose: { readonly since: string | null };
  readonly activate: { readonly since: string | null };
  readonly deprecate: { readonly replaced_by: NodeId | null; readonly until: Instant | null };
  readonly retire: Record<string, never>;
  readonly reinstate: { readonly why: string };
  readonly revise: { readonly content: Sha };
}
/** The one machine every definition runs. `activate` says who brings one into force: the release for what
 *  Naive ships, a person for what a business defines. `active` has no move to `retired`. */
export function definitionKind(id: KindId, opts: { readonly activate: Authority; readonly stored?: Stored<DefinitionStatus, DefinitionData, DefinitionEvents> }): NodeKind<DefinitionStatus, DefinitionData, DefinitionEvents> { return todo(); }
/** An id gone without a deprecation, a catalog state the machine has no move for, a deprecation with no
 *  replaced_by. The generator refuses to append a line for any of them. Pure. */
export function ledgerProblems(replayed: ReadonlyMap<NodeId, DefinitionStatus>, catalogs: ReadonlyMap<NodeId, DefinitionStatus>): readonly string[] { return todo(); }
```

A business sees the shipped definitions as of the Naive version it is pinned to. `naive upgrade` appends one line to the business's own timeline, `framework-upgraded {from, to}`, so "the record type you use was deprecated by the upgrade on this day" has a position on the timeline, and an as-of read before the upgrade sees the old definitions. The ontology's `retired`, a product's `retired` and the element's `retired` then mean one thing, stage gone. `in-force`, `stable`, `adopted` and `kept` map to active; `experimental`, `draft`, `considered` and `new` to proposed; `rejected` to retired. The words in the files stay, because each is its standard's own word (EE-014), and `stageOf` is the shared reading. Creating an instance of a proposed or retired definition is refused, naming `replaced_by`; creating one of a deprecated definition passes and carries the `deprecated` note.

## 9. The relate loop, and the sibling hooks

An admitted event whose spec says `relate: true` starts the loop: a node is created, or a field that carries meaning is amended. It runs after the line is appended, once per event hash, on the durable trigger queue (EE-161), so a write never waits on a judge and a rerun files nothing it already filed. None of this is built.

Code shortlists first. A `Relator` with a `structural` rule settles what a rule can settle with no judge: equal XBRL fact keys are the same fact, a member whose `standard_map` code equals another's is the same place. Then the pool is the live nodes of the `to` kinds the node has no edge of that kind to, ranked by shared terms through `packages/naive/src/engine/alignment.ts` at Jaccard 0.3 or more, at most three. An empty shortlist asks no judge.

One judge site, `relate`, one question file, `relate.questions.json`, one detector, `relate`, at Typesafe's default lines of 0.7 and 0.3: a Choice of same, related or different per candidate and one companion Noul that none fits, texts redacted first. With no judge or no consent the outcome is `not-asked` and says why.

The edge rule's `link` column decides what a sure answer becomes. `declared-only` edges are never related by the loop, because they come from catalogs and record fields. `auto` edges are appended as a `link` event by the agent `relator`, with the judge line's hash, reversible by `unlink`, and they raise at most a note. `person` edges file one open decision, `relate-<node>-<edge>-<hash8>`, with an EE-211 candidate per target and a none candidate, and `mentura merge` writes the link as the person. The rule behind the column: a link needs a person when its edge can raise a cause heavier than a note, when it merges identities, or when it commits the business to a classification others compare it by.

```ts
export interface Relator {
  readonly edge: EdgeKind;
  readonly from: KindId;
  readonly to: readonly KindId[];
  /** Same or different by rule alone: an equal fact key, an equal standard code. No model. */
  readonly structural?: (a: Effective, b: Effective) => "same" | "different" | "unknown";
  /** The nearest candidates by shared terms (alignment.ts), at most `k`. No model. */
  readonly shortlist: (node: { readonly id: NodeId; readonly text: string }, pool: readonly { readonly id: NodeId; readonly text: string }[], k: number) => readonly NodeId[];
}
export type RelateOutcome =
  | { readonly then: "linked"; readonly edge: Edge; readonly judged: Sha | null }
  | { readonly then: "decision"; readonly id: string; readonly candidates: readonly NodeId[]; readonly judged: Sha | null }
  | { readonly then: "none"; readonly judged: Sha }
  | { readonly then: "not-asked"; readonly why: string };
/** Reads the judge's answers at the question file's lines. Pure. */
export function relateCall(rule: EdgeRule, candidates: readonly NodeId[], answers: readonly { readonly candidate: NodeId; readonly same: number; readonly related: number }[], none: number): Omit<RelateOutcome, "judged"> { return todo(); }
/** Runs once per event, keyed by the event's hash, after the line is appended. */
export declare const relate: (dir: string, event: TimelineEvent) => Effect.Effect<readonly RelateOutcome[], IoError | ChainBroken, Fs>;

/** Nodes computed from a definition and the clock: fiscal periods, an element a business has not started. */
export interface NodeProvider { readonly kind: KindId; readonly nodes: (dir: string, asOf: AsOf) => Effect.Effect<readonly NodeId[], IoError, Fs> }
export function provide(p: NodeProvider): void { return todo(); }
```

**Financial facts, dimensions and members (EE-290).** Kinds: `dimension` and `concept` as shipped definitions, `member` and the extension `element` as definitions a business makes with a person's `activate`, and `fact` with states asserted, confirmed, restated and retracted, where `assert` is anyone's, `confirm` and `retract` a person's, and `restate {value, why}` is held for a person when the scenario is actual. Edges: fact `on` each member, fact `on` its period, fact `instance-of` its concept, fact `cites` its source with a pin, section `binds` fact. Identity: `fact/<24 hex>` of concept, business, period, scenario, unit and the sorted dimension-to-member map, so a restated value is an event on the same fact, by the rule `packages/naive/src/core/signal-id.ts` already uses. One fact file holds many fact nodes through `Stored.parts`. The relate loop shortlists the business's members for a fact with no member on a dimension its concept is reported against, and that link is a `person` link. The `member` authority is enforced at the router for the first time, which EE-290 left not built.

**Fiscal calendar (EE-292).** Kinds: `fiscal-calendar`, one record on the definition machine whose activation is a `legal-or-terms` decision, and `period` with states future, open, closing and closed, where `open` and `closing` are timers at the computed start and end and `close` and `reopen {why}` are a person's. A `NodeProvider` computes the period nodes from the calendar, so nothing is stored, as EE-292 decided. A `period-open` guard on `fact.assert` and `fact.restate` for actual facts reads the period over `on`, and a person overrides with a reason, which is a restatement into a closed period and is kept on the stamp. A period is the `valid` interval of the facts in it, which is where application time meets the calendar.

**Documents (EE-298).** The `document` and `section` kinds of section 4, and the new document kinds and their sections as definitions in state proposed, which a release moves to active once every section binds to an existing record field, is written, or is a declared hole. A document's gap is the `gap` kind reused, its target the kind's required sections and its baseline the section nodes, so `Raise` on `contains` yields one `hole` cause per missing section and the phase gate reads those causes as it reads target gaps. A hole naming a record type that does not exist yet is an `instance-of` edge to a `def/record-type/<id>` in state proposed, so the need-now ranking can read it. One resolver turns `documents.json` sections into `binds` edges, called by `documents.ts`, the artifact lint, the Obsidian read-back and the graph.

## 10. The cache

Replay is a left fold, so `replay(xs ++ ys) = replay(ys, from: replay(xs))`. A checkpoint is the fold of a prefix, and the hash chain is its key: the prefix is unchanged if and only if the line at `upto` still has hash `head`. Three more things can change the answer, and each is in the checkpoint: the kind's table (`machine`), and the clock (`clock` and `next_timer`, between which no timer fires). Nothing else, because `step` is pure. None of this is built.

```ts
export interface Checkpoint<S extends string = string, D = unknown> {
  readonly node: NodeId;
  readonly machine: Sha;
  readonly upto: Seq;
  readonly head: Sha;
  readonly clock: Instant;
  readonly state: NodeState<S, D>;
  readonly next_timer: Instant | null;
}
export declare const stateOf: (dir: string, node: NodeId, asOf: AsOf) => Effect.Effect<Effective, IoError | ChainBroken, Fs>;
export declare const graphOf: (dir: string, asOf: AsOf) => Effect.Effect<ReadonlyMap<NodeId, Effective>, IoError | ChainBroken, Fs>;
/** Replays every node from its checkpoint, or with `full` from the first line, and reports every difference. */
export declare const checkState: (dir: string, opts: { readonly full: boolean }) => Effect.Effect<readonly { readonly node: NodeId; readonly cached: unknown; readonly replayed: unknown }[], IoError | ChainBroken, Fs>;
```

Checkpoints live in `.naive/graph/checkpoints.json`, a `derived` file in the data model, never routed, never synced, safe to delete. The router moves the touched nodes' checkpoints forward by one `step` inside the same lock as the append. A read at the head costs one hash comparison per node. A historical read starts from the newest periodic checkpoint at or before `known`, written every 500 lines of the counter, so an as-of read never replays the whole timeline. Effective state is cached per timeline head and recomputed only for the nodes downstream of a node whose own view changed, whole strongly connected components included.

Sync keeps working as it does. The host orders incoming lines and rechains them, and a checkpoint whose `head` no longer matches the line at `upto` is dropped, so a rechain invalidates exactly the suffix it changed. Two copies that each fired a legal act which is illegal in sequence produce an anomaly on replay, and `check-state` files it as a decision, as sync files a same-field conflict today.

The cache is proven equal to replay three ways: Lean proves `replay_append` and `checkpoint_sound` once for every table; `naive check state` replays from each checkpoint's `upto`, and `--full` from the first line, failing on any difference, which CI runs on the example ventures; and `stateOf` replays one node in every thousand from the first line and raises on a difference, at a rate the config sets, 0 to turn it off. Replay time is not measured, and no measurement exists: the example ventures are small, so a number from them would say nothing about a business with a year of lines. PR 12 ships the measurement on a generated venture of 100,000 lines.

```mermaid
flowchart TD
  subgraph J[Journals, one counter under one lock]
    P[provenance and workspace]
    R[workflow runs]
    JU[judge answers, now chained]
    DT[detector trials and experiments]
    DF[definitions ledger]
  end
  W[A write, a command, a run, a judge answer] --> RE[Router: agent reach]
  RE --> IN["intents: the events this write is (diff, plus the name the command gave)"]
  IN --> AD{"admit: row, guards, authority"}
  AD -- refuse --> XX[Nothing written. The reply names the rule and the command]
  AD -- hold --> DR[Draft node. A person's accept fires the same events as that person]
  AD -- pass --> GA[Gate and schema]
  GA --> AP[appendLine: seq, chain, events]
  AP --> P
  AP --> PJ[Projection fields written into the record: status, who, when]
  AP --> CP[Checkpoints of the touched nodes move forward by one step]
  AP --> TR[After the line: triggers and the relate loop, once per event hash]
  TR --> JD[Code shortlist, then one judge site]
  JD -- "auto edge" --> LK[link event]
  JD -- "person edge" --> QD[Open decision, one candidate per target]
  J --> S1["Stratum 1: own state of every NodeKind by replay (no edges read)"]
  CLK[Clock at read time] -. "timers the state names" .-> S1
  S1 --> S2["Stratum 2: derived kinds in `after` order, a DAG"]
  S2 --> S3["Stratum 3: causes and levels, least fixpoint of the Raise rules, cycles allowed"]
  ED[Edges: data-model refs, workflows, phases, catalogs, link events] --> S3
  S3 --> VW["Effective: stage, standing, causes, roots, level. Every surface is a view"]
  VW -. "GuardCtx.depends" .-> AD
```

## 11. The Lean plan

| File | Holds |
|---|---|
| `lean/Naive/Graph/Machine.lean` | `Table`, `Ev`, `step`, `replay`, `Table.WF`, and `absorbing_stays`, `only_person`, `party_only`, `observation_never_refused`, `refused_stays`, `replay_append`, `checkpoint_sound`, `clock_stable`, `never_widens_sound` |
| `lean/Naive/Graph/Causes.lean` | causes as a list sorted by key, so keys are unique, with `raise_sorted` and `clear_sorted` |
| `lean/Naive/Graph/Propagate.lean` | `propagate_fixpoint`, `propagate_least`, `propagate_order_free`, `propagate_terminates`, `roots_sound`, `sound_without_upstream`, `level_le_own`, `level_le_upstream_plus_slack`, over any node set, edge list and rule set of the `Raise` shape |
| `lean/Naive/Graph/Cache.lean` | the checkpoint's three keys as one soundness theorem over `machine`, `head` and the timer interval |
| `lean/Naive/Generated/Tables.lean` | one `Table` per registered kind, written by `scripts/graph-lean.ts` from `RegisteredKind.table`; `--check` fails when stale |
| `lean/Naive/Generated/Cases.lean` | every (state, event, principal, guard bits) of every kind run through the real TypeScript `step` and checked against the Lean `step` by `decide`; one generator replaces `element-cases.ts`, `worker-cases.ts` and `gap-cases.ts` |
| `lean/Naive/Workers.lean` | three corollaries keeping their shipped names: `ended_absorbing := absorbing_stays ..`, `only_person_activates := only_person ..`, `writes_never_widen := never_widens_sound ..` |
| `lean/Naive/Gaps.lean` | `only_person_leaves_open` and `target_changed_absorbing` as one-line corollaries |
| `lean/Naive/Elements.lean` | its twelve property names as corollaries of `Graph/Propagate.lean` instantiated at the `feeds` rule, losing its own cause list, transition and fixpoint; it is 1040 lines today |
| `lean/Naive/Subphases.lean` | unchanged until position becomes a derived kind in PR 14, then its walk theorems are restated over `derive` and the unlock theorems stay |

A kind added later gets every generic theorem by being registered, and writes Lean only for a property no other kind has. The merged files carry no `sorry`, as today. None of these files exists yet.

## 12. Behaviour changes awaiting Torian's decision

Each row is a change a founder would see. **Every one of them awaits Torian's decision**, and none is taken in the migration: the migration ships today's values unchanged, so a flip is its own commit with its own decision.

| # | Change | Why it arises | Kind |
|---|---|---|---|
| 1 | `bet.register`, `supersede` and `withdraw` go from refuse to hold, so a person may accept an agent's registration | no refuse rule applies: a bet has no proposed-and-recorded ask of its own the way a worker does | optional, awaiting Torian's decision |
| 2 | `goal.adopt` goes from hold to refuse, naming `naive goals status` | rule 3's `door-elsewhere`, since a goal's proposed state already records the ask | optional, awaiting Torian's decision |
| 3 | `version-scope.commit`, `ship` and `supersede` go from hold to refuse | the same rule, since a version scope has a proposed state | optional, awaiting Torian's decision |
| 4 | `decision.defer` and `decision.withdraw` become agent acts that hold as drafts; today only a person's command does them | they are rows in the table, so an agent can attempt them | optional, awaiting Torian's decision |
| 5 | An element can be retired for the first time, by a person's entry in `operations/element-owners.json` with a reason | today `retired` has no event source and is never derived | new capability, awaiting Torian's decision |
| 6 | `.naive/judge-answers.jsonl` gets a hash chain, and a hand-edited judge log then fails `check-timeline` | the graph trusts only chained sources, and run proof already cites judge lines by hash | forced by the design, awaiting Torian's decision |
| 7 | `knowledge/freshness.jsonl` is deleted, and `revalidate` and `verify` become provenance activities | it was unchained and it logged the phase a second time | forced by the design, awaiting Torian's decision |
| 8 | A decision's `versions[]` stops growing; history comes from provenance and blobs, as it already does for goals | two histories need a rule for which wins | forced by the design; whether to keep reading the frozen array is itself awaiting Torian's decision |
| 9 | `member.add`, `remap` and `retire`, and `document.approve`, are enforced at the router for the first time | EE-290 and EE-218 left the rule unenforced at the write | forced by having one authority point, awaiting Torian's decision |
| 10 | A status move with no row is refused for a person too | nobody breaks a machine; the migration ships the 40 unmachined enums as permissive kinds, so this bites only as each is tightened | per function, one at a time, each awaiting Torian's decision |
| 11 | An unverified person's person-only act becomes one setting, `authority.unverified`, on by default and off in hosted mode | one door reads the actor, so the question is asked once | forced by the design, awaiting Torian's decision |
| 12 | Two agents claiming one handoff race on the timeline tip, and the loser is refused by the machine with a different message | the claim check generalizes to every kind | forced by the design, same outcome, awaiting Torian's decision |

## 13. The PR sequence

Each PR is one verifiable unit. Each migration moves its callers and deletes the old path in the same PR. Lean moves with the TypeScript it models. The docs a change owes ship in the same PR. Only PR 0 is being written now; PRs 1 to 19 are not built.

| # | PR | Adds | Deletes | Check |
|---|---|---|---|---|
| 0 | `docs(design): EE-300 the venture graph` | this design, the decision, the mermaid diagrams | nothing | `check-docs-claims.ts` |
| 1 | `refactor(core): one field path grammar` | `a[].b` with `a[key].b`, one parser, documents and element homes on it | the `a.b` readers in documents and element homes | `check-documents-test`, `check-elements-test` |
| 2 | `refactor(engine): one document to record resolver` | one resolver called by documents, the artifact lint, the read-back and the graph | `documentSources` globbing in `element-graph.ts` | `element-graph-test`, `documents-test` |
| 3 | `feat(graph): the machine` | `machine.ts`, `Graph/Machine.lean`, `Graph/Causes.lean`, `scripts/graph-lean.ts`, the cases generator, `kindProblems`; no caller | nothing | `machine-test`, `lake build`, `graph-lean.ts --check` |
| 4 | `refactor(workers): the worker kind` | `engine/kinds/worker.ts` | `worker-state.ts`, `worker-cases.ts`, the table half of `Workers.lean` | `workers-test` and `worker-state-test` rewritten on the kind, `lake build` |
| 5 | `refactor(gap): the gap kind` | gap on the table, evidence as a reaction, `differed` in its data | `gap-state.ts`'s transition and `stateOf`, `gap-cases.ts`, `Gaps.lean`'s bodies, the dead `superseded` event | `gap-test`, `gap-phase-test` unchanged, plus a new case where a gap differs twice |
| 6 | `feat(timeline): one counter, one lock` | `events` on provenance lines, the journal registry, `appendLine`, `reserve`, decode of old lines through blobs, `baseline`, `check-timeline.ts` | nothing | every example venture's old logs decode to the states its records claim; a crash test that repairs the counter from the journals' tails |
| 7 | `feat(router): one authority point` | `admit`, `admitWrite`, `naive authority`, `check-authority.ts`, `AUTHORITY.md` with a `--check`; worker and target part first | the router's worker hook, `targetWriteRefusal`, `router/target.ts` | `target-test`, `workers-test` unchanged |
| 8 | `refactor(strategy): goal, bet and pre-registration` | three kinds with their `fields` rules | `LIFECYCLE` twice, `NEXT`, `goalWriteRefusal`, `goalSettles`, `betWriteRefusal`, `preRegistrationRefusal`, `router/bets.ts`, `router/pre-registration.ts` | `goal-ledger-test`, `bets-test`, `pre-registration-test` unchanged, plus a test that a status-keeping write fires `amend` and no lifecycle event |
| 9 | `refactor(router): decision, candidate, version scope, handoff, draft` | five kinds, candidates as part nodes, the draft kind with `accept` | the inline `settles` rule, `versionScopeCommits`, `handoffWriteRefusal`; `check-authority` now passes with an empty allow list | `decision-candidates-test`, `version-scope-test`, `handoff-claim-test` unchanged |
| 10 | `feat(graph): stored status is a projection` | `Stored.write` applied by the router, `check-state` in `naive check`, migration `decision-versions-to-timeline` | `versions[]` appending and its snapshot code | `check-state` on the three example ventures; a broken-copy test where a hand edit of a goal's status fails; `upgrades-test` |
| 11 | `feat(graph): timers` | time box, worker expiry, decision due and resume, phase as a venture kind, migration `freshness-log-to-timeline` | `knowledge/freshness.jsonl` and its writer, `boxState`'s clock branches, the second phase log | `freshness-test`, `time-box-exit-test`, `lifecycle-test` unchanged |
| 12 | `perf(graph): checkpoints` | `stateOf`, `graphOf`, periodic checkpoints every 500 lines, `check-state --full`, sampled replay, `Graph/Cache.lean`, the measurement on a generated venture of 100,000 lines | nothing | `lake build`, verify at 50 seeded cuts, the benchmark reported in the PR with what limits it |
| 13 | `refactor(graph): propagation and the element` | `propagate.ts`, `EDGE_RULES`, `Graph/Propagate.lean`, the element kind; runs, judge answers, ledgers and experiments as journals | `transition`, `replay`, `propagate` and `whatIf` in `element-state.ts`, `evidenceOf`, `element-cases.ts`, `Elements.lean`'s bodies | a differential run of the old `effectsOf` against the new on every example venture and 10,000 generated graphs, linked from the PR, then `element-effects-test` unchanged |
| 14 | `refactor(engine): one edge list, one stage map` | edges from data-model refs, workflows, phases, catalogs and link events; derived kinds for prerequisites, position and capabilities; `stageOf` everywhere | `DERIVATION`, `SPEC_TYPES`, the docket's render map and `firmness`, the walk in `position.ts` | `check-derivation-test`, `position-test`, `capability-lock-test` unchanged, `Subphases.lean` restated |
| 15 | `feat(definitions): the definition ledger` | the definition kind, `packages/naive/definitions.jsonl`, `scripts/definitions-ledger.ts` with `--check` and the no-silent-retire rule, `framework-upgraded`, `instance-of` guards | the ontology's private scope and noun statuses, mapped onto the one machine | `definitions-ledger.ts --check`; a test that removing an active catalog id fails; `upgrades-test` |
| 16 | `feat(graph): every status has a kind` | `scripts/kinds-from-schemas.ts` drafts a permissive kind per unmachined status enum, with a reviewed stage per status | nothing | `check-graph.ts` fails on a schema with a status and no kind |
| 17 | `feat(graph): the relate loop` | `Relator`, `relate.questions.json`, detector `relate`, the `link` column, `relate` on the trigger queue | the private loops in `decision-duplicates.ts` and `spend-match.ts` | their two tests rewritten on `relate`, `check-judges` |
| 18 | `feat(documents): documents and sections as nodes` | the document and section kinds, document gaps as the gap kind over `contains` | `documentLadderErrors` as a separate rule | `check-documents-test`, `documents-test` rendering every kind identically |
| 19 | `feat(finance): facts, members and periods` | fact, member, dimension and concept kinds, `factKey`, the `on` edge (with EE-290); the period provider and the `period-open` guard (with EE-292) | nothing | the coaching and Steadfast examples' facts replay to their files |

PRs 1 and 2 come first because they remove two duplications that need no new interface, so everything after builds on a smaller base. PR 3 is the scaffold with no caller. PRs 4 and 5 prove the interface on the two machines that already have Lean models, before anything touches the router. PR 16 is a generator and not forty hand-written machines: a permissive kind, every move allowed and anyone may fire it, changes no behaviour, puts every record on the graph, and makes tightening any one of them a data change. The order from 13 on can move: 15 and 16 depend only on 3 and 6, and 19 waits on its siblings.

The 13 duplications of section 1 land as follows. Four machine shapes: PRs 3 to 9 and 13. Stored against derived: PR 10. Person-only written seven times: PRs 7 to 9. Two status vocabularies: PR 14. Retired three ways: PR 15. Decision history twice: PR 10. The phase logged twice and staleness three ways: PRs 11 and 13. Unchained logs: PRs 6 and 13. Two document resolutions: PR 2. Two field path grammars: PR 1. Transaction time only: PRs 6 and 19. Effects drop roles: PR 13.

## 14. How the design was chosen

Two full design candidates were written against the same ground truth and the same 14 open questions, and compared on seven criteria: one interface for all 21 lifecycles, replay with a provably correct cache, propagation that terminates on cycles, authority as one table, definitions as stateful nodes, the relate loop with its sibling hooks, and the smallest API with incremental PRs. The second scored higher, and this design is that one with five grafts from the first: the four named refuse rules and the full authority table, decision candidates as part nodes, `merge` kept as an act so `status === "decided"` keeps its meaning, gap evidence as a replay reaction rather than a write on a read, and periodic checkpoints for historical reads. Two repairs came out of the comparison and are in the design above: injectivity restricted to the acts a record write can carry, because an unrestricted rule is broken by the worker's own table, and `merge` left off the status enum, because 62 comparisons with `"decided"` in 29 non-test files under `packages/naive/src` would otherwise stop reading a merged decision as decided.

Three alternatives were considered and rejected. Two machine flavours, a table kind and a reducer kind, were rejected because the reducer flavour would exempt the element, freshness and document machines from the one interpreter and the generated Lean, which is the special case the whole exercise is meant to remove, and it is why `Elements.lean` is 1040 lines today. Many logs merged on their own `at` stamps were rejected because `at` is a wall clock each log stamps under its own lock, so a line can arrive later with an earlier `at` and a tip-keyed cache would be silently wrong. A per-edge union of propagation rule shapes was rejected because monotonicity would then hold by a side condition someone has to remember, rather than by the shape of the only rule that can be written.

## 15. What is least sure

1. **Decoding events from a diff for the decision kind.** With candidates moved to part nodes the decision keeps seven acts, and the only pair sharing a status move is `reopen` against a rollback, which this design folds into `decide` with a version in the payload. The command already names the event in every path the CLI drives, and `kindProblems` fails a kind where two record-carried acts share a status pair with no name to tell them apart, so the risk is a caller that writes a record directly without a name. PR 9 will show it.
2. **One counter against append throughput.** `reserve` keeps a judge call off the record-write path, but a worker writing many records in one run still serializes on the counter. The measurement in PR 12 should report append latency under two concurrent writers, not only read time.
3. **Gap evidence as a reaction.** Firing it during replay means the reading has to be computable at each past point from blobs, which `readAsOf` supports but which costs a blob read per baseline record per reaction. Bounding the reaction to lines whose subject is the target part or a cited baseline record keeps it small on the examples; a business with a large target may need its own checkpoint.
4. **`Raise` may be too narrow.** `requires` wants "down while the dependency's stage is not done", which fits, but the capability lock and the phase gate both want "refuse an action", which is a guard reading `depends` rather than a cause. If a future rule needs to read a dependency's own causes rather than its standing, `Raise` has nowhere to put it, and widening it is where monotonicity would be lost.
5. **Permissive kinds for the 40 unmachined enums.** They change no behaviour, which is their virtue and their weakness: a permissive table proves nothing, and nothing forces anyone to tighten one. PR 16 should ship the list as an open decision per function, not as a backlog file.
