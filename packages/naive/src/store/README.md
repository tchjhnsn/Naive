# store

Up: [src](../README.md)

## What this is

Where a node's bytes come from and go, whichever system of record holds them.

Where a venture's records are read and written: the connector contract, the filesystem connector Naive ships, the source-of-truth matrix and the catalog (EE-037, EE-042). An app adds its own connectors, such as Mentura's GitHub and Postgres connectors, with `registerConnector`.

## Where things are

| Path | Holds |
|---|---|
| [`connectors/`](./connectors/README.md) | The contract, the filesystem connector, the registry, the resolver and the evals. |
| [`record-write.ts`](./record-write.ts) | The one way code outside the router writes a venture's record. `writeRecord(dir, path, value, { agent, activity, note })` checks the value against the schema of the record type its path belongs to and writes nothing when it fails, writes the file where the venture's layout puts it, and appends the provenance line with the bytes, so an as-of read can return that version. With `base`, the blob sha of the bytes the caller read (null for a record it believes is new), it holds the record's lock under `.naive/locks/`, compares the bytes on disk with the connector contract's `checkWriteEffect`, and fails with `VersionConflict`, writing nothing, when the record moved. `companions` are files written under the same lock after the compare and before the record, unvalidated, each with its own provenance line; a decision's merge writes its targets that way. A companion with its own `base` is compared under its own record lock too, every lock taken in the order of its path, so two merges into one target cannot write each other's fields away. `withRecordLockEffect` runs an Effect holding one record's lock, which the router holds around a decision record's compare and write. It does not run the gate, the one-writer rule or agent reach: those are the router's. `../platform/check-direct-writes.ts` fails on any other write. |
| [`record-write-test.ts`](./record-write-test.ts) | Tests the writer: a valid record is written and logged. The artifact it writes names its audience as ids from the audience catalog (EE-303). An invalid one is refused with nothing written or logged, a text file is logged without a schema, and each version reads back as of its time. A write whose base no longer matches fails with VersionConflict and writes nothing, its companions included, and a fresh one writes each companion with its own line before the record. A companion whose own base no longer matches fails the whole write the same way, and one whose base matches is written. |
| [`as-of.ts`](./as-of.ts) | As-of reads (the autoresearch design in everything-ecosystem, AUTORESEARCH_RECORDS_2026-11-06, build plan item 2). `readAsOf(dir, routeOrPath, t)` returns `{ entity, at, activity, sha256, content }` for a record as it was at transaction time `t` (a Date, an ISO 8601 string or milliseconds): the last provenance line for that path at or before `t`, read from the blob store ([`../core/blobs.ts`](../core/blobs.ts)). It never reads the record's current file, so nothing written after `t` reaches it. `routeOrPath` is a logical path, an address in another source (`<source>://<path>`) or a concrete route the record was written through. Draft lines are skipped, and a move line ends the old path. `pathsAsOf(dir, t)` lists every path `readAsOf` answers for at `t`. |

## Written in Effect

Effect is the foundation (EE-125): code here reaches files through `VentureFs`, fails with the tagged errors in [`../core/effect/errors.ts`](../core/effect/README.md), starts a process through the process service, prints through `out`, and runs an Effect only at an edge. `packages/naive/src/checks/effect-foundation.json` counts what is left, and the store holds eleven, all of one kind: a plain shape that runs an Effect for a caller that is not an Effect yet.

```mermaid
flowchart LR
  subgraph Store ["store, written as Effects"]
    E["sourcesOfEffect, sourceForEffect,<br/>attributeSourcesEffect, registryEffect,<br/>connectEffect, connectAllEffect,<br/>loadEffect, buildEffect, searchLiveEffect,<br/>writeRecordEffect, connectEffects"]
  end
  A["registry, sourcesOf, sourceFor,<br/>attributeSources, connect (index.ts)"] -->|runSync / runPromise| E
  W["writeRecord (record-write.ts)"] -->|runSync| E
  C["connect (filesystem.ts)"] -->|runPromise x5| E
  R["router, platform checks,<br/>engine modules"] --> A
  O["the engine and the function<br/>modules, 33 files"] --> W
  K["the connector contract:<br/>five Promise methods"] --> C
  M["code that is an Effect"] -->|yield*| E
```

Each of the eleven waits on something outside the store:

- The five in `connectors/index.ts` and the one in `record-write.ts` wait on their callers. `index.ts` names the caller of each in its header; `writeRecord` is called by 33 files in the engine, the function modules and the checks, which is what it is for (the direct-writes design of 2026-11-27). A plain shape goes the day its last caller yields the Effect instead.
- The five in `connectors/filesystem.ts` wait on the connector contract. A connector gives an object of five Promise methods, whichever module made it, and the registry loads Naive's filesystem connector by module path like an app's, so the shape here cannot be Effects until the contract an app implements is (EE-037, EE-041). That is a decision about what Naive asks of an app, not a conversion.

A rule that reads no file and needs no service is a pure, total function instead, and its plain shape throws the tagged error its Effect fails with rather than running the Effect: `insideSource`, the entry check behind `registerConnector`, `effectConnector` in the filesystem connector, and `whenOf` in `as-of.ts`. `as-of.ts` itself stays plain, over the plain `entries` and `readBlob` that `core` keeps beside their Effects, because every reader of an as-of record in the engine is a plain function today.

## As-of reads and older lines

`readAsOf` answers null when the last line at or before `t` has no blob. That is every line written before the blob store existed: nothing backfills them, so a record's versions before then read null (a `baseline` or any new write stores the current version from then on). It is also every line whose caller stored no blob: a log route's append. A publish stores the bytes it deploys (`writeBlobEffect` in `packages/naive/src/engine/publish.ts`). Reading a log as of a time by its lines' own times is not built.
