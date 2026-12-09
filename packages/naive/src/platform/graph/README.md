# graph

Up: [platform](../README.md)

## What this is

The one machine every stateful node of a venture runs (EE-300, the venture graph). A venture is one graph of stateful objects driven by one event stream, and this folder is the interpreter: one table of rows per kind, one `step` over any of them, and one `replay` that folds a node's logged events into its own state. It is pure, with no I/O, no clock and no model, so the Lean model in [`../../../lean/Naive/Graph/`](../../../lean/Naive/Graph/Machine.lean) can be the same machine and `node scripts/graph-lean.ts` can check the two against each other case by case.

Three classes of event settle most of the hard questions. An act is what an actor does and may be refused or held. An observation is what happened and is never refused when the system its `by` names fires it, because it already happened. A timer is the clock reaching a time the state itself names, and is never logged. A reaction is an event one node's logged line implies for another, fired during replay and never logged either.

The node kinds themselves are layer B, one file per kind in [`../../engine/kinds/`](../../engine/kinds/README.md), and nothing here imports them. A record schema may also carry a `transitions` block that a generator turns into a kind, which is how a record type gets a lifecycle with no code of its own; `registerBlockDecoder` in [`admit.ts`](./admit.ts) is where such a decoder lands, and `blockDoor(record)` is how the router asks whether a record type has one without naming a kind. The worker is the first (EE-235), the target part is the second, and the gap, the role and the permission configuration are kinds too. The door that admits a write is [`admit.ts`](./admit.ts). The timeline that orders events is [`timeline.ts`](./timeline.ts). Propagation over edges is [`propagate.ts`](./propagate.ts), and the replay over every node with its checkpoint cache is [`checkpoints.ts`](./checkpoints.ts).

## Where things are

| Path | Holds |
|---|---|
| [`machine.ts`](./machine.ts) | The interpreter. Node ids (`nodeId`, `parseNodeId`), actors and principals (a system actor is one of the named `SystemId`s: the clock, the projector, the evidence reader, the evaluator, the monitor, the release, sync, the judge and the runner), the five stages, the cause list (`raiseCauses`, `clearCauses`, `standingOf`), the edge kinds, a kind's table (`NodeKind`, `DerivedKind`, `Move`, `EventSpec`, `Authority`), `mayFire`, `step`, `replay`, `describe`, `register`, `kinds` and `kindProblems`. |
| [`admit.ts`](./admit.ts) | The door (EE-300). `admit` is the one place a write is judged: the table has a row, the guards hold, and the actor may fire it. `authorityTable` is the rows `naive authority` prints. `admitWrite` is the router's entry: it reads who is acting and calls `admitRecord`, passing `where`, what the caller read for a decoder whose rule is measured against that business's own records: `dir`, the business folder, and `delegation`, that business's `governance/delegation.json`. The permission configuration's ceiling is the one such rule today, and the delegation is read by the write path and not here, so this door still does no I/O; it never looks inside the value, which is why it is typed `unknown`. Field rules and the worker's own-name rule are judged here too, because decoding a write into events (`stored.intents`) is not built for every kind. |
| [`conformance.ts`](./conformance.ts) | One node kind whose only job is to exercise every feature of the interface: an act anyone may fire and an act only a person may, an act only the party a field names may fire, an observation, a timer, an overridable act, a guard, a self move, an absorbing state, a cause raised and cleared, a reduce and a field rule that never widens. A fixture: it holds no `stored`, so no record projects it and no route serves it. It is shipped rather than kept in a test because `lake build` checks the Lean cases generated from its table, and a case file is only worth building when the table it came from is the committed one. |
| [`machine-test.ts`](./machine-test.ts) | The folder's test: the node id, the cause list, every outcome of `step`, `replay` with its timers and anomalies, `describe`, `register`, and each rule of `kindProblems` on a table that breaks it. |
| [`timeline.ts`](./timeline.ts) | The one counter and the one lock. `appendLine` and `reserve`, the journal registry, and the decoding of a provenance line that carries no `events`. A journal is one file, or a ledger journal of one file per ledger: `{ journal: "detection", name }` is a detector's ledger at `governance/detectors/<name>.trials.jsonl`, and `{ journal: "experiments", name }` is a recipe's experiment log at `<name>.experiments.jsonl` (`ledgerPath`). A ledger moves the counter before it writes its line, so a crash leaves a gap and the repair never has to find every ledger. The router's append action (`../../router/appends.ts`) reserves a detection line's number, and the recipe route (`../../router/recipes.ts`) appends an experiment line through `appendLine`. |
| [`timeline-test.ts`](./timeline-test.ts) | The order, the repair, the shared counter, the retry, the decode, the ledgers and a ledger's crash between the counter and the line. |
| [`propagate.ts`](./propagate.ts) | Propagation over edges, pure. `Edge` and `OwnView`, the thirteen `EDGE_RULES` of EE-300 section 6 as data, `propagate` to a least fixpoint over a graph that has cycles, `whatIf` for what one node moving would do downstream, and `graphStates`, which resolves the derived kinds in `after` order and then runs the fixpoint. |
| [`propagate-test.ts`](./propagate-test.ts) | The four shapes the TLA model checks, against a reference written in the test; the two bug paths TLC found; order-freedom, the pin, the validity window, a self edge, a dangling edge, `whatIf` and a derived kind. |
| [`checkpoints.ts`](./checkpoints.ts) | One replay over every node, and the cache. `stateOf` for one node, `ownViews` for the first stratum, `graphOf` for all three strata, `valid` for the three keys, and `checkState`, which reports every node where the cached read and a full replay differ. The only I/O here, as Effect over `VentureFs`. |
| [`checkpoints-test.ts`](./checkpoints-test.ts) | A cached read against a full replay over a memory venture, each of the three keys dropped in turn as the bug path TLC gave, and a tampered checkpoint the keys cannot catch and `checkState` does. |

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

## The three strata of a read

A read of the graph is three strata, in this order, and nothing in a later one feeds back into an earlier one. `checkpoints.ts` does the first and `propagate.ts` the other two.

1. **Own state.** Every node's own events, folded in timeline order by `replay`. This is the only stratum that reads the log, and the only one the cache keeps.
2. **Derived kinds.** A kind with no events of its own, whose state is read from what it depends on: the route (`../../engine/kinds/route.ts`) is one. They are resolved in `after` order, which `kindProblems` keeps a DAG, so each one reads the strata before it and never itself.
3. **Causes and levels.** Harm travels along the edges to a least fixpoint. An edge says `dependent` depends on `on`, so harm flows from `on` to `dependent`, and `EDGE_RULES` says, per edge kind, which readings of the dependency raise which cause at which weight, and how far a level may sit above the dependency's.

```mermaid
flowchart TD
  subgraph one[1. own state, from the log]
    tl[timeline: every journal, one order] --> cp{a checkpoint whose three keys hold}
    cp -- yes --> res[fold the lines after it]
    cp -- no --> full[fold from the first line]
    res --> own[every node's own state]
    full --> own
  end
  subgraph two[2. derived kinds, in after order]
    own --> der[route, and any kind whose source is edges]
  end
  subgraph three[3. causes and levels, to a fixpoint]
    der --> rd[one round: every node reads the round before]
    rd --> ch{anything moved}
    ch -- yes --> rd
    ch -- no --> eff[effective state: causes, roots, standing, level]
  end
```

The third stratum settles because a round only ever adds. `Raise.when` can read the dependency's stage, its pin and its effective standing, and nothing that falls, so a round is inflationary and monotone on a finite lattice; `Naive/Graph/Propagate.lean` proves it settles within the lattice's height, that where it settles is the least fixpoint above where it started, and that it stays there. A cycle is no exception, because a round reads only the round before. `docs/design/models/graph-propagation/Propagate.tla` checks the same thing in TLC over four graphs, one of them a cycle through every node, and in chaotic order, which Lean does not cover.

A cause carries its **roots**: the nodes the harm started in. A dependency hands on itself when it is harmed in itself, plus every root that reached it, so a node at the end of a chain names the far end and not only its neighbour. That union rule is what the TLA model and the TypeScript agree on, and the two bug paths TLC found are regression tests in `propagate-test.ts`.

## The checkpoint cache

Replay is a left fold, so the fold of a prefix is always a sound place to resume from: `checkpoint_sound` in `Naive/Graph/Machine.lean` proves it for every table. Three other things can change the answer, and each is a key `valid` checks before it trusts a checkpoint.

| Key | What it catches |
|---|---|
| `head` | The chain head of the prefix. A line rewritten anywhere in it changes its journal's last hash, so a sync that rechains a suffix drops exactly the checkpoints whose prefix it moved. |
| `machine` | The sha of the kind's table. A kind rebuilt answers differently from the same lines. |
| `clock` | The window `[clock, next_timer)`, where `next_timer` is the earliest timer **any** state along the fold declined to fire (`Replayed.owed`), not the final state's. A read inside the window gives what the fold gave; a read past it replays. |

`Naive/Graph/Cache.lean` states the three as one `Keys` predicate and proves each load-bearing. `docs/design/models/graph-propagation/Cache.tla` checks the whole of it in TLC over every interleaving of writes, syncs, rebuilds and ticks, and `NoHead.cfg`, `NoMachine.cfg` and `NoClock.cfg` each give the bug path that dropping one costs; those three paths are regression tests in `checkpoints-test.ts`.

## Run and test

- `node packages/naive/src/platform/graph/machine-test.ts` is the machine's test, `node packages/naive/src/platform/graph/timeline-test.ts` the timeline's, `node packages/naive/src/platform/graph/propagate-test.ts` propagation's and `node packages/naive/src/platform/graph/checkpoints-test.ts` the cache's. The door's test is [`../../interfaces/tests/admit-test.ts`](../../interfaces/tests/admit-test.ts), because it reads the engine kinds and platform imports only core, records and store. `node test.ts` runs all five.
- `node packages/naive/src/platform/check-timeline.ts <venture dir>` decodes the venture's old provenance, checks the judge and run chains, and fails when two journals share a sequence number, every detector ledger and experiment log counted.
- `node scripts/graph-lean.ts` writes [`GraphTables.lean`](../../../lean/Naive/Generated/GraphTables.lean) and [`GraphCases.lean`](../../../lean/Naive/Generated/GraphCases.lean) from the kinds registered here, and `--check` exits 1 when a committed file is stale. `lake build` in `packages/naive/lean` then checks every case against the model.
- The generated cases run `stepByGuards`, which is the kind's own table and the real `step` with the guards read by name and with `reduce`, `raises`, `clears` and `timers` left out, because the Lean model models the control and not the data. One generator then covers every kind whatever its real guards read. A kind's own guards, reduce and timers are tested in `machine-test.ts` instead.

Content that a model fills once, and the pure derivation that follows it until a person decides, is designed in [`docs/design/DYNAMIC_KNOWLEDGE_LAYER_2026-12-09.md`](../../../../../docs/design/DYNAMIC_KNOWLEDGE_LAYER_2026-12-09.md). The machine here replays lifecycle state. That design is the content walk on the same log.

## How it connects

- Called by: [`admit.ts`](./admit.ts), the door, [`../../engine/kinds/worker.ts`](../../engine/kinds/README.md), the worker kind, through `describe`, and [`kinds/gap.ts`](../../engine/kinds/gap.ts), which describes the gap kind and folds its events through `step`. The kinds register when [`../../engine/agents/workers.ts`](../../engine/agents/workers.ts) loads, which the router already imports. The timeline is called by `appendAnswer` in `../engine/judge-answers.ts`, `recordRun` in `../engine/due.ts`, `record` in `../../core/provenance.ts` through the port this module registers, the router's append action for a detector's ledger and the recipe route for an experiment log. `propagate.ts` is called by `checkpoints.ts` and by [`../../engine/kinds/document.ts`](../../engine/kinds/document.ts), whose rungs read their staleness and their ladder from `EDGE_RULES` rather than from a cascade of their own.
- Calls: `machine.ts` imports `node:crypto` alone, for the sha256 of a kind's table, and no other unit, so layer A's rule holds. `propagate.ts` imports `machine.ts` and nothing else, and is pure. `timeline.ts` imports `effect`, the clock, the provenance lock and `run-chain.ts`, and `checkpoints.ts` adds the blob store and `VentureFs`. None imports a unit above platform.
- Records: the cache alone, at `.naive/graph/checkpoints.json`, a derived file safe to delete: a read with no checkpoint replays from the first line. A kind says in its `stored` which record projects it, and the projection is the door's work, not the machine's.

## Not built

- An edge producer. `graphOf` takes its edges from the caller, and nothing yet reads a venture and emits them, so the only edges in use are the ones [`../../engine/kinds/document.ts`](../../engine/kinds/document.ts) emits for its own rungs. The route kind is resolved from whatever edges it is given, but its `requires` edges would point at a capability and a prerequisite, and neither is a node kind yet, so no producer can honestly emit them.
- Moving a checkpoint forward inside the append's lock. The router does not, so the cache is filled by the reads that use it; there are no periodic checkpoints every 500 lines, so an as-of read before the newest checkpoint replays from the first line.
- Caching effective state. Only own state is cached, so the second and third strata run on every read, and `stateOf` does not replay one node in a thousand from the first line to catch itself, which `checkState` does on demand instead.
- The `deprecated` note the design's table puts on `instance-of` and `on`. `Raise.when` reads a dependency's stage, its standing and its pin, and a definition that is deprecated rather than retired is none of the three.
- The door admits the worker, the target part, the role, the connection, the decision and the permission configuration. Of the node kinds, the worker, the target part, the gap, the route, the decision, the role, the document rung and the permission configuration are built. Admitting the other records is not built.
- Signals as a journal. A signal is content-addressed, and the pull's provenance line is the moment the business took it in.
- The definitions ledger. The registry names `definitions` for its rank, and `appendLine` refuses it, because the ledger, its generator and the definition kind are not built. A detector's ledger and a recipe's experiment log are built as ledger journals (see `timeline.ts` above).
- The field path parser: the machine holds the `FieldPath` type alone and the one parser lives with the document resolver.
- A `kindProblems` rule for a timer whose event has no row in the state that names it. A timer's due instant comes from the node's data, so which state names it is not in the table; the check only requires that every timer event has a row somewhere.
