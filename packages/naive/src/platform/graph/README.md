# graph

Up: [platform](../README.md)

## What this is

The one machine every stateful node of a venture runs (EE-300, the venture graph). A venture is one graph of stateful objects driven by one event stream, and this folder is the interpreter: one table of rows per kind, one `step` over any of them, and one `replay` that folds a node's logged events into its own state. It is pure, with no I/O, no clock and no model, so the Lean model in [`../../../lean/Naive/Graph/`](../../../lean/Naive/Graph/Machine.lean) can be the same machine and `node scripts/graph-lean.ts` can check the two against each other case by case.

Three classes of event settle most of the hard questions. An act is what an actor does and may be refused or held. An observation is what happened and is never refused when the system its `by` names fires it, because it already happened. A timer is the clock reaching a time the state itself names, and is never logged. A reaction is an event one node's logged line implies for another, fired during replay and never logged either.

The node kinds themselves are layer B, one file per kind in [`../../engine/kinds/`](../../engine/kinds/README.md), and nothing here imports them. A record schema may also carry a `transitions` block that a generator turns into a kind, which is how a record type gets a lifecycle with no code of its own; `registerBlockDecoder` in [`admit.ts`](./admit.ts) is where such a decoder lands, and `blockDoor(record)` is how the router asks whether a record type has one without naming a kind. The worker is the first (EE-235), the target part is the second, and the gap, the role and the permission configuration are kinds too. The door that admits a write is [`admit.ts`](./admit.ts). The timeline that orders events is [`timeline.ts`](./timeline.ts). Propagation over edges and the checkpoint cache are the files beside this one, and neither is built yet.

## Where things are

| Path | Holds |
|---|---|
| [`machine.ts`](./machine.ts) | The interpreter. Node ids (`nodeId`, `parseNodeId`), actors and principals, the five stages, the cause list (`raiseCauses`, `clearCauses`, `standingOf`), the edge kinds, a kind's table (`NodeKind`, `DerivedKind`, `Move`, `EventSpec`, `Authority`), `mayFire`, `step`, `replay`, `describe`, `register`, `kinds` and `kindProblems`. |
| [`admit.ts`](./admit.ts) | The door (EE-300). `admit` is the one place a write is judged: the table has a row, the guards hold, and the actor may fire it. `authorityTable` is the rows `naive authority` prints. `admitWrite` is the router's entry: it reads who is acting and calls `admitRecord`, passing `where`, what the caller read for a decoder whose rule is measured against that business's own records: `dir`, the business folder, and `delegation`, that business's `governance/delegation.json`. The permission configuration's ceiling is the one such rule today, and the delegation is read by the write path and not here, so this door still does no I/O; it never looks inside the value, which is why it is typed `unknown`. Field rules and the worker's own-name rule are judged here too, because decoding a write into events (`stored.intents`) is not built for every kind. |
| [`conformance.ts`](./conformance.ts) | One node kind whose only job is to exercise every feature of the interface: an act anyone may fire and an act only a person may, an act only the party a field names may fire, an observation, a timer, an overridable act, a guard, a self move, an absorbing state, a cause raised and cleared, a reduce and a field rule that never widens. A fixture: it holds no `stored`, so no record projects it and no route serves it. It is shipped rather than kept in a test because `lake build` checks the Lean cases generated from its table, and a case file is only worth building when the table it came from is the committed one. |
| [`machine-test.ts`](./machine-test.ts) | The folder's test: the node id, the cause list, every outcome of `step`, `replay` with its timers and anomalies, `describe`, `register`, and each rule of `kindProblems` on a table that breaks it. |
| [`timeline.ts`](./timeline.ts) | The one counter and the one lock. `appendLine` and `reserve`, the journal registry, and the decoding of a provenance line that carries no `events`. |
| [`timeline-test.ts`](./timeline-test.ts) | The order, the repair, the shared counter, the retry and the decode. |

The door's three rules, in the order `step` reads them:

```mermaid
flowchart TD
  e[an event arrives] --> k{the kind has this event}
  k -- no --> ne[refused: no-event]
  k -- yes --> r{the state has a row for it}
  r -- no --> nr[refused: no-row]
  r -- yes --> g{a row whose guards all hold}
  g -- no --> o{overridable, and a person gave a reason}
  o -- no --> gr[refused: guard]
  o -- yes --> a
  g -- yes --> a{the actor may fire it}
  a -- no, the column holds --> h[held for a person to accept]
  a -- no, the column refuses --> ar[refused: authority]
  a -- yes --> m[moved: the status, the data and the causes]
```

One counter, one lock. A crash between the line and the counter is repaired from the tails the next time anything appends.

```mermaid
flowchart TD
  a[appendLine or reserve] --> l[take .naive/timeline.lock]
  l --> r[repair next from the journals' tails]
  r --> w[chain the line, then write .naive/timeline.json]
  w --> u[release the lock]
```

## Run and test

- `node packages/naive/src/platform/graph/machine-test.ts` is the machine's test, and `node packages/naive/src/platform/graph/timeline-test.ts` is the timeline's. The door's test is [`../../interfaces/tests/admit-test.ts`](../../interfaces/tests/admit-test.ts), because it reads the engine kinds and platform imports only core, records and store. `node test.ts` runs all three.
- `node packages/naive/src/platform/check-timeline.ts <venture dir>` decodes the venture's old provenance, checks the judge and run chains, and fails when two journals share a sequence number.
- `node scripts/graph-lean.ts` writes [`GraphTables.lean`](../../../lean/Naive/Generated/GraphTables.lean) and [`GraphCases.lean`](../../../lean/Naive/Generated/GraphCases.lean) from the kinds registered here, and `--check` exits 1 when a committed file is stale. `lake build` in `packages/naive/lean` then checks every case against the model.
- The generated cases run `stepByGuards`, which is the kind's own table and the real `step` with the guards read by name and with `reduce`, `raises`, `clears` and `timers` left out, because the Lean model models the control and not the data. One generator then covers every kind whatever its real guards read. A kind's own guards, reduce and timers are tested in `machine-test.ts` instead.

## How it connects

- Called by: [`admit.ts`](./admit.ts), the door, [`../../engine/kinds/worker.ts`](../../engine/kinds/README.md), the worker kind, through `describe`, and [`kinds/gap.ts`](../../engine/kinds/gap.ts), which describes the gap kind and folds its events through `step`. The kinds register when [`../../engine/agents/workers.ts`](../../engine/agents/workers.ts) loads, which the router already imports. The timeline is called by `appendAnswer` in `../engine/judge-answers.ts`, `recordRun` in `../engine/due.ts`, and `record` in `../../core/provenance.ts` through the port this module registers. Propagation is not built.
- Calls: `machine.ts` imports `node:crypto` alone, for the sha256 of a kind's table, and no other unit, so layer A's rule holds. `timeline.ts` imports `effect`, the clock, the provenance lock and `run-chain.ts`. Neither imports a unit above platform.
- Records: none. A kind says in its `stored` which record projects it, and the projection is the door's work, not the machine's.

## Not built

- Propagation over edges and the checkpoint cache (EE-300, the units after this one). The door admits the worker, the target part, the role and the permission configuration. Of the node kinds, the worker, the target part, the gap, the route, the decision, the role, the document rung and the permission configuration are built. Admitting the other records is not built.
- Signals as a journal. A signal is content-addressed, and the pull's provenance line is the moment the business took it in.
- Detector ledgers, experiment logs and the definitions ledger as one file each. The registry names them, and `appendLine` refuses them.
- The field path parser: the machine holds the `FieldPath` type alone and the one parser lives with the document resolver.
- A `kindProblems` rule for a timer whose event has no row in the state that names it. A timer's due instant comes from the node's data, so which state names it is not in the table; the check only requires that every timer event has a row somewhere.
