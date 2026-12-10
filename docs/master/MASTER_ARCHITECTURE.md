# Master architecture

This page is a map. The decision record or the design it links is the source. This page does not decide, and it does not copy those sources.

Read [Current architecture](#current-architecture) for what is on main. Read [Target architecture](#target-architecture) for work that is not on main. Read [Open conflicts](#open-conflicts) for disagreements this page leaves open.

The product names are [EE-098](../decisions/EE-098.json). [Mentura's master-architecture note](https://github.com/tchjhnsn/Mentura/blob/main/docs/memory/claude/master-architecture.md) is the session log from the day that record was written. The same note is in [Mentura3](https://github.com/tchjhnsn/Mentura3/blob/main/docs/mentura/memory/claude/master-architecture.md). The [inventory](../inventory/DOC_AND_DECISION_INVENTORY_2026-12-10.md) says the two copies match. This page keeps the names and leaves the log where it is.

## Current architecture

[EE-301](../decisions/EE-301.json) names the descriptor, a venture in a box, and points at [the frame](../design/VENTURE_IN_A_BOX_2026-12-03.md). The genus the root [README](../../README.md) cites is [EE-024](../decisions/EE-024.json). This repository is Naive's own, by [EE-118](../decisions/EE-118.json). The installable package is `naive-framework`, named in [package.json](../../package.json), and the compiled package is [EE-159](../decisions/EE-159.json).

The four layers are how the box is built. [EE-301](../decisions/EE-301.json) says that, and [the top-down reorganization](../design/TOP_DOWN_REORGANIZATION_2026-11-30.md) is the design those layers come from. The dated description of the system as it stood on 2026-11-28 is [Naive's architecture](../design/ARCHITECTURE_2026-11-28.md). The living map of what this repository says is running is [AGENTS.md](../../AGENTS.md).

The graph decision is [EE-300](../decisions/EE-300.json). Its design is [the venture graph](../design/VENTURE_GRAPH_2026-12-03.md). Read the decision for what it claimed that day. Read [AGENTS.md](../../AGENTS.md) for what this repository says now.

```mermaid
flowchart TD
  box[Venture in a box]
  business[Business root]
  functions[13 APQC functions]
  objects[Objects with lifecycles]
  stream[One event stream]
  store[Record store]
  screens["CLI, MCP, HTTP, Obsidian, Mentura screens"]
  box --> business
  business --> functions
  business --> objects
  objects --> stream
  functions --> stream
  stream --> store
  screens --> store
```

The picture follows the seven points in [EE-301](../decisions/EE-301.json). Edges carry state, and authority is part of the model. Those two points are in the same decision. They are not extra boxes.

### Products and packages

[EE-098](../decisions/EE-098.json) restates [EE-097](../decisions/EE-097.json) with the names below. [EE-041](../decisions/EE-041.json) and [EE-043](../decisions/EE-043.json) are the earlier framework and platform split. EE-098 lists them as related.

```mermaid
flowchart TD
  moses["Moses David, the parent company"]
  model["Mentura, the model"]
  app["Mentura app, on web, desktop, and mobile"]
  console["Mentura console, the venture platform"]
  naive["Naive, the records and agent framework"]
  precog["Precog, a capability of Mentura"]
  moses --> model
  moses --> app
  moses --> console
  moses --> naive
  model --> precog
  precog --> naive
  precog --> app
```

Precog is not a product. [EE-098](../decisions/EE-098.json) says parts of it are records in Naive and delivery is in the app. That is why the picture draws those two arrows.

The repositories are not the products. [AGENTS.md](../../AGENTS.md) says this repository imports nothing from Mentura, and Mentura depends on Naive by version.

```mermaid
flowchart LR
  naiveRepo[Naive repo]
  pkg[naive-framework]
  m3web[Mentura3 web]
  m3platform[Mentura3 platform library]
  memory["Mentura repo, archived"]
  naiveRepo --> pkg
  m3web --> pkg
  m3platform --> pkg
  memory -.-> pkg
```

[Mentura3's README](https://github.com/tchjhnsn/Mentura3/blob/main/README.md) says the web app and the platform library each depend on `naive-framework`, pinned separately. [Mentura's README](https://github.com/tchjhnsn/Mentura/blob/main/README.md) says that repository is archived as of 2026-11-24 and that the archived tree depended on `naive-framework`. The dashed arrow is that archived dependency. [Dogfood's README](https://github.com/tchjhnsn/Dogfood/blob/main/README.md) is a title. Dogfood is not in the picture because [EE-098](../decisions/EE-098.json) does not name it as a product, and the inventory is where its records contract is quoted.

[EE-307](../decisions/EE-307.json) is in force on main. It is the later word on what Naive owns. The disagreement with [EE-098](../decisions/EE-098.json) is under open conflicts. This section leaves the two records apart.

## Target architecture

Target here means work that is not on main, or a design whose own text still describes a system beyond what the living map claims has landed.

```mermaid
flowchart LR
  main[Main today]
  graph[Venture graph design]
  industrial["Industrial stack, pull request 395"]
  assembly["Anticipation and assembly, pull request 541"]
  main --> graph
  main --> industrial
  main --> assembly
```

The venture graph design is [EE-300](../decisions/EE-300.json) and [the venture graph](../design/VENTURE_GRAPH_2026-12-03.md). The living map says which of its pull requests have landed. This page does not recount them.

The industrial stack is [pull request 395](https://github.com/tchjhnsn/Naive/pull/395). That pull request says it is a design and a plan, and that it adds no decision record. It also says a later change replaces a row of [build or integrate](../design/BUILD_OR_INTEGRATE_2026-11-30.md). The design files in that pull request are not on main, so this page does not link them.

Anticipation and auto assembly are [pull request 541](https://github.com/tchjhnsn/Naive/pull/541). That pull request says it adds the missing EE-104 record and a design note. It says the change does not touch package code. EE-104 is not a file on main. The precog note that is on main is [the precog definition](../design/PRECOG_DEFINITION_2026-11-02.md).

## Open conflicts

The [inventory](../inventory/DOC_AND_DECISION_INVENTORY_2026-12-10.md) quotes these. This page lists them and does not choose.

- Product boundary. [EE-098](../decisions/EE-098.json) names the products. [EE-307](../decisions/EE-307.json) says Naive owns a workflow runner and replaces the earlier rule in [the agent stack design](../design/AGENT_STACK_2026-12-01.md). Both records are in force. The quotes are in the inventory under [Product boundary, EE-098 and EE-307](../inventory/DOC_AND_DECISION_INVENTORY_2026-12-10.md#product-boundary-ee-098-and-ee-307).
- Source of truth. [EE-300](../decisions/EE-300.json) says a stored status is a projection. [EE-115](../decisions/EE-115.json) says `venture.json` is the source of truth for which functions a venture runs. Dogfood's records contract, quoted in the inventory, names the file paths Naive stores. [The November systems note](../design/NAIVE_SYSTEMS_2026-11-01.md) says the phase field in `venture.json` competes with the log. The quotes are under [What is the source of truth](../inventory/DOC_AND_DECISION_INVENTORY_2026-12-10.md#what-is-the-source-of-truth).
- [EE-264](../decisions/EE-264.json) is one decision in this repository and a different decision in Mentura3. The texts do not share an opening. The quotes are under [EE-264 text differs](../inventory/DOC_AND_DECISION_INVENTORY_2026-12-10.md#ee-264-text-differs).
- EE-120 exists in Mentura and Mentura3 and has no file in this repository. The quote is under [EE-120 is missing from Naive](../inventory/DOC_AND_DECISION_INVENTORY_2026-12-10.md#ee-120-is-missing-from-naive).
- EE-104 is cited for renaming precog to anticipation and is not a decision file in the repositories the inventory read. [Pull request 541](https://github.com/tchjhnsn/Naive/pull/541) says it adds that file. The quotes are under [precog, anticipation and Deluminator](../inventory/DOC_AND_DECISION_INVENTORY_2026-12-10.md#precog-anticipation-and-deluminator).
- [EE-023](../decisions/EE-023.json) text differs across Naive, Mentura and Mentura3. The quotes are under [EE-023 text differs](../inventory/DOC_AND_DECISION_INVENTORY_2026-12-10.md#ee-023-text-differs).
- [CLAUDE.md](../../CLAUDE.md) says a commit has no Co-Authored-By trailer. [AGENTS.md](../../AGENTS.md) says a commit ends with that trailer. The inventory does not quote this pair. This page does not pick a trailer.

## Scope of this page

The five steps below are how this page was scoped.

1. Question the requirement. A second architecture essay would copy [AGENTS.md](../../AGENTS.md) and [the 2026-11-28 description](../design/ARCHITECTURE_2026-11-28.md). The requirement that remains is a map. Current and target stay apart. The pictures are the box, the products, the repositories, and the open work. The conflicts stay open.
2. Delete. This page does not copy the inventory tables, the eight viewpoints, or the session log in Mentura's note. The log's timestamps, artifact URLs, scratch paths, and the draft architecture JSON that never landed on main stay in that note.
3. Simplify. Current and target are pictures and lists of links. The conflicts are a list.
4. Accelerate. The link check reads this file and the decision and design paths it links. It does not walk the other repositories.
5. Automate. `node scripts/doc-inventory.ts --check-links` fails when a link on this page points at an EE id or a design path that is not in the repository. `node scripts/doc-inventory.ts --check` runs that check first, then the inventory render check.

## How this page is checked

Run `node scripts/doc-inventory.ts --check-links` from the repository root. The command fails if this file is missing. It also fails when an inline link points at a missing `docs/decisions/EE-<digits>.json` file or a missing path under `docs/design/`. A link whose label is an EE id fails the same way when its target is a relative path that is missing. Absolute URLs are not checked. This page uses them for open pull requests and for the other repositories.
