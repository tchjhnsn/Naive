# Naive

Naive is **a venture in a box**: one live model of a business, in which everything the business is and does is a stateful object in one graph.

1. **The business is the root object.** Where it stands inside its phase, which subphases are active or blocked and what it may do, is worked out from what is inside it on every call and stored nowhere, so it cannot drift from the records (`naive position`, `naive capabilities`). The phase itself is a stored field a person moves (`naive phase`).
2. **Inside it are the 13 functions**, each broken into APQC elements: category, process group, process, activity and task. The definitions are the Process Classification Framework's own prose, carried here as data. Each element also carries a state for this business (absent, started, operating, degraded, retired) and a capability level (`naive effects`).
3. **Around the elements are the objects that do the work**, each with a lifecycle of its own: the workflows that perform an element, the records they read and write, the documents built from records section by section, and the decisions, goals, bets, pre-registrations, target parts, gaps, workers and teams. Dimensions, members and facts are node kinds the model calls for and are not built.
4. **One event stream drives it.** Every write is a line in the venture's hash-chained provenance log, every run a line in the run log, and business time comes from one clock. State is replayed from those lines, so a record reads as it stood at any past time (`naive goals history`, `naive goals show <id> --at <iso>`) and the elements read as of a date (`naive effects --at <iso>`). The whole business as of a date is not built.
5. **Edges carry state.** A record written moves the element that writes it toward operating; an element that is absent, retired or degraded degrades every element it feeds and caps its level (`naive graph`, `naive effects`).
6. **Authority is part of the model.** Some moves are a person's alone: decide a decision, accept a target part, register a bet or a pre-registration, settle a goal, activate a worker. Agents do the rest under the gate, and the router refuses, or holds as a draft, a write that is not theirs to make.
7. **Every surface is a view of the one graph.** The CLI, the MCP server, the local HTTP API, the Obsidian mirror and Mentura's screens all go through one router, and the version-controlled record store sits underneath.

[`docs/design/VENTURE_IN_A_BOX_2026-12-03.md`](./docs/design/VENTURE_IN_A_BOX_2026-12-03.md) is the full description, with the object graph, the event stream, how the four layers map onto them and how much of it stands today (EE-301).

The knowledge layer is dynamic in the target design. The graph declares each place a model fills, the model fills that place once, and derivation runs until a person is needed. That design is [`docs/design/DYNAMIC_KNOWLEDGE_LAYER_2026-12-09.md`](./docs/design/DYNAMIC_KNOWLEDGE_LAYER_2026-12-09.md).

**What kind of thing the box is.** A venture development framework (EE-024): the conventions, record types, routes, checks and agents a builder uses to run a venture, the way Next.js is the conventions a developer uses to build an app. A venture in a box says what it is; a framework says what kind of thing it is. This is Naive's own repository (EE-118), split out of tchjhnsn/everything-ecosystem with its history on 2026-11-05.

Private for now (G-035). Which parts become public is decided later.

## How much of the graph is one graph today

The box is real. The single graph is not yet, and the docs say so where it matters.

- Twenty-one node kinds carry a lifecycle, in four different shapes: a total transition function replayed from events, a total `transition(from, event, actor)`, an adjacency table with the status stored on the record, and a stored status enum checked where it is used. Four of them have a Lean model of the machine: elements, workers, gaps and subphases, in [`packages/naive/lean/`](./packages/naive/lean/README.md). The design doc's table lists every one with its file and its shape.
- State is derived for elements, gaps, position, capabilities and freshness, and stored for workers, goals, bets, pre-registrations, decisions, version scopes, handoffs, meetings and the phase. A stored status can disagree with its own history.
- The one graph that propagates state, [`element-graph.ts`](./packages/naive/src/engine/element-graph.ts) with [`element-state.ts`](./packages/naive/src/engine/element-state.ts) and [`element-effects.ts`](./packages/naive/src/engine/element-effects.ts), sees only APQC elements. Roles and documents are dropped from the effects pass.
- There is no single node interface, no single replay over every event source, and nothing that notices a new fact or document and relates it to what is already there. Unifying them is the venture graph design, in design now and not built.

## Install and run

Naive needs Node 22.19 or later (EE-158).

```text
npx create-venture my-venture
cd my-venture
naive check
```

`create-venture` asks what you are building, who else is founding it, the phase and which functions each person owns. It writes the venture folder, makes the parent folder the workspace, and installs `naive-framework`. See [`packages/create-venture/`](./packages/create-venture/README.md).

To work on the framework itself, clone this repository and run:

```text
npm install
node test.ts
```

`npm install` runs `node scripts/build.ts`, which writes `dist/`, the compiled package (EE-159). An app installing Naive from npm or a git pin runs `dist/`; this repository's own tests and CLIs run the TypeScript source. `node test.ts` runs every test and check and reports each one. CI runs it once per pull request, when the pull request is marked ready for review, in eight shards side by side. Before a push, `node scripts/quick-check.ts` runs only the tests and checks a change touches.

Every workflow job runs on self-hosted runners on Torian's box, with the labels self-hosted, linux and x64. The four runners are box-naive-1, box-naive-2, box-naive-3 and box-naive-4. They live at /workspace/gh-runners and start with start-all.sh. If the box is replaced, the runners must be re-registered. They share one machine, so a job keeps its temp files, npm cache, Python packages, Lean toolchain and Playwright browsers in that job's own temp directory, and the site job's Postgres takes a free host port.

```mermaid
flowchart LR
  ready[Pull request marked ready] --> box[Torian's box]
  box --> one[box-naive-1]
  box --> two[box-naive-2]
  box --> three[box-naive-3]
  box --> four[box-naive-4]
```

`naive` is the one command a founder needs (EE-162). Run it inside a venture and it finds the `venture.json` in the current directory or a parent. Any command `naive` does not have itself runs as the same `mentura` command, which stays as an alias. `naive help` lists every command, and the header of [`packages/naive/src/interfaces/cli/naive.ts`](./packages/naive/src/interfaces/cli/naive.ts) documents each one with its flags. The sections below put each command under the object it serves.

## The business

The root object. Its phase is the one thing about it that is stored, in `venture.json`; everything else about where it stands is worked out from the records on each call.

| Command | What it does |
|---|---|
| `naive new` | Start a venture: create-venture's questions and scaffold |
| `naive position` | Where the business is: its phase, the subphases running inside it, each checkpoint met or unmet, and what each one unlocks |
| `naive capabilities` | What the business may do: each capability a checkpoint unlocks, open or locked, and what a locked one still needs |
| `naive need-now` | What the venture needs now, soon, or should hold back, the next unmet checkpoint's records first |
| `naive phase` | The stage gate: its exit criteria, and moving to the next phase once a person has met them |
| `naive phase recycle <phase> --by <person> --why <text>` | Move the business back to an earlier phase, recorded as a decided decision |
| `naive check` | Run every check that reads a venture |

The five phases (discovery, validation, beachhead, scale, platform) are modules in [`phases/`](./packages/naive/src/phases/README.md), each with its subphases, their entry and exit checkpoints, its stage gate, the exit evidence it requires and the function workflows active in it (EE-126).

## Functions and elements

The 13 functions in `packages/naive/src/functions/departments.json` are APQC's cross-industry categories, and each one breaks down into process groups, processes, activities and tasks. The element is the unit of work the business performs; the state and the capability level sit on it.

| Command | What it does |
|---|---|
| `naive graph` | The element graph: which elements feed which, through the routes the workflows write and read |
| `naive effects` | Each element's state and capability level, and the harm it takes from what feeds it; for one element, what happens downstream if it were absent, weak or strong |
| `naive owners` | The accountable owner of each element the business runs, a person or an agent, and where it came from |
| `naive activities briefing` | What each function's process groups need from a person, and how many activities are the agent's |
| `naive tools recommend` | Which activities a goal needs to be visible, and the tool kinds that cover each |

Each function is a module in [`functions/`](./packages/naive/src/functions/README.md) with an agent, workflows, a decision matrix and skills. The framework APQC publishes is carried in `packages/naive/src/functions/pcf.json`, the activity catalog in `packages/naive/src/functions/activities.json`.

## Workflows and runs

A workflow performs an element. It says what must exist before it may run, what each step does, which engine runs the step and what the step writes.

| Command | What it does |
|---|---|
| `naive due` | Which workflows are due now and why, from each one's trigger, the run log and the provenance log |
| `naive blocked` | Every workflow that is locked, and what must exist first |
| `naive workflow run <function>/<workflow>` | Run a workflow step by step and record its proof |
| `naive runs verify <run>` | Check a run's proof against the provenance log |
| `naive skipped` | The work left behind: occurrences a person skipped and steps a run left out |
| `naive loop` | What the loop would do with each due workflow under the venture's loop modes |
| `naive timebox` | Every campaign and sprint, where it stands and which exit criteria are met |

An agent's word that it finished a step is not evidence (EE-227). Each done step's evidence is the hashes of the provenance lines written under that step, and `naive runs verify` checks each line against the log and prints the judge's review beside the code verdict (EE-261).

## Records and the store

One JSON file per thing the business knows. A record type is governed by a schema in [`records/`](./packages/naive/src/records/README.md), addressed by a route that follows the Next.js App Router (EE-032), and written through one router.

| Command | What it does |
|---|---|
| `mentura <route> read --venture <id>` | Read one record through the router |
| `mentura <route> write --venture <id>` | Write one: the schema, the gate, the one-writer rule, agent reach, a provenance line and the blob behind it |
| `naive sync pull` | Merge what the business store changed into this working copy; same-field conflicts become decisions |
| `naive watch` | Find records changed outside the router and file a decision for each |
| `naive signals pull` | Render what new signals say into records through the venture's listeners |

[`router/`](./packages/naive/src/router/README.md) holds the one write path, and [`platform/`](./packages/naive/src/platform/README.md) is the version-controlled record store under it: the merge, access, the clock, redaction, the run log's chain and the store's integrity checks. `docs/reference/ROUTES.md` lists every route a venture has.

## Documents

A document is a surface a person works on, and the records are its parts (EE-282). A section is bound to a record and field, written by a person, or a hole where no record holds the fact.

| Command | What it does |
|---|---|
| `naive render` | The document catalog, or one document's reading copy written from the records it cites |
| `naive lint artifacts` | Check each artifact against the type it declares |
| `naive copy check` | The copy gate: it refuses while any page element has no record a person stands behind |
| `naive obsidian` | The business as Obsidian notes, one per record, with a table per record type and per saved view |

The catalog is `packages/naive/src/functions/documents.json`: the formats, the rules for choosing one, the ladder from reading copy to slides to live, and the kinds with the records each section reads.

## Decisions and authority

An open decision carries its candidates, and only a person decides one. A record a person has not settled is a draft the gate holds.

| Command | What it does |
|---|---|
| `mentura decide <decision> --venture <id>` | A person answers an open decision |
| `mentura merge <decision> --venture <id>` | Write the chosen candidate into the record it decides |
| `mentura withdraw <decision> --venture <id>` | Take a question, or one idea on it, off the table |
| `naive lint premises` | Attack the premises of the goals, requirements, exit criteria, constraints and decisions |

Decision rights and delegation say who may decide what, and a one-way door always goes to a person. Several write rules in the router say which moves on a lifecycle are a person's alone: settling a decision, a goal's status, a bet's registration and resolution, a pre-registration's registration, a target part's acceptance, a worker's activation and a version scope's commitment. Some of them refuse an agent's write outright and some hold it as a draft for a person to accept.

## Goals, bets, targets and gaps

What the business means to be, what it claims, and the distance between the two.

| Command | What it does |
|---|---|
| `naive goals` | The goal tree: each goal under the goal it serves, its status, measures and owner |
| `naive bets` | Each claim, the fixed form of it, what would show it wrong, the evidence both ways and the outcome |
| `naive prereg` | The pre-registrations: the thesis, the measures with their thresholds and dates, and what does not count as evidence |
| `naive target` | The target architecture: each part's slot, origin and acceptance |
| `naive target gap` | Each accepted part met or open against its baseline, and whether it blocks the phase gate |
| `naive problems` | The customer problem tree, and the ranking the interviews support |
| `naive features` | Feature reports from the records, with a hole for each fact no record holds |

## Workers, roles and teams

A role is a catalog entry; a digital worker is one role deployed as a running agent, recorded in the business, and only a person activates one (EE-235).

| Command | What it does |
|---|---|
| `naive agent run <role> "<task>"` | Run a role on a task through `NAIVE_AGENT_CMD` |
| `naive workers` | The live workers, how many are active by role, function and mode, and every change from provenance |
| `naive staffing` | The specification gates asked of the records, then the staffing plan a person decides |
| `naive role check <role>` | Run a role's program: the checks derived from its `role.json` and the library's own |
| `naive sandbox <claude-code\|codex>` | The harness settings that deny direct writes to records and allow the MCP server |
| `naive sandbox openshell --worker <id> --api <host:port>` | The OpenShell policy for an active worker. It writes nothing |
| `naive workers sandbox <id>` | The worker's sandbox id and generation |
| `naive workers sandbox sync --api <host:port>` | Create, stop or delete each worker sandbox the statechart asks for, once |

[`roles/`](./packages/naive/src/roles/README.md) is the role library, and [`agents/`](./agents/README.md) holds the roles that work on Naive itself (EE-238).

## Events and time

| Source | Where | Chained |
|---|---|---|
| Writes (EE-031) | the venture's `provenance.jsonl`, with the bytes in `.naive/blobs/` | yes |
| Workflow runs (EE-182, EE-227) | `.naive/workflow-runs.jsonl` | yes |
| Detection ledgers | `governance/detectors/<id>.trials.jsonl` | yes |
| Traces (EE-121) | the venture's `traces/<session>.jsonl`, OpenTelemetry GenAI spans | yes |
| Judge answers (EE-252), freshness, lint findings, telemetry | `.naive/judge-answers.jsonl` and the logs beside it | no |
| Business time | `packages/naive/src/platform/clock.ts`, pinned by `NAIVE_NOW` | n/a |

`naive trace show` prints a session as a tree. Transaction time comes from the provenance log and the blob store; application time (`valid_from`, `valid_to`) exists only on Venture Anatomy cells, and generalizing it is not built.

## The judge

Naive asks a classifier only where a judgment is genuinely System 1, and never lets it decide. Every judgment goes through `judge()` in [`engine/caching.ts`](./packages/naive/src/engine/caching.ts), behind the judgment cache (EE-252). It asks the host's judge hook when hosted, else the command in `NAIVE_JUDGE_CMD`. The questions a site asks are data, kept in `<site>.questions.json` beside the module that asks them (EE-253). With no judge, or without a person's consent to send, each caller falls back to its rule and says that it was not asked.

## Surfaces

| Command | What it does |
|---|---|
| `naive mcp` | Serve the venture to an agent over MCP on stdio |
| `naive api` | Serve the router over HTTP on 127.0.0.1, with the beta gate |
| `naive dev` | The setup page and the board, live |
| `naive openapi` | The local API's contract, generated from the route table and the record schemas |

Every one of them calls the same router, so a write through any surface meets the same schema, gate, reach and provenance.

## How the box is built: four layers

A is the version-controlled record store platform: records, schemas, storage, history, the gate, sync and the HTTP API. B is the framework: phases, the 13 functions, workflows, roles, decisions, terms and proofs. C is the harnesses: the CLI, the MCP server, the plugin, the site and the workspace. D is the agents. A imports only A, B imports A and B, and C and D import any layer. `scripts/layers.json` gives every source file its layer and `node scripts/layer-rules.ts` fails on an import that goes the wrong way. The design is `docs/design/TOP_DOWN_REORGANIZATION_2026-11-30.md`. Every source file also has a stack layer in `scripts/stack-layers.json`, one of business, model, harness, runtime, knowledge and tools. `node scripts/stack-rules.ts` fails when a file tagged model, harness or runtime sits outside `packages/naive/src/interfaces/` and is not listed with a reason in `scripts/stack-rules.json`. The design is `docs/design/AGENT_STACK_2026-12-01.md`.

Layer A is the substrate under the graph, B defines the node kinds and the edges, C are the views of it, and D are the workers acting in it.

## Who it is for

**A venture's scaffolding is a central data management structure** (EE-085). Everything a venture knows sits in one place, under one set of conventions: its foundation, products, customers, people, money, decisions and evidence, with pointers to the systems that keep the rest (the code repository, the bank, the payments account). The records live in the venture; anything they point to stays in its own system of record, and `sources.json` says where.

**Naive is built for solo founders and small founding teams.** Two reasons:

- **The silos are gone.** Software as a service has become a commodity, so much of what a company would once have kept in separate tools (a CRM, a wiki, a finance app, a project tracker) can now live in one central structure. For one founder, or a few, that is simpler to keep true than a dozen tools, and nothing is lost between them.
- **Agents work better with the whole picture.** An agent that can read the venture's foundation, people, money and decisions in one place has better context, reasons better about each decision, and moves faster. Central data is what makes a venture AI-native rather than AI-assisted.

**Naive is not a software engineering framework.** How software gets built is MAD's job (EE-038). Naive is lightly opinionated about code: it leans toward a monorepo for most software, and otherwise only asks that the code be connected, with a pointer between the knowledge base and the code base. It is opinionated about file conventions: what each record is, where it routes, and how the knowledge base points at the code.

The genus is the one a web development framework belongs to (EE-024):

| Web development framework | Naive |
|---|---|
| Conventions over configuration | One opinionated default per choice, each with references (EE-014) |
| Project structure | Workspace, venture folders, record types (`packages/naive/src/records/data-model.json`), routes (`docs/reference/ROUTES.md`) |
| Generator (`rails new`) | `naive new`, which runs `packages/naive/src/engine/init-venture.ts` |
| Test suite | `node test.ts`: every check, run in CI |
| Packages and plug-ins | Venture packages (`packages/naive/library/packages/<name>/package.json`); a kit is Mentura's enhanced package, kept in Mentura and found through `NAIVE_KITS` (EE-071) |
| Inversion of control | The framework's checks and runners call on the venture's records |

It replaces the earlier description "AI-Native OS for Builders": an operating system or operating model describes how one organization runs, while a framework is reused by many builders to build their own.

## Framework and platform

The system has two sides, the way Next.js and Vercel do (EE-041): the framework is **Naive** and the platform is **Mentura** (EE-043). Mentura is hosted Naive (EE-162): it hosts, connects and integrates, with connectors that reach a vendor, integrations that call outside services, hosting and a template gallery. The framework is the conventions, and it works offline, with no account.

Mentura lives in its own repository and depends on Naive by version (EE-118). Naive never names a Mentura module: Mentura hands in its tools by configuration (`NAIVE_JUDGE_CMD`, `NAIVE_KITS`, `NAIVE_PLATFORM_ADAPTER`, `registerConnector`), and `node packages/naive/src/checks/check-boundary.ts` fails on code that names one. With `NAIVE_RUNTIME=hosted`, Naive reaches nothing outside the tenant: every environment command is ignored, the host registers the hooks it provides, and a feature that needs a missing one refuses and says which.

## Repository layout

| Path | Holds |
|---|---|
| [`packages/naive/`](./packages/naive/README.md) | The framework: [`src/`](./packages/naive/src/README.md) (the code in units), [`lean/`](./packages/naive/lean/README.md), [`library/`](./packages/naive/library/README.md), [`template/`](./packages/naive/template/README.md) and [`test/`](./packages/naive/test/README.md) |
| [`packages/create-venture/`](./packages/create-venture/README.md) | The generator, `npx create-venture` |
| [`agents/`](./agents/README.md) | Naive's own roles, which work on this repository, and the chief of staff agent that ships with it (EE-238) |
| `docs/` | `decisions/` (the `EE-NNN` log, one `EE-<NNN>.json` per decision, with `decisions.json` generated from them by `node scripts/decisions.ts`), `design/`, `reference/ROUTES.md`, `upgrades/`, `reviews/` and [`readme-template.md`](./docs/readme-template.md) |
| [`frameworks/`](./frameworks/README.md), `beta/` | The frameworks Naive ships beside the function modules, and the plugin beta's capabilities |
| `scripts/` | The build, the layer and dependency rules, the importers for APQC, O\*NET and SciNet, and the TypeScript converter |
| `schema/` | `venture-paths.mjs`, a re-export kept for one release for an installed create-venture that imports it by path |
| `repos/` | Vendored source of the libraries Naive depends on, read-only reference, not shipped |
| `site/` | Naive's marketing site, a Nextra app on Next.js, its own npm project. It has no docs pages for now: the documentation is the README.md beside each piece of code and [`AGENTS.md`](./AGENTS.md), read on GitHub |

Where products and shared packages sit once this repository holds more than the Naive product is [`docs/design/MONOREPO_LAYOUT_2026-12-09.md`](./docs/design/MONOREPO_LAYOUT_2026-12-09.md).

A layer in the older sense (purpose, knowledge, operations, evidence, governance, interface) organizes record types in the data model, and each layer's manifest is at `packages/naive/src/records/layers/<layer>/layer.json`. Knowledge is the memory layer where every record is stored, and the other layers define what they write there (EE-036). The skills, templates and frameworks Naive ships sit by function, not by layer (EE-118 step 7).

## The Claude Code plugin

This repository, and so the `naive-framework` npm package, is Naive's Claude Code plugin (EE-084): `.claude-plugin/plugin.json` brings the `naive-create`, `naive-setup` and `research` skills and the MCP server. Add it from the public marketplace:

```text
/plugin marketplace add tchjhnsn/naive-plugins
/plugin install naive@naive
```

From a clone, add it by path instead: `/plugin marketplace add /path/to/naive`, which uses `.claude-plugin/marketplace.json` here. `node packages/naive/src/interfaces/plugin-test.ts` tests the plugin.

## Where to go next

- [`docs/design/VENTURE_IN_A_BOX_2026-12-03.md`](./docs/design/VENTURE_IN_A_BOX_2026-12-03.md) describes the box and its graph in full (EE-301).
- [`docs/design/MONOREPO_LAYOUT_2026-12-09.md`](./docs/design/MONOREPO_LAYOUT_2026-12-09.md) describes one engine and many graphs, and where a product sits apart from a shared package.
- [`docs/design/DYNAMIC_KNOWLEDGE_LAYER_2026-12-09.md`](./docs/design/DYNAMIC_KNOWLEDGE_LAYER_2026-12-09.md) is the target for how content moves through that graph. A model fills a declared slot once, and derivation runs until a person is needed.
- [`AGENTS.md`](./AGENTS.md) is the fullest map of this repository, and every check it runs. An agent reads it first.
- [`packages/naive/src/README.md`](./packages/naive/src/README.md) is the code, unit by unit.
- `docs/decisions/` is the decision log, one file per decision. To add one, write `docs/decisions/EE-<NNN>.json`. Readers compose the log from those files. There is no combined file to regenerate, so two pull requests that each add a decision do not edit the same file, unless they take the same id, which conflicts in that decision file. A pull request that took an id another one took is renamed to the next free id. Every decision here is cited by id (`EE-NNN`), never by a vault path, because this repository may be cloned alone.
- [`docs/readme-template.md`](./docs/readme-template.md) is the shape of every README here. `node packages/naive/src/checks/check-docs-claims.ts` checks that each command, path, route and link they name exists.
