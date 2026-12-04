# A venture in a box

Date: 2026-12-03. Decision: EE-301.

Torian, 2026-12-03: "all of our documentation needs to be updated for Naive. 'A Venture in a Box' is a near perfect descriptor." Earlier the same day, about the stateful graph: "it IS WHAT NAIVE IS. It is the whole product."

This document says what Naive is, before saying how it is built. It is the top-level frame for every other description in `docs/design/`, and it is where the READMEs and `AGENTS.md` take their order from. The architecture description, `docs/design/ARCHITECTURE_2026-11-28.md`, still holds: it describes the same system from eight viewpoints, after ISO/IEC/IEEE 42010:2022. This document sits above it and says what the eight views are views of.

Every claim about the system names the file it was read from, at origin/main `fe3c97ec`. Anything the code does not do says "not built" in the sentence that mentions it.

## Contents

- [What Naive is](#what-naive-is)
- [The object graph](#the-object-graph)
- [One event stream](#one-event-stream)
- [The seven points](#the-seven-points)
- [How the four layers map onto it](#how-the-four-layers-map-onto-it)
- [What has a lifecycle today](#what-has-a-lifecycle-today)
- [What is built and what is not](#what-is-built-and-what-is-not)
- [How this fits what was already written](#how-this-fits-what-was-already-written)

## What Naive is

**Naive is a venture in a box: one live model of a business, in which everything the business is and does is a stateful object in one graph.**

A business is not a folder of documents with some automation over it. It is a thing with parts, and each part is either there or not there, working or not working, feeding something else or starved. Naive holds that whole thing as objects with state, in one graph, and every tool it offers is a view of that graph.

"Composable ERP built on a version-controlled record store, with digital workers" stays true, and so do the four layers in `docs/design/TOP_DOWN_REORGANIZATION_2026-11-30.md`. Those say how the box is built. "A venture in a box" says what it is. Naive is still a venture development framework (EE-024); the descriptor leads and the genus follows.

## The object graph

The business is the root. Inside it are the 13 functions of `packages/naive/src/functions/departments.json`, each broken into APQC elements, and around the elements the objects that perform them, record them, read them and answer for them. A workflow is a file under `packages/naive/src/functions/<id>/workflows/`.

```mermaid
flowchart TB
  BIZ["Business: the root object<br/>phase stored, position derived"]
  BIZ --> FN["Function, 13 of them"]
  FN --> EL["APQC element<br/>category, process group, process, activity, task<br/>definition from the PCF, state and level per business"]
  EL -. feeds .-> EL

  WF["Workflow"] -- performs --> EL
  WF -- writes --> RT["Route"]
  WF -- reads --> RT
  RT -- resolves --> RTY["Record type, 218 in the data model"]
  RTY --> REC["Record, a file in the business folder"]

  DOC["Document kind, 54 of them"] -- reads --> RTY
  DOC --> SEC["Section: bound, written or a hole"]
  SEC --> DEL["Document element, one home per element"]

  DEC["Decision"] -. settles .-> REC
  GOA["Goal"] --> REQ["Requirement"] --> CAP["Product capability"]
  BET["Bet"] -. premise of .-> BET
  TGT["Target part"] -- compared with evidence --> GAP["Gap"]

  ROL["Role"] -- RACI --> EL
  WKR["Worker: one role deployed"] -- holds --> ROL
  TEA["Team"] -- seats --> WKR
  WKR -- acts through --> WF
```

Six of those node kinds are already nodes in the one graph the code builds, `packages/naive/src/engine/element-graph.ts`: element, workflow, route, record type, document and role, with `contains`, `belongs-to`, `performs`, `writes`, `reads`, `listens`, `resolves`, `feeds`, `raci`, `produces` and a derived `depends-on`. The rest of the kinds in the diagram are objects in the code and in the data model, with their own state, but they are not nodes of that graph yet.

## One event stream

State is not a field somebody remembers to set. It is what the business's own logs say happened, replayed.

```mermaid
flowchart LR
  subgraph SRC["What the business records"]
    PRV["provenance.jsonl<br/>every write, hash chained"]
    BLB[".naive/blobs/<br/>record bytes by sha256"]
    RUN[".naive/workflow-runs.jsonl<br/>every run, hash chained"]
    FRS["knowledge/freshness.jsonl<br/>revalidate, verify, phase"]
    DCS["decisions/*.decision.json<br/>a person's answers"]
    CLK["clock.ts<br/>business time, NAIVE_NOW"]
  end

  PRV --> RPL["replay"]
  RUN --> RPL
  FRS --> RPL
  DCS --> RPL
  CLK --> RPL
  BLB --> ASOF["readAsOf: a record as it was at t"]
  ASOF --> RPL

  RPL --> ELS["Element state<br/>absent, started, operating, degraded, retired"]
  RPL --> POS["Position<br/>which subphases are active"]
  RPL --> GPS["Gap state"]
  ELS --> LVL["Capability level, 0 to 3"]
  ELS --> PRP["propagate along feeds<br/>a weak upstream degrades what it feeds"]
  POS --> UNL["Capabilities unlocked<br/>and the router's route lock"]
```

The logs are real and most of them are chained: provenance (`packages/naive/src/core/provenance.ts`), the run log (`packages/naive/src/platform/run-chain.ts`), detection ledgers, recipe experiments and traces. The blob store keyed by each provenance line's `sha256` (`packages/naive/src/core/blobs.ts`) is what makes `readAsOf` possible (`packages/naive/src/store/as-of.ts`). Judge answers, the freshness log, lint findings and telemetry are plain appends and are not chained.

One replay over one timeline, for every node kind at once, is **not built**. Each kind replays its own sources in its own code.

## The seven points

### 1. The business is the root object

A business is `venture.json` plus the folder around it, and a business holds businesses as a folder holds projects (`packages/naive/src/core/scope.ts`). Its position, which subphases are active and blocked and exited and what that unlocks, is computed on every read from the records and never stored (`packages/naive/src/engine/position.ts`), so it cannot drift from them. Its phase is still a stored field in `venture.json` that a person moves with `naive phase` or `naive phase recycle` (`packages/naive/src/engine/lifecycle.ts`), and the move is refused until the gate, the run proofs and the blocking gaps allow it.

### 2. Inside it, the 13 functions and their APQC elements

The 13 functions are `packages/naive/src/functions/departments.json`, and each one is an APQC category. Under it sit process groups, processes, activities and tasks: 2017 elements in `packages/naive/src/functions/pcf.json`, each with APQC's own name and hierarchy id. That is the definition half, the Process Classification Framework's prose encoded as data that code reads.

Beside the definition, each element has a state **for this business**: absent, started, operating, degraded with its causes, or retired, and a capability level from 0 to 3 after ISO/IEC 33020 (`packages/naive/src/engine/element-state.ts`). The state is derived, never stored: `packages/naive/src/engine/element-effects.ts` replays the business's provenance writes, its finished and failed runs, its overdue schedules, its stale records and its blocked prerequisites. `naive effects --at <iso>` reads it as of a date.

### 3. Around the elements, objects that each have a statechart

Workflows perform elements and write routes. Records are what routes resolve to. Documents are built from records, section by section, each section bound to a field, written by a person or left as a named hole (`packages/naive/src/functions/documents.json`, EE-282), with one home per document element (`packages/naive/src/functions/strategy/elements.json`, EE-283, strategy only so far). Decisions, goals, bets, pre-registrations, target parts and gaps, workers and teams each have their own machine. The table below lists every one of them with where it lives and what shape it is.

Dimensions and members, and facts as concept, members, period and unit, are **not built**: no such record type exists in `packages/naive/src/records/`.

### 4. One event stream drives it all

See [One event stream](#one-event-stream). Every write goes through the router and appends a provenance line with the bytes' hash and the bytes in the blob store (`packages/naive/src/router/router.ts`), every run appends a chained line, every decision is itself a record and so leaves provenance lines, and business time comes from one clock (`packages/naive/src/platform/clock.ts`). What is built is per kind: element state replays, position replays checkpoints, gap state replays a decision then the evidence. Asking what the whole business looked like on a date is **not built**; `readAsOf` answers for one record and `naive effects --at` for the elements.

### 5. Edges carry state

An edge is not only a reference. A record written moves its element from absent toward operating. A failing or absent upstream element degrades every element it feeds, naming the root cause, and caps that element's level at the weakest upstream level plus one, repeated to a fixpoint so cycles terminate (`propagate` in `packages/naive/src/engine/element-state.ts`). A blocked prerequisite degrades the element whose workflow is blocked. A changed dependency marks dependents stale. A subphase exit unlocks capabilities, and a capability that is locked refuses writes on the routes it covers (`packages/naive/src/engine/capabilities.ts`).

Most edges still carry nothing. The data model's 247 `refs` across 218 record types are checked for existence only. Document bindings, role RACI, bet premises and the derivation chain report a broken reference and move no state. The one propagating graph sees elements alone: `effectsGraph` in `packages/naive/src/engine/element-effects.ts` rebuilds the graph with its roles and documents removed. A relate loop that notices a new entry and places it among elements, dimensions and documents is **not built**.

### 6. Authority is part of the model

Some transitions are a person's: decide, accept, register, activate, commit, confirm, resolve, recycle. An agent does the rest, under the gate, and its write is either refused or held as a draft for a person to accept (`packages/naive/src/engine/gate.ts`, `packages/naive/src/engine/gate-drafts.ts`). Authority is enforced today, and it is enforced in several places rather than one: there are seven separate refusal functions for "only a person may", in `packages/naive/src/engine/goals.ts`, `bets.ts`, `pre-registration.ts`, `target-parts.ts`, `version-scopes.ts`, `packages/naive/src/router/handoff-claim.ts` and `packages/naive/src/engine/agents/worker-state.ts`, plus the decision rule inline in `packages/naive/src/router/router.ts`. Some refuse and some hold. Authority as data on each machine, the way `worker-state.ts` marks activate and resume as a person's, is **not built** for the other kinds.

### 7. Every surface is a view of the one graph

The CLI (`packages/naive/src/interfaces/cli/`), the MCP server (`packages/naive/src/interfaces/mcp/`), the local HTTP API with its generated OpenAPI document (`packages/naive/src/interfaces/api/`) and the Obsidian mirror (`packages/naive/src/interfaces/harness/obsidian.ts`) all run over one router, so each one meets the same gate, the same one-writer rule and the same provenance. Saved views (`packages/naive/src/records/saved-view.schema.json`) are declarative views over one record type, never code. An app that embeds Naive, today Mentura, is outside this repository and reaches the same router through the package. Under all of them is the version-controlled record store. A data room is **not built**: `data-room` is one kind of fundraising material in `packages/naive/src/records/raise.schema.json`, not a surface.

## How the four layers map onto it

The four layers of `docs/design/TOP_DOWN_REORGANIZATION_2026-11-30.md` are how the box is built, and every source file's layer is data in `scripts/layers.json`, checked by `node scripts/layer-rules.ts`.

| Layer | What it is | What it is in the box |
| --- | --- | --- |
| A, the version-controlled record store platform | `core`, `records`, `store`, `platform`, `packages/naive/src/router/router.ts` itself, and `packages/naive/src/interfaces/api`, which is layer A although it sits under `interfaces` | The substrate under the graph: node identity (a record's path and route), the event streams, the blob store, the write path, the gate, sync and the HTTP API. It knows nothing of functions or phases. |
| B, the Naive framework | `engine`, `phases`, `functions`, `roles`, `terms`, `checks`, the rest of `router`, and `frameworks` | The graph itself: what the node kinds are, what their machines are, what the edges are and what they propagate. Every machine in the table below is here. |
| C, the harnesses | the rest of `interfaces` | The views: CLI, MCP, Obsidian, the harness adapters. |
| D, the agents | `agents/`, and the function agents, leads and digital workers the engine derives | The workers acting in the graph, under the authority the gate enforces. |

A imports only A, B imports A and B, C and D import any layer.

## What has a lifecycle today

Twenty-one node kinds have a lifecycle, in four different shapes, and no two modules share one. Four of them have a Lean model of the machine itself.

The shapes:

- **A. Total transition over a tagged union, state replayed from events.** The state is never stored and cannot drift.
- **B. Total `transition(from, event, actor)` returning `{ to, refused }`.** The actor is part of the machine.
- **C. Adjacency table `Record<Status, Status[]>` with the status stored on the record and a write rule that refuses a bad move.** The three instances disagree on whether a status may move to itself.
- **D. No table at all.** A stored enum checked where it is used, or a label derived by a chain of conditionals.

| # | Node kind | Where the machine lives | Shape | Stored or derived | Lean |
| --- | --- | --- | --- | --- | --- |
| 1 | APQC element | `packages/naive/src/engine/element-state.ts` | A | Derived, replayed by `element-effects.ts` | `packages/naive/lean/Naive/Elements.lean` |
| 2 | Digital worker | `packages/naive/src/engine/agents/worker-state.ts` | B | Stored, `status` on the worker record | `packages/naive/lean/Naive/Workers.lean` |
| 3 | Target gap | `packages/naive/src/engine/gap-state.ts` | B | Derived from the decision then the evidence | `packages/naive/lean/Naive/Gaps.lean` |
| 4 | Subphase and position | `packages/naive/src/engine/position.ts` | A, as a walk over checkpoint verdicts | Derived, nothing stored | `packages/naive/lean/Naive/Subphases.lean` |
| 5 | Capability lock | `packages/naive/src/engine/capabilities.ts` | Derived from position | Derived | Covered by the unlock theorems in `packages/naive/lean/Naive/Subphases.lean` |
| 6 | Goal | `packages/naive/src/engine/goals.ts` | C | Stored | none |
| 7 | Bet | `packages/naive/src/engine/bets.ts` | C | Stored | none |
| 8 | Pre-registration | `packages/naive/src/engine/pre-registration.ts` | C | Stored | none |
| 9 | Decision | `packages/naive/src/engine/decisions.ts` | D, a stored status plus a derived render and a derived firmness | Stored, with its own `versions[]` beside provenance | none |
| 10 | Time box | `packages/naive/src/engine/time-box-exit.ts` | D | Stored status plus a state derived from the clock and the exit criteria | none |
| 11 | Version scope | `packages/naive/src/engine/version-scopes.ts` | D, only a changed commitment field is detected | Stored | none |
| 12 | Handoff | `packages/naive/src/router/handoff-claim.ts` | D, the rules are prose strings in the refusal | Stored | none |
| 13 | Target part | `packages/naive/src/engine/target-parts.ts` | D, proposed or accepted read from the presence of `accepted_by` | Stored as fields, no status | none |
| 14 | Freshness | `packages/naive/src/engine/freshness.ts` | D | Derived from the clock, the profiles and the freshness log | none |
| 15 | Phase | `packages/naive/src/engine/lifecycle.ts` | D | Stored in `venture.json`, and logged twice | none |
| 16 | Workflow prerequisites | `packages/naive/src/engine/prerequisites.ts` | D, met or missing, fails closed | Derived | none |
| 17 | Recipe experiment | `packages/naive/src/router/recipes.ts` | D | Chained experiment log, verdict derived | `packages/naive/lean/Naive/Recipes.lean`, which proves as-of and scoring properties, not a transition table |
| 18 | Signal | `packages/naive/src/engine/signals/render.ts` | D | Derived by the render over the signal library | `packages/naive/lean/Naive/Signals.lean`, which proves noise, withdrawal and idempotence, not a transition table |
| 19 | Held draft | `packages/naive/src/engine/gate-drafts.ts` | D | Stored as files in `_drafts/` with a `.gate` sidecar | none |
| 20 | Workflow run and its proof | `packages/naive/src/engine/due.ts`, `packages/naive/src/engine/run-proof.ts` | D | Run log stored and chained, every verdict derived | none |
| 21 | Meeting | `packages/naive/src/records/meeting.schema.json` | D | Stored | none |

Beyond those, 55 of the 199 schemas in `packages/naive/src/records/` carry a `status` with no machine at all: the enum is in the schema and the moves are unchecked. Definitions mostly have no lifecycle: an ontology noun, a catalog scope, a framework, a kit and a standard each have one, while document kinds, sections, element registries, workflows, record types and roles exist in a file or they do not.

## What is built and what is not

Built today, and worth saying plainly because the READMEs have not said it: the graph of elements, workflows, routes, record types, documents and roles; element state replayed from the business's own logs with propagation along `feeds` to a fixpoint; position, capabilities and the router's route lock; the gate and the person-only transitions; the chained event logs and the blob store that makes `readAsOf` work; and every surface running over one router.

Not built:

- One node interface. Each kind's machine is written in its own shape, and shape D is most of them.
- One replay over one timeline. Each kind replays its own sources, and there is no as-of view of the whole business.
- One vocabulary of meta-states. `SPEC_TYPES` in `packages/naive/src/checks/check-derivation.ts` maps statuses to four stages and the docket's render maps decision status to eight labels, and neither knows the other.
- Propagation on most edges. The one propagating graph drops roles and documents.
- Anything that notices a new entry and relates it to what is already there.
- Dimensions, members and facts as node kinds.
- A lifecycle for definitions: proposed, active and deprecated for a document kind, an element, a workflow, a record type or a role.

The work that unifies these is the venture graph design, EE-300, in design now and not yet an entry in `docs/decisions/decisions.json`. Nothing in that design is built, and nothing in this document describes it as built.

## How this fits what was already written

- `docs/design/ARCHITECTURE_2026-11-28.md` is the architecture description after ISO/IEC/IEEE 42010:2022. Its eight viewpoints are views of this graph; read this document first for what the system is, and that one for how each concern is met and which code governs it.
- `docs/design/TOP_DOWN_REORGANIZATION_2026-11-30.md` and `docs/design/LAYER_INVENTORY_2026-11-30.md` give the four layers. They are how the box is built, not what it is.
- `docs/design/SYSTEMS_AS_VIEWS_2026-11-30.md` already said that each of Naive's systems is a view rather than a silo. This document names the thing they are views of.
- `docs/design/PHASES_SUBPHASES_AND_PLAYBOOKS_2026-11-30.md` and `docs/design/MAKERS_TARGET_BASELINE_GAP_2026-11-29.md` describe two of the machines in the table, the business's position and the target-to-baseline gap.
- EE-024 names the genus: Naive is a venture development framework. "A venture in a box" is the descriptor that leads, and the genus follows it.
