# The transitions block: the shape, settled and committed

Lever V1 of the debt program (`DEBT_PROGRAM_2026-12-08.md` section 3). Written for the thread authoring the new record types, so they can be written against the block from the start.

Branch: `debt-record-kind`, pushed to `origin claude/record-kind-1796767459`. Commits:

- `ebb796ca feat(records): the transitions block shape and the six shared lifecycles` (the shape).
- `570906d0 feat(kinds): one generator turns a record schema's transitions block into a node kind` (the generator).
- `20957b57 feat(router): every record with a transitions block goes through the one door` (the door, and goal moved off its hand-written table).

Three files are the whole contract:

- `packages/naive/src/records/lifecycle-catalog.schema.json` is the shape. `$defs.block` is one transitions block; `$defs.lifecycle` is one shared lifecycle; the root is the catalog.
- `packages/naive/src/records/lifecycles.json` is the catalog, record type `lifecycle-catalog`: the six shared lifecycles.
- `packages/naive/src/engine/kinds/README.md`, section "The transitions block", is the prose with the mermaid diagram.

The shape will not change under you. If something it cannot say turns up, say so and it is added as a new optional key, never by changing the meaning of one already there.

One correction since this was first written: the stage enum now lives once in `$defs.stage` and a state's `stage` is a `$ref` to it, because the coverage walk read the inline enum as a status field of the catalog itself. Nothing a block writes changed.

The generator is `node scripts/record-kinds.ts` (`--check` fails when the generated files are stale, which CI runs). It reads every record schema named in `data-model.json`, resolves each block against the catalog, holds each resolved kind to `kindProblems`, and writes `packages/naive/src/engine/kinds/blocks.ts` and the covered keys of `graph-coverage.json`. `node scripts/graph-lean.ts`, run after it, carries the registered kinds into the Lean tables and cases.

## What a block is

A record schema carries a top-level `transitions`, an array, one block per status field. A generator turns each block into a `NodeKind` on the one machine (`packages/naive/src/platform/graph/machine.ts`), so the record type gets the door's refusals and the Lean theorems with no code of its own.

```json
{
  "$schema": "https://json-schema.org/draft/2020-12/schema",
  "$id": "bug.schema.json",
  "title": "Bug",
  "type": "object",
  "properties": {
    "id": { "type": "string" },
    "status": { "enum": ["open", "in-progress", "fixed", "wont-fix"] }
  },
  "transitions": [
    {
      "field": "status",
      "says": "A bug is filed, worked and fixed, or a person decides it will not be, or that another bug already holds it",
      "extends": "case",
      "rename": {
        "states": { "working": "in-progress", "resolved": "fixed", "dropped": "wont-fix" }
      },
      "states": {
        "duplicate": { "stage": "gone", "absorbing": true, "says": "Another bug holds it; that one is worked" }
      },
      "events": {
        "mark-duplicate": { "by": "anyone", "why": "anyone marks {id} a duplicate of another bug" }
      },
      "moves": [
        { "from": ["open", "in-progress"], "on": "mark-duplicate", "to": "duplicate" }
      ]
    }
  ]
}
```

That is the real `bug.schema.json` block: the `case` lifecycle worn in the bug's own words, with one state and one event of its own added on top. Read `packages/naive/src/records/bug.schema.json`, `risk.schema.json`, `support-case.schema.json`, `goal.schema.json` and `meeting.schema.json` for the five committed examples.

## Every key of a block

| Key | Required | What it says |
|---|---|---|
| `field` | yes | Where the status sits, as a field path (`packages/naive/src/core/field-path.ts`): `status` for the record's own, `agenda[].status` for each item of a list, which makes each item a node of its own. |
| `part_id` | no, `id` | For a `[]` field, the field of each item that is its id, so one item is one node. |
| `kind` | no | The node kind's id. Defaults to the record type for a record's own status, and to `<record type>-<list>` for a part. |
| `says` | no | One sentence: what this thing's life is. |
| `default` | no | The state a record claims when `field` is absent. With none, a written record naming no status is refused. |
| `extends` | no | One shared lifecycle of `lifecycles.json`, merged under the block's own. |
| `rename` | no | `{states, events}`, the lifecycle's names in this record's words. Applied before the merge. |
| `drop` | no | `{states, events}` the record does not have. Every row naming one goes with it. |
| `states` | no | `{<name>: {stage, absorbing, says}}`. |
| `events` | no | `{<name>: {class, by, agent, refuse_rule, overridable, why}}`. |
| `moves` | no | `[{from, on, to}]`. |

A state name is `^[a-z][a-z0-9-]*$` and for a record's own states it is one of the status enum's words, spelled exactly. `absent` is reserved: the generator gives every kind the absent state it starts in, and a row may say `"from": "absent"` to mean a record written for the first time.

A state's `stage` is one of `proposed`, `open`, `done`, `gone`: the four words every surface reads, less `absent`, which is the generator's. `absorbing: true` means nothing leaves the state: no row may come from it, and no overridable event may reach it.

An event's `by` is who may fire it:

- `"anyone"`: a person or an agent, under the gate as any write is.
- `"person"`: only a person.
- `{"system": "<id>"}`: one of `clock`, `projector`, `evidence`, `evaluator`, `release`, `sync`, `judge`, `runner`.
- `{"party": "<field path>"}`: the actor the record names at that field, such as `requested_by`.

An event's `agent` is what an actor who may not fire it gets: `hold` (the default), a draft a person accepts, or `refuse`, the end of the write. A refusing event names its `refuse_rule`, one of `door-elsewhere`, `person-originates`, `grants-reach`, `wrong-party`. Hold for a judgment a person should make; refuse where letting the agent write a draft would itself grant something, as activating a worker or connecting a tool does.

`why` is required on every event: the rule in one sentence, which the refusal prints. `{id}` and any other `{name}` is filled from the record's own string fields.

`class` is `act` (the default, what an actor does), `observation` (what happened, never refused for the system that reports it), `timer` or `reaction` (neither ever arrives in a write).

A row's `from` is a state, a list of states, or `absent`. `to` is a state or `same`, which keeps the status.

## The six shared lifecycles

Read `packages/naive/src/records/lifecycles.json` for the tables. In short:

| Lifecycle | States | Who the person-only events are |
|---|---|---|
| `document` | draft, approved, retired | approve, retire |
| `case` | open, working, resolved, dropped | drop |
| `request` | requested, approved, rejected, withdrawn | approve, reject, withdraw |
| `transaction` | open, committed, completed, cancelled | commit, cancel |
| `plan` | planned, active, done, missed, dropped | activate, complete, miss, drop, reopen |
| `register-entry` | proposed, in-force, retired, superseded | adopt, retire |

A lifecycle names no field, because the field is each record's own. No two record types spell their statuses alike, so `rename` is how one is worn.

Merging is total and has one rule each way:

- A state or event the block declares replaces the lifecycle's of that name.
- A state or event in `drop` goes, and with it every row that names it.
- Rows merge per event: a block that gives any row for an event replaces every row the lifecycle gave for that event, and gives none otherwise. So a record tightens or widens one event without restating the rest.

Use a shared lifecycle where the shape genuinely matches. A record type whose life is its own writes its own `states`, `events` and `moves` with no `extends`, and that is the normal case, not a failure. A block with no `extends` is supported and tested: `scripts/record-kinds-test.ts` covers it, and the two meeting blocks (the meeting's own status and each agenda item's) are written that way, while bug, risk and support case extend `case` and goal extends `plan`. Do not add a seventh lifecycle to `lifecycles.json` for one record type; add one only when several types already share a shape, and in its own pull request.

## Guards

There are none in the block, on purpose. A guard is a condition code reads (the gate's verdict, a date, another record), so it cannot be data. Where a record needs one, say so and the kind gets a hand-written guard beside its generated table later; adding a `when` key is purely additive and will not change anything written now.

## What the block buys you at the router

A block is not documentation. Once the generator has run, every write of that record type goes through the one door before it lands:

1. `recordDoors` in `packages/naive/src/engine/kinds/record-kind.ts` builds one decoder per record type from its blocks (both of a record's blocks run, and the record's own status and each list item's are judged together: refuse wins, then hold, then pass).
2. `loadAuthority` in `packages/naive/src/engine/agents/workers.ts` registers each decoder with `registerBlockDecoder` in `packages/naive/src/platform/graph/admit.ts`. That file is layer A and the kinds are layer B, so the router never names a kind: it asks `blockDoor(record)`.
3. `packages/naive/src/router/router.ts` reads the stored record, calls `admitWrite`, and refuses a move the table lacks with `gate_rule: "record-lifecycle"`, holds a person-only move by an agent as a draft, or passes.

So: a status the table cannot reach from the stored one is refused for a person too; an agent's person-only move is written as a draft a person accepts; a first write may walk several hops from `absent` (a business files an already-fixed bug), and an existing record moves exactly one hop. A record written with no status, and no `default` in the block, is refused.

`node packages/naive/src/interfaces/tests/record-door-test.ts` is the test over bug, meeting, meeting agenda items and goal.

## Who writes what

My generator is the only writer of, for every block:

- that block's entry in `packages/naive/src/engine/kinds/index.ts`;
- that block's key in the `covered` map of `packages/naive/src/checks/graph-coverage.json`.

Do not write either by hand for a record type with a block, and do not add a block's status key to the `exceptions` map. Add the `transitions` array to the schema, run the generator, and both move on their own. Hand-written kinds (worker, decision, phase and the rest) keep their own entries in `index.ts`; the generator leaves them alone.

A status field with no block still needs its key somewhere, so a record type you author without a block needs an `exceptions` entry with a reason of one of the fixed classes (`not-built`, `event`, `payload`, `reference`, `grade`, `classification`). `graph-coverage.json` exceptions is a shrink-only ratchet, so that is worth avoiding: give the block.

## Checklist for one record type

1. Write the status as an enum in the schema, as you would anyway.
2. Add `transitions`, one block per status field. Pick a shared lifecycle if one fits and rename its states into your words; otherwise write your own states, events and rows.
3. Every event gets a `why`. Every terminal state that should never move again gets `absorbing: true`.
4. Ask of each event: may an agent do this alone? If not, `by: "person"`, and `agent: "hold"` unless firing it would grant reach, in which case `agent: "refuse"` with a refuse rule.
5. Run `node scripts/record-kinds.ts`, then `node scripts/graph-lean.ts`. The first holds each kind to `kindProblems` before writing anything, so a block that breaks a rule of the machine fails there and never reaches Lean; the second writes the Lean tables and cases from the registered kinds.
6. Run `node packages/naive/src/checks/check-graph-coverage.ts` and `node packages/naive/src/records/record-types.ts --check`. Coverage should have moved your status keys to covered on its own.
