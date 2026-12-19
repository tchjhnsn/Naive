# The build method as a program

Up: [Daedalus](../README.md)

Daedalus runs our build method (ground, sketch, agree, build, verify, ship) as an Effect program rather than prose an agent interprets ([EE-369](../../../decisions/EE-369.json)). The program owns stage order, prerequisites, retries, timeouts and who may act. Each run is a stateful node kind (`method-run`) on the architecture graph. pstack is pinned and vendored read-only, and our own work instructions (gap hunt, runtime view, master design, master build, state machines and Effect, decision record, Naive docs writing) ship in each Daedalus release as versioned prompt text ([EE-413](../../../decisions/EE-413.json)). Inside `ground`, a deterministic code router picks the inquiry method from the question type ([EE-393](../../../decisions/EE-393.json)).

| Field | Value |
|---|---|
| Viewpoint ([ISO/IEC/IEEE 42010](ref:iso-iec-ieee-42010)) | Metamodel, Daedalus's standard, with Effect platform bindings in the white box |
| Layer (MOF) | M2, metamodel |
| Platform (MDA, relative) | Independent of the Naive platform; black box independent of the Effect platform; white box specific to the Effect platform and `packages/daedalus` |
| Stage ([ISO/IEC/IEEE 15288](ref:iso-iec-ieee-15288)) | architecture definition |
| Verification method | analysis: [models/method-run](../models/method-run/README.md), [TLA+](ref:tla-plus) (TLC 1.7.4), five configs (`design.cfg` holds in 128 distinct states; four bug configs break their invariants); pending person review |
| Evidence | [MethodRun.tla](../models/method-run/MethodRun.tla) and its five configs under [models/method-run](../models/method-run/README.md) |
| Encoded as schema | no |
| Implemented | not built (roadmap item `daedalus-method-program`). Built pieces it calls: preflight agreement check, claim lock and release pin |
| Sources | [EE-369](../../../decisions/EE-369.json), [EE-392](../../../decisions/EE-392.json), [EE-393](../../../decisions/EE-393.json), [EE-405](../../../decisions/EE-405.json), [EE-406](../../../decisions/EE-406.json), [EE-407](../../../decisions/EE-407.json), [EE-408](../../../decisions/EE-408.json), [EE-413](../../../decisions/EE-413.json), [EE-445](../../../decisions/EE-445.json), [EE-446](../../../decisions/EE-446.json), [EE-447](../../../decisions/EE-447.json), [EE-448](../../../decisions/EE-448.json) |
| Fold pass | rewritten 2026-12-19 to the 13 sections of [EE-406](../../../decisions/EE-406.json) from the earlier summary; Torian approved its recommendations on 2026-12-19 at 11:32Z, recorded as EE-445 to EE-448 |
| Serves | FD1 (stateful objects on one graph), FD2 (workflows are Effect programs, skills are prompt text) and FD3 (only a person decides), [A0](../../A0-architecture-drivers/README.md) |

## Stakeholders and concerns

- **Torian (founder and owner).** Agents must never skip agreement, invent decisions or verify their own work. He wants every stage transition enforced by code, every open choice surfaced before build, and pstack upgrades gated on the canary corpus so nothing silently drifts.
- **Outside builders and spec writers (Cursor, Claude, Hermes).** They need one unambiguous sequence of stages, pinned work instructions that do not shift mid-run, and machine-checked preconditions so a run fails closed instead of guessing.
- **Independent verifiers.** They need a clear boundary between `build` and `verify`, a pinned spec and instruction hash to check against, and a structural rule that a builder cannot post its own passing verdict.
- **Downstream repositories pinning Daedalus.** They consume the build method through their release pin in `company/daedalus.json` and need every work instruction and pstack skill to be reproducible at that pin.

## Context

This view realizes [ISO/IEC/IEEE 15288](ref:iso-iec-ieee-15288) process 6.2.1 (Life cycle model management) inside Daedalus's groundwork ([groundwork and who runs it](../groundwork-and-who-runs-it/README.md)). It sits between the [architecture standard](../architecture-standard/README.md) (which defines what a complete view and spec contain) and [Build readiness](../../D11-build-readiness/README.md) (which gates claiming and merging open builds).

```mermaid
flowchart LR
  person["Person (Torian)"]
  agent["Agent (spec writer or builder)"]
  verifier["Independent verifier"]
  program["Build method program (method-run)"]
  pstack["Vendored pstack pin (read-only)"]
  wi["Versioned work instructions"]
  checks["Daedalus checks and preflight"]
  git["Repository and merge queue"]

  person -- "agrees decisions, cancels run" --> program
  agent -- "runs generate or judge steps" --> program
  verifier -- "posts PASS or PASS+NOTES" --> program
  program -- "pins at start" --> pstack
  program -- "pins at start" --> wi
  program -- "calls code gates" --> checks
  program -- "advances PR and merges" --> git
```

Inside this view: the six-stage lifecycle (`ground`, `sketch`, `agree`, `build`, `verify`, `ship`), the `method-run` node kind, the question-type inquiry router ([EE-393](../../../decisions/EE-393.json)), the pinned work-instruction bundle ([EE-413](../../../decisions/EE-413.json)), and the vendored read-only pstack pin ([EE-369](../../../decisions/EE-369.json)).

Outside this view: the 13-section view schema itself ([architecture standard](../architecture-standard/README.md)), build claiming and merge-queue gating ([Build readiness](../../D11-build-readiness/README.md)), the Naive product's own venture workflows ([Programs](../../B15-programs/README.md)), and the CI release tagger ([testing and releases](../testing-and-releases/README.md)).

## Black box

### Purpose

Replace prose-followed engineering rituals with one deterministic, resumable program that enforces the purpose-first order (ground, sketch, agree, build, verify, ship), separates code decisions from model answers, and ensures only a person approves design choices and only an independent verifier clears a build to ship.

### Function

| Capability | Input | Output | Rule |
|---|---|---|---|
| Start a method run | target id (view, roadmap item or build), actor id | live `method-run` in `ground` with pinned instruction bundle hash and pstack version | refuses if another live run holds the same target or if the pstack pin does not match the vendored copy |
| Route an inquiry question | question text, optional prior survey result | routed method: `standards-survey`, `gap-hunt` or `scholastic-disputation` | model classifies the question as `selection`, `missing` or `contested`; code picks the method; `contested` without at least two surviving survey positions is routed to `standards-survey` first ([EE-393](../../../decisions/EE-393.json)) |
| Run a stage step | pinned work instruction id, typed step input | schema-checked step artifact and updated run state | each step declares its engine (`code`, `judge`, `generate` or `person`) and reads only the text pinned when the run started |
| Gate stage transitions | current stage, required evidence, actor | next stage or structured refusal | `agree` -> `build` requires a person's agreement id; `verify` -> `ship` requires a verifier distinct from the builder |
| Verify pstack pin | pinned version file and vendored tree | pass or failing check finding | refuses any diff between the pin and the read-only vendored copy; upgrades require a canary corpus pass ([EE-369](../../../decisions/EE-369.json)) |

### Authority

| Event | Who may fire | What an unauthorized attempt does |
|---|---|---|
| `start`, `classify-and-route`, `advance-sketch`, `request-agreement`, `advance-verify`, `land`, `fail` | system (program code) or agent invoking the CLI | refused if stage preconditions fail |
| `person-agree` | person only (Torian or a delegated human owner, carrying a well-formed EE id or person message id) | an agent's attempt is refused and the run stays suspended in `agree` |
| `verifier-pass` | independent verifier only (`verifier != builder`) | a builder attempting to verify its own build is refused and the run stays in `verify` |
| `cancel` | person or system timeout/abort | moves any non-terminal stage to `cancelled` |
| Promote a work instruction to `in-force` or bump the pstack pin | person only | a model may draft text, never put a version in force ([EE-413](../../../decisions/EE-413.json)) |

### Behavior

A `method-run` moves linearly through six stages: `ground` -> `sketch` -> `agree` -> `build` -> `verify` -> `ship` -> `done`. Any live stage may end in `cancelled` or `failed`; `done`, `cancelled` and `failed` are absorbing.

```mermaid
stateDiagram-v2
  [*] --> ground: start (pins instructions + pstack)
  ground --> ground: classify-and-route (survey / gap-hunt / disputation)
  ground --> sketch: advance-sketch
  sketch --> agree: request-agreement (suspend for person)
  agree --> build: person-agree (person only)
  build --> verify: advance-verify
  verify --> ship: verifier-pass (verifier != builder)
  ship --> done: land
  ground --> cancelled: cancel
  sketch --> cancelled: cancel
  agree --> cancelled: cancel
  build --> cancelled: cancel
  verify --> cancelled: cancel
  ship --> cancelled: cancel
```

Four invariants hold on every reachable state (checked in [MethodRun.tla](../models/method-run/MethodRun.tla)):
1. `BuildRequiresPersonAgreement`: no run reaches `build`, `verify`, `ship` or `done` without `agreedByPerson = TRUE`.
2. `DisputationRequiresSurvey`: `methodUsed = "disputation"` implies `surveyPositions >= 2`.
3. `PinnedInstructionsImmutable`: every step reads the work instruction version pinned at `start`, never a newer version promoted mid-run.
4. `IndependentVerifier`: reaching `ship` or `done` requires `verifier != "none"` and `verifier != builder`.

### Structure

| Record or item | Identity | Key fields |
|---|---|---|
| `method-run` node | `daedalus:method-run/<id>` | `target`, `stage`, `pinnedInstructionHash`, `pinnedPstackVersion`, `surveyPositions`, `methodUsed`, `agreedByPerson`, `builder`, `verifier`, `startedAt`, `updatedAt` |
| Work instruction ([ISO 10007](ref:iso-10007) configuration item) | `daedalus:work-instruction/<id>` | `id`, `version` (sha256 of text), `status` (`drafted`, `in-force`, `superseded`, `retired`), `extendsPstackPrinciple`, `text` |
| pstack pin | `daedalus:pstack-pin` | `version`, `license` (MIT notice), `treeSha256`, `canaryPassedAt` |
| Inquiry routing record | embedded in `method-run` | `question`, `classifiedType` (`selection`, `missing`, `contested`), `surveyPositions`, `routedMethod` |

### Derivation

- **Routed method** is a pure function of `(classifiedType, surveyPositions)`: `selection` -> `standards-survey`; `missing` -> `gap-hunt`; `contested` with `surveyPositions >= 2` -> `scholastic-disputation`, else `standards-survey`.
- **Instruction bundle hash** is the sha256 over the sorted `(id, version)` pairs of all `in-force` work instructions plus the pinned pstack tree hash at `start`.
- **Run readiness for next stage** is derived from the graph's artifacts (grounding record, TLC model result, person agreement id, local checks, independent verifier verdict, merged commit), never from a hand-set flag.

### Effects

- Persists `method-run` state transitions and step outputs to the repository/graph store.
- Suspends at `agree` and resumes only when a person's signed agreement event arrives.
- Invokes Daedalus checks (`tla.ts`, `preflight.ts`, `citations.ts`, `check-view-sections.ts`, `check-design-docs.ts`) as code steps.
- Writes no production deployment or external outreach; any GitHub pull request or merge action flows through the existing claim and merge-queue gates.

### Observation

- Every `method-run` emits structured events (`started`, `routed`, `step-done`, `waiting-person`, `agreed`, `verified`, `landed`, `cancelled`, `failed`) with the pinned instruction hash and actor id.
- A CLI status command prints the current stage, pinned versions, last completed step, and exact missing precondition blocking the next stage.
- A check reports orphan work instructions (instructions declared by no step) and pin drift between the pstack pin and vendored tree.

## White box

### Purpose

Realize the six-stage build method as one durable Effect workflow in `packages/daedalus`, binding every stage gate to code and every prompt to a pinned file so no agent can silently reorder stages or drift from the standard. Binding: [groundwork and who runs it](../groundwork-and-who-runs-it/README.md) and [EE-369](../../../decisions/EE-369.json).

### Function

The program is defined with `Workflow.make` and its steps with `Activity.make` and `Activity.retry`, with typed payloads and errors via `Schema.Struct`. The inquiry router is a pure `Match` function over the classified question type and survey count. The program itself is not built. Binding: `tools/repos/effect/packages/effect/src/workflow/Workflow.ts` (`Workflow.make`, `Workflow.scope`, `Workflow.suspend`), `tools/repos/effect/packages/effect/src/workflow/Activity.ts` (`Activity.make`, `Activity.retry`, `Activity.idempotencyKey`), `tools/repos/effect/packages/effect/src/Match.ts`, and `tools/repos/effect/packages/effect/src/Schema.ts`.

### Authority

Person agreement at `agree` is checked with the same form validator preflight already uses (`wellFormedAgreement`), rejecting any id that is neither an EE decision id nor a person message id; verifier independence compares the verifier actor id against the recorded builder actor id in code. Binding: [`wellFormedAgreement` in `packages/daedalus/scripts/preflight.ts`](../../../../packages/daedalus/scripts/preflight.ts#L188-L190).

### Behavior

The `method-run` lifecycle is governed by the statechart in [MethodRun.tla](../models/method-run/MethodRun.tla). Long waits (such as `agree` waiting on a person) suspend the workflow via `Workflow.suspend` and hold durable resources at `Workflow.scope`, never inside a single activity's scope, so a killed process resumes without repeating completed steps. Binding: [MethodRun.tla](../models/method-run/MethodRun.tla) and `tools/repos/effect/packages/effect/src/workflow/Workflow.ts` (`Workflow.scope`, `Workflow.suspend`).

### Structure

| Module or path | Role | Status |
|---|---|---|
| `packages/daedalus/work-instructions/` | Versioned prompt text for our own skills (gap-hunt, runtime-view, master-design, master-build, state-machines-and-effect, decision-record) | partly built: 6 files copied on 2026-12-19; manifest with sha256 versions and `extendsPstackPrinciple` is not built |
| `tools/repos/pstack/` | Read-only vendored copy of pstack with MIT notice and pin file | not built (EE-369) |
| `packages/daedalus/src/method/router.ts` | Pure question-type router (`selection`, `missing`, `contested`) | not built (EE-393) |
| `packages/daedalus/src/method/run.ts` | `method-run` node kind table and Effect workflow program | not built (roadmap item `daedalus-method-program`) |
| `packages/daedalus/src/checks/check-pstack-pin.ts` | Verifies vendored pstack tree matches its pin and carries its MIT notice | not built (EE-369) |

Binding: `packages/daedalus/work-instructions/master-design.md` and `packages/daedalus/src/kinds.ts` (the existing Daedalus derived-kind pattern).

### Derivation

The router and bundle-hash functions are pure TypeScript functions with zero I/O, tested by deliberate-break unit tests on in-memory inputs; the pstack pin check hashes the vendored directory through `VentureFs` just as `doc-pins.ts` hashes pinned lines. Binding: `packages/daedalus/src/checks/doc-pins.ts` and `packages/daedalus/src/testing/release.ts`.

### Effects

Every file read, subprocess call (`tla.ts`, `preflight.ts`, git) and model invocation runs through Effect services (`Context.Service` / `Layer`) with tagged errors from `packages/naive/src/core/effect/errors.ts`, and effects execute only at the CLI entry point. Binding: `tools/repos/effect/packages/effect/src/Effect.ts` (`Effect.fn`), `tools/repos/effect/packages/effect/src/Context.ts`, `tools/repos/effect/packages/effect/src/Layer.ts`, and `packages/naive/src/core/effect/errors.ts`.

### Observation

Each activity records a structured run event (stage, pinned bundle hash, actor, duration, outcome) via `Clock` and `Ref` / append-only event log, and the CLI `--json` output reports the run node and the exact unsatisfied guard when a transition is refused. Binding: `tools/repos/effect/packages/effect/src/Clock.ts` and `packages/daedalus/src/testing/runner.ts`.

## Relationships

| From | Edge | To | What it means |
|---|---|---|---|
| this view | realizes | [ISO/IEC/IEEE 15288](ref:iso-iec-ieee-15288) 6.2.1 in [groundwork and who runs it](../groundwork-and-who-runs-it/README.md) | supplies the executable life-cycle model for Daedalus |
| this view | realizes | roadmap item `daedalus-method-program` | the roadmap item that builds the vendored pstack pin, versioned work instructions, router and method program |
| this view | uses | [the architecture standard](../architecture-standard/README.md) | reads the 13-section view definition during `sketch` |
| this view | uses | [Build readiness](../../D11-build-readiness/README.md) | relies on claims, frozen tests and preflight during `build`, `verify` and `ship` |
| this view | uses | [testing and releases](../testing-and-releases/README.md) | runs the canary corpus on every pstack upgrade and ships work instructions inside each Daedalus release |
| this view | aligns with | [Programs](../../B15-programs/README.md) | follows the same [EE-413](../../../decisions/EE-413.json) work-instruction lifecycle and [IDEF0](ref:idef0) control model |

## Runtime view

### Happy path: one design-and-build run from question to merge

Trigger: an agent or person starts a method run for a new capability.

```mermaid
sequenceDiagram
  participant P as Person (Torian)
  participant A as Agent (spec writer / builder)
  participant M as Method program (method-run)
  participant V as Independent verifier
  participant Q as Merge queue

  A->>M: start(target)
  Note over M: stage = ground, pins in-force instructions + pstack
  A->>M: classify question -> "contested" (no survey yet)
  M-->>A: code router refuses disputation, routes to standards-survey
  A->>M: standards-survey returns 2 surviving positions
  M-->>A: code router allows scholastic-disputation
  A->>M: advance-sketch (architect + TLA+ model + 13-section view)
  Note over M: stage = sketch -> agree (Workflow.suspend)
  M->>P: request agreement on open decisions
  P->>M: person-agree(EE-id / message-id)
  Note over M: stage = build, builder = agentA
  A->>M: implement bodies against frozen tests, advance-verify
  Note over M: stage = verify
  V->>M: verifier-pass(agentB != agentA)
  Note over M: stage = ship
  M->>Q: enqueue PR
  Q-->>M: merged on main (stage = done)
```

### Failure scenarios (from TLC bug configs)

Each bug config of [MethodRun.tla](../models/method-run/MethodRun.tla) produces a shortest counterexample that the design closes:

1. **Agent skips person agreement (`skipagree.cfg`).** `skipagree.cfg` breaks `BuildRequiresPersonAgreement` in 5 states: `Start` -> `RunSurvey` -> `AdvanceSketch` -> `AgentSkipAgree` enters `build` while `agreedByPerson = FALSE`. The design closes this by exposing no transition from `sketch` to `build` and checking `wellFormedAgreement` on `person-agree`.
2. **Uncontested disputation (`uncontested.cfg`).** `uncontested.cfg` breaks `DisputationRequiresSurvey` in 3 states: `Start` -> `RunDisputation` runs a scholastic disputation with `surveyPositions = 0`. The design closes this in the pure code router: `contested` routes to `standards-survey` unless `surveyPositions >= 2`.
3. **Mid-run instruction drift (`midrundrift.cfg`).** `midrundrift.cfg` breaks `PinnedInstructionsImmutable` in 4 states: `Start` (pins v1) -> `UpgradeInstruction` (v2 enters force) -> `RunSurvey` reads v2 instead of pinned v1. The design closes this by pinning the bundle hash in the `method-run` node at `Start` and resolving every step's prompt strictly by its pinned hash.
4. **Builder self-verifies (`selfverify.cfg`).** `selfverify.cfg` breaks `IndependentVerifier` in 8 states: `Start` -> `RunSurvey` -> `AdvanceSketch` -> `RequestAgree` -> `PersonAgree` (`builder = agentA`) -> `AdvanceVerify` -> `VerifierPass` with `verifier = agentA`. The design closes this by rejecting `verifier-pass` in code whenever `verifier === builder`.

## Models

| Model and config | Property | TLC result (TLC 1.7.4) |
|---|---|---|
| [MethodRun.tla](../models/method-run/MethodRun.tla) with `design.cfg` | `TypeOK`, `BuildRequiresPersonAgreement`, `DisputationRequiresSurvey`, `PinnedInstructionsImmutable`, `IndependentVerifier` | holds: 128 distinct states (262 generated, 0 left on queue) |
| [MethodRun.tla](../models/method-run/MethodRun.tla) with `skipagree.cfg` | `BuildRequiresPersonAgreement` | breaks in 5 states |
| [MethodRun.tla](../models/method-run/MethodRun.tla) with `uncontested.cfg` | `DisputationRequiresSurvey` | breaks in 3 states |
| [MethodRun.tla](../models/method-run/MethodRun.tla) with `midrundrift.cfg` | `PinnedInstructionsImmutable` | breaks in 4 states |
| [MethodRun.tla](../models/method-run/MethodRun.tla) with `selfverify.cfg` | `IndependentVerifier` | breaks in 8 states |

## Quality

Read against [ISO/IEC 25010](ref:iso-iec-25010).

| Characteristic | Target | How it is verified |
|---|---|---|
| Functional suitability | every stage transition, inquiry route and authority check is decided by code, never by model prose | `MethodRun.tla` (`design.cfg` holds, four bug configs break) and future deliberate-break unit tests |
| Reliability | a killed or paused run resumes from the last completed durable activity without re-running finished steps or losing its pinned instruction hash | `Workflow.scope` and `Activity.idempotencyKey` binding; restart test in build acceptance suite (not built) |
| Security (integrity and non-repudiation) | no agent can forge `person-agree` or self-verify; vendored pstack matches its pinned hash and carries its MIT notice | `wellFormedAgreement`, `verifier !== builder` guard, and `check-pstack-pin.ts` (not built) |
| Maintainability | adding or updating a work instruction changes one versioned file and its manifest hash without touching workflow control flow | work-instruction manifest check and orphan-instruction check (not built) |

## Standards

| Standard | How this view uses it |
|---|---|
| [ISO/IEC/IEEE 42010](ref:iso-iec-ieee-42010) | This page is an architecture view with a named viewpoint and the 13 sections of [EE-406](../../../decisions/EE-406.json) |
| [ISO/IEC/IEEE 15288](ref:iso-iec-ieee-15288) | Realizes process 6.2.1 (Life cycle model management) and sits at the `architecture definition` stage |
| [ISO/IEC 25010](ref:iso-iec-25010) | Supplies the quality characteristics in the Quality section |
| [ISO 9001](ref:iso-9001) | Clause 7.5: each work instruction is the documented how of one step ([EE-413](../../../decisions/EE-413.json)) |
| [ISO 10007](ref:iso-10007) | Configuration management: each work instruction and pstack pin is a versioned configuration item with hash identity |
| [IDEF0](ref:idef0) | A work instruction is the control arrow governing a step activity |
| [TLA+](ref:tla-plus) | Formal statechart verification of `MethodRun.tla` under TLC |

## Decisions

| Decision | What it settles for this view | Enforcer |
|---|---|---|
| [EE-369](../../../decisions/EE-369.json) | pstack is pinned and vendored read-only; the build method becomes an Effect program calling skills as prompt text; our skills layer on pstack and name the principle they extend | `needs-judgment` until `check-pstack-pin.ts` and the method program are built |
| [EE-392](../../../decisions/EE-392.json) | Daedalus is one package holding the general standard and its Effect binding | `packages/daedalus/src/placement.ts` |
| [EE-393](../../../decisions/EE-393.json) | Question type selects the inquiry method in code (`selection` -> survey, `missing` -> gap hunt, `contested` -> disputation only after a survey leaves 2+ positions) | `needs-judgment` until `router.ts` and its tests are built |
| [EE-405](../../../decisions/EE-405.json), [EE-406](../../../decisions/EE-406.json) | Eight aspects on both black-box and white-box sides, and the 13 sections of a complete view | `packages/daedalus/src/checks/check-view-sections.ts` |
| [EE-407](../../../decisions/EE-407.json), [EE-408](../../../decisions/EE-408.json) | Groundwork precedes idea technical processes; Daedalus runs rule-settled processes as programs and people keep decisions and validation | `needs-judgment` |
| [EE-413](../../../decisions/EE-413.json) | Work instructions are versioned configuration items pinned at run start; only a person puts a version in force | `docs/master/B15-programs/models/work-instruction/WorkInstruction.tla` and `needs-judgment` |

| [EE-445](../../../decisions/EE-445.json) | Each `method-run` is one append-only event record per run, one JSON file per run in a dedicated git-tracked folder, never a shared ledger file | `needs-judgment` until the `method-run` store is built |
| [EE-446](../../../decisions/EE-446.json) | pstack is vendored read-only under `tools/repos/pstack/` with its MIT notice, pinned in `company/pstack.json`, and checked by `check-pstack-pin.ts` <!-- claim-ok: EE-446 vendoring pending --> | `needs-judgment` until `check-pstack-pin.ts` is built |
| [EE-447](../../../decisions/EE-447.json) | Every shipped work instruction is tracked in a manifest with `id`, sha256 `version`, `status` and `extendsPstackPrinciple`, with an orphan check on a shrink-only baseline | `needs-judgment` until the manifest and orphan check are built |
| [EE-448](../../../decisions/EE-448.json) | Stage retries, timeouts and token ceilings live in one typed config (3 retries per code or judge step, no automatic retry on `person-agree`, cancel on timeout); a run records the `main` sha at `start` and fails closed before `agree` or `ship` if a view or decision it read changed | `needs-judgment` until the stage budget config and stale-base guard are built |

Torian approved these four decisions on 2026-12-19 at 11:32Z, on the recommendations in pull request #987.

## Gap table

| # | State | Answer |
|---|---|---|
| 1 | answered | A work instruction changed while a run is live never mutates the run: [MethodRun.tla](../models/method-run/MethodRun.tla) (`PinnedInstructionsImmutable`, `midrundrift.cfg`) and [EE-413](../../../decisions/EE-413.json) |
| 2 | open | If a view or decision the run read changes on `main` mid-run, the run must detect the stale base hash before `agree` or `ship`; stale-input invalidation is not built |
| 3 | answered | A person or agent starts a run via `start`; a run cannot start itself because `Start` requires `stage = "idle"` and external invocation ([Black box: Authority](#authority)) |
| 4 | answered | Missing inputs (missing survey positions, missing agreement id, missing pstack pin) fail closed at the stage guard ([Black box: Function](#function)) |
| 5 | answered | A person who answers late or never leaves the run suspended in `agree` at `Workflow.scope` until `person-agree` or `cancel` ([White box: Behavior](#behavior)) |
| 6 | open | Duplicate event delivery is handled by `Activity.idempotencyKey`, but idempotent event deduplication for `method-run` transitions is not built |
| 7 | answered | Wrong model answers (bad classification, bad sketch, broken build) are caught by the code router, TLC model checks, frozen acceptance tests and an independent verifier ([Runtime view](#runtime-view)) |
| 8 | open | Per-stage retry limits, step timeouts and token budgets bound cost and time, but the stage budget configuration is not built |
| 9 | answered | Nothing leaves the box irreversibly inside the method program; merges go through the merge queue and external outreach is outside this view ([Context](#context)) |
| 10 | answered | Concurrent runs on the same target are refused at `start` using the atomic claim lock ([models/claim](../models/claim/README.md)) |
| 11 | answered | A run ended or cancelled part way transitions from any live stage to absorbing `cancelled` ([MethodRun.tla](../models/method-run/MethodRun.tla), `Cancel`) |
| 12 | answered | Authority per event is fixed in [Black box: Authority](#authority): only a person fires `person-agree`, and only an independent verifier fires `verifier-pass` |

## Open work

All build units belong to roadmap item `daedalus-method-program` (not built):

1. **Vendor and pin pstack (`check-pstack-pin`).** Add the read-only vendored pstack tree with its MIT license notice, its pin file, and `packages/daedalus/src/checks/check-pstack-pin.ts` wired into CI and the canary corpus. Not built.
2. **Work-instruction manifest and version check.** Give each file in `packages/daedalus/work-instructions/` an id, sha256 version, status and `extendsPstackPrinciple` field, plus an orphan-instruction check on a shrink-only baseline. Not built.
3. **Inquiry method router (`packages/daedalus/src/method/router.ts`).** Pure code router implementing [EE-393](../../../decisions/EE-393.json) with deliberate-break unit tests. Not built.
4. **`method-run` node kind and Effect workflow (`packages/daedalus/src/method/run.ts`).** Statechart table, durable Effect `Workflow.make` / `Activity.make` runner, CLI entry and restart/authority acceptance tests. Not built.

### Folded out of this view

Nothing was deleted from the prior summary: the three-row build-state table and the question-type routing table from the earlier `build-method-program/README.md` were expanded into the 13 sections above.
