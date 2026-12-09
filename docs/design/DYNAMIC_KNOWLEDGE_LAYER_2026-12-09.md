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

Date: 2026-12-09. This is the target design. The code on main does not work this way yet.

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

The hash-chained log is the replay source. `packages/naive/src/core/provenance.ts` appends one line per write. The line carries `prev`, the previous line's hash, and `hash`. A line written through the timeline also carries `seq`, `timeline_key`, and `events`, as `packages/naive/src/records/provenance-entry.schema.json` describes them. A retry with the same timeline key returns the line already written. That is the idempotence a frozen generation needs. The bytes live in the blob store, and `readAsOf` in `packages/naive/src/store/as-of.ts` reads a record as it was.

The venture graph already has one machine, in `packages/naive/src/platform/graph/machine.ts`. `step` and `replay` fold a node's events. A `DerivedKind` has no events of its own. Its state is a pure function of what it depends on, and `kindProblems` keeps derived kinds acyclic. Propagation in `packages/naive/src/platform/graph/propagate.ts` then raises causes and caps levels along edges. It does not generate content. The `derives` edge kind is already one of the machine's edge kinds. This design uses that edge for a derivation rule, and does not add a second propagator.

Lean is where a derivation rule is provable. `packages/naive/lean/Naive/Graph/Machine.lean` proves the control of `step` and `replay` for every table. `packages/naive/lean/Naive/Graph/Propagate.lean` proves the cause fixpoint settles. `packages/naive/lean/Naive/Terms.lean` is the EE-095 term engine's side. The term engine in `packages/naive/src/terms/engine.ts` admits a term through one pipeline. It does not derive a venture's records. A derivation rule that is a term goes through that pipeline, and the proof is about the function, never about a model's text.

Statements and judgments are the payloads, in the sense the record store already has.

- A statement is a record a person or a frozen generation wrote. There is no `statement` record type. The goal, the problem, the bet, and the rest are the statements. [SYMBOLIC_SYSTEM_ONTOLOGY_2026-11-02.md](./SYMBOLIC_SYSTEM_ONTOLOGY_2026-11-02.md) proposes `Statement` as one assertion and `Judgment` as an assessment of a statement. That note is not a decision. [PALANTIR_ONTOLOGY_2026-11-02.md](./PALANTIR_ONTOLOGY_2026-11-02.md) calls the unit a sourced statement. The unit in the code is the record plus its provenance line.
- A judgment record exists. `packages/naive/src/records/judgment.schema.json` is the output of one model step, at `knowledge/judgments/<id>.json`, written by `packages/naive/src/router/orchestration/model-steps.ts`. The judge answer log, `.naive/judge-answers.jsonl`, is a second record of what the judge was asked, appended by `appendAnswer` in `packages/naive/src/engine/judge-answers.ts`. Both are frozen lines. Neither is a declared slot that marks dependents stale.
- A provenance line can also carry `statement`, `statements`, and `judgment`. In `packages/naive/src/records/provenance-entry.schema.json` those are a confirmed guiding statement, the foundation statements a write to `foundation/core` confirms, and a membership-gate verdict. They are not a model filling a slot.

A decision is the closest gate the code has. The decision kind in `packages/naive/src/engine/kinds/decision.ts` is absent, open, deferred, decided, or withdrawn. Only a person fires `decide`. An agent's attempt is held. A phase advance is also a person's act. A workflow step whose engine is `person` waits on a durable deferred until a person answers. Those three are gates of different scope. This design does not replace them. A content gate is one of those waits, placed where the phase template says the walk must stop.

Postgres is not the store this design replays. The repository ships a filesystem connector. A host may provide Postgres for durable workflow state, through the `sql` hook, when `durable.engine` is `postgres`. The library index is SQLite. An RDF or JSON-LD export was proposed in November 2026 and is not a module in this repository. `packages/naive/src/records/ontology-metamodel.schema.json` maps names to SKOS and OWL. This design does not depend on either export. The log on disk is enough to replay.

## How it runs on Effect

The walk runs on the runtime proposed in [TYPESCRIPT_AND_EFFECT_RUNTIME_2026-11-22.md](./TYPESCRIPT_AND_EFFECT_RUNTIME_2026-11-22.md) and built in `packages/naive/src/core/effect/`. Effect is pinned at 4.1.5. In that release `effect/workflow` is tagged unstable. Durable work stays opt-in. `durable.engine` in `naive.config.json` is `memory` unless it says `sqlite` or `postgres`.

```mermaid
flowchart TD
  given[Given: a person writes through the router]
  plain[Derived: a plain function]
  eff[Derived: an Effect on VentureLayer]
  act["Generated: one Activity, key is slot id plus input hash"]
  log[The provenance line and its blob]
  gate[Gate: the workflow suspends]
  person[A person decides]
  given --> plain
  given --> eff
  plain --> act
  eff --> act
  act -->|runs once, result stored| log
  log --> plain
  log --> gate
  gate --> person
  person -->|the decision is a record| log
```

**Derived.** A rule that already has its inputs is a plain function. The term engine is that shape, and it stays plain. A rule that must read the venture is an Effect over `VentureLayer`. It may ask `VentureFs`, `NaiveConfig`, `Provenance`, and the clock. It does not ask `Judge` and it does not call a model. The same recorded inputs and the same clock return the same value, so a replay recomputes it instead of storing a second authority.

**Generated.** A slot is one activity of an `effect/workflow` workflow. The activity is keyed by the slot id and the hash of its inputs. The first run calls the model, parses the output into the slot's record type, and writes that record through the router. The write still meets the gate and appends a provenance line. The engine stores the activity result. A resume does not run that activity again. That is the frozen rule for the execution. The provenance line is the frozen rule for the business. The tables under `.naive/durable.sqlite` are execution state only. They are not the record of truth, and they can be dropped. A rebuild reads the log, and the activity has to be idempotent so the rebuild does not write the record twice. The handoff workflow already writes through `callEffect` and, on sqlite, does not rerun a finished activity. It does not fill a knowledge slot. On the memory engine a result does not outlive the process, so the provenance line is the only freeze that survives.

**Gates.** A gate suspends the workflow until a person decides. The Effect design draws that wait as `AwaitingReview` on a durable handoff, after the evidence has been written through the router. The handoff workflow that shipped does not enter that state. Its review criteria stay on `run-handoff`. What shipped for a person in the middle is the observed runner. With `--wait` it files one decision and suspends on a `DurableDeferred` named `person/<step>`. `naive workflow resume` completes that point only from a decision a person answered. A content gate is that wait, keyed by the gate id. On the memory engine the deferred does not outlive the process. The decision record does. The runner reads that record before it waits and on every replay, which is how a restart still sees the answer.

**Clock and the log.** A replay does not ask the wall clock for a fact. Business time is `naiveClock` in `packages/naive/src/platform/clock-effect.ts`, provided with `withNaiveClock`. It reads the one clock in `packages/naive/src/platform/clock.ts`, so `NAIVE_NOW` pins a test or a simulation. The Effect design also names `TestClock` as the test layer of the Clock service. Naive does not ship that layer. The hash-chained log is what makes the replay deterministic. The workflow tables only remember which activity already finished.

| Piece | Built | This design |
|---|---|---|
| Workflow engine | Opt-in. Memory by default. Sqlite and postgres are in `packages/naive/src/core/effect/durable.ts` | A workflow whose activities are knowledge slots |
| Activity resume | A finished handoff criterion is not rerun when the engine kept it | The key is the slot id plus the input hash |
| Person wait | `DurableDeferred` on a person step of `naive workflow run --wait` | The same wait for a content gate |
| `AwaitingReview` | Drawn in the Effect design | Not a state of `durable-handoff.ts` |
| `VentureLayer` | `VentureFs`, `NaiveConfig`, `Provenance`, `HostRuntime`, `Judge`, `NaiveProcess` | A derived Effect uses those services and no model |
| Clock | `naiveClock` | `TestClock` stays the name in the Effect design |
| `effect/workflow` | Loaded only on the durable paths. Unstable at 4.1.5 | Slot generation stays behind the same opt-in switch |

## What exists today, and what this designs

Read from main at the time of writing. The root `README.md` still says there is no single node interface and that the venture graph is not built. The code disagrees. `packages/naive/src/platform/graph/machine.ts` is that interface. `packages/naive/src/engine/kinds/index.ts` registers every kind on it. Fifteen are hand-written modules. Six more are generated from a schema's `transitions` block: bug, goal, meeting, meeting-agenda-item, risk, and support-case.

| Piece | Today | This design |
|---|---|---|
| Five agent layers | Defined in AGENT_STACK section 10. Stack tags live in `scripts/stack-layers.json` | Unchanged. The knowledge layer is the one this document makes dynamic |
| Knowledge store | Records, schemas, the router, provenance, blobs, and as-of reads | The same store. Generation and derivation are new behavior on it |
| Model output | A workflow `generate` step can run again on the next occurrence. A judgment record is reused while `state_sha256` is unchanged. The answer log appends one line per request | A declared slot is filled once and frozen. A later read does not call the model |
| Derived content | `DerivedKind` derives a lifecycle status from edges. The route kind is the one. Propagation derives causes and levels, not field values | A derivation rule derives a value, and it is pure |
| Human stop | Decision `decide`, phase advance and recycle, and a `person` workflow step | The same stops, placed by the phase template at the impact tier |
| Staleness | Freshness marks a record stale, expired, or a live hole. An element can carry a stale cause. A document rung goes stale when a bound record's bytes move, and the rungs above it follow | A generated slot goes stale when an input changes, and derived nodes recompute. The three mechanisms above stay what they are |
| Slots on templates | `function.json` and `phase.json` do not declare generation slots. Idea-profile slots are ten onboarding fields on a person's idea, a different thing | Each function and each phase declares its slots, rules, and gates |
| Who may pass a gate | A person. An agent is held or refused, depending on the kind | Unchanged. A gate never decides itself |
| Effect runtime | `VentureLayer`, `naiveClock`, and opt-in durable workflows. `effect/workflow` is unstable at 4.1.5. `AwaitingReview` is drawn in the Effect design and is not a state of the handoff workflow | A derived node is a plain function or an Effect on `VentureLayer`. A generated slot is one activity keyed by slot id and input hash. A gate suspends the workflow until a person decides |
| Distribution | The repository builds `dist/` so a git dependency can install | Closed source. This design does not treat an npm release as the distribution path |

The document rung is the nearest behavior. A bound record changes, the rung is marked stale, and the ladder above it follows. The target is that behavior for every generated slot, not only for a document rung. The element graph's propagation is the nearest pure fixpoint, and it moves harm, not prose.

## Prior art

Each line says what Naive takes and what it does not copy.

**Incremental computation.** A spreadsheet recomputes a formula cell when an input changes, and leaves a cell a person typed alone. Make rebuilds a target when an input is newer. "Build Systems à la Carte" (Mokhov, Mitchell, and Peyton Jones, 2018) separates the scheduler from the rebuilder, so one system can use a dirty bit and another can use a verifying trace. Salsa, the incremental query library rust-analyzer uses, memoizes a query and reruns it when an input revision changes. Adapton (Hammer and others, PLDI 2014) propagates a change through a demand-driven graph. Naive takes the declared inputs, the dirty mark, and the pure recompute. The new part is that the nondeterministic step is not a task to rebuild. It is frozen as an input, the way a person's cell is frozen, and a gate stops the walk. A build system has no person-gate of this kind.

**Rules and Datalog.** Forward chaining takes facts and rules and derives new facts to a fixpoint. Naive takes that for derived nodes only, and only for a pure function. A model call is not a rule. A gate is not a rule. The EE-095 term engine and the Lean proofs cover the function. They do not cover the model's text.

**Truth maintenance.** Doyle's truth maintenance system (Artificial Intelligence, 1979) keeps a belief in or out according to its justifications, and retracts it when a justification fails. Naive takes the justification. A generated or derived value remembers which inputs it came from. Naive does not retract. The old line stays in the log. Stale means the line is not the current value. It does not mean the line is deleted.

**Durable workflows with a person in the middle.** A Temporal workflow is deterministic on replay because each activity result was recorded. A BPMN user task holds the token until a person completes it. A LangGraph interrupt pauses the graph and resumes with the person's value. Naive takes the recorded boundary and the wait. Replay must not call the model again. The new part is that the walk is not a procedure written for one run. The templates declare the slots, and the edges decide what runs next, until a gate.

**Blackboards.** Hearsay-II (Erman, Hayes-Roth, Lesser, and Reddy, Computing Surveys, 1980) and Barbara Hayes-Roth's blackboard control (Artificial Intelligence, 1985) share one board. A knowledge source writes when its precondition matches, and a controller picks the next source. Naive takes the one shared graph. It does not let a source write wherever it can. A slot is declared, filled once, and frozen. Control is the edges and the gates, not a salience scheduler.

## The five steps

The plan was run through five steps, in order. Question the requirement, delete, simplify, accelerate, then automate. The result is the design above, and nothing wider.

**Question.** "The model writes the business" is the wrong requirement. The requirement is that every place content must be generated is declared, and a model fills only those places. "Ship the layer as an npm package" is the wrong requirement. Naive is closed source, and the repository is the source. "Build all five layers before a prototype counts" is the wrong requirement. The bar is that the five are defined and the knowledge store is built. "Add a second engine beside the venture graph" is the wrong requirement. Replay, the hash chain, derived kinds, and person-only acts already exist.

**Delete.** Delete a second propagator. Delete retrieval from this design. Naive builds no index. Delete regeneration on every read. Delete a gate that moves itself. Delete Postgres and an RDF export from the scope. The log on disk replays without them.

**Simplify.** Four content kinds, not a new status enum on every record type. One change rule. Declarations live on the function module and the phase module that already exist. The three impact tiers that already exist decide where a gate sits. No fourth tier.

**Accelerate.** A derived node does not wait on a model. The only wait is a gate. A read replays the log.

**Automate.** Automate the derived pass and the stale mark. Do not automate a gate. Fill a generated slot only when its declared inputs are ready, and write the result once.

What remains is this document's design. Slots, rules, and gates on the 13 function templates and the 5 phase templates. A model at the declared slots only. Derivation until a person.

## Open questions

Only Torian decides these. This document does not.

1. When a derived node reads a generated node that is stale, does it recompute from the last frozen value, or does it wait until the slot is filled again?
2. When a stale slot is queued again, does the model run and freeze a new line on its own at every tier, or does a person have to keep the new text at `costly` and `one_way_door`?
3. When a person edits a generated value, does that value become given, or does it stay generated, with the edit as a new frozen line attributed to the person?
4. Do the four content kinds register on the one machine beside the lifecycle kinds, or does a record keep its lifecycle kind and carry a content kind beside it?
5. The templates are the source of slots and gates. May a venture add a slot the template does not declare? May a venture add a gate, and not remove one the template declared?
6. The operating rules say an agent may raise a tier and only the founder may lower one, and that this is not enforced. Does that rule bind these gates?

## What this design leaves out

The edge producer that reads a venture and emits lifecycle edges is a separate gap, named in `packages/naive/src/platform/graph/README.md`. This design assumes a read is given the content edges the templates declare. It does not build that producer.

Signing who acted is not part of this design. A person and an agent are still named the way the provenance line names them today.

The five agent layers other than knowledge stay as AGENT_STACK defined them. This document does not redesign the model, the harness, the runtime, or the tools.
