# Top-down reorganization: a composable ERP on a version-controlled record store

Status: plan, waiting for Torian's go. Nothing here is built. Written 2026-11-30 with pstack's multi-phase plan playbook. It follows docs/design/SYSTEMS_AS_VIEWS_2026-11-30.md (PR #295), which Torian accepted, and vault decision G-041.

## What changes

Everything in Naive gets one place in a top-down structure, and the code is reorganized so that structure is enforced, not just described.

```mermaid
flowchart TB
  C[Category: composable ERP on a version-controlled record store]
  C --> A[A. Record store platform: records, schemas, storage, history, gate, sync, HTTP API]
  C --> B[B. Naive framework: phases, 13 functions, workflows, roles, decisions, terms, proofs]
  C --> H[C. Harnesses: CLI, MCP, plugin, site, workspace]
  C --> D[D. Agents: function agents, leads, digital workers]
  B --> S[Systems as starter packs: CRM, KMS, project tracker, service desk, HR, CMS, finance, suppliers, token budget]
  S -->|records, rules, views, workflows, actions| A
```

Allowed import directions: A imports nothing above it. B imports A. C and D import A and B.

The evidence for where everything sits today is in docs/design/LAYER_INVENTORY_2026-11-30.md (a read-only inventory of origin/main at fa6c4588). The headline numbers from it: `core`, `records` and `store` are already clean, and the rest of layer A is mixed into `engine`, `router` and `checks`. At file level there are 57 imports from A into B, 3 from A into C, 2 from A into D, 8 from B into C and 44 from B into D. 22 of the 44 come from one misfiled file, `engine/agents/roles.ts`.

## PRs in landing order

| Id | Change | Depends on | Branches from |
|---|---|---|---|
| R1 | Layer map as data, and a file-level layer check that can only shrink today's wrong-way edges | none | trunk |
| R2 | Move the role library loader out of agents (B into B) | R1 | trunk after R1 |
| R3 | Move the eight harness files out of engine into interfaces | R1 | trunk after R1 |
| R4 | New `platform` unit; move the A files that already import only A | R1 | trunk after R1 |
| R5 | A held-change port, so sync conflicts, gate drafts and freshness stop importing decisions | R4 | trunk after R4 |
| R6 | Gate config split into store policy and framework settings | R4 | trunk after R4 |
| R7 | Write rules registered from B instead of imported by the router | R4 | trunk after R4 |
| R8 | Route table and venture paths stop naming framework modules | R7 | trunk after R7 |
| R9 | After-write triggers become a registered hook, not a spawned framework script | R8 | trunk after R8 |
| R10 | The router and HTTP API move into `platform`; the check enforces A imports nothing above it | R5, R6, R9 | trunk after them |
| R11 | Starter-pack format for systems, with a check | #293 merged | trunk |
| R12 | CRM starter pack (first system) | R11 | trunk after R11 |
| R13 | `platform` becomes its own package with its own exports, and an upgrade guide for importers | R10 | trunk after R10 |

```mermaid
flowchart LR
  R1 --> R2
  R1 --> R3
  R1 --> R4
  R4 --> R5
  R4 --> R6
  R4 --> R7 --> R8 --> R9
  R5 --> R10
  R6 --> R10
  R9 --> R10
  R10 --> R13
  P293[#293 merged] --> R11 --> R12
```

Independent once R1 lands: R2, R3 and R4. Independent once R4 lands: R5, R6 and R7. R7, R8 and R9 all edit `router/router.ts` or the route table, so they run in order. R11 and R12 are independent of R2 to R10. Other threads land Naive PRs at the same time, so every PR rebases on trunk right before it opens and keeps to the files listed.

Review-gated: none of these change an interaction a person uses, so none waits for review beyond the normal PR review. R13 changes the package's import paths for outside callers (Mentura), so it needs Torian's review before merge.

## R1. Layer map as data and a ratcheting layer check

- [ ] Depends on: nothing.
- [ ] Files: `scripts/layers.json` (new: every folder and the mixed-folder files, each with its layer A, B, C or D), `scripts/layer-rules.ts` and `scripts/layer-rules-test.ts` (new), `scripts/layer-rules.json` (new: today's wrong-way edges, a list that may only shrink), `test.ts`, `AGENTS.md`, `docs/design/LAYER_INVENTORY_2026-11-30.md`.
- [ ] Change: a check over the file-level import graph (reusing `dependency-rules.ts`'s import parser) that fails on any new wrong-way edge and on a file with no layer.
- [ ] Result: `node scripts/layer-rules.ts` passes on trunk and prints the 114 known edges by layer pair.
- [ ] Unit: the test breaks the rule on a copy (adds an A→B import, adds an unlabelled file) and sees each fail.
- [ ] Live: run it on trunk; then add one A→B import locally and see it fail with the file named.
- [ ] Perf: it runs in under 10 seconds on trunk (measure trunk `dependency-rules.ts` first as the baseline).

## R2. Move the role library loader

- [ ] Depends on: R1.
- [ ] Files: `packages/naive/src/engine/agents/roles.ts` to `packages/naive/src/roles/roles.ts`, its 22 importers, `scripts/layer-rules.json`, the roles README.
- [ ] Change: the file moves and every caller is updated in the same PR, with no re-export left behind (migrate callers, then delete).
- [ ] Result: B→D edges drop from 44 to 22.
- [ ] Unit: `check-roles.ts`, `check-delegation.ts`, the staffing and agents tests pass.
- [ ] Live: `naive agent list` and `naive role check --all` give the same output as on trunk (diff them).
- [ ] Perf: n/a (a move).

## R3. Harness files out of engine

- [ ] Depends on: R1.
- [ ] Files: `engine/{adapters, beta-gate, telemetry, trace-cli, transcripts, start-release, release-read, venture-program}.ts` to `interfaces/`, their callers, `scripts/layer-rules.json`.
- [ ] Change: move and update callers. The router's call to `beta-gate` becomes a hook the CLI registers, so A no longer imports C.
- [ ] Result: A→C edges drop to the two that R4 and R6 remove; B→C edges drop to zero.
- [ ] Unit: the beta-gate, telemetry, adapters and release tests pass.
- [ ] Live: `naive beta status` on the example venture with beta on gives the same output as on trunk, and a locked route is still refused through the API.
- [ ] Perf: n/a.

## R4. The `platform` unit

- [ ] Depends on: R1.
- [ ] Files: new `packages/naive/src/platform/` with its README; moved files whose imports are already A only, among `engine/{sync, sync-apply, sync-credentials, merge, access, redact, screen, run-chain, clock, effect-pin}.ts` and the store integrity checks (`check-records`, `check-provenance`, `check-traces`, `check-record-paths`, `check-direct-writes`, `check-write-scope`, `check-private`, `check-sources`, `check-where-used`); `scripts/dependency-rules.json` (the new unit as a leaf above `core`, `records` and `store`), `scripts/layers.json`.
- [ ] Change: moves only. A file that still imports B stays where it is until R5 to R9 free it.
- [ ] Result: `dependency-rules.ts --graph` shows `platform` importing only `core`, `records` and `store`.
- [ ] Unit: the sync, merge, redact, screen, run-chain tests and every moved check's own test pass.
- [ ] Live: two working copies of the example venture sync through the stand-in store in `sync-test.ts`'s scenario, run by hand, and one conflict is filed.
- [ ] Perf: `node test.ts` total time is within 5% of trunk (measure trunk first).

## R5. A held-change port

- [ ] Depends on: R4.
- [ ] Files: `platform/held-change.ts` (new: the interface for "this change needs a person": create, list, resolve), `engine/decisions.ts` (implements it), `engine/{sync-conflicts, gate-drafts, freshness}.ts`, `router/writes.ts`.
- [ ] Change: A files call the port. B registers decisions as its implementation at start-up.
- [ ] Result: those files import nothing from B; four A→B edges go.
- [ ] Unit: sync-conflict, gate-draft and freshness tests pass unchanged; a new test runs them with a stand-in port.
- [ ] Live: an agent's gated write through the HTTP API is held, and `mentura accept` makes it live, same as trunk.
- [ ] Perf: n/a.

## R6. Gate config split

- [ ] Depends on: R4.
- [ ] Files: `engine/naive-config.ts`, `engine/gate.ts`, `checks/check-config.ts`, `naive.config.schema.json` or its equivalent, `docs/upgrades/` (a guide if a venture's file must change).
- [ ] Change: the gate reads only store policy (fail-closed routes, gate rules, access). Detectors, workspace rules, loops and the rest stay framework settings, read by B. Existing config files keep working.
- [ ] Result: `gate.ts` and the store half of `naive-config.ts` import nothing from B; `check-config.ts`'s nine B imports move to a framework config check.
- [ ] Unit: gate-test, check-config tests and a test that an unchanged venture config gives the same verdicts.
- [ ] Live: run `check-config.ts --explain <route>` on the example venture before and after, diff empty.
- [ ] Perf: n/a.

## R7. Write rules registered, not imported

- [ ] Depends on: R4.
- [ ] Files: `router/router.ts`, `router/gate-hooks.ts`, new `platform/write-rules.ts` (a registry of rule functions by route pattern), and the B rule modules (`router/{bets, target, pre-registration, handoff-brief, handoff-claim, recipes, detection-ledger}.ts`, `engine/{goals, version-scopes, brand, visibility, check-public, research-programs, venture-core, canonical, workspace-rules, prerequisites}.ts`) which register themselves.
- [ ] Change: the router applies whatever rules are registered for a route. The framework registers its rules at start-up.
- [ ] Result: `router.ts` drops its 17 B imports and its D import (`agents/workers`, registered by D the same way).
- [ ] Unit: every existing router, bets, target, goal-ledger, version-scope, worker-reach and pre-registration test passes unchanged.
- [ ] Live: an agent's write that settles a goal is held, a registered bet's frozen field is refused, and a worker writing outside its reach is refused, each through the HTTP API.
- [ ] Perf: a write through `route()` on the example venture takes no more than 10% longer than trunk over 200 writes.

## R8. Route table and paths stop naming the framework

- [ ] Depends on: R7.
- [ ] Files: `records/routes/routes.ts`, `records/routes/commands.ts`, `core/venture-paths.ts`, `core/scripts.ts`, and the B modules that now contribute their command routes and constants.
- [ ] Change: B registers its command routes and its constants (the 13 functions, package-to-function map, delegation, template path). The route table merges what is registered.
- [ ] Result: `routes()` returns the same table as trunk (diffed), with the knowledge of where each command lives held by B.
- [ ] Unit: the interfaces tests, openapi-test and check-record-paths pass; a test diffs `routes()` against a trunk snapshot.
- [ ] Live: `naive routes` output is identical to trunk.
- [ ] Perf: n/a.

## R9. After-write triggers as a hook

- [ ] Depends on: R8.
- [ ] Files: `core/provenance.ts`, `router/orchestration/triggers.ts`, `platform/hooks.ts` (new).
- [ ] Change: provenance calls registered after-write hooks; the framework registers triggers. No spawned framework script inside A.
- [ ] Result: the hidden runtime edge from `core/provenance.ts` to the framework is gone.
- [ ] Unit: durable-triggers-test and the provenance tests pass.
- [ ] Live: a write that should fire a trigger fires it once, and a crash mid-trigger does not fire it twice, through `naive triggers`.
- [ ] Perf: write latency as in R7.

## R10. Router and API into `platform`, enforced

- [ ] Depends on: R5, R6, R9.
- [ ] Files: `router/` (the A parts), `interfaces/api/`, `scripts/dependency-rules.json`, `scripts/layer-rules.json` (A rows emptied), AGENTS.md.
- [ ] Change: the record store's code lives in one unit, and the check fails on any import from A to B, C or D.
- [ ] Result: `layer-rules.ts` reports zero A edges.
- [ ] Unit: full `node test.ts` matches trunk's pass list.
- [ ] Live: the workspace Data tab reads tables and saved views through the API exactly as on trunk.
- [ ] Perf: `node test.ts` within 5% of trunk.

## R11. Starter-pack format for systems

- [ ] Depends on: #293 merged (party and saved views).
- [ ] Files: `packages/naive/library/systems/<id>/system.json` (new format: the record types, rules, saved views, workflows and actions a system brings), `packages/naive/src/records/system.schema.json`, `checks/check-systems.ts` and its test, AGENTS.md.
- [ ] Change: a system is data that names what already exists (record types in the data model, workflows in the function modules, saved views as records) plus anything it adds. The 30 venture packages in `library/packages/` are the closest existing thing and are referenced, not copied.
- [ ] Result: `check-systems.ts` fails on a system naming a record type, workflow or view that does not exist.
- [ ] Unit: the check's test breaks each rule on a copy.
- [ ] Live: n/a until R12.
- [ ] Perf: n/a.

## R12. CRM starter pack

- [ ] Depends on: R11.
- [ ] Files: `library/systems/crm/` (system.json, saved views: pipeline board, accounts table, parties table), a new `activity` record type for CRM activity (named so it does not clash with the existing time `activity`), the example venture.
- [ ] Change: the first system as a starter pack over party, opportunity, customer and account.
- [ ] Result: adopting the pack in the example venture shows its views in the workspace.
- [ ] Unit: check-systems and check-ventures pass on the example venture.
- [ ] Live: the workspace Data tab shows the CRM's saved views over real example records.
- [ ] Perf: n/a.

## R13. `platform` as its own package

- [ ] Depends on: R10.
- [ ] Files: `packages/record-store/` (new package.json, exports, README, AGENTS.md), the root package's exports, `scripts/build.ts`, `docs/upgrades/` (a guide for importers moving from `naive-framework/src/...` to the new package).
- [ ] Change: the record store builds and versions on its own. Naive depends on it by version.
- [ ] Result: the packed-install tests install both packages and run them with type stripping off.
- [ ] Unit: build-test and the packed-install tests pass.
- [ ] Live: a fresh venture created with `naive new` writes, reads and syncs records through the new package.
- [ ] Perf: install and first `naive check` time within 10% of trunk.
- [ ] Review: Torian reviews before merge, because outside importers change.

## What stays unproven

- Whether `engine/caching.ts` and the judge protocol belong in A or are injected (inventory obstacle 9). R4 leaves them in B; a decision is needed before R10.
- Whether the data model splits into store types and system types (obstacle 8). This plan keeps one pool and only tags each type.
- The product name for the record store. The plan calls it `platform` in code until Torian names it.
- None of the perf baselines are measured yet; each PR measures trunk first.
