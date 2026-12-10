---
type: design
tags: [naive, knowledge, generation, derivation, gates, replay]
created: 2026-12-09T00:00:00Z
source: hybrid
description: >
  The knowledge layer is dynamic. The graph declares every place a model must
  fill. The model fills each place once, the line is frozen, and derivation
  runs until the next human gate. This is the target. It is not how the code
  works today.
---

# The dynamic knowledge layer

Date: 2026-12-09. This is the target design. The code on main does not work this way yet. Reviewed on 2026-12-10 against main `086155e4` and every open pull request. Nothing had merged after that commit.

A model's output is treated like a person's input. It is generated once, recorded in the log, and frozen. Everything downstream is plain derivation. Replay reads the log and does not call the model again. Torian calls that auto-deterministic. The model is nondeterministic. The graph is deterministic given the inputs the log already holds.

## Decisions

Torian decided these on 9 December 2026. This document does not reopen them.

1. Naive is closed source for now. This design does not use an npm package as the way the knowledge layer is distributed. The source of the layer is this repository.
2. The prototype bar is that all five agent layers are defined, and that the knowledge layer is built. The five layers are defined in [AGENT_STACK_2026-12-01.md](./AGENT_STACK_2026-12-01.md) section 10. The knowledge store is built, so that bar is met. The dynamic loop in this document is the next behavior of that store. It is not an extra requirement of the bar.
3. The knowledge layer is dynamic, not a static store of files. The graph declares every place where content must be generated. A model generates those places. From there the graph propagates on its own until the next checkpoint that needs a person. Today it does not work this way.
4. Slots, derivation rules, and gates are declared by the templates for the 13 functions and the 5 phases. Each phase ships with its slots, its rules, and its gates defined.

The direction of the four content kinds, the frozen generation, and the deterministic walk was proposed and approved in direction on the same day. The open questions at the end are the forks this document does not settle.

## Where the layer sits

The agent stack has six layers. NVIDIA's five are the model, the harness, the secure runtime, the knowledge foundation, and the tools. The business layer sits above them. [AGENT_STACK_2026-12-01.md](./AGENT_STACK_2026-12-01.md) section 10 is the definition of each.

The knowledge foundation has two halves. The system of record is where facts are written and kept with their history. Retrieval is how an agent finds a part of that record. Naive is the system of record. It builds no index. This design is the system of record half, and it says how a value moves through that record. Retrieval stays the export that already turns records into cited documents.

The older methodology loop in [LAYERS_AND_KITS_2026-10-27.md](./LAYERS_AND_KITS_2026-10-27.md) uses the word knowledge for a different cut. There, knowledge is the records of what is known and intended, beside purpose, operations, and evidence. The dynamic layer is that record, made to move. It is not a new folder and not a fifth implementation layer beside A, B, C, and D. Layer A stores the log. Layer B declares the slots, the rules, and the gates. A model call stays in the model layer, and only at a declared slot.

```mermaid
flowchart TB
  biz[Business layer: functions, phases, roles, who may decide]
  model[Model: tokens in, tokens out, no business state]
  harness[Harness: the agent loop]
  runtime[Secure runtime: isolation and policy]
  knowledge[Knowledge: system of record]
  tools[Tools: one action when called]
  biz -->|slots, rules, gates| knowledge
  harness --> model
  harness --> knowledge
  harness --> tools
  model -->|fills a declared slot once| knowledge
  knowledge -->|derived values, until a gate| biz
  runtime -. mediates . harness
```

The model arrow lands only on a declared slot. A derived node never calls a model. A gate never calls a model to decide itself.

## The core rule

Generate once. Freeze the line. Derive the rest. Stop at a gate.

A person and a model are the same kind of source once the line is written. The person typed a value, or the model filled a slot. The log holds that value. Downstream code does not care which one produced it, and it does not ask either of them again while the line stands.

That is the opposite of calling a model on every read. A read replays. A later run that sees the same inputs returns the line already written, the way a provenance append with the same timeline key returns the line it already wrote.

## Four content kinds

These four are a typed model of knowledge content. They are not the lifecycle kinds the venture graph already runs. A worker, a phase, a connection, and a bug still have their own states. A content node is one of these four, and only one.

| Kind | Who writes the value | What happens on a later read |
|---|---|---|
| Given | A person entered it | The value stays. Nothing regenerates it |
| Generated | A declared slot, filled once by a model when its inputs are ready | The frozen value is read. It is not computed again |
| Derived | Nobody. A fixed pure function of upstream nodes | It is recomputed from those nodes |
| Gate | A person decides | Propagation stops until that decision. The gate does not move on its own |

A given node has no slot. The person put the value there, and the record is the value. A generated node exists only where a template declared a slot. A derived node has no authority of its own in the log. Its value is whatever the function returns from the recorded inputs. A gate has no model payload. It is waiting, or a person has decided it.

```mermaid
flowchart LR
  given[Given: a person entered it]
  gen[Generated: a declared slot, filled once, then frozen]
  der[Derived: a pure function of upstream nodes]
  gate[Gate: a person decides]
  next[The next declared slot]
  given --> gen
  given --> der
  gen --> der
  der --> gate
  gate -->|the person has decided| next
  next --> gen
```

The walk is the graph. It is not a script of steps written for one run. From a given or a fresh generation, derivation runs along the edges until a gate. Past the gate, the next slot may generate, and the same rule applies again.

Illegal combinations stay unrepresentable.

- A generated node is absent, or it is frozen. It is never a live call.
- A derived node is not a line that outranks its inputs. If the inputs are in the log, the value is determined.
- A gate does not store a model's answer as its decision.
- A given node is not marked stale because a model disagreed with the person.

## Declarations

Slots, derivation rules, and gates are data on the templates that already exist.

The 13 functions are the modules under `packages/naive/src/functions/`, named in `packages/naive/src/functions/departments.json`. Each module already has a `function.json`, a `decisions.json`, and workflows. The target adds that function's slots and derivation rules in the same module, so a function ships with the places it generates and the pure functions it derives.

The five phases are discovery, validation, beachhead, scale, and platform, one `phase.json` each under `packages/naive/src/phases/`. A phase module already declares subphases, checkpoints, the stage gate, exit evidence, and the workflows active in that phase. The target adds that phase's slots and the gates that stop propagation in that phase. A phase ships with those declarations. A venture does not invent them at runtime.

`packages/naive/src/records/function-module.schema.json` and `packages/naive/src/records/phase-module.schema.json` both set `additionalProperties` to false. The new declarations are new template data in those folders. They are not extra keys on the `function.json` and `phase.json` files those schemas accept today.

A checkpoint today says which records, meetings, and decisions must exist. A slot says which of those places a model fills, which inputs must be ready first, and which record type the output is. A derivation rule names its output, the nodes it reads, and the pure function. A gate names the checkpoint where a person is required, and the impact tier that put it there.

`function.json` today holds a purpose, an intake workflow, measure names, and clusters. It does not declare a generation slot. `phase.json` today holds checkpoints and a gate. It does not declare a slot a model fills. Those declarations are the target.

## Change, staleness, and tiers

One rule covers a change.

- An upstream change recomputes every derived node that reads it.
- An upstream change marks a generated node stale and puts that slot back in the queue. The frozen line stays in the log. It is no longer the current value.
- A gate does not change because an input changed. It stays decided until a person moves it, or it stays waiting until a person decides it.

Impact tiers say where the gates go. The three tiers already named in `packages/naive/src/terms/operating-rules.json` are `low`, `costly`, and `one_way_door`. The tier of a question is the maximum of four scores: severity, reversibility, time to detect, and blast radius. An agent may raise a tier. Only the founder may lower one. A one-way door never becomes a standing rule. Those sentences are the operating rules as data. The same file says the membership gate does not enforce them yet.

A low-impact stretch can run from a generation through derived nodes with no gate in between. A costly stretch gets a gate a person can still reverse. A one-way door is a gate, and it is never skipped. The phase template is where that choice is written down, so two ventures in the same phase stop in the same places unless the founder has lowered a tier.

```mermaid
flowchart TD
  change[An upstream value changes]
  change --> kind{What reads it}
  kind -->|derived| recompute[Recompute from the recorded inputs]
  kind -->|generated| stale[Mark the slot stale and queue it again]
  kind -->|gate| hold[Leave the gate as it is]
  stale --> log[The old line stays in the log]
  recompute --> next{Next node}
  next -->|derived| recompute
  next -->|gate| hold
  next -->|generated slot whose inputs are ready| queue[Queue that slot once]
```

## Data shapes

These types are the target. No file in the repository holds them. They use the brands and the actor shape in `packages/naive/src/platform/graph/machine.ts`, and the Effect shape the rest of the store uses. A pure function stays plain. The model call is the only effect, and it sits at the boundary.

```ts
import type { Effect } from "effect";
import type { Actor, Instant, NodeId, Sha } from "./machine.ts";

export type ImpactTier = "low" | "costly" | "one_way_door";

/** A place a template declares. One id, one content kind, and no second meaning. */
export type SlotId = string & { readonly _slot: unique symbol };

export type ContentKind = "given" | "generated" | "derived" | "gate";

/** Declared on a function module or a phase module. Not invented per venture at runtime. */
export interface SlotDeclaration {
  readonly id: SlotId;
  readonly kind: "generated";
  readonly recordType: string;
  readonly inputs: readonly SlotId[];
  readonly tier: ImpactTier;
}

export interface DerivationRule {
  readonly id: string;
  readonly output: SlotId;
  readonly reads: readonly SlotId[];
  /** A pure function. The term engine can name it. Lean can prove properties of it. */
  readonly fn: string;
}

export interface GateDeclaration {
  readonly id: SlotId;
  readonly tier: ImpactTier;
  readonly waitsFor: "person";
}

export type Freshness = "current" | "stale";

export type GivenNode = {
  readonly kind: "given";
  readonly id: NodeId;
  readonly by: Actor & { readonly kind: "person" };
  readonly sha: Sha;
  readonly at: Instant;
};

/** Absent until the slot is filled. Frozen after. Stale does not delete the frozen line. */
export type GeneratedNode =
  | { readonly kind: "generated"; readonly id: NodeId; readonly status: "absent"; readonly slot: SlotId }
  | {
      readonly kind: "generated";
      readonly id: NodeId;
      readonly status: "frozen";
      readonly slot: SlotId;
      readonly sha: Sha;
      readonly at: Instant;
      readonly inputs: Readonly<Record<string, Sha>>;
      readonly freshness: Freshness;
    };

/** No sha of its own as authority. The value is the function of the inputs. */
export type DerivedNode = {
  readonly kind: "derived";
  readonly id: NodeId;
  readonly rule: string;
  readonly reads: readonly NodeId[];
};

export type GateNode =
  | { readonly kind: "gate"; readonly id: NodeId; readonly status: "waiting"; readonly tier: ImpactTier }
  | { readonly kind: "gate"; readonly id: NodeId; readonly status: "decided"; readonly tier: ImpactTier; readonly by: Actor & { readonly kind: "person" }; readonly at: Instant };

export type ContentNode = GivenNode | GeneratedNode | DerivedNode | GateNode;

/** The only call into a model. A second call with the same inputs returns the frozen line. */
export const fillSlot: (
  slot: SlotDeclaration,
  inputs: Readonly<Record<string, Sha>>,
) => Effect.Effect<{ readonly sha: Sha }, { readonly _tag: "Refused"; readonly rule: string }>;

/** Pure. Same inputs, same output, no clock and no model. */
export const derive: (rule: DerivationRule, inputs: Readonly<Record<string, unknown>>) => unknown;
```

`fillSlot` is the boundary. It parses the model output into the slot's record type, writes one provenance line, and returns the content hash. `derive` does not write. A gate is a person's act on the existing decision and phase doors, not a third writer.

## Fit with what exists

The hash-chained log is the replay source. `packages/naive/src/core/provenance.ts` appends one line per write. The line carries `prev`, the previous line's hash, and `hash`. A line written through the timeline also carries `seq`, `timeline_key`, and `events`, as `packages/naive/src/records/provenance-entry.schema.json` describes them. A retry with the same timeline key returns the line already written. That is the idempotence a frozen generation needs. Open #463 sits in front of that retry once a person key is active: the same signed digest is refused, and the caller is told to sign again, so that resend never reaches the timeline key. A new nonce can still find the line. Which of those is the retry of a signed fill is open question 16. The bytes live in the blob store, and `readAsOf` in `packages/naive/src/store/as-of.ts` reads a record as it was.

The venture graph already has one machine, in `packages/naive/src/platform/graph/machine.ts`. `step` and `replay` fold a node's events. A `DerivedKind` has no events of its own. Its state is a pure function of what it depends on, and `kindProblems` keeps derived kinds acyclic. Propagation in `packages/naive/src/platform/graph/propagate.ts` then raises causes and caps levels along edges. It does not generate content. The `derives` edge kind is already one of the machine's edge kinds. This design uses that edge for a derivation rule, and does not add a second propagator.

Lean is where a derivation rule is provable. `packages/naive/lean/Naive/Graph/Machine.lean` proves the control of `step` and `replay` for every table. `packages/naive/lean/Naive/Graph/Propagate.lean` proves the cause fixpoint settles. `packages/naive/lean/Naive/Terms.lean` is the EE-095 term engine's side. The term engine in `packages/naive/src/terms/engine.ts` admits a term through one pipeline. It does not derive a venture's records. A derivation rule that is a term goes through that pipeline, and the proof is about the function, never about a model's text.

Statements and judgments are the payloads, in the sense the record store already has.

- A statement is a record a person or a frozen generation wrote. There is no `statement` record type. The goal, the problem, the bet, and the rest are the statements. Open #486 moves the one-pager's promise to `foundation/mission.json`. Open #476's venture-core view still confirms `core.promise` as that statement. Which record holds it is open question 17. [SYMBOLIC_SYSTEM_ONTOLOGY_2026-11-02.md](./SYMBOLIC_SYSTEM_ONTOLOGY_2026-11-02.md) proposes `Statement` as one assertion and `Judgment` as an assessment of a statement. That note is not a decision. [PALANTIR_ONTOLOGY_2026-11-02.md](./PALANTIR_ONTOLOGY_2026-11-02.md) calls the unit a sourced statement. The unit in the code is the record plus its provenance line.
- A judgment record exists. `packages/naive/src/records/judgment.schema.json` is the output of one model step, at `knowledge/judgments/<id>.json`, written by `packages/naive/src/router/orchestration/model-steps.ts`. The judge answer log, `.naive/judge-answers.jsonl`, is a second record of what the judge was asked, appended by `appendAnswer` in `packages/naive/src/engine/judge-answers.ts`. Both are frozen lines. Neither is a declared slot that marks dependents stale.
- A provenance line can also carry `statement`, `statements`, and `judgment`. In `packages/naive/src/records/provenance-entry.schema.json` those are a confirmed guiding statement, the foundation statements a write to `foundation/core` confirms, and a membership-gate verdict. They are not a model filling a slot.

A decision is the closest gate the code has. The decision kind in `packages/naive/src/engine/kinds/decision.ts` is absent, open, deferred, decided, or withdrawn. Only a person fires `decide`. An agent's attempt is held. A phase advance is also a person's act. A workflow step whose engine is `person` waits on a durable deferred until a person answers. Those three are gates of different scope. This design does not replace them. A content gate is one of those waits, placed where the phase template says the walk must stop. Open #482 drafts gate items for Validation, Beachhead, Scale and Platform, and lets a person order the decision queue after scoring. The order changes the list, not the score. It is not a content gate, and a phase-gate item remains the phase advance.

Postgres is not the store this design replays. The repository ships a filesystem connector. A host may provide Postgres for durable workflow state, through the `sql` hook, when `durable.engine` is `postgres`. The library index is SQLite. Open #480 makes that index a `LibraryStore` port, still SQLite with FTS5, and a Postgres layer of that port is not in the pull request. That port is not an index of the venture's own records. An RDF or JSON-LD export was proposed in November 2026 and is not a module in this repository. `packages/naive/src/records/ontology-metamodel.schema.json` maps names to SKOS and OWL. This design does not depend on either export. The log on disk is enough to replay.

## How it runs on Effect

Effect is the foundation, as AGENTS.md states it. Code that reads or writes files, can fail, runs work at once, or needs a service is an Effect program. A pure function stays plain. `node packages/naive/src/checks/check-effect-foundation.ts` counts what still runs outside Effect, and `packages/naive/src/checks/effect-foundation.json` is the baseline. That baseline may only shrink. This section is read from main `086155e4` and from that code, not from the November runtime note.

```mermaid
flowchart TD
  given[Given: a person writes through the router]
  plain[Derived: a plain function]
  eff[Derived: an Effect on VentureLayer]
  act["Generated: one activity of the workflow runner"]
  log[The provenance line and its blob]
  wait["Gate: DurableDeferred person/step"]
  person[A person answers the decision]
  given --> plain
  given --> eff
  plain --> act
  eff --> act
  act -->|runs once, result stored, write through the router| log
  log --> plain
  log --> wait
  wait --> person
  person -->|the decision record| log
```

**Derived.** A rule that already holds its inputs is a plain function. The term engine is that shape. A rule that must read the venture is an Effect over `VentureLayer` (`packages/naive/src/core/effect/runtime.ts`). It may ask `VentureFs`, `NaiveConfig`, `Provenance`, and `naiveClock`. It does not call a model. The same recorded inputs and the same clock return the same value, so a replay recomputes it. A code step of a workflow module is already this shape. `code` in `packages/naive/src/engine/workflow-module.ts` takes an Effect body over `VentureFs`, and `ruledStep` settles the step before any agent runs.

**Generated.** The observed runner is already an Effect workflow. `Workflow.make("naive/workflow-run")` in `packages/naive/src/engine/workflow-run.ts` runs every step as one activity, through `activityStep` in `packages/naive/src/core/effect/durable.ts`. The activity stores its JSON result under the step's name. A resume answers a finished activity from that store and does not run it again. A generated slot is that activity. The key is the content address in the section below, so a new address is a new activity and the same address is not filled again. The activity writes the record through the router. The gate and the provenance line still apply. The workflow tables are execution state. The log is the record. Dropping the tables does not drop the record, and the activity has to be idempotent so a rebuild does not write it twice.

The runner is a workflow on every engine. `durable.engine` chooses where the activity result is kept. `memory` is the default and does not keep that result across a process. `sqlite` and `postgres` do. On memory, `stepBegan` and the provenance lines are what stop a later pass from doing finished work again. That is storage, not a switch that turns the workflow off.

A judgment inside a slot goes through `JudgeDecisionModel` in `packages/naive/src/engine/judge-model.ts`, a `DecisionModel` from `effect/ai`. The provider is Naive's judge seam, so the detector lines, the consent rule, the cache, and the answer log stay Naive's. On main `086155e4` every judge step asks through that seam. A command a slot starts goes through `NaiveProcess` in `packages/naive/src/core/effect/process.ts`. The runner still starts the harness with `spawnSync`. That call is one of the counts the foundation baseline holds, and the count may only shrink.

Two processes do not drive one run. `claimRun` in `packages/naive/src/core/effect/durable.ts` is taken in `packages/naive/src/engine/workflow-run.ts` before the run opens. A second process is refused with rule `one-run` and exits 5. Merged #471 is that claim for a workflow and a subject. Merged #507 uses the same claim for a signal pull and a recipe search. A fill of one slot inside one run sits inside that claim. It does not replace the content address, which is what stops a second run from writing a second line for the same address.

Open #492 is the walk's shape on the runner. A parallel group runs with `Effect.forEach` unbounded and joins on the workflow-run kind. A person's step inside a group is refused. An agent step in a group still starts its harness with `spawnSync`, so those steps do not overlap. A code body and a judge step do. A child run's id is `<parent run>/<step>`, derived once, and a cycle is refused. The activity name stays `step/<id>`. A child that is waiting does not suspend the parent, and that suspend is not built. The parent's step is skipped and names the child's decision. `naive workflow rerun` opens a new run and copies steps before `--from` whose verdict still proves. Steps at and after `--from` run again as new activities. That copy is not this design's content address. A result already in the log is not a second fill.

Open #494 is the model call. A `Model` port has one adapter, OpenAI-compatible, and it carries names and hosts, never a key. The reasoning loop asks that port, sends each tool call to the router under the step's session, and settles when the output passes the step's schema. The call budget defaults to 8 replies, one reply is one call, and a spent budget ends the step out of budget. Only a person stops the loop. The loop is a node kind. It runs when no harness command is set. When a harness command is set, the runner still uses `spawnSync` and does not ask the loop. A judge step the seam does not settle, with no harness, is then asked through that port. The port leaves out retries, rate limits, and token prices. Whether a generated slot may be that loop, or one completion with no tool write, is open question 10. Who sets the call budget, and whether a spent or refused call is retried on the same address, is open question 11.

Open #496 reads one run as a `Stream`: the provenance lines under `run:<run>/<step>`, then the run kind's events once the run line exists, served as server-sent events with `Last-Event-ID`. It writes nothing. `naive runs show` draws the kind's chart. Until the run line exists, a run that is waiting on a person reads as absent on that stream, and the events are the `wrote` lines alone. Open #492 reports that same open run as waiting. The two branches do not share one reading. Which one a person watching a fill gets is open question 15. The stream is not a second log.

Open #479, #489, #491, #495 and #497 put code bodies on steps that can be pure, and consider tests on the rest. A step that writes stays with the agent, because a code body may not import the router. A derived rule is a pure body. It is not a new interpreter. The design those five share with #492, #494 and #496 is [WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md](./WORKFLOWS_AS_EFFECT_PROGRAMS_2026-12-07.md). Issue #516 tracks that work.

The workflow itself is a TypeScript module. `workflow`, `code`, `generate`, `judge`, and `person` in `workflow-module.ts` are the builders. A code body and a consider test are Effects. `scripts/workflow-json.ts` writes the JSON from the module. The run is also a node kind, `workflow-run` in `packages/naive/src/engine/kinds/workflow-run.ts`, registered from `packages/naive/src/engine/kinds/index.ts`. Its states include `running` and `waiting`. `waiting` is the run that has reached a person's step.

JSON Schema stays the record schema. `packages/naive/src/records/record-validator.ts` says so. An Effect `Schema` view is `recordView`, built with `Schema.declareConstructor`, and its check is `validate.ts`. Effect's JSON Schema import is not the source of a record type. AGENTS.md says a record's type comes from its JSON Schema.

**Gates.** A gate is the wait a person's step already is. `packages/naive/src/engine/workflow-wait.ts` files one decision for the step and the runner suspends on a `DurableDeferred` named `person/<step>`. `naive workflow resume` completes that point only from a decision a person answered. The workflow-run kind moves to `waiting` on `await-person` and back to `running` on that person's `answer`. A content gate is that wait, keyed by the gate id. The November note drew a state called `AwaitingReview` on a handoff. The code does not use that state. The deferred and the decision record are the gate.

**Clock and the log.** A replay does not ask the wall clock for a fact. Business time is `naiveClock` in `packages/naive/src/platform/clock-effect.ts`, provided with `withNaiveClock`. It reads the one clock, so `NAIVE_NOW` pins a test or a simulation. The hash-chained log is the replay. The activity store only remembers which activity already finished.

| Piece | Built on main `086155e4` | This design |
|---|---|---|
| Workflow runner | `Workflow.make("naive/workflow-run")`, one activity per step | A generated slot is one of those activities, keyed by slot id and input hash |
| Where the activity result is kept | `memory` by default. `sqlite` or `postgres` when `durable.engine` says so | The same engines. The log remains the record |
| Person wait | `DurableDeferred` in `workflow-wait.ts`, and the `waiting` state of the workflow-run kind | A content gate is that wait |
| Judge | `JudgeDecisionModel`, a `DecisionModel`. Every judge step asks through the seam | A judgment slot asks the same model |
| Process | `NaiveProcess` is the service. The runner still uses `spawnSync` for the harness | A slot's command uses `NaiveProcess` |
| Workflow source | A TypeScript module of Effect builders. The JSON is generated from it | The module declares the slot's step |
| Record schema | JSON Schema. `recordView` is a view over `validate.ts` | Unchanged |
| Foundation check | `effect-foundation.json` may only shrink | A new file adds no count the baseline does not already allow |

## What exists today, and what this designs

Read from main `086155e4`. The root `README.md` still says there is no single node interface and that the venture graph is not built. The code disagrees. `packages/naive/src/platform/graph/machine.ts` is that interface. `packages/naive/src/engine/kinds/index.ts` registers every kind on it. Fifteen are hand-written modules. Six more are generated from a schema's `transitions` block: bug, goal, meeting, meeting-agenda-item, risk, and support-case. The generator is merged #477, `node scripts/record-kinds.ts`, and the six families it extends are in `packages/naive/src/records/lifecycles.json`: document, case, request, transaction, plan, and register-entry. Open #464, tracked by issue #519, adds function catalogs. The files hold 89 types across 12 functions. Products has no catalog. Seventy-nine name a lifecycle shape and ten name none. `element-retirement` and `instruction-file` also carry transitions and sit in no catalog. The pull request body still says 87 types and 77 blocks. The shape list has seven names (document, case, request, commitment, program, register, run), which are not the six on main. Which list a block extends is open question 9. A content kind is not one of those lifecycles either way. A generated kind on main has no `stored.intents`, its events are not logged, and nothing replays one (`packages/naive/src/engine/kinds/README.md`). This design's content events are provenance lines, which those kinds do not write yet.

Open #454 adds a publication kind. Open #523 makes a recipe a kind, and the recipe route asks that table before it writes. The fold reads the experiment log on every read. The kind's own events are not on the timeline. `machine.ts` on that branch gains the system id `monitor`. This design does not treat that unread-from-the-timeline fold as a content projection. Draft #395 proposes industrial kinds and calls a derived unit the first derived kind. The route kind is already derived on main, so that sentence in #395 is behind this commit. None of those kinds is a content kind.

| Piece | Today | This design |
|---|---|---|
| Five agent layers | Defined in AGENT_STACK section 10. Stack tags live in `scripts/stack-layers.json` | Unchanged. The knowledge layer is the one this document makes dynamic |
| Knowledge store | Records, schemas, the router, provenance, blobs, and as-of reads | The same store. Generation and derivation are new behavior on it |
| Model output | A workflow `generate` step can run again on the next occurrence. A judgment record is reused while `state_sha256` is unchanged. The answer log appends one line per request | A declared slot is filled once and frozen. A later read does not call the model |
| Derived content | `DerivedKind` derives a lifecycle status from edges. The route kind is the one. Propagation derives causes and levels, not field values | A derivation rule derives a value, and it is pure |
| Human stop | Decision `decide`, phase advance and recycle, and a `person` workflow step | The same stops, placed by the phase template at the impact tier |
| Staleness | Freshness marks a record stale, expired, or a live hole. An element can carry a stale cause. A document rung goes stale when a bound record's bytes move, and the rungs above it follow | A generated slot goes stale when an input changes, and derived nodes recompute. The three mechanisms above stay what they are |
| Slots on templates | `function.json` and `phase.json` do not declare generation slots. An idea-profile slot is a different thing. Open #481 makes each of the ten onboarding fields a node of the idea-slot kind: empty, unconfirmed, or confirmed. Only a person confirms one, and a reading never overwrites a confirmed slot. `listen` asks the judge seam and fails closed with no judge and no `--send` | Each function and each phase declares its slots, rules, and gates. An idea-slot is not one of them |
| Who may pass a gate | A person. An agent is held or refused, depending on the kind | Unchanged. A gate never decides itself |
| Effect runtime | The workflow runner is `Workflow.make`, one activity per step. A person's step waits on `DurableDeferred`. The judge is a `DecisionModel`. JSON Schema is still the record schema | A generated slot is one of those activities, keyed by slot id and input hash. A content gate is that person wait. A derived node stays a plain function or an Effect on `VentureLayer` |
| Distribution | The repository builds `dist/` so a git dependency can install | Closed source. This design does not treat an npm release as the distribution path |

The document rung is the nearest behavior. A bound record changes, the rung is marked stale, and the ladder above it follows. The target is that behavior for every generated slot, not only for a document rung. The element graph's propagation is the nearest pure fixpoint, and it moves harm, not prose.

## Event sourcing and CQRS

The knowledge layer is an event-sourced system. The hash-chained provenance log is the event store. A record's bytes and the graph's state are projections of that log. This is CQRS in the narrow sense. A write appends a line. A read folds the lines. Nothing else is the authority.

Today a new provenance line carries `seq`, `timeline_key`, `events`, `prev`, and `hash` (`packages/naive/src/records/provenance-entry.schema.json`). `packages/naive/src/core/provenance.ts` puts one event on a line whose entity has no `#`. The node is `record/<entity>`, the kind is the activity, and the payload is the entity and the content hash. `readAsOf` in `packages/naive/src/store/as-of.ts` walks the lines up to a time, takes the last line for that entity, and reads the blob that hash names. The graph checkpoint in `packages/naive/src/platform/graph/checkpoints.ts` stores a fold of own state. Its keys are the chain head, the kind table's hash, and the clock window. Derived causes are not cached.

Content events are more events on that same line. There is no second content log. Open #488 puts detector ledgers and experiment logs on the one timeline counter. They stay their own journals. A definitions ledger is still refused there. Open #457 makes the sync point a position with an anchor, syncs the run log, and runs the gate on a merged record. A copy that has diverged writes nothing. The provenance log is pushed and is not pulled. A pulled run line is re-chained under the timeline key `sync:<original hash>`. A generated line does not arrive on the other copy by that pull. Open #476 makes a hidden-layout business visible to the checkers, and a page edit of the business record goes through the view that owns the field. `id`, `name`, `parent`, `phase`, `owner`, `status`, and ambition have no view. Open #481 writes a confirmed industry and ambition with `writeRecordEffect` because no route serves them. #476 gives industry a view and still leaves ambition without one. Open #478 serves six derived reads, including goal history and the skipped ledger. They recompute and append no line. A verifying trace is for a derivation rule that records one. It is not what those routes write. Open #493 searches worker memory and the takeaways of closed meetings. It does not read the run log, though the pull request body names run results. It builds no index. That search is not this read path. Replay stays the read.

| Event kind | Who appends it | Payload | What a projection does with it |
|---|---|---|---|
| `given` | The router, when a person writes a value | The record type, the field path, the content hash | The record bytes, from the blob. The hole, if this write fills one, is filled |
| `generated` | The slot activity, after the router accepts the record | The slot id, the content address, the content hash, the input hashes, the generator id | The same bytes. The hole is filled and current for that address |
| `derived` | The projection, after it recomputes | The rule id and the hashes of the inputs and of the output | A verifying trace. The fold recomputes the output. If the hashes disagree, the recompute is the value and the line is an anomaly |
| `gate` | The router, when a person decides | The gate id, the decision id, the answer | The gate place holds that answer. The walk may continue |

A derived line is not a second authority. It is the verifying trace from the build-system prior art. The pure function still defines the value. A gate line is the decision record's provenance line, named as a content event, so a projection does not have to guess which decision stopped the walk.

A projection rebuilds by folding the log in `seq` order up to the cut, then running the derived rules. `readAsOf` stays the way a record's own bytes are read. A content as-of is that fold at the cut. A hole filled after the cut is empty at the cut. A stale mark after the cut does not apply. Own content, the given, generated, and gate events, may use the checkpoint cache the graph already has, with the same three keys. Derived content is recomputed on each read, which is what the graph already does for causes and levels. There is no second snapshot store.

```mermaid
flowchart LR
  write[A write through the router] --> line[One provenance line]
  line --> blob[The blob, by sha256]
  line --> fold[Fold lines with seq at most the cut]
  fold --> own[Own projection: records and hole states]
  own --> der[Derived projection: pure rules]
  own --> ck[Checkpoint of the own fold]
  ck --> fold
  der --> read[The read]
  blob --> read
```

## Typed holes

A generated slot is a typed hole. The type is the JSON Schema fragment of the record the slot writes, a whole record or one field path. `validate.ts` is the checker. The schema file is the type. An Effect `Schema` view is not a second type.

The hole has four states.

| State | What is true | What a read returns |
|---|---|---|
| empty | The template declares the slot. No generated line exists | No value. The type is known |
| filling | An activity for one content address is in flight | No current value yet. The activity store remembers the attempt. The log does not |
| filled | A generated line for the current address was accepted | The frozen bytes |
| stale | A generated line exists, and the current address is different | The old bytes, marked not current |

`filling` is execution state, the activity in `effect/workflow`. It is not an event. A crash during filling leaves the hole empty or filled, whichever the log says. The activity store may still say the attempt is open.

Hazel evaluates a program that still contains holes. A subexpression that is a hole does not fail the whole program. The dependent expression is a hole, and the rest evaluates. Agda and Idris keep a hole as a goal of a known type and type-check the context around it. Naive takes the type and the surrounding check. It does not take a structure editor.

What a derived node does when it reads an empty hole is open question 7. What it does when it reads a stale hole is open question 1. The two are not the same, because a stale hole has a frozen value and an empty hole has none.

```mermaid
stateDiagram-v2
  [*] --> empty: the template declares the slot
  empty --> filling: an activity starts for one address
  filling --> empty: the activity fails or the process dies before the line
  filling --> filled: the router accepts the record
  filled --> stale: the content address changes
  stale --> filling: a new address is queued
  filled --> filled: a retry of the same address returns the line
```

## Content-addressed slots

The activity name and the provenance `timeline_key` are one content address. It is the sha256 of the sorted JSON of four parts, using `sorted` in `packages/naive/src/core/line-hash.ts`, the same key order the log already hashes with.

| Part | What it is | A change does what |
|---|---|---|
| Slot id | The template's id for the hole | A different slot is a different address |
| Input hashes | The sha256 of each input the signature names, by id | A new input value is a new address. The old line stays |
| Template version | The version of the slot signature | A new signature version is a new address |
| Generator spec | The signature version, the model id, and the parameters | A new model or a new parameter is a new address |

These do not change the address. The clock moving. A replay. A derived node recomputing. A gate decision that does not change an input. Losing the activity store. A second attempt with the same address.

Frozen-once is per address, not per slot. The first accepted line for an address is the value of that address. A retry returns that line and does not call the model. A new address does not overwrite the old line. The hole's current address moves only when a new line is admitted. Whether that admission is automatic, or a person keeps it at `costly` and `one_way_door`, is open question 2. Temperature and the other sampling parameters are part of the generator spec, so they are part of the address. They are not a reason to sample the same address again.

```mermaid
flowchart TD
  parts[Slot id, input hashes, template version, generator spec]
  parts --> key[sha256 of the sorted JSON]
  key --> hit{A line already has this timeline key}
  hit -->|yes| old[Return that line. Do not call the model]
  hit -->|no| run[Run the activity once]
  run --> write[Router write, one generated event]
  write --> key
```

## Slot signatures

A slot signature is a declared, versioned artifact in the function module or the phase module. It is a new file. `function.json` and `phase.json` refuse unknown keys. The signature is the DSPy signature in the narrow sense. It names the inputs, the output, and the instructions. It is not a prompt string hidden in a workflow step.

The output is a JSON Schema fragment, the hole's type. The activity may ask a generator that constrains its tokens to that schema. Naive does not ship LMQL, Guidance, or Outlines. The contract is that `validate.ts` accepts the output before the router writes it. A generator that cannot meet the schema fails the activity. The hole stays empty.

A signature version is part of the content address. Editing the instructions, the schema, or the generator spec is a new version and a new address. The old fills stay in the log under the old address. A record-schema migration that rewrites bytes is not a new address by itself. It is the same question as a person editing the value, open question 3. A recipe's generated types, open #469, are the recipe's exports. They are not a slot signature.

DSPy also compiles a signature into a better prompt from examples. That compiler is not part of this design yet. Whether it is in scope is open question 8. A person's edit of a signature version is in scope. An optimizer that writes a new version by itself is not decided here.

```mermaid
flowchart LR
  mod[Function or phase module]
  sig[Slot signature, versioned]
  sch[JSON Schema fragment]
  act[The slot activity]
  val[validate.ts]
  rec[The record, through the router]
  mod --> sig
  sig --> sch
  sig --> act
  act --> val
  val -->|accepts| rec
  val -->|rejects| act
```

## A workflow net for the walk

The content walk is a workflow net. A place is a hole state or a gate. A transition is fill, derive, or decide. A token on a place means that place holds a current value. The net is a reading of the slots and the gates the templates declare. It is not a second interpreter beside `step`.

| Net | Naive |
|---|---|
| Place, empty or filled or stale | The hole states |
| Place, gate | A gate waiting or decided |
| Transition fill | The slot activity. Enabled when every input the signature requires has a token, and the hole is empty or stale |
| Transition derive | The pure rule. Enabled when every input it reads has a token |
| Transition decide | A person's act. An agent does not fire it |
| Token | One current value |

Soundness, in the sense of van der Aalst, is the property to prove. Three clauses.

- No deadlock before a gate. If no gate place is waiting, then a fill or a derive is enabled, or every token is in a completed place.
- Every finite walk ends in a gate or in completion. It does not stop in a hole with no enabled transition and no waiting gate.
- Proper completion. A completed marking has no token left in a gate that is still waiting, and no transition remains enabled.

`packages/naive/lean/Naive/Graph/Machine.lean` proves the control of `step` for a registered kind. `packages/naive/lean/Naive/Graph/Propagate.lean` proves the cause fixpoint. `packages/naive/lean/Naive/Terms.lean` proves the term engine's relations. None of those is this soundness theorem. What could be checked, and is not checked today, is a theorem for a finite template. The declared net has no deadlock before a gate, and a gate transition is a person's act. The term engine can name the derive rules. It cannot prove the net.

Whether an empty hole counts as a token, which is what makes derive enabled, is open question 7. The soundness statement is the same either way. The enabling rule is not.

```mermaid
flowchart LR
  in[Inputs have tokens]
  fill[fill]
  hole[Hole place]
  derive[derive]
  out[Derived place]
  gate[Gate place]
  decide[decide, a person]
  done[Completed]
  in --> fill
  fill --> hole
  hole --> derive
  derive --> out
  out --> gate
  gate --> decide
  decide --> done
```

## Prior art

Each line says what Naive takes and what it does not copy.

**Event sourcing and CQRS.** Fowler's event sourcing stores every change as an event and rebuilds state by folding the log. CQRS separates that write from the read model. Naive takes both. The provenance log is the store, and records, holes, and derived values are projections. Naive does not take a second write model, a command bus, or a database of projections that can disagree with the log.

**Typed holes.** Hazelnut and the live-holes calculus give an empty expression a type and keep type-checking the program around it. Agda and Idris do the same with a hole as a goal. Naive takes the typed hole as the state of a generated slot, and the JSON Schema fragment as its type. Naive does not take a structure editor, or a tactic language, or Hazel's choice of what a dependent expression returns. That choice is open question 7 for an empty hole and open question 1 for a stale one.

**Incremental computation and content addresses.** A spreadsheet recomputes a formula and leaves a typed cell alone. "Build Systems à la Carte" separates the scheduler from the rebuilder, including a verifying trace that reruns a task and checks the recorded output. Nix and Bazel name a build by the hash of its inputs. Salsa memoizes a query by its inputs. Adapton propagates a change through a demand-driven graph. Naive takes the content address, the dirty mark, and the verifying trace for a derived line. Naive does not take a rebuild that calls the model again for an address already in the log. Frozen-once is per address.

**Language-model programming.** DSPy names a module by its inputs, its output, and its instructions, and can compile that signature into a prompt. LMQL, Guidance, and Outlines constrain a model's tokens to a schema. Naive takes the signature as a versioned template artifact, and takes the schema check `validate.ts` already runs. Naive does not ship those runtimes, and it does not decide whether a compiler may write a new signature version. That is open question 8.

**Rules and Datalog.** Forward chaining derives facts from rules until a fixpoint. Naive takes that for derived nodes only. A model call is not a rule. A gate is not a rule. The term engine and the Lean proofs cover the function. They do not cover the model's text, and they do not yet cover the workflow net.

**Truth maintenance.** Doyle's system keeps a belief in or out from its justifications, and retracts it when a justification fails. Naive takes the justification, the input hashes on the generated line. Naive does not retract a belief. The old line stays. Stale means it is not current. A right to erasure is a different demand, and it is the erasure section below. It is not this retraction.

**Workflow nets and durable waits.** A workflow net is a Petri net with a soundness theorem. A Temporal workflow is deterministic on replay because each activity result was recorded. A BPMN user task holds a token until a person completes it. A LangGraph interrupt pauses a graph for a person. Naive takes the net as the model of the content walk, the recorded activity as the freeze, and the `DurableDeferred` as the gate. Naive does not take a second token engine, and it does not use the `AwaitingReview` name from the November note.

**Blackboards.** Hearsay-II and Hayes-Roth's blackboard share one board. A knowledge source writes when its precondition matches, and a controller picks the next source. Naive takes the one shared graph. Naive does not let a source write wherever it can. A slot is declared, filled once for an address, and frozen. Control is the net, not a salience score.

## A fill can fail, race, or spend its budget

The hole diagram is one activity. Two activities can still miss the same address before either writes.

`claimRun` stops a second process on the same run. It does not stop a second run. Merged #470 holds the phase lock across a phase change, #472 holds the venture lock across a seat, #473 compares a decision on write, and #474 takes over a dead starter's lock. A content gate is a decision, so it gets the compare. The fill itself gets the timeline lock and the claim. Both runs can see an empty hole, both can call the model, and both can reach the timeline. `appendLine` in `packages/naive/src/platform/graph/timeline.ts` holds the lock, and a retry with the same `timeline_key` returns the line already written. The first accepted line is the value of that address. The second output is dropped. The second model call already happened. That wasted call is the cost of the race. The two outputs are not merged.

A failed activity, a timeout, or a provider refusal takes the hole back to empty. The state diagram already has that edge. The log does not keep a partial record. The router writes a record `validate.ts` accepts, or it writes nothing. There is no half-written generated line.

The budget this design uses is the reasoning loop's call count, from open #494, default 8, one reply one call. It does not add a token price, a rate-limit client, or a second budget. The recipe eval plan's `dev_evaluations` is the same kind of count for a different job, in `packages/naive/src/engine/recipes/eval-set.ts`. A spent call budget or a refused call leaves the hole empty. Whether that address is retried on its own is open question 11. A retry that finds the line already written does not call the model.

```mermaid
flowchart TD
  a[Two runs, one address, both see an empty hole]
  a --> call[Each may call the model]
  call --> lock[appendLine under the timeline lock]
  lock --> win[The first accepted line is the value]
  lock --> drop[The second output is dropped]
  fail[The activity fails, times out, or the provider refuses]
  fail --> empty[The hole is empty. The log has no partial line]
  win --> same[A later retry of that address returns the line]
```

## Erasure

A right to erasure asks for the bytes to be gone. The hash chain cannot drop a line. `packages/naive/src/platform/check-provenance.ts` fails a chain that was edited, and `readAsOf` reads the blob the line names. Doyle's retraction is not this. Stale already keeps the old line and marks it not current.

What Naive takes is a later event. A retraction event names the address. A projection after that event returns no current value. The line and the blob stay, so the chain and an earlier as-of read still work. Signals already do this shape. Open #468 writes a second probe outcome that supersedes the first, and the old signal stays. Open #467 leaves `retracts` and `supersedes` as they are. This design does not add another way to drop a line. `redact` in `packages/naive/src/platform/redact.ts` masks secrets in text before something else reads the text. It does not delete a record, and this design does not use it as erasure.

What Naive does not take is crypto-shredding, and it does not take a silent rewrite of the blob. Dropping the line breaks the chain, which `check-provenance.ts` fails. Destroying the blob leaves the line naming a hash `readAsOf` cannot open. `check-timeline.ts` errors when a blob's bytes do not hash to its name, and a line whose blob was never stored is read as a baseline of the record as it stands. A destroyed blob is that hole, not a clean deletion. Whether a retraction may destroy the blob anyway is open question 12.

```mermaid
flowchart LR
  req[An erasure request, a person's act]
  ev[A retraction event on the same log]
  proj[A later projection returns no current value]
  old[The line and the blob stay]
  asof[An as-of read before the event still returns the bytes]
  req --> ev
  ev --> proj
  ev --> old
  old --> asof
```

## Untrusted inputs

A slot's inputs are given data, and given data can carry instructions aimed at the model. That is indirect prompt injection. A tool result the reasoning loop would send back is the same kind of text.

The guardrail screen already runs before untrusted text enters a record or a prompt. `packages/naive/src/engine/screen.ts` checks secrets with `findSecrets` first, then, with a person's consent, the three Nouls in `packages/naive/src/core/guardrails.questions.json`. A yes at or above the yes line quarantines the text. The sites today are raw sources, remote signals, a sync pull, site pages, and a migrated project. A slot fill is another site of that same screen. Each input is screened before it is placed in the model request, and each tool result is screened before it goes back into the next ask. A quarantine leaves the hole empty. The model does not see the text. A person can still write the value as given, which is their own act, the same way a person can write a raw source the screen held.

Naive does not take a filter the model can talk its way past, and it does not take a second screen with a second line.

```mermaid
flowchart TD
  inp[A slot input, or a tool result]
  sec[Code: secret-shaped content]
  nou[Judge: injection, instructions, off topic]
  q{Quarantined}
  hold[The hole stays empty. The model is not called with that text]
  ask[The text may enter the model request]
  inp --> sec
  sec --> nou
  nou --> q
  q -->|yes| hold
  q -->|no| ask
```

## Quality of a fill

`validate.ts` is the acceptance. A fill the schema refuses does not get a line. That check says the bytes match the type. It does not say the bytes are any good.

The judge's review of a run, `reviewRun` in `packages/naive/src/engine/run-proof.ts`, records a flag on a step it doubts. The flag does not change the verdict or the exit code. The citation check in `packages/naive/src/engine/citations.ts` says whether a quote is in the cited field. Evidence grades in `packages/naive/src/checks/check-validation.ts` grade cited evidence. They do not grade model prose, and this design does not run them on a fill.

Naive takes the flag as a flag. A generated line the schema accepted is current. The flag is recorded beside it. Naive does not take a second acceptance rule inside the write. Whether a declared slot must also pass the citation check before the line is current is open question 13.

```mermaid
flowchart LR
  out[Model output]
  val[validate.ts]
  line[A generated line, current for that address]
  flag[A judge flag, recorded, verdict unchanged]
  out --> val
  val -->|accepts| line
  val -->|refuses| empty[The hole stays empty]
  line --- flag
```

## What the founder reviews

The founder does not get a second inbox of generations. A gate is a decision they already answer. The business folder renders the open questions. Open #525 leaves a question page a person has edited in place when the folder is rendered again. A page edit does not decide. The answer is still the decision. Open #482 is the order of that list. Open #496 is the run, as a stream and as `naive runs show`. Open #524 turns a transcript that no meeting names into the same open decisions a meeting already becomes. Choosing remember writes nothing else, because a transcript has no takeaways record. That is a gate, not a frozen slot.

Whether a new line at `costly` or `one_way_door` waits for them before it is current is still open question 2. A low-impact stretch can run with no gate, which is the rule above. The operating rules already send a low question to a daily digest, a costly question to a veto window, and a one-way door to an interrupt, in `packages/naive/src/terms/operating-rules.json` under `questions.notifications`. Those are notifications, not a second placement rule. This design does not add a numeric cap on gates. A phase that puts a gate on every slot stops at every slot. Whether a venture may add a gate is open question 5.

```mermaid
flowchart TD
  log[The log]
  dec[A decision they answer]
  folder[The business folder's open questions]
  run[The run stream and naive runs show]
  log --> dec
  log --> folder
  log --> run
  tier{Tier of the stretch}
  tier -->|low| digest[No content gate. A digest]
  tier -->|costly or one-way door| dec
```

## One venture

A slot reads and writes the venture whose log the activity runs in. `scopeOf` in `packages/naive/src/core/scope.ts` names workspace, venture, and local. A workspace decision already flows down into a venture's config, `applyInherited` in `packages/naive/src/engine/workspace-rules.ts`. That flow is config. It is not a content edge, and a signature does not name another venture's record. Whether an inherited workspace decision counts as a given input is open question 14.

```mermaid
flowchart LR
  ws[A workspace decision]
  cfg[The venture's config]
  log[This venture's log]
  slot[A slot fill]
  ws --> cfg
  log --> slot
  cfg -.-> slot
```

## Cycles, clocks, and a long log

A cycle in slot inputs, or in derivation reads, makes the net's "no deadlock before a gate" fail, because a fill waits on itself. `kindProblems` in `packages/naive/src/platform/graph/machine.ts` already refuses a cycle among derived kinds. Open #492 refuses a cycle of child workflow calls. This design's template check refuses a cycle of slot inputs and derivation reads the same way. It does not add a propagator that tolerates the cycle.

A derived rule takes no randomness and no wall clock. The plain `derive` above says no clock and no model. An Effect rule may read `naiveClock`, and a replay pins that clock, so the same inputs and the same clock return the same value. Open #466's QuickJS realm, and the `vm` realm beside it, make `Date.now()` and `Math.random()` throw. A derived rule is held to that ban. A recipe realm is not the derivation engine.

Replay cost is the fold of the prefix plus the derived pass. The checkpoint in `packages/naive/src/platform/graph/checkpoints.ts` covers own state. Derived content is recomputed on each read, which is what the graph already does for causes and levels. This design does not add a cache for that pass.

```mermaid
flowchart TD
  decl[A template's slot inputs and derivation reads]
  cyc{A cycle}
  decl --> cyc
  cyc -->|yes| refuse[The template check refuses it]
  cyc -->|no| net[The net can be checked for soundness]
```

## The five steps

The plan was run through five steps, in order. Question the requirement, delete, simplify, accelerate, then automate. The result is the design above, and nothing wider.

**Question.** "The model writes the business" is the wrong requirement. The requirement is that every place content must be generated is declared, and a model fills only those places. "Ship the layer as an npm package" is the wrong requirement. Naive is closed source, and the repository is the source. "Build all five layers before a prototype counts" is the wrong requirement. The bar is that the five are defined and the knowledge store is built. "Add a second engine beside the venture graph" is the wrong requirement. Replay, the hash chain, derived kinds, and person-only acts already exist.

**Delete.** Delete a second propagator. Delete retrieval from this design. Naive builds no index. Delete regeneration on every read. Delete a gate that moves itself. Delete Postgres and an RDF export from the scope. The log on disk replays without them.

**Simplify.** Four content kinds, not a new status enum on every record type. One change rule. Declarations live on the function module and the phase module that already exist. The three impact tiers that already exist decide where a gate sits. No fourth tier.

**Accelerate.** A derived node does not wait on a model. The only wait is a gate. A read replays the log.

**Automate.** Automate the derived pass and the stale mark. Do not automate a gate. Fill a generated slot only when its declared inputs are ready, and write the result once.

What remains is this document's design. Slots, rules, and gates on the 13 function templates and the 5 phase templates. A model at the declared slots only. Derivation until a person.

The additions above were run through the same five steps.

**Question.** "Adopt each prior system" is the wrong requirement. The requirement is that each gap is a design on the log, the schema, and the workflow runner that already exist.

**Delete.** Delete a second event store. Delete a second schema language. Delete a structure editor. Delete a shipped copy of LMQL, Guidance, Outlines, or a DSPy compiler. Delete a Petri-net interpreter beside `step`. Delete a snapshot store beside the graph checkpoint.

**Simplify.** One log, and content events are kinds on its lines. One hole type, the JSON Schema fragment. One address, four parts, hashed like a provenance line. One signature file per slot. One net, read off the templates.

**Accelerate.** `readAsOf` and the checkpoint keys already cut a fold. A derived rule does not wait on a model. An address that is already in the log does not call the model.

**Automate.** Automate the projection and the verifying trace. Do not automate a gate. Do not automate a new signature version.

What the additions add is the event model, the hole states, the address, the signature, and the soundness statement. They do not add a store.

The review on 2026-12-10 was run through the same five steps. The open pull requests were the evidence.

**Question.** "A second engine for races, budgets, erasure, injection, quality, and review" is the wrong requirement. The requirement is that each of those uses the lock, the screen, the schema check, the decision, and the run stream that already exist or that an open pull request is adding.

**Delete.** Delete a merge of two model outputs for one address. Delete a token-price ledger and a rate-limit client. Delete crypto-shredding as the default. Delete a second screen and a second acceptance rule. Delete a generation inbox. Delete a cap on gates beyond the tiers. Delete a cross-venture content edge. Delete a cache of derived content. Delete a cycle-tolerant propagator. Delete a CRDT.

**Simplify.** One address, and the first accepted line wins. One call budget, the loop's count. One retraction event, and the bytes stay. One screen, the guardrail screen, on inputs and on tool results. One flag, and it does not unstick a line. One review surface, the decision, the folder, and the run. One venture's log. One refusal for a cycle.

**Accelerate.** A retry that finds the line does not call the model. A quarantined input does not call the model. A derived rule does not wait on a model, a wall clock, or a random draw. A low tier can run with no gate.

**Automate.** Automate the claim, the timeline key, the screen, the schema check, the stale mark, and the cycle check. Do not automate erasure of the bytes, a new signature version, a gate, or a retry the model port does not have.

What the review adds is those rules, the citations of the open pull requests, and the open questions below. It does not add a store.

## Open questions

Only Torian decides these. This document does not.

1. When a derived node reads a generated node that is stale, does it recompute from the last frozen value, or does it wait until the slot is filled again?
2. When a stale slot is queued again, does the model run and freeze a new line on its own at every tier, or does a person have to keep the new text at `costly` and `one_way_door`?
3. When a person edits a generated value, does that value become given, or does it stay generated, with the edit as a new frozen line attributed to the person? A migration that rewrites those bytes is the same question. So is the folder read-back. `naive render folders --read` already writes a person's edit through the router, and open #500 does that on every tick of `naive watch --every`. The idea-slot kind in open #481 never lets a reading overwrite a confirmed slot. That rule is not the answer here.
4. Do the four content kinds register on the one machine beside the lifecycle kinds, or does a record keep its lifecycle kind and carry a content kind beside it?
5. The templates are the source of slots and gates. May a venture add a slot the template does not declare? May a venture add a gate, and not remove one the template declared?
6. The operating rules say an agent may raise a tier and only the founder may lower one, and that this is not enforced. Does that rule bind these gates?
7. When a derived node reads an empty hole, a slot that has never been filled, does the derived node become an empty hole and let the rest of the walk evaluate, or does the walk stop until the hole is filled? A stale hole, which has a frozen value, is question 1 and is not this question.
8. May an optimizer write a new signature version the way a DSPy compiler writes a prompt, or is a new signature version only a person's edit? The signature artifact itself is in this design either way.
9. Open #464's files name seven lifecycle families, on 79 of 89 catalog types. The pull request body still says 77 of 87. Main, from merged #477, names six in `packages/naive/src/records/lifecycles.json`: document, case, request, transaction, plan, and register-entry. Which list does a transitions block extend?
10. May a generated slot run as the reasoning loop in open #494, which calls tools and writes through the router before the step settles, or is a fill one completion through the `Model` port with no tool write?
11. The loop's call budget is a count of replies, and the port leaves out retries, rate limits, and token prices. Who sets that count for a slot? When the budget is spent or the provider refuses, does the same address stay empty until a person reruns it, or does something retry it?
12. A retraction event hides the current value and leaves the line in the chain. May that retraction also destroy the blob? `readAsOf` then cannot open that hash, and a missing blob is not a clean failure: `check-timeline.ts` baselines a line whose blob was never stored from the record as it stands.
13. Schema acceptance makes a fill current, and a judge flag is recorded without changing the verdict, as `reviewRun` already does. Must a declared slot also pass the citation check before the line is current?
14. A slot reads this venture's log. Workspace decisions already flow down into config. Does an inherited workspace decision count as a given input, or is config outside the content graph?
15. Open #492 reports an open run with an unanswered person step as waiting. Open #496's stream reads that run as absent until a run line exists, and until then it has only the `wrote` events. Which reading does a person watching a fill get?
16. Once a person key is active, open #463 refuses a second presentation of the same signed digest before the timeline key is reached. A new nonce can still find the line already written. When a fill is signed, does the retry sign again and then return that line, or is the same signature the retry?
17. Open #486 moves the one-pager's promise to `foundation/mission.json`. Open #476's venture-core view still confirms `core.promise` as that statement. Which record is the statement?

## What this design leaves out

The edge producer that reads a venture and emits lifecycle edges is a separate gap, named in `packages/naive/src/platform/graph/README.md`. This design assumes a read is given the content edges the templates declare. It does not build that producer.

Signing who acted is open #463, and proof of work that counts a line only when the signature verifies is open #526. The actor type on main already has `verified`. The kinds pass `verified: true` for a person. #463 is what makes that flag a checked signature, and #526 is what makes run proof require it once a person key is active. This design does not define the key or the signature. A gate's person is that actor. Until those pull requests land, a line still says who acted the way the provenance line says it today. Issue #514 tracks that work.

The five agent layers other than knowledge stay as AGENT_STACK defined them. This document does not redesign the model, the harness, the runtime, or the tools.

## References

Checked from this environment on 10 December 2026. Each URL below returned HTTP 200, except the ACM DOI links, which returned 403 to this client. Those DOIs are the publisher's identifiers. The open copy listed beside one is the page that resolved.

- Fowler, Martin. "Event Sourcing." 2005. https://martinfowler.com/eaaDev/EventSourcing.html
- Fowler, Martin. "CQRS." 2011. https://martinfowler.com/bliki/CQRS.html
- Omar, Cyrus, Ian Voysey, Michael Hilton, Jonathan Aldrich, and Matthew A. Hammer. "Hazelnut: A Bidirectionally Typed Structure Editor Calculus." POPL 2017. https://arxiv.org/abs/1607.04180 and https://doi.org/10.1145/3009837.3009900
- Omar, Cyrus, Ian Voysey, Ravi Chugh, and Matthew A. Hammer. "Live Functional Programming with Typed Holes." POPL 2019. https://arxiv.org/abs/1805.00155 and https://doi.org/10.1145/3290327
- Agda documentation. "Emacs interaction." The hole commands are in the editor section. https://agda.readthedocs.io/en/latest/tools/emacs-mode.html
- Idris 2 documentation. "Interactive editing." https://idris2.readthedocs.io/en/latest/tutorial/interactive.html
- Dolstra, Eelco. "The Purely Functional Software Deployment Model." PhD thesis, Utrecht, 2006. https://edolstra.github.io/pubs/phd-thesis.pdf
- Bazel. "Remote caching." https://bazel.build/remote/caching
- Mokhov, Andrey, Neil Mitchell, and Simon Peyton Jones. "Build Systems à la Carte." ICFP 2018. https://www.microsoft.com/en-us/research/publication/build-systems-la-carte/ and https://www.microsoft.com/en-us/research/wp-content/uploads/2018/03/build-systems.pdf and https://doi.org/10.1145/3236774
- Salsa. The incremental query library. https://salsa-rs.github.io/salsa/
- Hammer, Matthew A., Khoo Yit Phang, Michael Hicks, and Jeffrey S. Foster. "Adapton: Composable, Demand-Driven Incremental Computation." PLDI 2014. https://doi.org/10.1145/2594291.2594324 and the implementation https://github.com/plum-umd/adapton
- Ceri, Stefano, Georg Gottlob, and Letizia Tanca. "What You Always Wanted to Know About Datalog (And Never Dared to Ask)." IEEE Transactions on Knowledge and Data Engineering 1(1), 1989. https://doi.org/10.1109/69.43410
- Doyle, Jon. "A Truth Maintenance System." Artificial Intelligence 12(3), 1979. https://doi.org/10.1016/0004-3702(79)90008-0
- Temporal. "Workflow definition." Determinism on replay. https://docs.temporal.io/workflow-definition
- Object Management Group. Business Process Model and Notation (BPMN), version 2.0.2. https://www.omg.org/spec/BPMN/2.0.2/
- LangChain. "Interrupts." LangGraph. https://docs.langchain.com/oss/python/langgraph/interrupts
- Erman, Lee D., Frederick Hayes-Roth, Victor R. Lesser, and D. Raj Reddy. "The Hearsay-II Speech-Understanding System: Integrating Knowledge to Resolve Uncertainty." ACM Computing Surveys 12(2), 1980. https://doi.org/10.1145/356810.356816
- Hayes-Roth, Barbara. "A Blackboard Architecture for Control." Artificial Intelligence 26(3), 1985. https://doi.org/10.1016/0004-3702(85)90063-3
- van der Aalst, Wil M. P. "The Application of Petri Nets to Workflow Management." Journal of Circuits, Systems, and Computers 8(1), 1998. https://www.vdaalst.com/publications/p53.pdf and https://doi.org/10.1142/S0218126698000043
- Khattab, Omar, Arnav Singhvi, Paridhi Maheshwari, Zhiyuan Zhang, Keshav Santhanam, Sri Vardhamanan, Saiful Haq, Ashutosh Sharma, Thomas T. Joshi, Hanna Moazam, Heather Miller, Matei Zaharia, and Christopher Potts. "DSPy: Compiling Declarative Language Model Calls into Self-Improving Pipelines." 2023. https://arxiv.org/abs/2310.03714
- JSON Schema. The specification, including draft 2020-12, which is the dialect of Naive's record schemas. https://json-schema.org/specification
- Beurer-Kellner, Luca, Marc Fischer, and Martin Vechev. "Prompting Is Programming: A Query Language for Large Language Models." PLDI 2023. LMQL. https://arxiv.org/abs/2212.06094 and https://doi.org/10.1145/3591300
- Guidance. https://github.com/guidance-ai/guidance
- Outlines. https://dottxt-ai.github.io/outlines/
- Greshake, Kai, Sahar Abdelnabi, Shailesh Mishra, Christoph Endres, Thorsten Holz, and Mario Fritz. "Not what you've signed up for: Compromising Real-World LLM-Integrated Applications with Indirect Prompt Injection." 2023. https://arxiv.org/abs/2302.12173
- OWASP. "OWASP Top 10 for Large Language Model Applications." The indirect prompt injection entry is LLM01 in the current list. https://owasp.org/www-project-top-10-for-large-language-model-applications/
- Regulation (EU) 2016/679, Article 17, right to erasure. The text cited is the copy on legislation.gov.uk, which returned HTTP 200 from this environment. https://www.legislation.gov.uk/eur/2016/679/article/17
