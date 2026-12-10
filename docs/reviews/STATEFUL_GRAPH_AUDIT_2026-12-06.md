---
type: audit
source: tchjhnsn/naive main 4e3f6d6, read 2026-12-06; extends section 3.3.1 of naive-design/PLUGIN_SETUP_AND_BUSINESS_FOLDER_2026-12-06.md
created: 2026-12-06T22:05:00Z
ai-model: claude-opus-5-5
tags: [naive, venture-graph, EE-300, statecharts, audit]
---

# Stateful graph audit of Naive

Rule (Torian, 2026-12-06): everything in Naive is a stateful object on the venture graph machine (`packages/naive/src/platform/graph/machine.ts`), with its own statechart, driven by the one event stream. Anything that is not gets audited for why.

Rerun the inventory with `node stateful-graph-audit.ts <naive checkout>` (beside this file). Its output is `stateful-graph-audit-2026-12-06.tsv`.

## 1. The answer

| Measure | Count | How measured |
|---|---|---|
| Node kinds on the machine | 3: worker, target part, gap | `packages/naive/src/engine/kinds/` |
| Kinds in the runtime registry (`kinds()`) | 2: worker, target part | `engine/agents/workers.ts:830-831` registers only these. Gap is tabled and in Lean, but `kinds()` does not hold it |
| Status-like fields in record schemas | 79, in 65 schemas | the script |
| Of those, driven by the machine | 1 (worker `status`) | the script |
| Hand-written lifecycles off the machine | 18 | section 3 |
| Element graph node kinds | 13 | `engine/element-graph.ts:131-143` |
| Of those, nodes on the machine | 1 (worker) | |
| Edge propagation (`propagate.ts`) | not built | SYNTHESIS row; no file in `platform/graph/` |
| One replay over every node, checkpoint cache | not built | `platform/graph/README.md` |
| Files that compare a decision's status with `"decided"` | 30 | grep, non-test |

So Naive today is three machines on the one interpreter, eighteen statecharts written by hand beside it, and about seventy status fields that any write may set to any value. The interpreter, the timeline counter and the door (`admit`) are real. The graph that propagates state over edges is not.

## 2. What is on the machine today, drawn from the code

Worker (`engine/kinds/worker.ts:105-110`):

```mermaid
stateDiagram-v2
  [*] --> Proposed: propose
  Proposed --> Active: activate (person only)
  Active --> Suspended: suspend
  Suspended --> Active: resume (person only)
  Proposed --> Ended: end or expire
  Active --> Ended: end or expire
  Suspended --> Ended: end or expire
  Ended --> [*]
```

Gap (`engine/kinds/gap.ts:75-79`):

```mermaid
stateDiagram-v2
  [*] --> Unread
  Unread --> Met: evidence matches
  Unread --> Open: evidence differs
  Met --> Open: evidence differs
  Open --> ChangingThing: person decides change the thing
  Open --> TargetChanged: person decides change the target [has reason]
  ChangingThing --> Met: evidence matches
  TargetChanged --> [*]
```

Target part (`engine/kinds/target-part.ts:62-65`):

```mermaid
stateDiagram-v2
  [*] --> Proposed: add
  Proposed --> Accepted: accept (person only)
  Accepted --> Accepted: amend
  Accepted --> [*]: remove
```

## 3. Lifecycles written by hand, off the machine

These already have rules. Each one is a port onto a table, not a design from scratch.

| Object | Where the rules live | States | Lean today | Why not a node | Rank |
|---|---|---|---|---|---|
| Decision | `engine/decisions.ts`, the router's merge, withdraw and reopen | open, decided, deferred, withdrawn (+ reopened as an array) | none | predates EE-300; 30 readers compare `"decided"` | 1 |
| Business (venture) phase | `engine/lifecycle.ts` advance and recycle | discovery, validation, beachhead, scale, platform | none | the root object is a JSON field; `venture.status` (active, paused, closed, archived) has no rules at all | 2 |
| Element | `engine/element-state.ts:77` | absent, started, operating, degraded, retired | `Elements.lean`, 1040 lines | own interpreter; SYNTHESIS splits degraded causes into standing, not done | 3 |
| Goal | `engine/goals.ts:62` LIFECYCLE | proposed, active, met, missed, dropped, superseded | none | a hand table checked in the router | 4 |
| Bet | `engine/bets.ts:52` LIFECYCLE | proposed, registered, supported, weakened, refuted, superseded, withdrawn | none | same | 4 |
| Pre-registration | `engine/pre-registration.ts`, `router/pre-registration.ts` | draft, registered, judged, superseded, withdrawn | none | a refusal function, no table | 4 |
| Version scope | `engine/version-scopes.ts` | proposed, committed, shipped, superseded | none | a hold rule, no table | 4 |
| Document rung | `engine/render-document.ts`, artifact `approved_by` | none stored | none | catalog kind only (decided next, 3.3) | 5 |
| Role | `role.json` status | temporary, durable (no proposed, no retired) | none | function agents are derived by `functionAgent`, not roles (decided, 3.3) | 6 |
| Workflow | `engine/due.ts:84`, `prerequisites.ts`, run log | due, not-due, on-request, blocked; runs are lines | none | worked out per call | 7 |
| Subphase | `engine/position.ts:70` | not-started, blocked, active, exited | `Subphases.lean` | derived walk, own Lean | 8 |
| Capability | `engine/capabilities.ts:86` | locked, unlocked | none | derived from position | 8 |
| Time box | `engine/time-box-exit.ts:55` | waiting, open, met, ended, closed, cancelled | none | derived `boxState` | 9 |
| Freshness | `engine/freshness.ts` | fresh, stale, expired, live hole | none | a flag on a read, belongs to the record's standing | 9 |
| Handoff | `router/handoff-claim.ts` | draft, ready, in-progress, escalated, done | none | claim rule only | 9 |
| Meeting | meeting engine, `meeting.schema.json` | planned, open, closed, abandoned; agenda items pending, done, skipped, handed-off | none | no table | 9 |
| Sandbox | `engine/agents/openshell-bridge.ts:60` | none, running, stopped, deleted | none | reads the worker table; its own state in a jsonl | 10 |
| Sync link | `engine/sync.ts:62` | in `.naive/sync.json` | none | not a record | 10 |
| Recipe | `router/recipes.ts` | candidate, kept (held), live, discarded | `Recipes.lean` (other properties) | experiment log only | 10 |

## 4. Record status fields with no rules at all

A write may move any of these to any value. Each needs a table, and for most of them the table is short. Grouped by the function that owns them.

| Function | Records and their status values |
|---|---|
| Strategy | strategic initiative (proposed, active, done, dropped) and its milestones (planned, reached, missed, dropped); founder idea (open, in-venture, shelved, dropped); problem forms (open, target, parked, dropped); validation plan assumptions (open, passed, failed, dropped); lead plan bets (proposed, active, done, dropped) |
| Products | product (idea, building, live, retired); capability (live, building, retired); bug (open, in-progress, fixed, wont-fix, duplicate); requirement (active, deleted) |
| Marketing and sales | account (prospect, active, paused, closed); service offer (draft, offered, retired); sitemap draft copy (draft, ready, published); engagement (proposed, active, paused, closed, cancelled) with deliverables and changes |
| Customer service | support case (new, open, waiting-on-customer, resolved, closed) |
| Finance and capital | raise (planned, open, closed, abandoned) with materials and targets; deal (sourced to passed); purchase order (draft to cancelled); spend register (active, cancel-requested, cancelled); fixed asset (in-use, in-storage, in-repair, disposed); lease (proposed, active, notice-given, ended) |
| Supply chain | supplier (candidate, approved, conditional, suspended, retired) |
| Risk and compliance | risk (open, treating, closed); obligation (upcoming, met, missed, not-applicable) |
| IT | connection (planned, connected, disconnected); integration (in-use, candidate, rejected) |
| Capabilities | postmortem (draft, reviewed, closed) and its actions; process (draft, active, retired); triage (filed, held, answered) |
| Governance and people | stakeholder update (draft, approved, sent); team plan seats (filled, open, planned); standard (adopted, mapped, considered, rejected); framework (draft, stable); kit (built, experimental); ontology nouns and scopes (proposed, in-force, retired) |
| Business root | venture status (active, paused, closed, archived) |

Why none is a node: EE-300 planned a generator for these (SYNTHESIS, last PRs), and it is not built. The blocker is that a schema enum says which values exist, not which moves are allowed, so the generator needs a `transitions` block per schema. Without it, a generated kind would allow any to any, which is no statechart.

## 5. Element graph node kinds

| Node kind | On the machine | Why not | Proposal |
|---|---|---|---|
| element | no (own `element-state.ts`) | built before EE-300 | rank 3 above |
| worker | yes | | |
| workflow | no | due is worked out per call | rank 7: idle, due, blocked, running, failed, with runs as its events |
| record | no | live or held lives in the gate | drafted, held, live, stale, superseded, one kind for every record with no status of its own; a record that has its own status (goal, bet) is its own kind |
| document | no | catalog only | rank 5 |
| role | no | rank 6 | proposed, temporary, durable, retired |
| skill, measure, decision class, tool, practice, control | no | they are definitions shipped with Naive | one definition kind (draft, active, deprecated, retired; `active` has no move to `retired`), per SYNTHESIS 3.0 |
| route | no | | a derived kind (Torian, 12-06: it must show in runtime and workflow views). It has no acts of its own. Its state is open, locked or held, worked out from the capability lock, the prerequisites lock and the gate, which all refuse or hold at the route today |

## 6. Fields that should not be nodes

These are verdicts, outcomes or references, not lifecycles. Each belongs as an event on, or data of, another node.

| Field | What it is | Where it belongs |
|---|---|---|
| detector trial `outcome`, judgment `outcome`, experiment `verdict`, provenance `judgment.verdict`, telemetry `outcome`, trace span `status` | the result of one event | the event that produced it |
| bet `resolution.outcome`, pre-registration `verdict.outcome` and `results[].verdict`, handoff `verification.outcome` | the payload of a person's act | the act on the bet, pre-registration or handoff |
| every `phase` field outside `venture.json` | a reference to the business's phase | an edge to the business node |
| element anatomy `controls[].state`, venture anatomy `submatrices[].status`, nextjs status rows | grades of a cell | the element's anatomy cells (built) |
| agent capability `status`, where-used `status` | classifications | data on the role or fact |

## 7. Objects in neither graph

Things Naive keeps that are in no graph at all: a function agent (decided to become a role), a party, a team, worker memory, a signal and its listener, a detector, a saved view, an artifact, a connector, the configuration (`naive.config.json`), and the delegation grants. Of these, signal, provenance line and judge answer are events, which is correct: they are the stream, not nodes. Detector, team, saved view, artifact, connector and grant each have a life and need a kind. Party is master data; its life is the relationship records that point to it.

## 8. Proposed statecharts, checked with TLC

Each was written as a TLA+ model and run through pstack's statechart skill, which checks the rules with TLC and draws the chart. Models and reports are in `statecharts/`.

Decision. Rules that hold: only a person decides, defers, withdraws or reopens; withdrawn absorbs; no deadlock. Merge stays an act on decided, so `status === "decided"` keeps its meaning for the 30 readers.

```mermaid
stateDiagram-v2
  [*] --> Open: an agent or a person proposes
  Open --> Decided: a person decides
  Open --> Deferred: a person defers
  Open --> Withdrawn: a person withdraws
  Deferred --> Decided: a person decides
  Deferred --> Withdrawn: a person withdraws
  Decided --> Reopened: a person reopens
  Decided --> Decided: a person merges
  Reopened --> Decided: a person decides
  Reopened --> Deferred: a person defers
  Reopened --> Withdrawn: a person withdraws
  Withdrawn --> [*]
```

Business, the root object (three phases modelled to keep the check small; scale and platform repeat the pattern). Rules that hold: only a person moves the phase; no phase move while paused or closed; closed absorbs.

```mermaid
stateDiagram-v2
  state "Phase" as P {
    [*] --> Discovery
    Discovery --> Validation: a person advances [gate passed, or override with reason]
    Validation --> Beachhead: a person advances [gate passed, or override with reason]
    Validation --> Discovery: a person recycles with a reason
    Beachhead --> Validation: a person recycles with a reason
  }
  --
  state "Standing" as S {
    [*] --> Active
    Active --> Paused: a person pauses
    Paused --> Active: a person resumes
    Active --> Closed: a person closes
    Paused --> Closed: a person closes
  }
```

Document rung. Rules that hold: a rung is published only after a public-commitment decision is decided; only a person approves.

```mermaid
stateDiagram-v2
  [*] --> Missing
  Missing --> Drafted: an agent drafts from the records
  Drafted --> Approved: a person approves
  Drafted --> Stale: a bound record changes
  Approved --> Stale: a bound record changes
  Approved --> Published: a person publishes [public-commitment decided]
  Published --> Stale: a bound record changes
  Stale --> Drafted: an agent redrafts
```

Not yet modelled in TLA+ (drawn from today's code, to be checked in the build): element (`Elements.lean` already proves its twelve properties), workflow, role, goal.

```mermaid
stateDiagram-v2
  state "Workflow (proposed)" as W {
    [*] --> Idle
    Idle --> Due: schedule passes, event lands, or intake not yet run
    Due --> Blocked: a prerequisite is missing
    Blocked --> Due: the prerequisite goes live
    Due --> Running: the loop or a person starts it
    Running --> Idle: run finished and verified
    Running --> Failed: run failed or did not verify
    Failed --> Due: a person retries
  }
```

```mermaid
stateDiagram-v2
  state "Goal (today's LIFECYCLE, goals.ts:62)" as G {
    [*] --> Proposed
    Proposed --> Active: person
    Proposed --> Dropped: person
    Active --> Met: person
    Active --> Missed: person
    Active --> Dropped: person
    Met --> Active: person reopens
    Missed --> Active: person reopens
    Dropped --> Active: person reopens
    Proposed --> Superseded
    Active --> Superseded
    Superseded --> Active: person reopens
  }
```

## 9. Build plan, ranked

One kind per PR, each with its generated Lean cases (`scripts/graph-lean.ts`), so every kind inherits the theorems of `Graph/Machine.lean` by being registered. Today's hold and refuse rules stay as they are during each port, as Torian set on 2026-12-03.

| # | Unit | Deletes | Check |
|---|---|---|---|
| 0 | Register gap in `kinds()` and make one module register every kind, so the registry and the Lean generator read one list | the two hand `register` calls in `workers.ts` | `graph-lean.ts --check`, a test that `kinds()` equals the generator's list |
| 1 | Decision kind | status moves scattered in `decisions.ts` and the router | the TLC model above becomes the generated cases; the 30 readers unchanged |
| 2 | Business kind, phase and standing as two regions | `advance` and `recycle` status writes in `lifecycle.ts` | phase-gate and lifecycle tests; recycle and override need a person |
| 3 | Element onto the machine, causes moved to standing | `element-state.ts` `transition` | `Elements.lean` properties restated as corollaries |
| 4 | Propagation (`propagate.ts`), the one monotone edge rule, starting with element feeds and document binds | `propagate` in `element-state.ts` | fixpoint terminates on cycles, proven once |
| 5 | Goal, bet, pre-registration, version scope (four small PRs) | the four hand LIFECYCLE tables and refusal functions | their existing router tests |
| 6 | Document rung | stale and approved worked out in `render-document.ts` | model above |
| 7 | Role and permission configuration (section 3.3, 3.4 of the plugin spec) | `functionAgent` as a separate thing | check-roles, agent-reach tests |
| 8 | Workflow kind, runs as events | due and blocked computed per call | due, loop and prerequisites tests |
| 9 | Subphase, capability and route as derived kinds (route: locked, open, held) | the walk's own interpreter | `Subphases.lean` as corollaries |
| 10 | Handoff, meeting, time box, sync link, sandbox, recipe | their per-file rules | existing tests |
| 11 | `transitions` block in each record schema, then the generator for section 4's records | nothing (they have no rules today) | a check that fails a status enum with no transitions |
| 12 | Definition kind for skills, measures, decision classes, tools, practices, controls, record types and document kinds | | definitions ledger replays |
| 13 | One replay over every node and the checkpoint cache | per-kind readers | as-of reads equal replay |

Not built, said once: propagation, one replay, the checkpoint cache, the definition ledger, and the schema generator.
