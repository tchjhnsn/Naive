# The debt ledgers

Naive's docs state only what is decided and built, and a thing the code does not do yet says `not built` in its
sentence (AGENTS.md, Docs). Every one of those sentences is debt, so every one of them is owned here.

| File | Holds |
|---|---|
| [`not-built/`](./not-built) | One file per line of a living doc that says a thing is `not built`: the file, the anchor, the workstream that builds it, and the line as written. The file is named by the anchor and the path |

The program behind it is the debt program of 2026-12-08, which clears every ledger Naive keeps: the Effect
foundation (`packages/naive/src/checks/effect-foundation.json`), graph coverage
(`packages/naive/src/checks/graph-coverage.json`), the layer and stack rules (`scripts/layer-rules.json`,
`scripts/stack-rules.json`), direct writes (`packages/naive/src/platform/direct-writes.json`), the files still in
JavaScript, and this one.

## How it is checked

`node packages/naive/src/checks/check-not-built.ts` reads every living doc (every README.md, AGENTS.md and SKILL.md
outside `repos/`, `docs/archive/` and the dotted folders), finds every such line, and fails on one that this ledger
does not hold, on an entry whose line is gone, on an entry whose anchor is not the hash of its text, and on an owner
no row below names. It reads the directory, one file per line. `--report` prints the count per owner, `--fix` deletes
the files whose line is gone and adds nothing.

The ledger only shrinks by itself. Three ways an entry leaves:

- The thing is built, and the same change rewrites the line and runs `--fix`.
- The line was wrong (it says a thing is `not built` when it is built, or names a file that is gone), so the change
  fixes the doc and runs `--fix`.
- Torian decides not to build it, and the line says so in its own words, naming his decision; the entry then leaves
  with the line.

A change that writes a new such line adds its entry by hand, with the owner that will build it. A dated design under
`docs/design/` is a record of what was true when it was written, not a living doc, so nothing there is counted
(Torian, 2026-12-08).

## The owners

An owner is a workstream of the debt program, not a person. It is where the line is routed today: the thread that
owns the work re-routes what is not its own, and the owner of an entry may change without the entry changing.

| Owner | What it is |
|---|---|
| `V1` | The record transitions block and the generic record kind: every stored status becomes a node kind on the venture graph's machine, and the gaps in today's kinds (timers, `stored.intents`, commands, guards) |
| `V3` | The Effect codemods and the units that follow them: code that reads files, fails, runs at once or needs a service becomes an Effect program (EE-125) |
| `V5` | Propagation over edges, one replay over every object, the checkpoint cache, and reading the business as of a date |
| `L3` | Layers: code that sits in the wrong layer, and the wrong-way imports `scripts/layer-rules.json` lists |
| `L4` | Writes and reads that skip the router or the gate, and the rules the gate does not enforce yet |
| `L5` | The harness, model and runtime files that still sit outside `packages/naive/src/interfaces/` (`scripts/stack-rules.json`) |
| `F-record-types` | The record types and routes the 13 functions' skills say do not exist: a board meeting, an invoice, a project, a recall, a separation, a service level agreement, a release and many more |
| `F-routes` | Routes nothing serves for records that do exist, and the reads and writes a surface still cannot reach |
| `F-anatomy` | The element anatomy (EE-302) for the twelve functions after strategy, and the practice and control nodes |
| `F-research-engine` | The research engine: recipes, probes, the monitor on each pull, forecasts a person resolves, the hardened realm, and the research agents that fill cells |
| `F-sync` | Offline sync. The client syncs text records, the run log, the gate on a merged record, a whole-record conflict through the decision door, and the sync point as a position. Other logs stay in the copy that wrote them. A file no record names stays with git. The host half is Mentura's. |
| `F-workflows` | Workflows as Effect programs: the workflow itself as a kind, retries, a watch that survives a restart, and time boxes |
| `F-publish` | Publishing that deploys, the site rung of the document ladder, and the capability lock around it |
| `F-judge` | The judge client and the consent paths the Jev design lists, and the judge sites nothing asks yet |
| `F-concurrency` | The races the TLA+ models named: a phase change lock, two runs of one workflow, a loop tick against a manual run, a team seat, concurrent decides, a non-atomic merge and a stale start lock |
| `F-identity` | Signed identity: a role and a session are declared through the environment today, not signed |
| `F-roles` | The role library's own gaps: Naive's roles as digital workers, role programs, and what a `role.ts` may read |
| `F-phases-gates` | Phases and gates: gate items for the phases after Discovery, calibration applied, and the locks a checkpoint does not hold |
| `F-library` | The observed-company library and the data room: a record pack, an observed venture record, Postgres in place of SQLite, and a route that serves it |
| `F-sandbox-mcp` | Installing the harness sandbox settings, and the MCP rules and network rules a sandbox policy does not carry |
| `F-workspace-packages` | The npm workspace packages, and the ledgers the timeline does not yet hold as one file each |
| `F-strategy-remap` | Remapping the strategy document kinds onto the element registry (EE-283), with the migration it needs |
| `F-templates` | The venture template, the founder templates, the examples and the fixtures a check looks for and does not find |
| `F-standards` | Standards and terms: a noun's standard as an id, the ontology catalog's imports, references that name the standard they cite, and the house prose style |
| `F-config` | The venture and workspace configuration: settings that flow down a scope level (EE-264) and the environment overrides the config service does not read |
| `F-onboarding` | The idea generator (EE-279): the slot engine, the idea commands it names and the seeding of a business's records when an idea resolves |
| `F-obsidian` | The Obsidian mirror: reading back an edit to a record note, and the one wording of a `Source:` line |
| `F-code-runner` | The code-step runner, so a workflow step of engine `code` runs code instead of going to an agent |
| `F-lean` | The Lean models still owed for a lifecycle that has none |
| `F-operator-console` | The operator console, paused on 2026-05-14 and not restarted |

Two workstreams of the program own no line here, because their debt is counted by another ledger: `V2`, the process
service over `effect/process`, which clears the `spawn-sync` counts of `effect-foundation.json`, and `L6`, the files
still written in JavaScript.

## How a branch migrates

A branch that still edits the old combined ledger converts those edits after it rebases. That file was
`not-built.json` in this folder, or `decisions.json` in `docs/decisions/`. `--base` is the commit the branch started
from, the merge base with main from before the split, because that commit still has the combined file. The script
writes one file for each entry the branch added or changed, deletes the file for each entry the branch removed, and
deletes the combined file. An entry main added after the branch forked is not in that base, so the script leaves its
file alone. An entry main removed stays removed when its file is already gone and the branch did not change it.
The base is written only when the item directory is empty, which is the first split.

```
node scripts/split-ledgers.ts --root <worktree> --base <merge-base>
```

On a rebase that stops because main deleted the combined file and the branch edited it, check out the branch's copy
of the file, run the command, and add the item files.

```mermaid
flowchart LR
  branch["branch copy of the combined file"] --> script["split-ledgers.ts"]
  base["merge-base copy"] --> script
  script --> items["one file per added or changed item"]
  script --> gone["combined file deleted"]
  items --> read["readers compose on read"]
```
