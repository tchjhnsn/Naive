---
type: proposal
source: survey of the default branches cloned 2026-12-06 (naive 4e3f6d6, reflect/mentura3 5ca1476, polity b64d389, polity-os-prototype 3e1290e, Vir dacec1d, MAD a6fd99b, virtu 759859e)
created: 2026-12-06T22:10:47Z
ai-model: claude-opus-5-5
tags: [venture-graph, EE-300, statecharts, polity, mentura, mad, vir, virtu, monorepo, discussion]
status: decided 2026-12-06 (one shared graph machine), not scheduled, nothing built
---

# A stateful graph machine for every project

Decided (Torian, 2026-12-06 22:14Z): every project uses one graph machine, because every project will eventually move into a single monorepo. Not now: this is the plan for later, and nothing is scheduled.

Goal (Torian, 2026-12-06): every project, not only Naive, is a graph of stateful objects, each with its own statechart, driven by one event stream. Today none of them is. This note says what each repository does now, read from its code, and proposes how each one gets a machine. Nothing here is built.

## 1. The answer

Every project keeps status as a free text column or field that any write may set to any allowed value. Two projects have a real interpreter for statecharts, and they are two different interpreters: Naive's `platform/graph/machine.ts` and Mentura's `integrations-machines.ts`.

| Project | Stateful objects today | Status columns or fields | Rules on moving between states | Event log | Interpreter |
|---|---|---|---|---|---|
| Naive | worker, target part, gap on the machine | 79 fields in 65 schemas, 1 driven | 3 kinds on the machine, 18 lifecycles written by hand | yes, `provenance.jsonl` and the run log on one timeline | `platform/graph/machine.ts` |
| Polity (`polity`) | none | 44 status or state columns in 37 tables; 38 carry a CHECK of allowed values | none: a CHECK says which values may exist, not which moves are legal | append-only revisions and edges (immutability triggers), not a status log | none |
| Polity OS prototype | none | few; acts carry `declaredOutcome`, classification `classified \| not_classified` | none | yes, a hash-chained act log with one head per jurisdiction (`db/migrations/0001_log.sql`) | none |
| Mentura (`mentura3`) | Integrations M1 to M7 | about 10 CHECK columns in its own SQL | M1 to M7 in `web/src/components/studio/integrations-machines.ts`, with a reachability test; 21 raw `UPDATE ... SET status` elsewhere | none for its own objects | its own, one file |
| Reflect (in `mentura3`) | friendship model in `packages/core/src/friendship.ts` | a few | ad hoc | none | none |
| MAD | none (being rebuilt from scratch) | `layer.schema.json` has an untyped `status` | none | none | none |
| Vir (`Vir`) | none | 236 `pgEnum` declarations in `shared/`, about 100 status or state columns | the one place that says "Validate status transitions" checks only that the value is one of five | none | none |
| Virtu | `machines` in `virtu.json` (component states), TLA+ for its own `CheckRun` and `AppLoop` | few | declared per component, checked by `virtu check` | none | its own reader |
| NTS, spct-lean, idionautics | Lean theory, no runtime objects with a life yet | none | none | none | none |

So the pattern is the same everywhere: an enum that names the states and nothing that names the moves. That is why a bug like the one in section 2.1 can exist in every one of them.

## 2. What it looks like in the code

### 2.1 Vir reservation: the enum has ten states, the "transition check" knows five and allows any move

`shared/schema-facilities.ts:178` declares `pending, confirmed, deposit_required, paid, checked_in, in_progress, completed, cancelled, no_show, expired`. `src/app/api/reservations/[id]/route.ts:177-188`, under the comment "Validate status transitions", only checks the new value is in `["pending", "confirmed", "cancelled", "completed", "no_show"]`, then writes it. The payment webhook, the schedule page and the dashboard each write their own status directly.

What the code allows today, among the five the route accepts (every state to every state):

```mermaid
stateDiagram-v2
  pending --> confirmed
  pending --> cancelled
  pending --> completed
  pending --> no_show
  confirmed --> pending
  confirmed --> cancelled
  confirmed --> completed
  confirmed --> no_show
  cancelled --> pending
  cancelled --> confirmed
  cancelled --> completed
  completed --> pending
  completed --> cancelled
  no_show --> confirmed
  no_show --> completed
```

A cancelled reservation can become completed, and a completed one can go back to pending. A machine for it would look like this (proposal, to be model-checked):

```mermaid
stateDiagram-v2
  [*] --> pending: request (athlete)
  pending --> deposit_required: facility requires deposit
  deposit_required --> paid: payment succeeded (observation, payments)
  pending --> confirmed: facility confirms
  paid --> confirmed: auto
  confirmed --> checked_in: check in (facility)
  checked_in --> in_progress: start time reached (timer)
  in_progress --> completed: end time reached (timer)
  confirmed --> no_show: start + grace passed, not checked in (timer)
  pending --> expired: hold window passed (timer)
  deposit_required --> expired: hold window passed (timer)
  pending --> cancelled: cancel
  deposit_required --> cancelled: cancel
  confirmed --> cancelled: cancel [before cutoff]
  completed --> [*]
  cancelled --> [*]
  no_show --> [*]
  expired --> [*]
```

### 2.2 Mentura: a second machine library, with the status column written beside it

`web/src/components/studio/integrations-machines.ts` defines seven machines (M1 Connection, M2 Sign-in, M3 Grant, M4 Source of truth, M7 Action and others) as tables of `{ from, on, guard, to, effect }`, and its test walks every reachable state. That is good work, and it is a second copy of Naive's idea with a weaker shape: no authority column, no event classes, no replay, no Lean. M1 as written there:

```mermaid
stateDiagram-v2
  [*] --> none
  none --> pending: connect [service ready, broker allowed]
  pending --> connected: signed in [M2 done]
  pending --> none: cancelled, denied, failed, timed out
  connected --> expired: token rejected [refresh failed]
  connected --> connected: refreshed
  expired --> connected: reconnect [same account]
  pending --> removed: disconnect
  connected --> removed: disconnect
  expired --> removed: disconnect
  none --> removed: owner deleted
  removed --> [*]
```

The table is checked (`connectionStep`), but the state lives in `mcp_connection.status` and is set by raw SQL right after the check (`web/src/server/mcp-connections.ts:189, 202, 211, 230`). Nothing is logged, so "what was this connection's state last Tuesday" has no answer, and a second writer that skips `connectionStep` is not refused. The other 20 `SET status` statements in `web/src/server/` (work runs, meetings, device auth, workflows, action changes) have no table at all.

### 2.3 Polity: the richest data model, and no lifecycles

Polity enforces immutability with triggers (`platform/db/migrations/0001a_constraints_and_triggers.sql`) and checks each status against a list (`enumCheckPredicate`, 38 columns). It never says which moves are legal. Two examples from `platform/db/src/schema/_enums.ts`.

A bill (`BILL_STATUSES`, 15 values) is set by the ingester from upstream (`platform/civic-data/src/bills/status-map.ts`). That is an observation in the machine's own vocabulary: something that already happened, never refused, but checked. Today a mapping slip that moves a bill from `became_law` back to `referred_to_committee` is written without complaint. Proposed chart:

```mermaid
stateDiagram-v2
  [*] --> introduced
  introduced --> referred_to_committee
  referred_to_committee --> reported_by_committee
  reported_by_committee --> placed_on_calendar
  placed_on_calendar --> passed_chamber_of_origin
  placed_on_calendar --> failed_passage
  passed_chamber_of_origin --> received_in_other_chamber
  received_in_other_chamber --> passed_both_chambers
  received_in_other_chamber --> failed_passage
  passed_both_chambers --> enrolled
  enrolled --> to_president
  to_president --> became_law: signed or not returned
  to_president --> vetoed
  vetoed --> veto_overridden
  veto_overridden --> became_law
  introduced --> withdrawn
  referred_to_committee --> expired: congress ends (timer)
  became_law --> [*]
  failed_passage --> [*]
  withdrawn --> [*]
  expired --> [*]
```

An observation the table has no row for is not refused. It is logged as an anomaly, which is how `machine.ts` already treats it in `replay`. A correction report (`CORRECTION_REPORT_STATUSES`: received, triaged, accepted, declined, duplicate, withdrawn) is the opposite case: acts by people, with authority. Only a reviewer accepts or declines, only the reporter withdraws:

```mermaid
stateDiagram-v2
  [*] --> received: report (anyone)
  received --> triaged: triage (reviewer)
  received --> withdrawn: withdraw (reporter)
  triaged --> accepted: accept (reviewer) [cited source]
  triaged --> declined: decline (reviewer) [note]
  triaged --> duplicate: mark duplicate (reviewer) [names original]
  triaged --> withdrawn: withdraw (reporter)
  accepted --> [*]: publishes a correction record
  declined --> [*]: appeal opens a new appeal node
  duplicate --> [*]
  withdrawn --> [*]
```

Polity OS (`polity-os-prototype`) already has the event stream the machine wants: an append-only, hash-chained act log with one head per jurisdiction, a writer role and a projector role. It has no per-object statechart over it.

### 2.4 MAD and Virtu

MAD is starting over, so it can have the machine from the first commit. Its own requirements name stateful things without saying so: a question (unanswered, answered, flagged as depended on), a template version (0.x unevaluated, evaluated, 1.0), a decision whose risk says "any template will do", "decide now" or "can wait until a named point". Each of those is a node kind.

Virtu has two different things. Its `machines` block describes interaction states of UI components (hover, focus, pressed), which belong to the interface layer and are not business objects. Its own check run is already modeled in TLA+ (`docs/design/statecharts/CheckRun.tla`). The component machines could adopt the same table shape so one generator checks both, but they do not run on a business timeline.

## 3. Proposal: one machine, shared, never one per project

Recommendation: extract Naive's machine into one kernel that every project depends on. Each project writes only its kinds (tables). Nobody writes another interpreter.

Why one and not one each:

- The interpreter and its proofs are written once. `machine.ts` is pure and imports only `node:crypto`. `admit.ts` imports only `machine.ts`. `lean/Naive/Graph/Machine.lean` proves the control for every table, so a new kind gets those theorems by being registered, and `scripts/graph-lean.ts` checks the TypeScript against Lean case by case. Mentura's M1 to M7 would gain authority, replay, anomalies and Lean for free.
- The machine's vocabulary is the institutional layer's vocabulary. An act (refusable, held for a person), an observation (never refused when its system fires it), a timer, an authority column, a person's override with a reason. That is speech acts turned into code, which is what you said the layer is (12-06 02:58Z). The kernel is the bottom of that layer.
- It is the shape of the layered monorepo you asked for. The kernel sits under every domain, each domain's kinds sit on it, and the apps sit on top.

```mermaid
flowchart BT
  K["kernel/graph: machine, admit, timeline port, Lean Graph/Machine and Causes, table generator"]
  TF["timeline adapter: files (Naive)"]
  TP["timeline adapter: Postgres (Polity, Polity OS, Mentura, Vir)"]
  NK["naive kinds: worker, gap, target part, decision, business, element ..."]
  PK["polity kinds: bill, correction report, appeal, officeholder term, act ..."]
  MK["mentura kinds: connection, sign-in, grant, work run, meeting ..."]
  DK["mad kinds: question, template version, decision"]
  VK["vir kinds: reservation, event approval, invitation ..."]
  A["apps: Naive CLI and MCP, Polity web, Mentura console, Vir web and iOS"]
  TF --> K
  TP --> K
  NK --> K
  PK --> K
  MK --> K
  DK --> K
  VK --> K
  A --> NK
  A --> PK
  A --> MK
  A --> DK
  A --> VK
```

What has to change in Naive's machine before it can be shared (all small, all in `machine.ts` unless named):

1. `SystemId` and `CauseKind` are closed unions with Naive's words (`projector`, `period-closed`). They become open: each domain registers its systems (Polity's ingester, the payments webhook) and its cause kinds.
2. `timeline.ts` depends on Naive's provenance and Effect. It becomes a port with two adapters: files (today's code) and Postgres. Polity OS's `chain_heads` table is already most of the Postgres adapter.
3. In Postgres projects the status column becomes a projection. A trigger refuses a direct `UPDATE ... SET status` from any role but the projector, the same way Polity's immutability triggers already refuse edits to revisions. The only way to change a status is an event through `admit`.

The guard, the same one Naive is getting, generalised: a coverage check per repository that finds every status-like column or field (Drizzle `text("status")`, `pgEnum`, SQL `CHECK (status IN ...)`, JSON Schema enums) and fails unless it is the stored field of a registered kind or is on that repository's exceptions list, which may only shrink. One script, one reader per schema language.

## 4. Order

1. Naive first, as planned: finish the registry fix, then decision and business root on the machine. The interface should carry five or so real kinds before anyone else depends on it, so the extraction does not freeze a shape that is still moving.
2. Extract the kernel (one PR in Naive: open the two unions, timeline port). Keep Naive green.
3. Mentura: port M1 to M7 onto the kernel and delete `integrations-machines.ts`'s interpreter (its tables become kinds). Add the Postgres timeline adapter here, since Mentura already hosts Naive.
4. Polity: correction report, appeal, bill first (one act-driven, one observation-driven), then the coverage check over all 44 columns. Polity OS joins on the same adapter.
5. MAD: built on the kernel from its first record.
6. Vir: only if Vir is active again. Its last commit was 2026-10-25, and `vir-app` 2026-07-05. Until then it goes on the list as inactive.

Each project spec then does what the project instructions require: model-check each lifecycle with pstack's statechart skill (TLA+ and TLC), and write an arc42 runtime view that uses the TLC bug path as its failure scenario.

## 5. What does not need a machine, and why (the starting exceptions list)

| Repository | Why |
|---|---|
| tcjcafe, polity-site, sad-methodology site, static | websites with no objects that have a life |
| lieflat-charts, words-worth, Wonka, ostr-ich, otg, finese-fintech, fintech-app, desktop-tutorial, next.js, grade-code, virmobileappuserprofile, vir-athlete-prototype | archives or prototypes, no commits in months |
| spct-lean, NTS | theory in Lean, no runtime objects; spct-lean is the theory the kernel's acts and authority could be checked against later |
| idionautics | no code yet; it gets the kernel when its first plug-in is scoped |
| dogfood | a dataset; its label states are settled by machines with provenance and could become kinds later |
| Virtu component machines | interface layer, not business objects; share the table format only |

## 6. Open questions

1. Shared kernel or a machine per project. I recommend shared (section 3).
2. Extract now, or after Naive's decision and business kinds land. I recommend after (section 4, step 1).
3. Is Vir in scope now, or on the exceptions list until it is active again.
4. Where the kernel lives before the monorepo exists: a package inside Naive's repository that the others pin, as they pin `naive-framework` today, is the smallest step.
