# Naive

Naive is a venture development framework (EE-024): the conventions, record types, routes, checks and agents a builder uses to run a venture, the way Next.js is the conventions a developer uses to build an app. This is Naive's own repository (EE-118), split out of tchjhnsn/everything-ecosystem with its history on 2026-11-05.

A venture's records sit in the venture's own folder as JSON files. Every read and write goes through one router, which checks the record against its schema, applies the venture's decision rights and appends a line to a hash-chained provenance log. Naive works offline, needs no account and names no vendor.

Private for now (G-035). Which parts become public is decided later.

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

`npm install` runs `node scripts/build.ts`, which writes `dist/`, the compiled package (EE-159). An app installing Naive from npm or a git pin runs `dist/`; this repository's own tests and CLIs run the TypeScript source. `node test.ts` runs every test and check and reports each one. CI runs it on every pull request that is not a draft.

## The one command

`naive` is the one command a founder needs (EE-162). Run it inside a venture and it finds the `venture.json` in the current directory or a parent. Any command `naive` does not have itself runs as the same `mentura` command, which stays as an alias.

| Command | What it does |
|---|---|
| `naive new` | Start a venture: create-venture's questions and scaffold |
| `naive check` | Run every check that reads a venture |
| `naive due` | Which function workflows are due now, and why |
| `naive blocked` | Every workflow that is locked, and what must exist first |
| `naive timebox` | Every campaign and sprint, where it stands and which exit criteria are met |
| `naive phase` | Where the venture is in its lifecycle, and its gate's exit criteria |
| `naive phase recycle <phase> --by <person> --why <text>` | Move the venture back to an earlier phase, recorded as a decided decision |
| `naive agent run <role> "<task>"` | Run a role on a task through `NAIVE_AGENT_CMD` |
| `naive workflow run <function>/<workflow>` | Run a workflow step by step and record its proof |
| `naive runs verify <run>` | Check a run's proof against the provenance log |
| `naive workers` | The venture's digital workers |
| `naive sync pull` | Merge what the business store changed into this working copy |
| `naive mcp` | Serve the venture to an agent over MCP on stdio |
| `naive dev` | The setup page and the board, live |

`naive help` lists every command. The header of [`packages/naive/src/interfaces/cli/naive.ts`](./packages/naive/src/interfaces/cli/naive.ts) documents each one with its flags.

## What a venture is made of

- **Records.** One JSON file per thing the venture knows, each governed by a schema in [`packages/naive/src/records/`](./packages/naive/src/records/README.md). `data-model.json` lists every record type with its owning layer and the function that writes it.
- **Routes.** Each record type is addressed by a route (`foundation/problem`, `operations/workers/[id]`), which follows the Next.js App Router (EE-032). `docs/reference/ROUTES.md` lists every route a venture has.
- **The router.** [`router/`](./packages/naive/src/router/README.md) holds the one write path: the schema, the gate, the one-writer rule, agent reach, the provenance line and the blob that backs it. The CLI, the MCP server and the local HTTP API are three interfaces over it.
- **Functions.** The work sits by function, one module for each of the 13 in `packages/naive/src/functions/departments.json`, which follow APQC's Process Classification Framework. Each module has an agent, workflows, a decision matrix and skills. See [`functions/`](./packages/naive/src/functions/README.md).
- **Phases.** Five lifecycle phases (discovery, validation, beachhead, scale, platform), each a module with a stage gate, the exit evidence it requires and the function workflows active in it (EE-126). See [`phases/`](./packages/naive/src/phases/README.md).
- **Roles and workers.** [`roles/`](./packages/naive/src/roles/README.md) is the role library: one record per role, person or agent, linked to the APQC elements it answers for. A **digital worker** is one role deployed as a running agent, recorded in the venture, and only a person activates one (EE-235).
- **Decisions.** An open decision carries its candidates, and only a person decides. A record a person has not settled is a draft the gate holds.
- **Governance.** Decision rights and delegation say who may decide what. A one-way door always goes to a person.

## Judging and proof

Naive asks a classifier only where a judgment is genuinely System 1, and never lets it decide. Two rules hold:

- **One judge seam.** Every judgment goes through `judge()` in [`engine/caching.ts`](./packages/naive/src/engine/caching.ts), behind the judgment cache (EE-252). It asks the host's judge hook when hosted, else the command in `NAIVE_JUDGE_CMD`. The questions a site asks are data, kept in `<site>.questions.json` beside the module that asks them (EE-253). With no judge, or without a person's consent to send, each caller falls back to its rule and says that it was not asked.
- **Proof of work.** An agent's word that it finished a step is not evidence (EE-227). A workflow run carries one result per step, and each done step's evidence is the hashes of the provenance lines written under that step. `naive runs verify` checks each line against the log and prints the judge's review beside the code verdict (EE-261).

## What Naive is, and who it is for

**A venture's scaffolding is a central data management structure** (EE-085). Everything a venture knows sits in one place, under one set of conventions: its foundation, products, customers, people, money, decisions and evidence, with pointers to the systems that keep the rest (the code repository, the bank, the payments account). The records live in the venture; anything they point to stays in its own system of record, and `sources.json` says where.

**Naive is built for solo founders and small founding teams.** Two reasons:

- **The silos are gone.** Software as a service has become a commodity, so much of what a company would once have kept in separate tools (a CRM, a wiki, a finance app, a project tracker) can now live in one central structure. For one founder, or a few, that is simpler to keep true than a dozen tools, and nothing is lost between them.
- **Agents work better with the whole picture.** An agent that can read the venture's foundation, people, money and decisions in one place has better context, reasons better about each decision, and moves faster. Central data is what makes a venture AI-native rather than AI-assisted.

**Naive is not a software engineering framework.** How software gets built is MAD's job (EE-038). Naive is lightly opinionated about code: it leans toward a monorepo for most software, and otherwise only asks that the code be connected, with a pointer between the knowledge base and the code base. It is opinionated about file conventions: what each record is, where it routes, and how the knowledge base points at the code.

## What kind of thing it is

A **venture development framework** (proposed genus, EE-024), in the same genus as web development frameworks. A web framework gives a developer conventions, a project structure, generators, a test runner and plug-in packages, and calls the developer's code. This one gives a builder the same for a venture:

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
| `scripts/` | The build, the dependency rules, the importers for APQC, O\*NET and SciNet, and the TypeScript converter |
| `schema/` | `venture-paths.mjs`, a re-export kept for one release for an installed create-venture that imports it by path |
| `repos/` | Vendored source of the libraries Naive depends on, read-only reference, not shipped |
| `site/` | Naive's marketing site, a Nextra app on Next.js, its own npm project. It has no docs pages for now: the documentation is the README.md beside each piece of code and [`AGENTS.md`](./AGENTS.md), read on GitHub |

A layer (purpose, knowledge, operations, evidence, governance, interface) organizes record types in the data model, and each layer's manifest is at `packages/naive/src/records/layers/<layer>/layer.json`. Knowledge is the memory layer where every record is stored, and the other layers define what they write there (EE-036). The skills, templates and frameworks Naive ships sit by function, not by layer (EE-118 step 7).

## The Claude Code plugin

This repository, and so the `naive-framework` npm package, is Naive's Claude Code plugin (EE-084): `.claude-plugin/plugin.json` brings the `naive-create`, `naive-setup` and `research` skills and the MCP server. Add it from the public marketplace:

```text
/plugin marketplace add tchjhnsn/naive-plugins
/plugin install naive@naive
```

From a clone, add it by path instead: `/plugin marketplace add /path/to/naive`, which uses `.claude-plugin/marketplace.json` here. `node packages/naive/src/interfaces/plugin-test.ts` tests the plugin.

## Where to go next

- [`AGENTS.md`](./AGENTS.md) is the fullest map of this repository, and every check it runs. An agent reads it first.
- [`packages/naive/src/README.md`](./packages/naive/src/README.md) is the code, unit by unit.
- `docs/decisions/` is the decision log, one file per decision. To add one, write `docs/decisions/EE-<NNN>.json` and run `node scripts/decisions.ts`, which regenerates `docs/decisions/decisions.json`: that file is generated and checked, never edited by hand, and of two pull requests that each add a decision it is the only file that can conflict, unless they take the same id, which conflicts in that decision file as well. Resolving either is mechanical: run `node scripts/decisions.ts`, after renaming the file to the next free id when another pull request took it. Every decision here is cited by id (`EE-NNN`), never by a vault path, because this repository may be cloned alone.
- [`docs/readme-template.md`](./docs/readme-template.md) is the shape of every README here. `node packages/naive/src/checks/check-docs-claims.ts` checks that each command, path, route and link they name exists.
