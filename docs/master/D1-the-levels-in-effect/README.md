# D1. The levels in Effect

Up: [the master design](../README.md)

| Field | Value |
|---|---|
| Viewpoint ([ISO/IEC/IEEE 42010](ref:iso-iec-ieee-42010)) | Binding to the Effect platform |
| Layer (MOF) | Binding (realizes M2 and M1 on the Effect platform) |
| Platform (MDA, relative) | Specific to the Effect platform (effect@4.2.1, vendored and pinned; every module used behind a Naive port) |
| Stage ([ISO/IEC/IEEE 15288](ref:iso-iec-ieee-15288)) | design definition |
| Verification method | analysis: TLA+ models [`models/scope/Scope.tla`](models/scope/Scope.tla) and [`models/deadletter/DeadLetter.tla`](models/deadletter/DeadLetter.tla) |
| Evidence | [`models/scope/Scope.tla`](models/scope/Scope.tla), [`models/deadletter/DeadLetter.tla`](models/deadletter/DeadLetter.tla), vendored `effect@4.2.1` source |
| Encoded as schema | no |
| Implemented | no |
| Sources | 24 How each level runs in Effect (agreed 03:00Z); 24 Scope: where resources live (agreed 03:10Z); B10 Siblings (Effect side, moved 04:18Z) |
| Fold pass | folded 2026-12-15, verified by Torian 04:43Z |
| Serves | FD2 (every level and workflow is an Effect program), FD4 (bounded spend, bounded loops and acyclic graphs), FD5 (replay-safe versioned execution) |
| Binds | [B1](../B1-levels-0-to-6/README.md) (levels), [B10](../B10-wiring-hand-off-and-resource-lifetime/README.md) (wiring, hand-off, lifetime), [B8](../B8-inputs-import-fail-request/README.md) (missing import), [B7](../B7-ownership-and-master-records/README.md) (master record write handle) |

## 2. Stakeholders and concerns

| Stakeholder | Primary concern |
|---|---|
| Founder (Torian) | Every level from 0 (venture) to 6 (step) binds cleanly to vendored Effect 4.2.1 with zero silent deadlocks, zero leaked resources across long person waits, and strict budget and cycle checks before spend. |
| Platform and engine builders | Exact Effect primitives per level (`WorkflowEngine`, `LayerMap`, `Workflow.make`, `Effect.fn`, `Activity`, `Deferred`, `DurableDeferred`, `DurableQueue`, `DurableClock`, `Graph`, `Scope`) verified against vendored `tools/repos/effect/`. |
| Function and process authors | Parent-declared wiring compiles into topological concurrent layers with typed `importRecord` keys, per-output hand-off and disallowed operation/engine pairs caught at type-check time. |

## 3. Context

D1 binds the platform-independent metamodel of [B1](../B1-levels-0-to-6/README.md) and wiring rules of [B10](../B10-wiring-hand-off-and-resource-lifetime/README.md) to vendored `effect@4.2.1` (`tools/repos/effect/packages/effect/src/`). Every Effect module sits behind a Naive port.

**Naming traps (keep strictly apart in code):**
- Effect's `Activity` is a memoized side effect with an idempotency key: that is our **level 6 step**, not our level 4 activity.
- Effect's `Worker` is a thread or child process, not our digital worker ([D4](../D4-durability-cluster-and-workers/README.md)).
- Effect's `Scope` governs resource release lifetime, not a level's ICOM boundary.

## 4. Black box

| Aspect | Specification |
|---|---|
| Purpose | Bind levels 0 to 6, resource scopes across suspension, sibling wiring and hand-off, record-state triggers, spend/loop bounds, and R4/R5 versioned execution to Effect 4.2.1. |
| Function | Run level 3 processes as durable workflows; wire siblings via acyclic topological graphs and per-output in-run `Deferred` handles; race worker `DurableQueue` tasks against `DurableClock` deadlines; enforce budget-before-spend and loop/queue caps; pin runs to versioned workflows while joining open runs across versions. |
| Authority | Person tasks complete only from signed acts appended to the timeline by the `Business` entity; spending steps check the budget service and pause on a person wait on `BudgetExceeded`; dead-lettered worker items are never auto-requeued (only a person's act on the raised request starts a new attempt). |
| Behavior | Effects execute only at entry points (CLI, MCP, HTTP API). Suspended cluster workflow activations close after 10 seconds idle, so resources needed after a wait are re-acquired in the workflow body on replay. Worker tasks race result vs deadline with `OneOutcome` semantics. |
| Structure | Level 0 = runtime (`WorkflowEngine`, `Business` entity, timeline, `LayerMap`); Level 1 and 2 = module + `Layer`; Level 3 = `Workflow.make`; Level 4 = workflow region; Level 5 = `Effect.fn`; Level 6 = memoized `Activity` (side effects and `importRecord`) or pure step (`compute`, `compile`). |
| Derivation | Sibling execution order derives from `Graph.topo` and `Graph.isAcyclic` over declared wiring; level 1 climb derives statically from declared `inputs` typing `importRecord`. |
| Effects | Memoized `Activity` side effects, `DurableQueue` offers with explicit depth checks, `Business` entity `Send` and `SubmitAct` messages, and `Workflow.addFinalizer` one-time completion cleanup. |
| Observation | Timeline entries for activity entry/exit, metered cost entries (with `Tokenizer` estimates reconciled by request id), `RecordMissing` and timeout requests, and `BudgetExceeded` tagged errors. |

### How each level runs in Effect (agreed 03:00Z)

| Level | Effect form | Notes |
|---|---|---|
| 0 venture | The Naive platform runtime: `WorkflowEngine` ([D4](../D4-durability-cluster-and-workers/README.md)), one `Business` entity router per business, timeline, and one `Layer` per business from `LayerMap` ([D5](../D5-other-effect-modules/README.md)) | Effects run only at entry points. Signed person acts complete a `DurableDeferred` token after timeline append; outbound messages leave as `Send` messages on `Business` with optional `DeliverAt` (confirmed 04:43Z). |
| 1 function | Module and `Layer` (grouping, not running) | Climb computed from declarations: `importRecord` is keyed by declared `inputs` so undeclared reads fail to compile (EE-338); missing records raise `RecordMissing` ([D2](../D2-element-and-record-type-modules-in-effect/README.md), [B8](../B8-inputs-import-fail-request/README.md)). |
| 2 process group | Module and `Layer` | Provides the single write handle to its master record as a service. |
| 3 process | `Workflow.make`, durable | Payload = trigger; success = intended result; errors tagged; body wires children only. |
| 4 activity | Region of workflow body | Entry and exit are timeline events advancing run state. |
| 5 task | `Effect.fn` with one performer | Person = `DurableDeferred` for signed act; worker = `DurableQueue` item (at-least-once, idempotent) raced against `DurableClock` deadline via `DurableDeferred.raceAll` (EE-338); generated plan runs via fixed interpreter. |
| 6 step | Side effects (`store`, `model`, `judge`, `send`) and `importRecord` = memoized Effect `Activity` (returning record + version for `basedOn`); `compute` and `compile` = pure | One constructor per allowed operation/engine pair so disallowed pairs fail to type-check; spending constructors check budget first. |

### Scope: where resources live (agreed 03:10Z)

| Level | Effect scope | Holds |
|---|---|---|
| 0 venture | Runtime scope (the Naive platform's) | Engine, router, timeline, store connections |
| 1 function, 2 group | `Layer` scope | Services provided by function or group |
| 3 process | `Workflow.scope` (re-acquired on replay) + `Workflow.addFinalizer` (runs once at completion) | Anything used across a person or clock wait |
| 4 activity | None | Compensations register at process body (`Workflow.withCompensation` is top-level only) |
| 5 task, 6 step | Per-attempt scope | Anything used within one attempt |

On the vendored cluster engine (`ClusterWorkflowEngine.ts`), a suspended workflow entity's activation ends after a fixed 10 seconds idle (`closeRuns(pending, true)`), closing `Workflow.scope` and skipping `addFinalizer`. Resources needed after any `DurableDeferred` or `DurableClock.sleep` wait must therefore be acquired in the process body outside any `Activity` so replay re-acquires them; truly persistent handles use `EntityResource` ([D4](../D4-durability-cluster-and-workers/README.md)).

### Siblings in Effect: wiring, hand-off and Workflow Patterns (agreed 03:00Z)

1. **Order from wiring:** Parent wiring is an Effect `Graph`; `topo` yields concurrent layers; `isAcyclic` refuses accidental cycles. Control-only orderings require a typed control arrow carrying a reason.
2. **Per-output hand-off:** Parent allocates one in-run `Deferred` per wired output, filled from a recorded `Activity` result or pure step. `DurableDeferred` is reserved strictly for cross-run waits (completing one inside the waiting run forces interrupt and replay; EE-338). Siblings reference only parent handles.
3. **Allowed Workflow Patterns (van der Aalst et al.):** sequence (`Deferred.await`), parallel split/sync (`Effect.all` with concurrency), exclusive choice/merge (code branch), multi-choice (`Effect.all`), discriminator (`Effect.raceAll`, `Activity.raceAll`), deferred choice (`DurableDeferred.raceAll` + `DurableClock.sleep`), milestone (not bound yet), cancellation (`Workflow.withCompensation`), multiple instances (`Effect.forEach`), structured loop (`Effect.repeat` with max count or bounded recursive step; `Activity.retry` is retry-only with `times` or `Schedule.recurs`).

### Bounds and record-state triggers

- **Record-state start:** After the `Business` entity appends an act, its handler starts matching processes via `execute(payload, { discard: true })` keyed by `(process, subject)`; handlers never run long work.
- **Budget before spend:** Every spending step calls the budget service before executing, comparing metered timeline cost against the ICOM budget control and failing with tagged `BudgetExceeded` (pausing on a person step) instead of spending. Missing provider usage reports record a `Tokenizer` `estimate` reconciled later by request id ([B11](../B11-outcomes-and-cost-metering/README.md)).
- **Bounded loops and queues:** `Graph.isAcyclic` checks trigger, derived-record and wiring graphs (schedule triggers and person steps break cycles); generate steps cap turns/tokens ([D3](../D3-models-and-ai/README.md)); code enforces max queue depth before `PersistedQueue.offer`; sessions never spawn nested sessions ([D6](../D6-our-harness/README.md)).

### Versions and owner changes in Effect (R4, R5)

| Concern | Effect form | Why |
|---|---|---|
| Run pinned to program version | Distinct `Workflow.make` named `naive/program/<id>@<version>`, kept registered while pinned | Current `run.ts` names `naive/program/<id>`, so resumes replay under latest |
| One run per process + subject across versions | Door checks open-run index (`durable.ts`) before `execute` | `Workflow.ts` hashes tag + key, so versioned tags would split dedupe |
| Input versions read | `importRecord` is a memoized `Activity` returning `(value, version)`; `store` writes `basedOn` | Replay days later sees exact original input version |
| Write from older pinned schema | Door decodes with run schema version, migrates, re-encodes current schema before gate | Prevents `vp-noupcast` corruption ([B1](../B1-levels-0-to-6/README.md)) |
| Owner change / schema migration | `SubmitAct` on `Business` entity (concurrency 1), deduped by act id | No concurrent write lands between move and entry |
| Write placement | Service read by door at write time, never captured by run | Satisfies [B7](../B7-ownership-and-master-records/README.md) section 5 rule 5 |

## 5. White box

| Aspect | Vendored Effect 4.2.1 and codebase binding |
|---|---|
| Purpose | Binds B1 and B10 to `tools/repos/effect/packages/effect/src/Effect.ts`, `tools/repos/effect/packages/effect/src/workflow/Workflow.ts` and `tools/repos/effect/packages/effect/src/workflow/WorkflowEngine.ts`. |
| Function | Sibling wiring and hand-off bind to `tools/repos/effect/packages/effect/src/Graph.ts` (`topo`, `isAcyclic`), `tools/repos/effect/packages/effect/src/Deferred.ts` and `tools/repos/effect/packages/effect/src/workflow/Activity.ts`; program runner seed in `packages/naive/src/engine/program/run.ts`. |
| Authority | Person waits and deadlines bind to `tools/repos/effect/packages/effect/src/workflow/DurableDeferred.ts` and `tools/repos/effect/packages/effect/src/workflow/DurableClock.ts`; budget and placement services bind through `tools/repos/effect/packages/effect/src/Context.ts` and `tools/repos/effect/packages/effect/src/Layer.ts`. |
| Behavior | Resource lifetimes and replay safety bind to `tools/repos/effect/packages/effect/src/Scope.ts` and `tools/repos/effect/packages/effect/src/workflow/Workflow.ts` (`scope`, `addFinalizer`, `withCompensation`); retry and loop bounds bind to `tools/repos/effect/packages/effect/src/Schedule.ts` (`recurs`). |
| Structure | Level 0 per-business isolation binds to `tools/repos/effect/packages/effect/src/LayerMap.ts`; typed payloads and errors bind to `tools/repos/effect/packages/effect/src/Schema.ts`; durable open-run tracking seeds in `packages/naive/src/core/effect/durable.ts`. |
| Derivation | Static acyclicity and topological layer calculation bind to `tools/repos/effect/packages/effect/src/Graph.ts`; declared-input typing of `importRecord` binds in [D2](../D2-element-and-record-type-modules-in-effect/README.md). |
| Effects | Worker task dispatch binds to `tools/repos/effect/packages/effect/src/workflow/DurableQueue.ts`; cluster activation lifecycle binds to `tools/repos/effect/packages/effect/src/workflow/WorkflowEngine.ts` (and cluster engine in [D4](../D4-durability-cluster-and-workers/README.md)). |
| Observation | Verified by TLA+ models `docs/master/D1-the-levels-in-effect/models/scope/Scope.tla` and `docs/master/D1-the-levels-in-effect/models/deadletter/DeadLetter.tla`; budget and cost metering bind to [D3](../D3-models-and-ai/README.md) and [D9](../D9-observability/README.md). |

## 6. Relationships

- **Binds:** [B1](../B1-levels-0-to-6/README.md), [B7](../B7-ownership-and-master-records/README.md), [B8](../B8-inputs-import-fail-request/README.md), [B10](../B10-wiring-hand-off-and-resource-lifetime/README.md).
- **Coordinates with Effect binding views:** [D2](../D2-element-and-record-type-modules-in-effect/README.md) (record modules and `importRecord`), [D3](../D3-models-and-ai/README.md) (models and AI), [D4](../D4-durability-cluster-and-workers/README.md) (`Business` entity, cluster engine, `EntityResource`), [D5](../D5-other-effect-modules/README.md) (`LayerMap`, `Schedule`, `JsonPatch`), [D6](../D6-our-harness/README.md) (harness), [D7](../D7-what-ships-per-harness/README.md), [D8](../D8-outside-design-tools/README.md) and [D9](../D9-observability/README.md).
- **Enforces metamodel rules from:** [B2](../B2-the-element-contract-icom/README.md), [B3](../B3-theorems-t1-to-t8/README.md), [B5](../B5-needs-amendments-and-the-membership-test/README.md), [B6](../B6-decisions/README.md), [B9](../B9-documents-and-snapshots/README.md), [B11](../B11-outcomes-and-cost-metering/README.md), [B12](../B12-authority-and-threat-model/README.md), [B14](../B14-operators/README.md), [B15](../B15-programs/README.md).

## 7. Runtime view

### 7.1 Resource lifetime across a two-day person wait (suspension)

Model: [`models/scope/Scope.tla`](models/scope/Scope.tla). TLC holds `UsedOpen`, `NoLeak` and `FinalizedOnce` on [`replay.cfg`](models/scope/replay.cfg) in 9 distinct states.

1. A level 3 process acquires a resource in its workflow body outside any `Activity`, then suspends on a `DurableDeferred` waiting for founder approval.
2. Ten seconds into the wait, `ClusterWorkflowEngine` idles out the activation and calls `closeRuns(pending, true)`, closing the retained `Workflow.scope` without running `addFinalizer`.
3. Two days later, the founder submits a signed act; the `Business` entity appends it to the timeline and completes the `DurableDeferred`.
4. The workflow wakes and replays from the journal, re-acquiring the resource cleanly in the body before resuming the post-wait step, then executes `Workflow.addFinalizer` once at completion.
5. **Failure paths:** [`once.cfg`](models/scope/once.cfg) acquires the resource once inside a memoized `Activity` (or assumes `Workflow.scope` survives suspension) and breaks `UsedOpen` on resume; [`attempt.cfg`](models/scope/attempt.cfg) acquires it in the task's per-attempt scope and breaks `UsedOpen` when the attempt scope closes on suspend.

### 7.2 Worker task dead-letter raced against a deadline (EE-338)

Model: [`models/deadletter/DeadLetter.tla`](models/deadletter/DeadLetter.tla). TLC holds `NoDeadlock` and `OneOutcome` on [`deadline.cfg`](models/deadletter/deadline.cfg) in 18 distinct states.

1. A level 5 worker task offers a job to `DurableQueue` and races its `DurableDeferred` result against a `DurableClock` deadline via `DurableDeferred.raceAll`.
2. The worker fails on every attempt because an external source is down; `DurableQueue` exhausts retries and dead-letters the item (which never resolves the deferred, and `PersistedQueue` has no requeue).
3. The `DurableClock` deadline fires first; the run times out cleanly, raises a request to the task owner, and leaves the dead letter as evidence.
4. Any late worker result arriving after the deadline is recorded and ignored (`OneOutcome`); retrying requires a person's act on the request offering a new item under a new step key.
5. **Failure path:** [`nodeadline.cfg`](models/deadletter/nodeadline.cfg) waits on the worker's deferred alone and breaks `NoDeadlock` once the item dead-letters, leaving the process parked indefinitely.

## 8. Models

| Model | Design config | Bug configs verified to fail |
|---|---|---|
| [`models/scope/Scope.tla`](models/scope/Scope.tla) | `replay.cfg` holds (9 states) | `once.cfg` (breaks `UsedOpen`), `attempt.cfg` (breaks `UsedOpen`) |
| [`models/deadletter/DeadLetter.tla`](models/deadletter/DeadLetter.tla) | `deadline.cfg` holds (18 states) | `nodeadline.cfg` (breaks `NoDeadlock`) |

## 9. Quality

- **Replay determinism:** Every side effect and `importRecord` is memoized by `(run, step)` so replays days later see identical inputs and never duplicate external acts.
- **No silent hangs:** Every worker queue wait races a `DurableClock` deadline; every graph of triggers, derived records and sibling wires passes `Graph.isAcyclic`.
- **Bounded spend:** Budget checks run in code before every model, judge, worker or external call, preventing runaway token or API spend.
- **Context budget:** This view stays under the 32 KB view README budget (EE-416).

## 10. Standards

- [ISO/IEC/IEEE 42010](ref:iso-iec-ieee-42010): Binding viewpoint addressing Effect runtime concerns.
- [ISO/IEC/IEEE 15288](ref:iso-iec-ieee-15288): Design definition stage and TLA+ analysis verification.
- [OMG MDA](ref:mda): Platform-specific Effect 4.2.1 binding realizing platform-independent views [B1](../B1-levels-0-to-6/README.md) and [B10](../B10-wiring-hand-off-and-resource-lifetime/README.md).
- Workflow Patterns catalog (van der Aalst et al.): Closed set of legal control-flow wiring patterns.

## 11. Decisions

Settled decisions encoded in this view:

- **Torian 2026-12-15 03:00Z, 03:10Z, 04:43Z:** Level-to-Effect mapping, scope rules, sibling wiring via `Graph`, and `Send` messages on the `Business` entity.
- **EE-338 (Torian 2026-12-15 13:45Z):** In-run `Deferred` for sibling hand-off (`DurableDeferred` only for cross-run waits); declared-`inputs` typing on `importRecord`; mandatory deadline race on every worker `DurableQueue` task.
- **2026-12-15 gap rules (R7, R8, R10):** Body-level re-acquisition across 10-second cluster idle suspension (`Scope.tla`); dead letters stay as evidence with no auto-requeue; budget-before-spend and acyclic graph bounds.

## 12. Gap table

The 12 questions of the [gap table](../README.md#gap-table) for this view. Effect facts checked against vendored `effect@4.2.1`.

| # | State | Answer |
|---|---|---|
| 1 | answered | Each program version is its own workflow, kept registered while pinned, and the door keeps one run per process and subject across versions ([Versions](#versions-and-owner-changes-in-effect-r4-r5)). |
| 2 | answered | `importRecord` is a memoized `Activity` returning the record version, and `store` writes `basedOn` from it ([Levels](#how-each-level-runs-in-effect-agreed-0300z)); later changes raise the re-run request of [B15](../B15-programs/README.md) 8.2. |
| 3 | answered | [Bounds and record-state triggers](#bounds-and-record-state-triggers) (door starts keyed by process and subject); cycles refused by `Graph.isAcyclic` ([TriggerCycle.tla](../B15-programs/models/trigger-cycle/TriggerCycle.tla)). |
| 4 | answered | [Level 1 row](#how-each-level-runs-in-effect-agreed-0300z): `importRecord` is typed by declared inputs, and a missing record is `RecordMissing` ([D2](../D2-element-and-record-type-modules-in-effect/README.md)). |
| 5 | answered | Resources across waits: [Scope](#scope-where-resources-live-agreed-0310z) and [Scope.tla](models/scope/Scope.tla); worker silence: deadline race ([DeadLetter.tla](models/deadletter/DeadLetter.tla)); person silence: [B15 8.5](../B15-programs/README.md#85-every-wait-on-a-person-is-a-person-step) ([PersonWait.tla](../B15-programs/models/person-wait/PersonWait.tla)). |
| 6 | answered | `Activity` memoized by run and step; `DurableQueue` at-least-once with idempotent task; one run per process and subject ([B15](../B15-programs/README.md) 8.4); act ids at door ([D4](../D4-durability-cluster-and-workers/README.md)). |
| 7 | answered | One step constructor per allowed operation/engine pair ([Levels](#how-each-level-runs-in-effect-agreed-0300z)); model answers schema-checked and replayed from fixtures ([B15](../B15-programs/README.md) 8.4 rule 6). |
| 8 | answered | [Bounds](#bounds-and-record-state-triggers): budget service before every spend, bounded retries/loops, tool-loop caps and queue depth caps. |
| 9 | answered | Outbound messages leave only as `Send` on the `Business` entity, sent at most once ([D4](../D4-durability-cluster-and-workers/README.md), [Send.tla](../D4-durability-cluster-and-workers/models/door-entity/Send.tla)). |
| 10 | answered | One write handle per master record; in-run `Deferred` hand-off; one `Business` entity per business ([D4](../D4-durability-cluster-and-workers/README.md)). |
| 11 | answered | Ending a run is the retire act ([B15 8.7](../B15-programs/README.md#87-one-retire-act-for-everything-that-ends), [Retire.tla](../B15-programs/models/retire/Retire.tla)); cancellation uses `Workflow.withCompensation`. |
| 12 | answered | Person tasks complete only from signed acts appended by the `Business` entity; [B12](../B12-authority-and-threat-model/README.md) for identity and reach. |

## 13. Open work

This view is currently `Implemented: no`; every runtime binding above is **not built** and tracked in `docs/debt/not-built/`:

1. **Versioned workflow registration and cross-version join (not built):** name workflows `naive/program/<id>@<version>` in `packages/naive/src/engine/program/run.ts`, keep pinned versions registered, and join open runs across versions in `packages/naive/src/core/effect/durable.ts`.
2. **Typed `importRecord` Activity and door write-migration (not built):** return `(value, version)` from memoized `importRecord`, record `basedOn`, and migrate writes from older pinned schemas at the door.
3. **Budget service and static graph/scope checks (not built):** enforce `BudgetExceeded` before every spending step, check `Graph.isAcyclic` over triggers/derived/wiring, and reject resources acquired inside an `Activity` or below level 3 that are read after a suspension.
4. **Worker deadline-race combinator (not built):** ship the Effect helper racing `DurableQueue` against `DurableClock` with `OneOutcome` request escalation (EE-338).

### B to D coverage: metamodel concepts with no Effect binding yet

A coverage check from B to D is planned (not built). Today these B concepts have no binding, or only part of one, in any D view:

| B view | Concept | Binding today |
|---|---|---|
| [B3](../B3-theorems-t1-to-t8/README.md) | which check enforces each of T1 to T7 | partial: [D2](../D2-element-and-record-type-modules-in-effect/README.md) part 2 names the check for each; T8 is proved in Lean |
| [B5](../B5-needs-amendments-and-the-membership-test/README.md) | the need node kind and the need procedure (notice to decision) as a program | none; only the judge's part via `DecisionModel` ([D3](../D3-models-and-ai/README.md)) |
| [B5](../B5-needs-amendments-and-the-membership-test/README.md) | the membership test as code steps and a judge step | partial: judge via `DecisionModel` ([D3](../D3-models-and-ai/README.md)) |
| [B6](../B6-decisions/README.md) | frame, score, rank, flip and value-of-information analysis, the Bayesian prior, the calibration ledger, the constraint register | none; only the judge via `DecisionModel` ([D3](../D3-models-and-ai/README.md)) |
| [B7](../B7-ownership-and-master-records/README.md) | computing the owner by T8 (lowest common ancestor) | none (a check, not built) |
| [B8](../B8-inputs-import-fail-request/README.md) | the request node: one per missing record (dedupe), the prerequisite lock, the static cycle refusal | partial: the error and the dedupe key are bound ([D2](../D2-element-and-record-type-modules-in-effect/README.md)); the lock is not |
| [B9](../B9-documents-and-snapshots/README.md) | per-passage permissions and the return lint | partial: diffs via `JsonPatch`/`TextDiff` ([D5](../D5-other-effect-modules/README.md)), tools ([D8](../D8-outside-design-tools/README.md)); the lint is not bound |
| [B1](../B1-levels-0-to-6/README.md) | the decision queue (the Naive platform's) | none |
| [B10](../B10-wiring-hand-off-and-resource-lifetime/README.md) | the milestone pattern (await a run-state event) | none |
| [B11](../B11-outcomes-and-cost-metering/README.md) | the per-attempt cost entry against an `Activity` result and its replay ([D4](../D4-durability-cluster-and-workers/README.md)); token usage from the provider's report in `Response` usage parts, reconciled by request id, with a `Tokenizer` count marked `estimate` when the report is missing ([D3](../D3-models-and-ai/README.md)); person time from signed acts. Telemetry is never a source ([D9](../D9-observability/README.md) section 1) | partial: the budget check before an attempt is bound ([Bounds](#bounds-and-record-state-triggers)); the rest is not |
| [B12](../B12-authority-and-threat-model/README.md) | suspend and end as one act that revokes the outside credential ([D4](../D4-durability-cluster-and-workers/README.md)); untrusted-input marking and injection cases ([D3](../D3-models-and-ai/README.md)); provider data rules, webhook signature checks and `Redacted` secrets ([D5](../D5-other-effect-modules/README.md)); deny rules per harness ([D7](../D7-what-ships-per-harness/README.md)) | none |
| C3 | the engagement program (retry while not declined, wait on spacing and factor goals) | partial: `Schedule` as config data ([D5](../D5-other-effect-modules/README.md)); the program itself is not bound |
