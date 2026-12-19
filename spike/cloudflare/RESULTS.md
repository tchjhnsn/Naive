# Spike: Naive's door and Strategy 1.1.1 in one Durable Object per box (EE-344)

Throwaway. Not for main. Run 2026-12-15 on naive main `4685ca3`, effect 4.2.1, wrangler 4.173.1 (local workerd, `wrangler dev`). No Cloudflare account was used: nothing here ran on Cloudflare's network.

## What ran

`src/worker.ts`: a Worker routes `/box/<id>/<action>` to the Durable Object named `<id>` (class `Box`, SQLite-backed). The object holds the box's files in its own SQLite (`box_files`) and runs Strategy 1.1.1's program through the door (`router.ts` loaded, every write through it) on Naive's own durable engine (`ClusterWorkflowEngine` + `SingleRunner`, `runnerStorage: "sql"`) over `@effect/sql-sqlite-do` on the same object's SQLite. The model is the saved-answers fixture (`fixtures/p1-1-1.json`), so no model was called.

`@effect/platform-cloudflare` and `@effect/sql-sqlite-do` 4.2.1 from npm: their `src/` is byte-identical to `repos/effect` (checked with `diff -rq`).

| Check | Result |
|---|---|
| 1.1.1 runs in the object | yes: 7 of 10 activities met, 3 wait on record types B7 owes, recorded `strategy/1.1.1 failed` with the hash-chained run line (`output-two-runs.txt`) |
| Same trace as Node | yes: `diff` of the DO trace against `node scripts/run-program.ts` on the same business is empty |
| Records persist across requests | yes: run 2 reads the 4 competitor records run 1 wrote |
| A wait on a person survives the isolate going away | yes: run parked on `end-or-retry/1.1.1.1/1`, workerd killed and restarted, `?answer=...=retry` resumed from the journal and finished (`output-wait-restart-resume.txt`) |
| Kill mid-run, then run again | the next run's trace differs from a clean run (1.1.1.1 read 4 competitor records, not 3, and judged one more); final records matched a clean run this time (`output-after-kill.txt`). The model below shows the path where they do not |

Timings in local workerd: seed 271 files 85 ms; a run 2.2 to 2.4 s wall (Node: 3.0 s including process start); copy SQLite to `/tmp` 4 ms; copy back 5 ms.

## What broke, in the order it broke (the port list)

Each was shimmed in `build.ts` or `worker.ts` so the next one could show. Each shim is a port Naive owes before this runs for real.

1. **Repo data read from disk at run time.** 487 source files compute paths from `import.meta.url`; a bundle has one URL. 1.1.1's graph reads 366 data files (2.68 MB: record schemas, route aliases, catalogs, phases), and some modules read them at import (`engine/foundation.ts` reads `strategic-foundation.json`, `engine/runtime-providers.ts` reads `capability-clusters.json`). Shim: ship them as Text modules under `/bundle/repo`, rewrite `import.meta.url` per file. Port: import data as modules (JSON imports) or load through a service.
2. **CLI guards make modules async, and an import cycle deadlocks.** About 450 files end in a CLI block (nine spellings of `process.argv[1]` vs `import.meta.url`); one with a top-level `await` makes the module async, 34 modules in this graph were async, and the `decisions` and `impact` cycle hung workerd at start ("Top-level await in module is unsettled"). Shim: turn every guard to `if (false)` and strip it. Port: one `isMain` helper, CLI entry points in their own files, and the cycle broken (it is in `scripts/dependency-rules.json`).
3. **Durable engine on DO SQLite needs `storage`, not `db`.** `SqliteClient.layer({ db })` fails the engine's first transaction ("Transactions require Durable Object storage"); `{ storage: ctx.storage }` works. Replaces `core/effect/node-sqlite.ts` (the only `node:sqlite` user) for the engine.
4. **Connector loaded by a path read from JSON.** `store/connectors/index.ts:195` does `import(join(repo, reg.module))`; no bundle can follow it, so every door write was refused ("cannot load connector module .../filesystem.ts"). Shim: import the filesystem connector statically into the cache. Port: a static connector registry. `scripts/run-program.ts` loads programs the same way (bypassed here).
5. **The store is a directory.** Not broken, but only because of a copy: workerd's `node:fs` `/tmp` lasts one request, so the object copies `box_files` into `/tmp/box`, runs, and copies changes back. The model shows this copy loses records on a crash (below). Port: `VentureFs` over the object's SQLite, writing in the same transaction as the engine's journal row, and the 68 modules in this graph that import `node:fs` directly moved onto `VentureFs` (229 repo-wide). Also: workerd file times are always the Unix epoch, and 7 modules in this graph read `mtime` (`core/effect/fs.ts`, `core/venture-paths.ts`, `core/provenance.ts`, `store/connectors/filesystem.ts`, `engine/freshness.ts`, `router/reads.ts`, `router/recipes.ts`).
6. **`spawnSync` in the door.** `router/router.ts:266` (need-now), `:440` (command routes), `:564` (check routes); 13 modules in the graph import `node:child_process`. 1.1.1 never reached them, so nothing failed here, but workerd has no processes: each spawned script has to become an in-process Effect call before its route works in an object.

## Durable Object limits

| Limit (Cloudflare docs, 2026-12-15) | Measured | Hit? |
|---|---|---|
| Worker size 64 MiB uncompressed (no compressed limit) | 6.0 MB upload, 1.18 MB gzip, 623 modules, 1.1.1's graph only | no |
| Startup (global scope) 1 s | about 150 ms to evaluate the bundle (measured in Node's V8, same engine) | no |
| Memory 128 MB per isolate, shared by every object in it | 22 MB heap after load; a Node run of 1.1.1 peaks at 79 MB heap | not hit, but 79 of 128 MB for one run is the risk to watch: two boxes in one isolate, or a bigger business, would cross it |
| CPU 30 s per request (5 min max) | a run is about 2.3 s wall locally | no |
| `blockConcurrencyWhile` in the constructor | one `CREATE TABLE` | no |
| SQLite 10 GB per object | 0.51 MB seeded, about 0.6 MB more per 1.1.1 run (engine tables keep messages and replies) | no, but the journal needs pruning or it grows about 180 MB a month at 300 runs |

Not tested: `CloudflareWorkflowEngine`, which puts each workflow execution in its own `ClusterWorkflow` object, so a run's journal and the box's records would sit in different objects. The spike keeps both in the box object.

## Box object lifecycle, model-checked

`model/BoxObject.tla` with pstack's statechart skill (TLC). `ATOMIC = FALSE` is the spike's copy; `ATOMIC = TRUE` is the port.

- Shim (`model/report-shim.md`): 44 states. **RecordsMatchJournal breaks** in 3 steps: a request arrives, an activity completes (its journal row commits), the isolate dies. The journal now says the activity is done, its records were only in `/tmp`, and replay skips it.
- Port (`model/report-port.md`): 26 distinct states, every rule holds.

## Price at 10, 100 and 1,000 boxes (Workers Paid, list prices read 2026-12-15)

Prices: Workers $5/month minimum, 10M requests and 30M CPU-ms included; DO 1M requests included then $0.15/M, 400,000 GB-s included then $12.50/M GB-s (billed at 128 MB per object while active, including while it awaits a model call); DO SQLite 50M rows written included then $1.00/M, 25B rows read, 5 GB-month included then $0.20/GB-month; R2 10 GB-month free then $0.0185/GB-month (new rate from 2027-01-01), Class A $4.50/M, Class B $0.36/M, egress free.

Assumed per box per month (a guess, not measured): 3,000 door requests at 0.2 s; 300 program runs at 60 s wall each (model latency dominates); 100 MB SQLite; 60,000 rows written; 1 GB in R2.

| | 10 boxes | 100 boxes | 1,000 boxes |
|---|---|---|---|
| Workers (requests, CPU) | $5.00 (minimum) | $5.00 | $5.00 |
| DO requests | $0 | $0 | $0.35 |
| DO duration (2,325 GB-s a box) | $0 | $0 | $24.06 |
| DO SQLite storage | $0 | $1.00 | $19.00 |
| DO rows written | $0 | $0 | $10.00 |
| R2 storage | $0 | $1.67 | $18.32 |
| **Total a month** | **$5.00** | **$7.67** | **$76.73** (about $0.08 a box) |

The swing is duration: runs averaging 5 minutes of wall time instead of 1 put duration at about $137 at 1,000 boxes.

## How to run it

```sh
cd spike/cloudflare && npm install && rm -rf node_modules/effect   # one copy of effect: the root's
node build.ts && npx wrangler dev --port 8787
node drive.ts http://127.0.0.1:8787 steadfast --runs 2
node drive.ts http://127.0.0.1:8787 waiter --runs 1 --query fixtures=stuck
node drive.ts http://127.0.0.1:8787 waiter --runs 1 --no-seed --query "answer=end-or-retry/1.1.1.1/1=retry"
```
