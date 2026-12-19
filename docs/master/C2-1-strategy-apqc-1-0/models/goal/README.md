# Goal model

A TLA+ model of the `goal` node kind's lifecycle, written from its registered table. The kind's table extends a shared lifecycle with events of its own, so it has a module of its own. It checks the rules the shared lifecycle models in [record-types](../../../D2-element-and-record-type-modules-in-effect/models/record-types/Acts.tla) check: a model never moves the record, a state only a person reaches was reached by a person, and a state only code reaches was reached by code. The view that owns the kind is [C2.1 Strategy](../../README.md).

- `Rows` is the kind's transitions block, [the schema's `transitions`](../../../../../packages/naive/src/records/goal.schema.json#L9-60), which `node packages/naive/importers/record-kinds.ts` turns into the kind in `packages/naive/src/engine/kinds/blocks.ts`.
- `Fire` and `Allowed` are the door's authority check, [`mayFire`](../../../../../packages/naive/src/platform/graph/machine.ts#L300-L307).
- `Hold` is the event's `agent` column: [an actor who may not fire a held event gets a draft](../../../../../packages/naive/src/platform/graph/machine.ts#L346-L346), and the status does not move.

## Files

| File | Holds |
|---|---|
| [`Goal.tla`](./Goal.tla) | The model: the status, who moved it last, and the drafts held for a person |
| [`Goal-design.cfg`](./Goal-design.cfg) | The design, with `by: anyone` narrowed: `TypeOK`, `PersonOnly`, `SystemOnly` and `AgentNeverMoves` hold, and nothing leaves an absorbing state. 21 distinct states |
| [`Goal-anyone.cfg`](./Goal-anyone.cfg) | The code today, with `by: anyone` open to an agent. `AgentNeverMoves` is violated in 1 step: an agent fires `propose` itself |

Run pstack's statechart command (its `pstack/scripts/statechart`, TLC) on `Goal.tla` once per config with `--config <file>`.
