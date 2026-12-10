---
type: design
source: naive main a7bc237, /mnt/project-files/naive-audit/DEBT_LEDGER_2026-12-08.md
created: 2026-12-08
ai-model: claude-opus-5-5
tags: [naive, debt, effect, graph, plan]
---
# Clearing all of Naive's debt as one program

Torian, 2026-12-08: "list all of the debt. we're not piece mealing this shit."

This plan covers every line of the debt ledger at main a7bc237. It does not choose a subset. It is done when every ledger the code keeps reads zero and every "not built" sentence in the living docs is either built or struck by a decision Torian makes.

## 1. What the debt is, by ledger

| # | Ledger (enforced by code) | Today | Done when |
|---|---|---|---|
| L1 | `checks/effect-foundation.json`: code outside Effect | 3,064 counts in 336 files | the file lists nothing |
| L2 | `checks/graph-coverage.json`: stateful things not on the machine | 86 (61 not built, 25 labels, events or references) | only the 25 with a valid class remain |
| L3 | `scripts/layer-rules.json`: wrong-way imports | 83 | 0 |
| L4 | `platform/direct-writes.json`: writes that skip the router | 59 | 0 |
| L5 | `scripts/stack-rules.json`: harness and model files outside `interfaces/` | 3 | 0 |
| L6 | `.mjs` files still in JavaScript | 28 | 0 |
| L7 | "not built" sentences in the docs | 563 in 185 files | 0 in living docs; dated designs marked as history |

L1 by pattern: 1,890 sync file calls, 389 console calls, 325 plain async functions, 258 thrown Errors, 107 Effects run outside an entry point, 95 spawnSync calls.
L1 by unit: engine 1,265, router 511, checks 417, interfaces 254, scripts 157, platform 108, core 105, functions 98, records 59, store 46, terms 34, frameworks 5, roles 5.

L7 is the one ledger no check enforces yet, so its first step is to make one (W0).

## 2. Two shapes considered

**Shape A: one workstream per ledger.** One team does all the Effect work, one does all the kinds, one does all the routing. Each team owns a kind of change across the whole tree. Every team touches `engine/` and `router/` at once, so the same files conflict in every merge, as phase's PR did three times in one CI run today.

**Shape B: levers first, then one owner per unit.** First build the few tools that turn hundreds of hand edits into generated or mechanical ones. Then give each unit of the tree (core, records, store, platform, engine split in parts, functions, checks, router, interfaces, scripts, site) to one worker. That worker clears every ledger inside its unit with the levers. A file has one owner at a time, so merges stop conflicting.

**Picked: Shape B.** Each piece of state has one owner (a unit's worker owns its files), each task has one way to do it (the lever), and a worker needs to know only its unit and the levers.

## 3. The levers (built first, in parallel)

Each lever is one pull request, and each turns a ledger from hand work into generated or mechanical work.

- **V1. The record transitions block and the generic record kind** (clears 51 of L2's 61 not-built entries, and `graph:record`). A record schema may carry a `transitions` block: its states, its events, who may fire each, and which are absorbing. One generator turns every such block into a node kind on the machine, registers it in `kinds/index.ts`, and feeds `scripts/graph-lean.ts`, so every generated table gets `Graph/Machine.lean`'s theorems with no hand Lean. The router admits every write of such a record through the one door (`platform/graph/admit.ts`), so "any write may set any value" ends at the router. The 41 bare statuses get a block each. The hand-written lifecycles in `engine/goals.ts`, `engine/bets.ts`, `engine/pre-registration.ts`, `engine/version-scopes.ts`, `router/handoff-claim.ts`, `engine/time-box-exit.ts`, the meeting engine, the business's own status and the sales pipeline stage move into blocks, and their hand code is deleted after the callers move.
- **V2. The process service** (clears L1 spawn-sync, 95). A `NaiveProcess` service over `effect/process` (`ChildProcess` and `ChildProcessSpawner`, vendored at `repos/effect/packages/effect/src/process/`), with a Node layer and a stand-in layer for tests. Every `spawnSync` becomes a `ChildProcess` command run through it. Hosted mode gets the same refusal it has today, from the layer and not from each caller.
- **V3. The Effect codemods** (make L1's other 2,969 counts mechanical). One script per pattern, run per unit, each leaving the ratchet's `--fix` to lower the file's entry: sync file calls to `VentureFs` (extended with whatever calls the codemod finds missing), console calls to `Effect.log` with Naive's logger layer, `throw new Error` to the tagged errors in `core/effect/errors.ts`, plain async functions to `Effect.fn`, and `runSync` or `runPromise` lifted to the unit's entry point. A codemod refuses a file it cannot rewrite safely and lists it for the unit's worker.
- **V4. The not-built check** (makes L7 enforced). `check-not-built.ts` reads every "not built" sentence in the living docs (every README.md, SKILL.md and AGENTS.md) and fails on one that does not name the workstream item that builds it, as `(not built, D-<n>)`. It is shrink-only, like the other ledgers. Dated design docs under `docs/design/` are a record of what was true when they were written; they get a status line pointing to the living doc and are not counted.
- **V5. Propagation, one replay, and the checkpoint cache** on the machine (the three machine units every design names as not built). These are what make the generated kinds behave as one graph instead of separate tables.

## 4. The triage (W0, first, one pull request)

Every one of the 563 doc lines gets one of three outcomes, written into a ledger file `docs/debt/not-built.json` that V4 checks:
1. **Built by a lever or a unit wave**: the line names the item.
2. **A feature**: it gets its own item in section 6 with an owner.
3. **Stale or wrong**: the sentence is fixed or deleted in the same pull request, because a doc that says something is not built when it is, or names a file that is gone, is a docs defect.

First pass done (2026-12-08, [not-built-triage-2026-12-08.json](not-built-triage-2026-12-08.json)). The living docs hold 405 items: 337 sentences that say "not built" and 69 bullets under "Not built" headings, which a sentence count misses. Each has a proposed owner:

| Owner | Items |
|---|---|
| F-record-types: record types the 13 functions' skills say do not exist (board meeting, initiative, mission, vision, project, recall, separation, SLA, release and many more) | 64 |
| V1: generic record kind, and the gaps in today's kinds (timers, `stored.intents`, the door for documents, logged events) | 40 |
| L4: writes and reads that skip the router or the gate | 29 |
| F-anatomy: element anatomy for the twelve other functions, practice and control | 29 |
| Meta: lines that describe the convention, not a gap (struck or reworded) | 29 |
| F-routes: routes the docs say nothing serves | 25 |
| F-research-engine: recipes, probes, monitor on pull, QuickJS realm | 24 |
| V5: propagation, replay, checkpoint cache, the business as of a date | 17 |
| F-sync | 15 |
| F-workflows, F-publish, F-judge, F-concurrency | 12, 12, 11, 10 |
| F-identity, F-roles, F-phases-gates | 9, 9, 7 |
| Library and data room, sandbox and MCP, workspace packages | 6 each |
| Layers, strategy remap, templates, standards and terms, onboarding ideas, Obsidian, code runner, Lean, operator console | 4 or fewer each |
| Still to read by hand in the W0 pull request | 22 |

Dated designs under `docs/design/` hold another 203 sentences, which this plan marks as history (question 2).

## 5. The unit waves (after the levers land)

Each worker owns one unit and, inside it, clears every ledger: L1 with V2 and V3, L2 by writing transitions blocks for the records its unit owns, L3 by moving code to its layer or turning the call around with a port, L4 by sending each write through the router or `writeRecord`, L5 by moving the three files under `interfaces/`, and L6 by converting its `.mjs` files. Each unit is one pull request, or a few if the unit is large.

| Wave | Units (one worker each) | Why this order |
|---|---|---|
| 1 | core, records, store, platform | everything imports them; their Effect services must exist before callers use them |
| 2 | engine (split into four parts by folder), functions, terms, phases, roles, frameworks | engine holds 1,265 of the 3,064 counts |
| 3 | checks, router | the router's write path already runs in Effect, so its 511 counts are mostly around it |
| 4 | interfaces, scripts, site, create-venture | the entry points, where every `runPromise` lands |

Shared files (`kinds/index.ts`, the AGENTS.md count lines, `kinds/README.md`, the ledgers) are written by generators, not by hand, so two workers never edit the same line. The kinds README sentence per kind, which conflicted on every merge today, becomes a generated table.

## 6. Features the docs name as not built

These are real work, not cleanup. The triage gives the exact list; these are the ones named most often and in the most places:
- **Signed identity.** "Only a person" is a declared role and session today, not a signature.
- **Sync, the rest:** append-only logs, records that are not JSON, files a record does not name, the gate on a merged record, conflicts through the decision door, and a sync point that is a counter rather than a position.
- **Publishing that deploys**, and the site rung of the document ladder.
- **The code-step runner**, so a workflow step of engine `code` runs code instead of going to an agent.
- **A lock on a phase change**, and the other concurrency gaps the TLA+ models named: a manual workflow run against a loop tick, two runs of one workflow, a team seat race, concurrent decides, a non-atomic merge, and a stale start lock.
- **Element anatomy for the twelve functions after strategy**, and the practice and control nodes.
- **The judge client** and the consent paths the Jev design lists.
- **Workflows as Effect programs** (the design of 2026-12-07), where the workflow itself becomes a kind beside the workflow-run kind.
- **The missing record types** the function skills name (64 items): each becomes a schema, a route, a generator and, where it has a status, a transitions block for V1.
- **The research engine's open items**: monitor on each pull, probes in reception files, forecasts a person resolves, the QuickJS realm.
- **Routes the docs say nothing serves** (25), the sandbox settings install and MCP network rules, the library on Postgres, the idea onboarding engine, the operator console, and npm workspace packages.

## 7. How it runs

```mermaid
flowchart TD
  W0[W0 triage: every not-built line gets an owner] --> V4[V4 not-built check]
  subgraph Levers [Levers, in parallel]
    V1[V1 transitions block + generic record kind]
    V2[V2 process service on effect/process]
    V3[V3 Effect codemods]
    V5[V5 propagation, replay, checkpoint cache]
  end
  W0 --> Levers
  Levers --> Wave1[Wave 1: core, records, store, platform]
  Wave1 --> Wave2[Wave 2: engine x4, functions, terms, phases, roles, frameworks]
  Wave2 --> Wave3[Wave 3: checks, router]
  Wave3 --> Wave4[Wave 4: interfaces, scripts, site, create-venture]
  W0 --> Features[Section 6 features, one thread each, in parallel]
  Wave4 --> Done{Every ledger at zero}
  Features --> Done
  V4 --> Done
```

- Workers run in parallel in their own worktrees, read `repos/effect` before writing Effect code, and commit; this thread pushes, opens each pull request, runs the scoped checks, and merges on green.
- Every state change a worker builds is modelled first (TLA+ under TLC, or a generated table under `Graph/Machine.lean`), and a TLC bug path becomes a regression test, as the method requires.
- Each pull request lowers its ledgers with `--fix` in the same change, so a ledger can only go down.
- The section 6 features run as their own threads, because each is a design of its own and a new ask goes in a new thread.

## 8. What decides "done"

- `effect-foundation.json` lists no file.
- `graph-coverage.json` lists only the 25 entries whose class is event, payload, reference, grade or classification.
- `layer-rules.json`, `direct-writes.json` and `stack-rules.json` list nothing.
- No `.mjs` file outside `repos/`.
- `check-not-built.ts` passes with an empty ledger, or with lines Torian has decided not to build, each naming his decision.

## 9. Open questions for Torian

1. **The Node process layer.** Effect ships a Node `ChildProcessSpawner` in `@effect/platform-node`, which Naive does not depend on. Add that package at 4.1.5, or write Naive's own small Node layer over `node:child_process`? Recommendation: add the package, because it is Effect's own and the vendored source already holds it.
2. **Dated design docs.** Count their "not built" sentences as debt, or mark each dated doc as history and count only the living docs? Recommendation: mark them as history, because a dated design records a moment and the living docs are what must be true.
