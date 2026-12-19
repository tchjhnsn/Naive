# kinds

Up: [engine](../README.md)

## What this is

The node kinds of the venture graph (EE-300), layer B: one file per kind (except `phase.ts`, layer A in `packages/daedalus/scripts/layers.json`, because `freshness.ts` in the record store asks it and it imports only the machine), each a table the one machine in [`../../platform/graph/machine.ts`](../../platform/graph/README.md) interprets. A kind says which states a thing of its sort has, which events it has, which rows move it, what data it carries and which record projects it; it holds no logic of its own, so every rule a kind states is read by the same `step` and proved once in Lean for every kind.

The worker is the first real kind. It replaced the hand-written statechart that was `engine/agents/worker-state.ts`, with the rules unchanged: the machine is total, ended is absorbing, only a person moves a worker into active, no event changes its writes, and only an active worker has reach. Its frozen fields include `element` (EE-302), the hierarchy id it was deployed for, and the table of states, events and rows is unchanged, so the Lean worker model is unchanged. The target part is the second. Accepting one is a person's act, and an agent is refused at the door. The gap is a kind too, and its table is generated with the others. The route is the first derived kind (EE-305): every runtime view and workflow view names it, and its state comes from the locks and the gate that already act on it. The decision is a kind too (EE-306). Only a person decides, revises, withdraws or reopens one, and an agent's attempt is held as a draft. Withdrawn is absorbing. A reopen past Validation, or of a one-way door, needs a person's override and a reason. The router admits every write of a decision record through it, and approve, withdraw and reopen in `engine/decisions.ts` ask the same table. The connection is a kind too (EE-310): a tool a business uses is declared, connected, failing or revoked, only a person connects or revokes one, and calls that fail or succeed are the system's observation. The connected ones are what a worker's sandbox policy names (`policyFor` in [`../runtime-policy.ts`](../runtime-policy.ts)), which is the checked model's `UsedOnlyWhenConnected`. The role is a kind too (EE-229, EE-300): proposed, temporary, durable and retired, after the checked model `Role.tla`. A lead or a person adopts a role for one business as temporary, only a person promotes it to durable or retires it, and retired is absorbing. A record with no status reads as durable, which is how a library role starts. The document rung is a kind too (EE-312): each rung of a document kind's ladder is its own node, missing, drafted, approved, stale or published. Anyone drafts a rung, only a person approves it, an agent is refused at publish because publishing is a public commitment, and a record the rung binds moving under it makes that rung and every rung above it stale. The permission configuration is a kind too (EE-308, EE-300): drafted, active, widening and the absorbing superseded, after the checked model `Permission.tla`. Anyone the record's own writer rule allows drafts one and narrows one (`writer: "function"`, so `it-agent` or a person), only a person activates it or answers a widening, and an active record's reach never widens in place, because the record is what gives a role its reach. Its decision rights never widen in place either (EE-309), because the record is what gives a role its rights: raising a level is refused for a person too, while naming a class at escalate, which grants nothing, and taking a right away or lowering it are plain writes. Nor does its tooling (EE-311), the connections the role may reach: one more is refused in place and goes through the same widening door, and a connection outside the role's own declared tools is refused in every status, a widening included, because that ceiling is the role's declaration and not a business's to loosen. The start of a business folder is a kind too: unclaimed, writing, done, undone, filled and stale, after the TLC-checked `Start.tla`, with no record, because its state is observed from the folder's lock and contents. The lock names its claimant's pid and host; a run killed by a signal leaves a stale lock (`die`), and a later run takes over a stale folder that holds nothing but the lock and is refused, naming the dead pid, on one that holds what the dead run wrote. The phase is a kind too (EE-126, EE-264), after the TLC-checked `Phase.tla`: the five phases, none absorbing, and two events, advance and recycle, both a person's acts that an agent is refused. An advance goes one phase on through a passed gate, or further with an override; a recycle goes to any earlier phase with a reason, the name of a person of the venture, gate items the phase it leaves has and its decided recycle decision; and either is refused when the business moved after the caller read it, which no override passes. The copy element is a kind too (EE-216, after the checked model `Copy.tla`): one element of a public page's words, missing, held, undecided, decided, withdrawn or live, read from its message record, a held draft and its decisions. Only live passes the copy gate, a decided element is merged and never drafted over, and a withdrawn one is asked again under a fresh decision only when it is named. Who decides stays on the decision kind, which this kind hears as reactions. The loop's due occurrence of a workflow is a kind too (EE-183): due, asked, started, failed or skipped, after the TLC-checked `Loop.tla`. The loop asks, starts and skips by the first move the table allows, its guards read the loop mode and a person's answer on the occurrence's question (a decision, so only a person answers it), and failed and skipped are absorbing, so an answer acts once. A decided skip wins over auto, and a skip at or before the last run is refused, as the model's `TheLoopSkips` says. The state lasts across ticks, because `occurrenceState` reads it from the run log's lines for the occurrence as well as from its question. The workflow run is a kind too (EE-227, EE-300): absent, running, waiting, and the absorbing finished, failed and abandoned. Like the gap it is stored nowhere: `runStateOf` admits the events a run line and run proof's verdict on each step imply, so finished is the same claim as a run that verifies with nothing waiting on a person, and `naive runs` prints it beside the verdict. `runTrace` is the same fold with each event and the state it left, which is what the run event stream sends to watchers ([`../run-events.ts`](../run-events.ts), EE-227). The publication is a kind too, after the TLC-checked `docs/master/B9-documents-and-snapshots/models/publish/Publish.tla`: one channel's publish lifecycle, unpublished, requested, deploying, live, stale and failed. Only a person requests or rolls back, and an agent is refused; the release system deploys only a decided request; and only the evidence reader moves a deploy to live, only when the host was read serving the decided sha256 (`LiveIsServed`), which is the bug TLC finds when nothing reads the host back. The recipe is a kind too (EE-300), after the TLC-checked `docs/master/B15-programs/models/recipe/Recipe.tla`: one route pattern's recipe on `recipes/<pattern>`, none, held, live or rollback-proposed, none absorbing. It is stored nowhere either: `recipeStateOf` admits what the experiment log and the rollback questions a person has not answered say, one event at a time. Only a person makes a recipe live, by their own write or by accepting the held tip once its holdout check passed or over a failed one; an agent's own write is held for a person whatever the venture's gate says, an agent's accept is refused, the evaluator's keep and the monitor's rollback question are observations only that system fires, and the monitor files one question per live recipe. A slot of an idea profile is a kind too (EE-279): empty, unconfirmed or confirmed, one node per slot of each idea (`idea-slot.ts`). A reading is anyone's and lands as unconfirmed, an inferred one quotes the person's words and one below the judge's no line is not kept; only a person sets, confirms or clears a slot, and an agent is refused; and a confirmed slot has no `read` row, so a reading never overwrites it. The profile is a workspace-level record the router does not serve, so `engine/idea.ts` asks the table before each write it makes, and the door does not admit a profile write. A slot of an element declaration is a kind too (EE-302, B1, D2): absent, proposed, declared or verified, one node per slot of each of the 2,018 elements (`element-slot.ts`), after the TLC-checked `docs/master/B1-levels-0-to-6/models/element-slot/ElementSlot.tla`. A proposal is anyone's, needs a source and never lands over a declared or verified value; only a person declares or clears a slot, and an agent's is held; only a person confirms; only the evidence reader observes a structural proof, which verifies only a declared value below level 1, because the level 1 contract is verified only by a person; and a proof that stops holding never takes back a person's confirmation. The element is a derived kind (`element.ts`): hole, proposed, declared or verified, the weakest of its slot nodes over its `contains` edges. Nothing logs a slot's events, because the declaration is the source and changes by pull request: `functions/metamodel/element-nodes.ts` admits the events each slot's tag implies through the table, and `check-pcf-elements` prints the counts. The element's running state is still kept beside the machine, in `engine/element-state.ts`.

The reasoning loop is a kind too, after the TLC-checked `Reason.tla`: one run of Naive's own agent loop over one step, asking, calling, feeding and the absorbing done, out-of-budget and stopped. Every reply costs a call and the budget is a guard, every router answer must go back to the model before the loop asks again, a final output reaches done only once it passes the step's output schema, and only a person stops a loop. It is stored nowhere either: the program in [`../agents/loop.ts`](../agents/README.md) holds the state while it runs. `naive runs show` draws the kind's chart from this table ([`../run-show.ts`](../run-show.ts)), so a move added here shows there with no edit. 

The build is a derived kind too (EE-339, D11): one pull request to Naive's own repository that changes code. Its record is `<id>.json` in `docs/master/builds/`, or in `docs/master/daedalus/builds/` when its `realizes` names only the build method's own views, and an id names one build wherever its file sits ([`packages/daedalus/src/builds.ts`](../../../../../packages/daedalus/src/builds.ts), EE-361). It has no events, and its state is the first gate it fails, derived on every read and never stored, which is the fix for the bug TLC found in `docs/master/daedalus/models/build/`. The preflight, [`packages/daedalus/scripts/preflight.ts`](../../../../../packages/daedalus/scripts/preflight.ts), reads the gates from main at the base commit, makes one node per thing a gate reads and asks `buildState` for the state; only `ready` passes.

| Order | Gate | Edge | Fails as |
|---|---|---|---|
| 1 | its build record exists, and every view it realizes is on main and verified | `requires` | unplanned |
| 2 | every changed code path is covered by a five-step line on main | `contains` | designed |
| 3 | every cited decision is in force on main | `cites` | passed |
| 4 | the build has a spec (or predates specs), and every model it names holds its design config and fails each bug config | `requires` (`spec/`, `model/`) | decided |
| 5 | the skeleton commit is an ancestor of the head, a person agreed the spec, and the spec is unchanged since the skeleton | `requires` (`skeleton/`, `agreed/`, `spec-hash/`) | modeled |
| 6 | every acceptance test failed at the skeleton and passes at the head, and no frozen path changed after it | `requires` (`test/`, `frozen/`) | encoded |
| none fail | | | ready |

Gates 4 to 6 reuse the `requires` edge, so each gate reads only the nodes whose id starts with one of its prefixes (`GATES` in [`build.ts`](./build.ts)). The preflight gathers their evidence with git, TLC ([`packages/daedalus/scripts/tla.ts`](../../../../../packages/daedalus/scripts/tla.ts)) and the test runner.

The roadmap item is a derived kind too (D12, EE-360): one item of the plan, a file in [`docs/master/roadmap/items/`](../../../../../docs/master/roadmap/items/). It has no events. Its state is the first unmet gate: standing for the one standing item, waiting while an item it `follows` is not done, waiting-on-person until a person answers, unplanned when it lists nothing, then undesigned, undecided, gapped, building (a listed build record not on main, or a view not implemented) and built, derived on every read and never stored, which is the fix for the bug TLC found in `docs/master/daedalus/models/roadmap/`. [`packages/daedalus/scripts/roadmap-state.ts`](../../../../../packages/daedalus/scripts/roadmap-state.ts) reads each view's header, the gap table list, the not-built ledger, the decisions and the build records at one commit, asks [`roadmap-item.ts`](./roadmap-item.ts) for each item, and rolls the items up by phase. The kind's gap table is in [D12](../../../../../docs/master/D12-roadmap-state/README.md#gap-table-for-roadmap-item).

The claim is a derived kind too (D11, "Claims: one agent per build"): which agent holds a build, read from its git ref `refs/claims/<build id>`, the last push GitHub saw on its branch and its pull request. Its state is derived on every read, first match wins: released when the pull request merged or the ref is gone, expired 24 hours after the last push (or the claim, when nothing was pushed), building while a pull request is open, otherwise claimed. [`claim.ts`](./claim.ts) also holds the pure rules the claim command (`packages/daedalus/scripts/claims.ts`) and the preflight's claim check meet: `refuseTake`, `mayRelease`, `claimGate` and `claimLines`.

The metric's state is a derived kind too (B17, build `b17-metric-state`): what one metric stands at, derived on every read over its `derives`, `feeds` and `requires` edges, first match wins: superseded, nodata, insufficient, stale, then the band of the latest reading under the current definition (within, warning, breach). It is never stored, which is the fix for the bug TLC found in `docs/master/B17-nouns-definitions-and-metrics/models/metric/` (`MetricBreachStored.cfg`): a stored breach outlived a source change. [`metric-state.ts`](./metric-state.ts) is the pure rule, and [`../metric-reading.ts`](../metric-reading.ts) computes the reading it reads, with each source's version the staleness rule reads.

The noun is a kind too (the Nouns view section 6b, EE-404), and it is not built: [`noun.ts`](./noun.ts) is the skeleton of the open build `noun-kind`, with its table (absent, proposed, admitted, retired, rejected; only a person admits, rejects, reopens or retires) and empty bodies that the frozen tests in [`noun-test.ts`](./noun-test.ts) reject until a builder fills them.

The door does not admit a profile write (not built).

```mermaid
stateDiagram-v2
  [*] --> locked
  locked --> open: its capability unlocks and its prerequisites go live
  open --> locked: a recycle closes the capability
  open --> held: the gate holds an agent's write
  held --> open: a person accepts or rejects the draft
```

```mermaid
stateDiagram-v2
  [*] --> absent
  absent --> proposed: propose
  proposed --> active: activate (person)
  active --> suspended: suspend
  suspended --> active: resume (person)
  proposed --> ended: end, expire
  active --> ended: end, expire
  suspended --> ended: end, expire
```

A decision, admitted at the same door:

```mermaid
stateDiagram-v2
  [*] --> absent
  absent --> open: propose
  open --> open: amend
  open --> deferred: defer
  deferred --> open: resume
  open --> decided: decide (person)
  deferred --> decided: decide (person)
  decided --> decided: revise (person)
  decided --> open: reopen (person, late only with an override and a reason)
  open --> withdrawn: withdraw (person)
  deferred --> withdrawn: withdraw (person)
  withdrawn --> [*]
```

An idea slot, asked by `engine/idea.ts` before each write:

```mermaid
stateDiagram-v2
  [*] --> empty
  empty --> unconfirmed: read (anyone, quoted, at or above the no line)
  unconfirmed --> unconfirmed: read
  empty --> confirmed: set (person)
  unconfirmed --> confirmed: set or confirm (person)
  confirmed --> confirmed: set (person)
  unconfirmed --> empty: clear (person)
  confirmed --> empty: clear (person)
```

A target part, admitted at the same door:

```mermaid
stateDiagram-v2
  [*] --> absent
  absent --> proposed: add
  absent --> accepted: accept (person)
  proposed --> accepted: accept (person)
  accepted --> accepted: accept or amend (person)
  accepted --> absent: remove (person)
```

A connection, admitted at the same door:

```mermaid
stateDiagram-v2
  [*] --> absent
  absent --> declared: declare
  declared --> connected: connect (person)
  connected --> failing: fail (system)
  failing --> connected: recover (system)
  connected --> revoked: revoke (person)
  failing --> revoked: revoke (person)
```

A role, admitted at the same door:

```mermaid
stateDiagram-v2
  [*] --> absent
  absent --> proposed: propose
  absent --> temporary: adopt
  proposed --> temporary: adopt
  absent --> durable: promote (person)
  temporary --> durable: promote (person)
  temporary --> retired: retire (person)
  durable --> retired: retire (person)
  proposed --> retired: drop (person)
```

One rung of a document kind's ladder:

```mermaid
stateDiagram-v2
  [*] --> missing
  missing --> drafted: draft (the rung below is approved)
  stale --> drafted: draft (the rung below is approved)
  drafted --> approved: approve (person)
  approved --> published: publish (person, with a decided public-commitment decision)
  drafted --> stale: bound-record-changed
  approved --> stale: bound-record-changed
  published --> stale: bound-record-changed
```

A disclosure, generated from its record's transitions block (EE-334) and admitted at the same door. That the bytes logged are the bytes approved is `naive disclose sent`'s check, not a row's guard:

```mermaid
stateDiagram-v2
  [*] --> drafted: draft (anyone)
  drafted --> approved: approve (person)
  approved --> logged: log (person, the bytes rendered again match the approved sha256)
  logged --> delivered: deliver (person)
  drafted --> withdrawn: withdraw (person)
  approved --> withdrawn: withdraw (person)
  delivered --> [*]
  withdrawn --> [*]
```

A permission configuration, admitted at the same door:

```mermaid
stateDiagram-v2
  [*] --> absent
  absent --> drafted: draft
  drafted --> active: activate (person, within the ceiling)
  active --> active: tighten (a narrower glob, or a right taken away or lowered)
  active --> widening: ask-to-widen
  widening --> active: allow (person, within the ceiling)
  widening --> active: deny (person)
  active --> superseded: supersede
```

The phase, with each row's guards (a recycle may go back more than one phase, and an advance more than one with an override):

```mermaid
stateDiagram-v2
  [*] --> discovery
  discovery --> validation: advance (person, fresh, gate)
  validation --> beachhead: advance (person, fresh, gate)
  beachhead --> scale: advance (person, fresh, gate)
  scale --> platform: advance (person, fresh, gate)
  platform --> scale: recycle (person, fresh, reason, named, items, decided)
  scale --> beachhead: recycle (person, fresh, reason, named, items, decided)
  beachhead --> validation: recycle (person, fresh, reason, named, items, decided)
  validation --> discovery: recycle (person, fresh, reason, named, items, decided)
```

The loop's due occurrence of a workflow:

```mermaid
stateDiagram-v2
  [*] --> due
  due --> asked: ask (ask mode, or auto after a failed run)
  due --> started: start (auto, last run did not fail)
  asked --> started: start (a person answered start, or auto with no skip answer)
  asked --> skipped: skip (a person answered skip, after the last run)
  started --> failed: run-failed (the evidence reader)
  failed --> [*]
  skipped --> [*]
```

One route pattern's recipe, folded from its experiment log and its open rollback questions:

```mermaid
stateDiagram-v2
  [*] --> none
  none --> held: keep (the evaluator, an agent's candidate)
  none --> live: own-write (person)
  live --> held: keep (the evaluator)
  held --> live: accept (person, the tip, holdout passed or over it)
  held --> live: own-write (person)
  live --> rollback-proposed: propose-rollback (the monitor)
  held --> held: propose-rollback (the monitor, no question open)
  rollback-proposed --> live: own-write (person), decide-rollback (person)
  rollback-proposed --> held: keep (the evaluator)
  held --> rollback-proposed: own-write of the live recipe, or keep of it (a question open)
```

One run of the reasoning loop over one step:

```mermaid
stateDiagram-v2
  [*] --> asking
  asking --> calling: call-tool (within budget)
  calling --> feeding: router-answers (written, held, read, refused or failed)
  feeding --> asking: feed (carrying that same answer)
  asking --> asking: answer (the output did not pass the step's schema)
  asking --> done: answer (within budget, nothing pending, the output passed)
  asking --> out_of_budget: budget-out (the budget is spent, nothing pending)
  asking --> stopped: stop (a person)
  calling --> stopped: stop (a person)
  feeding --> stopped: stop (a person)
```

## The transitions block

Most record types are not kinds. A record schema declares a status as an enum, and any write may set it to any word in that enum: a bug goes from `open` straight to `wont-fix` and back, a support case is reopened after it was dropped, and nothing says who may do it. Those statuses are the long tail of [`../../checks/graph-coverage.json`](../../checks/README.md), each listed as not built. Beside them sit hand-written rules off the machine, each with its own refusal wording and its own idea of who decides: the bet's and the pre-registration's are still there, and the goal's was, until its block replaced it.

A record schema may carry a `transitions` block instead, one per status field, and a generator turns each block into a `NodeKind` the one machine interprets. The block is data, so a record type joins the graph by declaring its own lifecycle and nothing else: no new file of code, no new entry in a list, no new door at the router. The shape is `$defs.block` of [`../../records/lifecycle-catalog.schema.json`](../../records/README.md), and the shared lifecycles a block extends are [`../../records/lifecycles.json`](../../records/README.md), record type `lifecycle-catalog`.

A block names:

- `field`, where the status sits, as a field path ([`../../core/field-path.ts`](../../core/field-path.ts)): `status` for the record's own, `agenda[].status` for each item of a list, which makes every item a node of its own, keyed by `part_id` (`id` by default).
- `states`, each with its `stage` (the five words every surface reads) and, where nothing leaves it, `absorbing`. The generator adds `absent`, the state a record not yet written is in.
- `events`, each with `by` (`anyone`, `person`, `{system: <id>}` or `{party: <field path>}`), what an actor who may not fire it gets (`agent`, a hold that becomes a draft a person accepts, or a refusal with one of the four refuse rules), and `why`, the one sentence a refusal prints.
- `moves`, the rows: from a state or states, on an event, to a state or `same`.
- `extends`, one of the six shared lifecycles, with `rename`, `drop` and the block's own states, events and rows merged over it.

The six shared lifecycles are `document` (drafted, approved, retired), `case` (filed, worked, resolved, dropped), `request` (requested, approved, rejected, withdrawn), `transaction` (open, committed, completed, cancelled), `plan` (planned, active, done, missed, dropped) and `register-entry` (proposed, in force, retired, superseded). A lifecycle names no field, because the field is each record's own, and no two record types spell their statuses alike, so `rename` is how a lifecycle is worn: the bug's `case` becomes open, in-progress, fixed and wont-fix. Merging is total and has one rule each way. A state or event the block declares replaces the lifecycle's of that name, a state or event in `drop` goes with every row that names it, and for rows the block replaces per event: a block that gives any row for an event replaces every row the lifecycle gave for that event, and gives none otherwise. So a record tightens or widens one event without restating the rest.

```mermaid
flowchart LR
  S["*.schema.json<br/>transitions block"] --> G["record-kind.ts<br/>block to NodeKind"]
  L["lifecycles.json<br/>six shared lifecycles"] --> G
  G --> I["kinds/index.ts<br/>generated, sorted"]
  I --> D["admit.ts<br/>the one door"]
  I --> C["graph-coverage.json<br/>covered keys"]
  I --> Q["graph-lean.ts<br/>GraphTables.lean, GraphCases.lean"]
  D --> R["router.ts<br/>pass, hold or refuse"]
  Q --> M["Machine.lean<br/>the theorems, for free"]
```

The generator is the only writer of a block's entry in [`index.ts`](./index.ts) and of its key in [`../../checks/graph-coverage.json`](../../checks/README.md), so the two lists cannot drift from the schemas and nobody edits them by hand for a block. Each generated kind is held to `kindProblems` before anything is written, so a block that breaks a rule of the machine fails the generator rather than reaching Lean.

At the door, a write of a record whose schema has a block is decoded by comparing the status stored with the status written, and the one event the table names between them is admitted. A move the table has no row for is refused, for a person too. A move only a person may make is held as a draft for an agent, or refused where the event says so. A record written for the first time may claim a state several hops from `absent`, because a business writes a bug that is already fixed, and each hop is judged for authority, so an agent cannot reach a person's state that way. An existing record moves exactly one hop, which is what keeps a goal from reaching `dropped` through `active` in one write.

To give a record type a lifecycle:

1. Add a `transitions` array to its `*.schema.json`, one block per status field, each block's states exactly the words that field's enum holds.
2. Run `node packages/naive/importers/record-kinds.ts`. It writes [`blocks.ts`](./blocks.ts) and the record's key in `graph-coverage.json`, and refuses the block rather than writing anything when it breaks a rule.
3. Run `node packages/daedalus/scripts/graph-lean.ts` so the Lean tables and cases hold the new kind.
4. Run `node packages/naive/src/checks/check-graph-coverage.ts` and `node packages/naive/importers/record-kinds-test.ts`.
5. Say in the record type's own docs what the lifecycle is.

Nothing in that list is a change of code. The six blocks this folder shipped first are the pilot (bug, goal, meeting and its agenda items, risk, support case); the rest of the long tail follows the same five steps.

## Where things are

| Path | Holds |
|---|---|
| [`worker.ts`](./worker.ts) | The digital worker as a node kind (EE-235, EE-300): its five states, six events and ten rows, the fields a worker's record keeps, the record it shows in, and `transition`, `eventBetween`, `reachOf` and `fieldRules`, the four reads a worker's commands make of the table. |
| [`target-part.ts`](./target-part.ts) | A part of a target architecture (EE-266, EE-300): absent, proposed or accepted. Anyone may add a part nobody has accepted. Accepting, changing or removing a part a person accepted is a person's act and an agent is refused (`door-elsewhere`), with the sentences the router already returned. |
| [`decision.ts`](./decision.ts) | The decision (EE-058, EE-306): absent, open, deferred, decided and the absorbing withdrawn. Anyone proposes, amends, defers and resumes. Decide, revise, withdraw and reopen are a person's, and an agent's attempt is held. Reopen's `fluid` guard fails past Validation or on a one-way door, and only a person's override with a reason passes it. `transition` is the engine's read of the table, `intentsOf` reads a record's write as events and `decisionAdmission` is the router's door. |
| [`document.ts`](./document.ts) | One rung of a document kind's ladder (EE-218, EE-282, EE-300, EE-312): missing, drafted, approved, stale and published, after the TLC-checked `Document.tla`. `draft`'s `below-approved` guard is LadderHolds and `publish`'s `publicly-committed` guard is PublishedNeedsDecision. `transition` is the engine's read of the table, `claimedStatus` reads what one artifact's bytes claim, `changedRecords` the bound records that moved, `rungStates` every rung of one kind with the staleness that cascades up it, and `unmetStatus` and `unreadySections` the `requires.status` rule. |
| [`gap.ts`](./gap.ts) | The gap between an accepted target part and its baseline (EE-269, EE-300): unread, met, open, changing_thing and the absorbing target_changed. Evidence is a reaction. The two choices are acts only a person may fire. |
| [`extension-install.ts`](./extension-install.ts) | One business's install of one extension as a node kind (EE-353, [A5 section 6](../../../../../docs/master/A5-sdks-and-variation-points/README.md#6-the-extension-sdk)): available, enabled, upgrading, disabled and the absorbing retired, after [models/extension](../../../../../docs/master/daedalus/models/extension/README.md). Enabling, upgrading, disabling and retiring are a person's acts and an agent or a worker is refused (`person-originates`); the release system marks an upgrade's migration run; retiring needs a final export. `installAdmission` is the door's decision on one act, and `enabledIn` turns a business's install states into the door's `enabled`. [`extension-install-check.ts`](./extension-install-check.ts) runs rules E1 to E4 over the bundled extensions ([`../../platform/extensions/`](../../platform/extensions/README.md)). |
| [`connection.ts`](./connection.ts) | A connection to an outside tool as a node kind (EE-310, EE-300): declared, connected, failing and the absorbing revoked. Connecting and revoking are a person's acts and an agent is refused (`grants-reach`), because connecting gives a worker reach to the tool; calls failing and succeeding are observations the system reports. `statusOf`, `isConnected`, `eventBetween`, `connectionAdmission` and `connectionRefusal` are the reads the door and the checkers make of the table. |
| [`signing-key.ts`](./signing-key.ts) | A signing key as a node kind (after the TLC-checked `docs/master/B12-authority-and-threat-model/models/identity/SigningKey.tla`): proposed, active, the absorbing expired and the absorbing revoked. Anyone proposes one; activating and revoking are a person's acts and an agent is refused (`grants-reach`). The clock expires one whose `expires` time has passed (`naive keys sweep`). `vouched`: an activation is signed by an active key the activating person holds, save the first person key, which only the delegation root activates, their own, signed with it. `keep-last`: the last active person key is never revoked or expired. `signingKeyAdmission` is the door's decision on one write, with the keys the router read under the identity lock and the call's signed act, and the fields a key is never change. |
| [`role.ts`](./role.ts) | The role (EE-229, EE-300): absent, proposed, temporary, durable and the absorbing retired. Promote is a person's act (`door-elsewhere`, the promote-role decision and `naive workers promote`), retire and drop are a person's too (`person-originates`), and `roleAdmission` turns a write of a business's role record into the one event the table names. |
| [`loop-occurrence.ts`](./loop-occurrence.ts) | The loop's due occurrence of a workflow (EE-183, EE-300): due, asked, started and the absorbing failed and skipped, one node per `askId`. Ask, start and skip are anyone's, guarded by the loop mode and a person's answer on the question; `run-failed` is the evidence reader's. `transition` and `nextEvent` are what [`../loop.ts`](../loop.ts) asks, and `occurrenceState` reads an occurrence from its question and its run log lines. |
| [`loop-occurrence-test.ts`](./loop-occurrence-test.ts) | Every state, event, payload and actor through the loop occurrence's table, and the TLA model's bug path, now refused. |
| [`reasoning-loop.ts`](./reasoning-loop.ts) | One run of Naive's own reasoning loop over one step (EE-300), after the TLC-checked [`Reason.tla`](../../../../../docs/master/D3-models-and-ai/models/workflows-as-effect/Reason.tla): asking, calling, feeding and the absorbing done, out-of-budget and stopped. `call-tool`, `router-answers`, `feed`, `answer` and `budget-out` are the runner's reactions, and `stop` is a person's act (`person-originates`), because a held stop would leave the loop running. Its guards are the model's four invariants: `within-budget` and `budget-spent` are WithinBudget, `carries-the-answer` is EveryRefusalIsSeen, which `ReasonDrop.cfg` breaks without it, `output-valid` is DoneMeansValid, and `nothing-pending` is NoCallAfterEnd. `loopStart(budget)` and `fireLoop(state, event, actor?)` are the two reads [`../agents/loop.ts`](../agents/README.md) makes of the table. |
| [`reasoning-loop-test.ts`](./reasoning-loop-test.ts) | Every state, event, guard and actor through the reasoning loop's table, each of the four invariants of `Reason.tla` as an assertion, and the `ReasonDrop.cfg` bug path, where a feed that drops the router's answer is now refused. |
| [`phase.ts`](./phase.ts) | The business's lifecycle phase (EE-126, EE-264, EE-300), after the TLC-checked `docs/master/C1-the-venture-and-the-13-functions/models/phase/Phase.tla`: discovery, validation, beachhead, scale and platform, one row per pair of phases. Advance and recycle are a person's acts (`person-originates`). Its guards are `fresh`, `to-<phase>`, `gate`, `skip`, `reason`, `named`, `items` and `decided`. `transition` is the one read [`../lifecycle.ts`](../lifecycle.ts) and `changePhase` in [`../freshness.ts`](../freshness.ts) make of the table, and its refusal names the failing guard of the row aimed at the target. |
| [`publication.ts`](./publication.ts) | One channel's publication (after the TLC-checked `docs/master/B9-documents-and-snapshots/models/publish/Publish.tla`): unpublished, requested, deploying, live, stale and failed. Request and rollback are a person's acts (`person-originates`), deploy is the release system's observation, verified and verify-failed the evidence reader's, and a rebuild a projector reaction. Its guards are `new-bytes`, `decided`, `serves-target`, `was-live` and `has-previous`. `transition` is the one read [`../publish.ts`](../publish.ts) makes of the table, and `governance/publications.json` keeps each entry's `deployment.state` in the kind's words. |
| [`publication-test.ts`](./publication-test.ts) | Every move through the publication's table, the refusals, and the model's bug path: verified with the host not serving the target stays deploying. |
| [`phase-test.ts`](./phase-test.ts) | Every advance and recycle through the phase's table, the refusals with their guards, and the model's race: a change decided on a phase the business has since left is refused, with or without an override. |
| [`start.ts`](./start.ts) | The start of a business folder (EE-300): unclaimed, writing, done, undone, filled and stale, after `Start.tla` with `StartFixed.cfg` and `StartStale.cfg`. `claim`'s `empty` guard is the re-check, and from stale it is the takeover; `finish` and `fail` are the claimant's (`wrong-party`); `die` is the evidence that the lock's pid is gone; `observed` reads a folder's state from its lock, its holder and its contents, and `transition` is what [`../start-claim.ts`](../README.md) asks before each move. |
| [`start-test.ts`](./start-test.ts) | Every state, event and actor through the start's table, the model's rules and the `StartClaimOnly.cfg` bug path now refused, the stale takeover and refusal, and the claim, takeover, undo and release on an in-memory file system. |
| [`route.ts`](./route.ts) | A route as a derived kind (EE-305): locked, open or held, with no events of its own. Locked while something it `requires` (its capability, a prerequisite) is not done, held while a record it `contains` is a draft the gate holds, and open otherwise; locked beats held. `routeState` is the rule, pure. |
| [`metric-state.ts`](./metric-state.ts) | A metric's state as a derived kind (B17): superseded, nodata, insufficient, stale, within, warning and breach, derived on every read and never stored. `metricState` is the rule, pure, and `inputFromEdges` reads the three edges it rests on. |
| [`workflow-run.ts`](./workflow-run.ts) | One run of one function workflow (EE-227, EE-300): absent, running, waiting, finished, failed and abandoned, the last three absorbing. The runner's verdicts (`step-done`, `await-person`, `step-fail`, `finish`) are reactions of the `runner` system, `start` is anyone's under the prerequisites guard, and `answer` and `abandon` are a person's, refused for an agent. A person's step moves the run to waiting and the later steps go on, `finish` holds only from running, and `runEvents` with `runStateOf` fold a run line and its verdicts through `step`. `runTrace` keeps each event with the state it left, for the run event stream, and `runEnded` reads the absorbing states from the table, so the three end states are named once. `step-start` is the join of a parallel step group: it carries the steps of the group before it, and its `group-joined` guard holds only when every one of them has settled, which is `JoinHolds` in `docs/master/D3-models-and-ai/models/workflows-as-effect/RunPlus.tla`; settled is run proof's own word, so a step considered or reasoned counts as much as one proven. A run is pinned to its program version (B15 8.1): the `run-lifecycle/RunVersion.tla` rule sits in the `pinned-version` guard, the `start` or `rerun` payload records the version in the run's data, and an event made under another version is refused with both, so a run never resumes under a program it did not start on; `abandon` is never guarded by the pin. |
| [`workflow-run-test.ts`](./workflow-run-test.ts) | The workflow run's table against `kindProblems`, its stages, the absorbing end states, the person-only answer and abandon, and the fold over finished, waiting, failed and abandoned runs, and the group join: a step held while one of the group has not settled, and started once all of them have. The pin holds in the same file: a start records the version, an event carrying another version is refused with both, a person can always end a pinned run, and a rerun pins the version in its own payload. |
| [`recipe.ts`](./recipe.ts) | One route pattern's recipe (EE-300), after the TLC-checked `docs/master/B15-programs/models/recipe/Recipe.tla`: none, held, live and rollback-proposed. `keep` is the evaluator's observation and `propose-rollback` the monitor's (`wrong-party` for anyone else), `own-write` and `decide-rollback` are a person's and an agent's attempt is held, and `accept` is a person's and an agent is refused (`person-originates`). `accept`'s guards are `holds-the-tip` and `passed-or-over`, and a second `propose-rollback` while a question is open has no row. `recipeEvents` and `recipeStateOf` fold the experiment log's lines and the open questions through `step`, `askRecipe` is the route's question, and `mayAct` asks `step` on a row whose guards pass, so the answer is the authority column. |
| [`recipe-test.ts`](./recipe-test.ts) | The recipe's table against `kindProblems` and the model's rules over every state, event and actor (only a person makes a recipe live, the monitor changes neither the live recipe nor the tip, one open question per live recipe, a failed holdout goes live only over it), and the fold over the log. |
| [`index.ts`](./index.ts) | The one list of kinds (EE-305): the kinds written by hand, and `BLOCK_KINDS`, the ones generated from the record schemas' transitions blocks, sorted together by id. `registerKinds` puts every kind in the door's registry, `packages/daedalus/scripts/graph-lean.ts` reads the kinds with events from it, and `checks/check-graph-coverage.ts` holds the element graph and the record schemas to it. |
| [`record-kind.ts`](./record-kind.ts) | A record schema's transitions block as a kind (EE-305): `resolve` merges a block with the shared lifecycle it extends (rename, then drop, then the block's own states, events and rows), `blockProblems` holds the result to the block's own rules, `kindFrom` makes the `NodeKind`, `statusIn`, `targetsFrom`, `eventBetween` and `pathBetween` are the reads over it, `recordAdmission` is what the door says about one write, and `recordDoors` gives one door per record type, running every block that record carries. Pure. |
| [`blocks.ts`](./blocks.ts) | The resolved blocks, generated by `node packages/naive/importers/record-kinds.ts` and never edited by hand. They are written down rather than read at import, because `index.ts` loads on every write the router makes and reads no schema. |
| [`decision-test.ts`](./decision-test.ts) | Every status, event and actor through the decision's table, and the door's reading of a decision record's write. |
| [`document-test.ts`](./document-test.ts) | Every state, event, actor and guard reading through the document rung's table, the two properties the TLA model checks, what an artifact's bytes claim, a three-rung ladder's staleness cascade, the `requires.status` rule, and the coaching example's own one-pager, which is stale against the records as they stand. |
| [`route-test.ts`](./route-test.ts) | The route's rule over each state, and that every event is refused. |
| [`connection-test.ts`](./connection-test.ts) | The connection's table through the machine for every state, event and actor, and the door's rulings. |
| [`signing-key-test.ts`](./signing-key-test.ts) | The signing key's table for every state, event and actor, each guard as the TLC bug path that leaving it out produced, and the door with real keys. |
| [`role-test.ts`](./role-test.ts) | The role kind over every status, event and actor against the invariants of `Role.tla` (only a person makes a role durable, retired stays retired, an agent's promote, retire or drop is refused), and the door on role record writes. |
| [`permission.ts`](./permission.ts) | A role's permission configuration (EE-308, EE-300): absent, drafted, active, widening and the absorbing superseded. Activating one and answering a widening are a person's acts (`grants-reach`, `person-originates`), because an active record is what gives the role its reach; `writes`, `decision_rights` (EE-309) and `tooling.connections` (EE-311) are all three in the active state's `never_widens`, so a wider write, a raised level or one more tool in place is refused and the way on is `ask-to-widen`. `rightsAdded` is the kind's own order over the four levels, where a class the record did not name sits at the floor with escalate, because escalate is the role raising the question rather than answering it, and a level the order does not hold ranks above every level, so a write it cannot read fails closed. `toolingAdded` is the same rule over the connection ids, where a record that named no tooling at all reached every connected connection its function owned, so a write that starts naming them narrows and adds nothing. The `within-ceiling` guard reads the ceiling the caller measured off the event's payload, so the kind stays pure; the tooling cap arrives in `ReachCheck.tooling` instead and is refused ahead of the table, in every status, for a person too. `permissionAdmission` turns a write of a business's permission record into the one event the table names, and `storedIntents` tells `allow` from `deny`. |
| [`permission-test.ts`](./permission-test.ts) | The permission kind over every status, event and actor against the invariants of `Permission.tla` (only a person activates or allows, a reach and a set of decision rights that never widen in place, superseded stays superseded), and the door on permission record writes. |
| [`worker-test.ts`](./worker-test.ts) | The folder's test: every status, event and actor through the machine, and the kind itself against `kindProblems`, the stages, the record it reads and writes, and its field rules. |

## Run and test

- `node packages/naive/src/engine/kinds/worker-test.ts`, `node packages/naive/src/engine/kinds/route-test.ts`, `node packages/naive/src/engine/kinds/decision-test.ts`, `node packages/naive/src/engine/kinds/connection-test.ts`, `node packages/naive/src/engine/kinds/role-test.ts`, `node packages/naive/src/engine/kinds/document-test.ts`, `node packages/naive/src/engine/kinds/loop-occurrence-test.ts`, `node packages/naive/src/engine/kinds/permission-test.ts`, `node packages/naive/src/engine/kinds/start-test.ts`, `node packages/naive/src/engine/kinds/workflow-run-test.ts`, `node packages/naive/src/engine/kinds/reasoning-loop-test.ts`, `node packages/naive/src/engine/kinds/phase-test.ts`, `node packages/naive/src/engine/kinds/publication-test.ts`, `node packages/naive/src/engine/kinds/recipe-test.ts` and `node packages/naive/src/engine/kinds/metric-state-test.ts` are this folder's tests; `node test.ts` runs them. `node packages/naive/src/interfaces/tests/connection-door-test.ts` runs the connection through the router, `node packages/naive/src/interfaces/tests/record-door-test.ts` runs a bug, a meeting with its agenda items and a goal through the generic one, and `node packages/naive/src/interfaces/tests/recipe-accept-test.ts` runs the recipe through it.
- `node packages/naive/importers/record-kinds.ts` writes [`blocks.ts`](./blocks.ts) and the blocks' keys in `graph-coverage.json`, `--check` exits 1 when either is stale, and `node packages/naive/importers/record-kinds-test.ts` tests the shape, the merge, the kind and the door.
- `node packages/naive/importers/record-kinds.ts` writes [`blocks.ts`](./blocks.ts) and the blocks' keys in `graph-coverage.json`, `--check` exits 1 when either is stale, and `node packages/naive/importers/record-kinds-test.ts` tests the shape, the merge, the kind and the door.
- `node packages/daedalus/scripts/graph-lean.ts` writes the Lean table and cases for every registered kind, this one included, and `--check` exits 1 when a committed file is stale. `lake build` in `packages/naive/lean` then checks the Lean machine against the TypeScript one over every state, event, guard reading and actor, and [`Naive/Workers.lean`](../../../lean/Naive/Workers.lean) proves the three properties that are the worker's own.

## How it connects

- Called by: [`../run-proof.ts`](../run-proof.ts) (`runStateOf` for each run's state), [`../agents/workers.ts`](../agents/README.md) (`movePlan` and `move` walk the worker table, `workerWriteRefusal` reads the kind's `fields`, `writeRole` and `promote` ask `roleAdmission`, and `loadAuthority` registers the permission decoder the router's door calls, and one block decoder per record type from `BLOCKS`), [`../decisions.ts`](../decisions.ts) (`merge` asks `roleAdmission` before it writes a business's role record), [`../goals.ts`](../goals.ts) (`LIFECYCLE` is `targetsFrom` over the generated goal block, so the ledger and the door read one table), [`../agents/reach.ts`](../agents/README.md) (`reachOf`, the worker's and the permission configuration's) and [`../loop.ts`](../loop.ts) (`plan` asks `nextEvent`, and `tick` asks `transition` before each ask, start, skip and failed run). [`../permissions.ts`](../README.md) measures the ceiling the permission kind's guard reads. [`../start-claim.ts`](../README.md) (`claimFolder`, `undo` and `release` ask the start's `transition`), [`../lifecycle.ts`](../lifecycle.ts) and [`../freshness.ts`](../freshness.ts) (`advance`, `recycle` and `changePhase` ask the phase kind's `transition`), [`../../router/recipes.ts`](../../router/recipes.ts) (`recipeNow` folds the recipe, a write asks `own-write` before it lands, an accept asks `mayAct` and `accept`, and the monitor asks `propose-rollback` before it files a question), [`../agents/loop.ts`](../agents/README.md) runs the reasoning loop on `loopStart` and `fireLoop`, so every rule the loop holds is a row or a guard of that table and not code of its own. [`packages/daedalus/scripts/graph-lean.ts`](../../../../../packages/daedalus/scripts/graph-lean.ts) reads the kinds with events from `index.ts`; a derived kind has no table for the Lean model of the control to check.
- Calls: [`../../platform/graph/machine.ts`](../../platform/graph/machine.ts), and [`../documents.ts`](../README.md) for the ladder the document rung climbs, so this folder imports layer A and its own layer and nothing else.
- Records: `venture.json`, whose `phase` the phase kind names in its `stored`, the worker record (`operations/workers/[id]`), the connection record (`it/connections/[id]`), the role record (`governance/roles/<id>/role.json` in a business), the artifact record (`artifacts/<kind>-<rung>.json`) and the permission record (`it/permissions/[id]`), which the kinds name in their `stored`.

## Not built

- Nothing produces the route's edges. Propagation resolves the route from whatever edges it is given ([`graphStates`](../../platform/graph/propagate.ts)), but its `requires` edges would point at a capability and a prerequisite, and neither is a node kind yet, so nothing can emit them from a venture and the router still asks the locks and the gate directly. The document rung does have its edges: `rungEdges` hangs each rung on the records it binds and on the rung below, so its staleness and its ladder come from `EDGE_RULES`; its two guards are still answered from the rungs `rungStates` has already read, because a rung's own status is the first stratum and propagation the third.
- The target part, the gap, the route, the decision, the connection, the role, the document rung, the permission configuration, the loop occurrence, the start, the workflow run, the reasoning loop, the phase, the publication and the recipe are built.
- The reasoning loop has no record of its own, so it has no `stored`, no coverage key and no timeline line: the program holds its state while it runs and nothing replays it. Its `stop` row is in the table and no surface fires it yet, so a running loop ends on its budget or its answer. One reply carries one tool call, because parallel calls in one reply are not built.
- The loop occurrence has no record of its own, so it has no `stored` and no coverage key, and its events are not logged on the timeline, so nothing replays it; `occurrenceState` reads it each tick from its question and from the run log's lines for it, a skip named by its decision or a run after the last one.
- The phase kind has no `stored.intents`, so a write of `venture.json` is not decoded into an advance or a recycle at the router; only `changePhase` asks the table. Replaying the phase from the timeline is not built. `changePhase` holds `.naive/phase.lock` from its read of `venture.json` to its write, so two changes started at once run one after the other and the second is refused by `fresh` (`PhaseLock.cfg` in `docs/master/C1-the-venture-and-the-13-functions/models/phase/`).
- A run that waits on a person with `--wait` records no run line until it is resumed, so the workflow run kind reads it as absent and never as waiting, and a run's events are admitted on every read rather than logged on the timeline (not built).
- The recipe's rollback questions are read as they stand now and folded in after the log, because a question's filing and answering times are not on the experiment log; nothing fires `decide-rollback`, because the decision door answers the question and one no longer open or deferred is simply not read; and a recipe's events are admitted on every read rather than logged on the timeline (not built).
- A transitions block has no guards: a row holds whatever the record says, and a rule that reads another record is still a hand-written kind. Adding a `when` key later is additive and breaks no block.
- A block says who may fire an event and not which fields only a person changes: the goal's lifecycle fields and the worker's are still rules of their own, outside the block.
- A generated kind has no `stored.intents`, so the door decodes a write by comparing the stored status with the written one; its events are not logged on the timeline, so nothing replays one.
- The other blocks of the long tail (`graph-coverage.json`'s not-built class) are not written, and the bet's and the pre-registration's hand-written tables are not moved.
- Every other kind of the venture graph (EE-300) is not built. Propagation over edges, one replay over every node and the checkpoint cache are built, in [`../../platform/graph/`](../../platform/graph/README.md).
- The door does not admit an artifact write through the document kind, so that kind has no `stored.intents` and [`../../checks/check-documents.ts`](../../checks/README.md) still holds the ladder at rest. A `superseded` state, for a rung a newer document replaces, is not built, and nothing reads a section's `requires.status` at a write.
- The worker kind's `timers`, so nothing fires the expiry on its own; the eleventh unit owns it. The connection has no timer either, so a connection that stops answering is failing only once something reports it.
- The worker kind's `stored.intents`, so its writes are not decoded into events the way the role's, the target part's and the permission configuration's are, and `stored.write` projects the status alone while `movePlan` still stamps who activated or ended a worker and when; the tenth unit owns both. The connection has no `stored.intents` either.
- The `tooling` field on a role, which is what would say which clusters an agent requires and prefers; until it lands a worker reaches the connections its function owns, and a worker whose role is not a function agent reaches none.
- A command that drafts, activates or widens a permission configuration, so a person's write through the router does it; a widening that asks for a decision right rather than a write glob, so the `widening` block names globs alone; and the tooling a permission record carries, which K7 of the plugin setup build plan owns.
- A command that retires a role or drops a proposal, a guard that only a lead or a person adopts a role (`rolePlan` still decides it), refusing a worker deployed as a retired role, and a Lean file of the role's own properties beside `Naive/Workers.lean`; the generated cases cover its table.
- The guard on `propose` that a deployer deploys only its own role or below, which is `deployPlan`'s rule until the door lands; the seventh unit owns it.
- Dimensions, members and facts as node kinds. The model places them around the elements beside the other objects with a lifecycle, and none of them is built.
