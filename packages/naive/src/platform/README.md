# platform

Up: [src](../README.md)

## What this is

The substrate under the graph: every node's bytes, their history, and who may read and write them.

The version-controlled record store, layer A of Naive's four layers (AGENTS.md, Layers; docs/design/TOP_DOWN_REORGANIZATION_2026-11-30.md, R4). It holds the parts of the store that were already free of the framework: offline sync's merge, conflict apply and sign-in token, who may read and write which route, the clock, redaction, the run log's hash chain, the Effect pin, and the checks of a store's integrity (records against their schemas, the provenance and trace chains, private fields, source maps, where-used lists, record paths, direct writes and write scope). It imports only `core`, `records` and `store`, and `node scripts/dependency-rules.ts` fails on any other import (`imports_only` in `scripts/dependency-rules.json`). The rest of layer A still sits in `engine/`, `router/` and `checks/` while it imports the framework (below).

## Where things are

| Path | Holds |
|---|---|
| [`access.ts`](./access.ts) | What each team-plan role may read and write, as globs over routes (P-27). The router applies these rules before every action, and the gate and every read check them again. It also holds the glob arithmetic itself, beside `routeGlob`: `within(child, parent)` says whether every route one glob matches another matches too, and `narrowWrites(child, parent)` splits a list into the globs a parent covers and the ones it does not. Both are pure, and both the agents' reach ([`../engine/agents/reach.ts`](../engine/agents/README.md), which re-exports them) and the framework's permission ceiling ([`../engine/permissions.ts`](../engine/README.md)) read them from here. |
| [`check-direct-writes-test.ts`](./check-direct-writes-test.ts) | Breaks `check-direct-writes.ts` on small copies, one rule at a time, and checks that the repository passes. |
| [`check-direct-writes.ts`](./check-direct-writes.ts) | Fails when code in the platform, the engine, the function modules, the checks or the interfaces writes a file any way other than the shared record writer (`../store/record-write.ts`) and is not named, with its reason and its number of write calls, in [`direct-writes.json`](./direct-writes.json). The list only shrinks: a new direct write fails, and so does an entry that is no longer needed. It counts calls by name and proves nothing about the gate, which only the router runs. Its list names `../engine/judge-answers.ts`, the judgment cache's one append to `.naive/judge-answers.jsonl` (EE-252), and `../engine/element-cases.ts` and `../engine/subphase-cases.ts`, which write the generated Lean cases for element state and the subphase walk, and `../checks/check-docs-claims.ts`, whose `--fix-pins` and `--confirm` write the docs claims lock (`doc-claims.lock.json`) and repin links in repository docs, neither of which is a record. The gap's cases are the graph cases `scripts/graph-lean.ts` writes, so this list no longer names a gap-cases writer. |
| [`check-private.ts`](./check-private.ts) | Private records, fields, and sensitive streams never reach a model (EE-073). |
| [`check-provenance.ts`](./check-provenance.ts) | Checks each venture's provenance log (<venture>/provenance.jsonl, EE-031). A re-chained line, one a push wrote again on top of this chain (EE-177, [`../core/rechain.ts`](../core/rechain.ts)), is accepted only when its `rechained_from` block holds: an original hash, an original prev, a working copy, and an original hash that is this line as the working copy wrote it. Its older time is not read as time going backwards. |
| [`check-record-paths-test.ts`](./check-record-paths-test.ts) | Tests the record types' resolver (packages/naive/src/records/index.ts) and the check that every record path goes through it (packages/naive/src/platform/check-record-paths.ts). |
| [`check-record-paths.ts`](./check-record-paths.ts) | The record types' paths go through one resolver (monorepo rebuild step 5a-1, design docs/design/MONOREPO_RECORDS_PACKAGE_2026-11-05.md in PR #243). It no longer compares the resolver with a Python copy of the mapping, because `validate.py` is gone. |
| [`check-records.ts`](./check-records.ts) | Validates one business's records against their schemas: each file whose logical path a venture record type's paths match, the most specific glob winning, skipping held drafts, hidden folders, `_eval/` and `_private/`. It is the done criterion `records-valid` that every function workflow names, run as `node packages/naive/src/platform/check-records.ts "$NAIVE_VENTURE"`. Exit 1 on an invalid record, 2 with no venture.json. `--json` prints the findings |
| [`check-sources.ts`](./check-sources.ts) | Checks each venture's source map (<venture>/knowledge/sources.json, EE-037) for what its schema cannot state. Two rules that can hold at once never tie; the spend register's access matrix in [`packages/naive/template/knowledge/sources.json`](../../template/knowledge/sources.json) is the template's case (`node packages/naive/src/interfaces/tests/spend-register-test.ts` breaks it on copies). |
| [`check-traces.ts`](./check-traces.ts) | Checks each venture's traces (<venture>/traces/<session>.jsonl, EE-121): the hash chain, the fields, inputs and outputs kept only when traces.content is on, and every span a provenance line names. |
| [`check-where-used.ts`](./check-where-used.ts) | Checks each venture's where-used list (EE-042). |
| [`check-write-scope-test.ts`](./check-write-scope-test.ts) | Proves the write-scope check passes a clean copy and fails a copy whose provenance code writes beside the repository, a write through node:fs/promises in a child process, and a failing test. The broken copy patches the provenance log's append, now `yield* fs.append(log, ...)` in the Effect version (EE-125). |
| [`check-write-scope.ts`](./check-write-scope.ts) | Naive writes only inside the venture (docs/design/HOSTED_WORKING_COPY_2026-11-07.md, point 1). Runs the router's writes test, the interfaces tests (router, CLI, MCP and API, agent files, the gate, freshness, the decision index, connectors through the router), the engine's lifecycle, decision versions and upgrades tests, the traces test, the as-of read test, the researcher read clamp test, the research programs test, the recipe render test and the offline sync test, with the preload in every Node process they start. Fails on a failing test or a write outside the venture under test and the OS temp dir, unless the check names the path as an exception with its reason. It names none today. Writes from programs that are not Node, such as git and python, are not seen. The hosted mode, not built, will turn the exceptions off. |
| [`clock-effect.ts`](./clock-effect.ts) | Effect's Clock over the one clock (EE-281): `naiveClock` reads business time and `withNaiveClock` provides it, so Effect code agrees with the rest of Naive; sleeping still waits in real time. It sits beside `clock.ts` so that `clock.ts` imports no package and a checker on a bare checkout can still read business time. Imports `clock.ts` and `effect`. |
| [`clock.ts`](./clock.ts) | The one clock (EE-281): `now()`, `nowMs()` and `nowIso()` give business time, pinned by `NAIVE_NOW` (ISO 8601) for a simulation or a test; an unreadable value throws rather than falling back, and a hosted run ignores it. `wallClock()` is the system clock, only for elapsed time, timeouts, lock staleness against file mtimes and unique names. It also holds the workspace's or venture's IANA time zone and the local-date arithmetic over it. Imports `core/runtime.ts` alone and no package, because `check-docs-claims.ts` reads `nowIso()` and the docs-required workflow runs it with no `npm install` behind it; Effect's Clock over the same time is [`clock-effect.ts`](./clock-effect.ts). |
| [`direct-writes.json`](./direct-writes.json) | The checked list of files that write without the shared record writer, each with its reason and its number of write calls. A file that writes no record of a venture, such as the Obsidian mirror (`../interfaces/harness/obsidian.ts`), which writes outside any venture, is named here with that reason. The OpenShell bridge (`../engine/agents/openshell-bridge.ts`) is named for its temp policy files and the append shared by `.naive/sandboxes.jsonl` and `.naive/sandbox-rules.jsonl`. The sandbox id, its generation and an approved network rule are not fields of the worker record. A check of this repository's own files is named here for the file it rewrites: the docs claims lock, the generated Next.js status page, and with `--fix` the Effect foundation baseline (`../checks/effect-foundation.json`). |
| [`check-timeline.ts`](./check-timeline.ts) | The timeline check (EE-300): every provenance line decodes, a line with no `events` through the blob it names or the record as it stands, and the judge and run logs hold their chains. A hand-edited chained line fails. A sequence number used by two journals fails. |
| [`graph/`](./graph/README.md) | The one machine every stateful node of a venture runs (EE-300, the venture graph): one table of rows per kind, one `step` over any of them, one `replay` that folds a node's logged events, and `kindProblems`, every rule the tables are held to. Pure, and the Lean model in [`../../lean/Naive/Graph/`](../../lean/Naive/Graph/Machine.lean) is the same machine, checked case by case by `node scripts/graph-lean.ts`. [`graph/timeline.ts`](./graph/timeline.ts) is the one counter and the one lock beside it. Provenance `record` and the run log's `recordRun` both write through it. |
| [`effect-pin.ts`](./effect-pin.ts) | One Effect, shared (EE-161): the exact `effect` pin a venture's package.json must hold, moved by `naive upgrade` and asserted by `naive check`. |
| [`merge-test.ts`](./merge-test.ts) | Each of the merge's five rules, removals, arrays merged by id, records created on both sides, and that key order is not a change. |
| [`merge.ts`](./merge.ts) | The field merge for offline sync (EE-174): one record's base, local and store copies in, the merged record and the conflicts out. Pure. |
| [`redact.ts`](./redact.ts) | Removes what looks like a secret or an email address from text before a model or a log reads it, a worker token included. Patterns, not a guarantee. |
| [`run-chain.ts`](./run-chain.ts) | The run log's hash chain (EE-227): each line of `.naive/workflow-runs.jsonl` carries `prev` and `hash`, the provenance log's rule. Pure. |
| [`sync-apply.ts`](./sync-apply.ts) | Applies a decided sync conflict at its path (EE-174). Pure. |
| [`sync-credentials.ts`](./sync-credentials.ts) | Where the CLI keeps a device sign-in token for offline sync (EE-178): the system keychain, else a file with mode 0600 outside the business folder. |
| [`worker-tokens.ts`](./worker-tokens.ts) | Worker tokens (docs/design/AGENT_STACK_2026-12-01.md, build step 1): how the HTTP API knows which digital worker is calling. `issueToken` makes a token (`nwt_` and 32 random bytes in base64url) and keeps only its sha256 in `.naive/worker-tokens.json` with mode 0600; `revokeTokens` revokes one by id or all of a worker's; `listTokens` lists them without the hash; `tokenWorker` gives the worker a token answers for, which it does only while the token is not revoked or expired and the worker's record says active and unexpired. `lookup` and `revokePlan` are pure. Who may issue one is `naive workers token`'s rule, a person's. Tested in [`worker-tokens-test.ts`](../interfaces/tests/worker-tokens-test.ts) |
| [`write-scope-preload.ts`](./write-scope-preload.ts) | The preload for check-write-scope.ts: wraps the node:fs calls that write, move or remove a file, open with write flags and createWriteStream, in their sync, callback and promise forms, and logs each path outside the allowed roots. |

```mermaid
flowchart BT
  core --> records
  core --> store
  records --> store
  core --> platform
  records --> platform
  store --> platform
  platform --> engine
  platform --> checks
  platform --> router
  platform --> interfaces
```

## Run and test

- `node packages/naive/src/platform/check-records.ts <venture dir>`, `check-provenance.ts`, `check-traces.ts`, `check-private.ts`, `check-sources.ts` and `check-where-used.ts` check one venture or a workspace; `naive check` runs them by name.
- `node packages/naive/src/platform/check-record-paths.ts`, `check-direct-writes.ts` and `check-write-scope.ts` check this repository.
- `node packages/naive/src/platform/merge-test.ts`, `check-record-paths-test.ts`, `check-direct-writes-test.ts`, `check-write-scope-test.ts` and [`graph/machine-test.ts`](./graph/machine-test.ts) are this folder's tests; `node test.ts` runs each, and `node scripts/graph-lean.ts --check` beside them. Tests that also import the framework stay beside it: `../engine/sync-test.ts`, `../engine/effect-pin-test.ts`, `../engine/run-chain-test.ts`, `../checks/check-records-test.ts` and `../interfaces/tests/traces-test.ts`.

## How it connects

- Called by: the engine (sync, decisions, the gate, the calendar, upgrades), the router (`acting.ts`, `write-check.ts`, `recipes.ts`), the checks (`check-config.ts`, `check-functions.ts`, `check-runs.ts`) and the CLI (`naive check`, `naive sync`).
- Calls: [`core`](../core/README.md), [`records`](../records/README.md) and [`store`](../store/README.md) only.
- `naiveScript` in [`../core/scripts.ts`](../core/scripts.ts) finds a script here by name, so `naiveScript("check-records.ts")` works from any unit.
- `check-sources.ts` reads `packages/naive/src/engine/systems-catalog.json` by path, which is a file, not an import.

## Not built

- The rest of layer A is not here yet, because each file still imports the framework: `engine/sync.ts` (imports `engine/naive-config.ts` and `engine/sync-conflicts.ts`, which imports `engine/decisions.ts`), `engine/screen.ts` (imports `engine/caching.ts`, which imports the judge protocol), the gate, freshness, the router and the HTTP API. R5 to R10 in the plan move them.
