# The plugin as the front door, and the business folder a person sees

Status: proposed, for Torian. Written 2026-12-06 from the project thread "Map the Naive plugin setup workflow". Torian called the folder in section 4 "perfect" and asked for this document before any code. Nothing here is built unless a sentence says it is, and no step in section 9 starts until Torian says so.

Naive is being renamed. This document says Naive throughout and changes with the name.

## 1. Why

Torian, 2026-12-06: "I need to visualize the workflow for somebody when they set up a naive project and where our agents are actually running." He named these parts.

- A Claude Code plugin that says what its skills, connectors, agents and files are, and gives prompts to try.
- A folder the plugin sets up.
- Agents that read an existing project and put what is useful into our structure.
- Local files that work with hosted agents and workflows, which send packages back.
- A choice between the customer's own provider keys and our model gateway, which we recommend because of Jev.

He then judged the folder `naive new` writes today: "this scaffold is horrendous and confusing." The config files, `src/` and a top-level `decisions/` are machinery a person should not have to see.

And on the redrawn folder: "I don't see an agent folder in here. I don't know where the agent's rules are defined. So if the user starts working on any of these files in their folder without our agents, without our hosted solution, I don't know what rules their agents that they're using would be following."

So this document settles four things:

1. The end-to-end workflow from installing the plugin to deciding what the agents bring back, with each step marked built or not.
2. The business folder a person sees, and where everything else goes.
3. Where the rules for agents live, and what enforces them when the agent is not ours.
4. How hosted agents reach models, with the customer's keys or our gateway.

The visual is the artifact "Plugin setup workflow" (https://claude.ai/artifact/RXHmL9kEfS6Z1Mvgq4eSWD), a mock-up of the plugin's listing page.

## 2. The workflow end to end

```mermaid
flowchart LR
  subgraph Local["Your machine"]
    F["Business folder"]
  end
  subgraph Plugin["Plugin in Claude Code"]
    I["Install"] --> Q{"New or existing?"}
    Q -->|new| N["naive new"]
    Q -->|existing| M["naive migrate / naive port"]
    N --> S["naive-setup conversation"]
    M --> S
    D["You decide"]
  end
  subgraph Hosted["Hosted service"]
    L["Sign in and link"]
    ST["Hosted store"]
    W["Hosted workers run due workflows"]
  end
  subgraph Models["Model provider"]
    G["Our gateway or your keys"]
  end
  N --> F
  M --> F
  S --> F
  F -->|naive sync push| ST
  L --> ST
  ST --> W
  W --> G
  W -->|records, drafts, decisions, proof| ST
  ST -->|naive sync pull| F
  F --> D
```

| # | Step | Where it runs | State today |
|---|---|---|---|
| 1 | Install the plugin | Claude Code | Built: `.claude-plugin/plugin.json` 0.6.0 with three skills (`naive-create`, `naive-setup`, `research`) and the local MCP server. It ships no agents, no prompts to try and no file list, and its `repository` field still names everything-ecosystem |
| 2 | Ask whether this is a new business or an existing project | Plugin | Partly: `naive-create` starts a new one; nothing asks the question or takes a folder to import |
| 3 | Scaffold the folder | Your machine | Built: `naive new`. The folder it writes is the one section 4 replaces |
| 4 | Import what exists | Plugin, on your model | Built: `naive migrate --from <project>` has an agent rewrite a project as records settled by decisions, with the guardrail screen on every file; `naive port` moves a repository in whole. Neither opens a file that looks like a secret |
| 5 | Set up in conversation | Plugin | Built: `naive-setup` (people, sources of truth, first decisions, a progress artifact) |
| 6 | Sign in and link | Hosted | Partly: `naive sync link` runs device sign-in (RFC 8628) and keeps the token in the keychain. The host side is not built |
| 7 | Push to the hosted store | Your machine to hosted | Partly: `naive sync push` and `pull` merge field by field and file conflicts as decisions. The store is not built |
| 8 | Hosted workers run due workflows | Hosted | Not built: digital workers, worker tokens, `policyFor` and the `agent` host hook are built in Naive; the runner that picks up each tenant's due workflows, tenants and billing are not |
| 9 | Agents call models | Model provider | Not designed until this document: section 6 |
| 10 | Work comes back | Hosted to your machine | Partly: records, held drafts, handoffs and decisions return on the next pull, and each run carries its proof (EE-227). The store they come from is not built |
| 11 | You decide | Plugin | Partly: decisions reach Claude Code through the local MCP server. The hosted MCP server that lets any model subscription reach a hosted business (HOSTED_WORKING_COPY_2026-11-07.md, "What stays the host's") is not built |

Agents run in two places. Interactive work runs in the person's own harness, on the person's own model subscription, through the plugin. Unattended work runs as hosted workers. Both write through the same router, so both meet the same gate.

### 2.1 Why the service is hosted

Torian, 2026-12-06: "the reason that we need to host the solution is because these packages are being shipped through our code. All of these documents need to have been drafted after having gone through our code."

A document a business receives is a package Naive made. Its sections come from the catalog, its facts from records the router accepted, its claims from the citation check and its proof from the run log. A person's own agent can produce text that looks like a business plan without any of that. Hosting makes Naive's code the only path a package can come from.

The local MCP server also runs Naive's code, so a local write meets the same gate. It also ships that code, its prompts and its checks to the person's machine. Hosting keeps them on our side, keeps Jev behind our gateway, and lets the store refuse anything that did not pass the gate.

## 3. The plugin ships agents, and each agent declares its skills and tooling

Torian, 2026-12-06: "We aren't really shipping skills, we're shipping agents. And those agents have skills and tooling that they need to be able to access or are preferably able to access." A Claude Code plugin listing names its connectors, the outside tools it reaches. Ours names, for each agent, the skills it uses and the tools it needs or prefers.

### 3.1 What the code has today

| Piece | Where | What it says about tooling |
|---|---|---|
| Role definition | `packages/naive/src/records/role.schema.json`, 92 roles in `packages/naive/src/roles/` | One `skill` path, the record types it `reads`, its `artifacts`, `standards`, `research` methods and `default_tier`. **No field for tools or connectors** |
| Function agent | `packages/naive/src/engine/agents/` (`functionAgent`, `brief.ts`) | Skills, workflows, decision matrix and write reach. The brief carries skills only. **No tools** |
| Capability clusters | `packages/naive/src/functions/it/capability-clusters.json` | Six kinds of outside tool, each with the functions that need it: identity and secrets, messaging delivery, money and books, runtime and data, signatures and privileged records, private contact records. No vendor |
| A business's connections | `it/connections/<id>.json`, checked by `check-connections.ts` | The outside system a business actually uses, its cluster, its actions and their approval classes, and its `endpoints` (EE-304) |
| Provider profiles | `providerProfiles` in `packages/naive/src/engine/runtime-providers.ts` | Turns a function's connections into sandbox rules for a worker. **Not wired into `policyFor`** |
| Layer integrations | `packages/naive/src/records/layers/*/tooling/integrations.json` | Vendor candidates per layer (Linear, GitHub Projects and others) with interfaces such as `mcp` and `api`. Not tied to a role or an agent |
| Naive's own tools | `packages/naive/src/functions/tools.json` | 89 screens and editors over records (27 views, 27 editors, 33 workflows, 1 storage, 1 connection). These are Naive's own tools, not outside connectors |
| Plugin manifest | `.claude-plugin/plugin.json` | Three skills and the local MCP server. No agents |

So the pieces exist in three places that do not point at each other. A role knows its skill. A function knows its cluster. A business knows its connections. No agent says which tools it needs.

### 3.2 What needs to be built

1. A `tooling` field on the role schema and on each function module. It lists `required` and `preferred` entries. Each entry names a capability cluster, or Naive's own MCP server, and the actions the agent uses. It never names a vendor, so a business's connection fills it.
2. `check-roles.ts` and `check-functions.ts` hold every entry to a cluster that exists and every action to an approval class.
3. The agent brief carries the agent's tooling and, for a business, which connection fills each entry and which entries no connection fills yet.
4. The plugin listing is generated from these definitions: one card per agent with its skills, its required and preferred tooling, and what it makes (its document kinds). The Claude Code subagent files are generated from the same definitions, with the MCP servers each agent may use.
5. `providerProfiles` is joined to `policyFor`, so a hosted worker reaches only the tools its agent declares.

### 3.3 Agents on the stateful graph (decided 2026-12-06)

Torian decided two things on 2026-12-06 ("yes to both"):

1. A function agent is a role. `products-agent` becomes the role, and `product-design-lead` folds into it. One role kind, so the element graph's `role` node covers it and a function agent stops being a thing outside both graphs.
2. Decision and document are the next two kinds on the venture graph machine (`packages/naive/src/platform/graph/machine.ts`), after worker, target part and gap.

The model, with Products as the instance:

| Node | Kind | State today | State after |
|---|---|---|---|
| `products-agent` | role | not a node; `functionAgent` derives it | a stateful role node (proposed, temporary, durable, retired; `role.json` already carries temporary and durable) with skills, workflows, document kinds and a permission configuration |
| `product-lead` | role with a portfolio | a node with no edges | a role node that routes across Products and the functions in its portfolio |
| Permission configuration | configuration record per role (section 3.4) | spread over four files | a stateful node (drafted, active, superseded) that governs one role |
| A digital worker | worker (instance) | on the machine: proposed, active, suspended, ended | unchanged; instance of a role |
| A decision | decision | a record with a status, not on the machine | on the machine: open, decided, reopened, withdrawn; only a person decides |
| A document rung | document | catalog kind with no state | on the machine, per rung: missing, drafted, approved, stale, published |
| An element | element | derived state, built | unchanged |
| A capability | capability | derived lock, built | unchanged |

```mermaid
flowchart LR
  P[permission configuration] -- governs --> R[role: products-agent]
  W[worker] -- instance of --> R
  R -- performs --> WF[workflow: weekly-product-review]
  WF -- writes --> REC[record: version scope]
  D[decision: commit the scope] -- decides --> REC
  DOC[document: product roadmap, reading copy] -- binds --> REC
  REC -- written --> E[element 2.x]
  D2[decision: public commitment] -- gates --> LIVE[document rung: live]
  DOC -- next rung --> LIVE
```

A worked path, with what is built:

1. `products/weekly-product-review` comes due on its schedule. A worker of `products-agent` runs it (built: `naive due`, `naive loop`, workers).
2. The worker writes capability and bug records and proposes a version scope as `proposed` (built: an agent may propose; committing is held for a person, EE-264).
3. A decision opens with the candidate cuts. The founder decides, and merge commits the scope (built as records; the decision on the machine is not built).
4. The roadmap's sections bind the version scopes and capabilities. The committed scope makes the reading copy stale, the agent redrafts it and the founder approves it (`approved_by`, built; the `binds` edge and the stale state are not built).
5. Putting the roadmap on the site needs the live rung, which needs the publication policy and a decided `public-commitment` decision (built as `requires` on the ladder; the rung on the machine is not built).

### 3.3.1 Every object this document names, and whether it is a stateful node

Torian, 2026-12-06: everything in the system is a stateful object in the graph, and anything that is not gets audited for why. The machine (`platform/graph/machine.ts`) has three kinds registered today: worker, target part and gap.

| Object | Stateful node today | Why not | Proposed states |
|---|---|---|---|
| Role | no | `role.json` has a status field but no machine kind | proposed, temporary, durable, retired |
| Permission configuration | no | does not exist yet | drafted, active, superseded |
| Worker | yes | | |
| Decision | no | a record with a status, not a kind (next, decided) | open, decided, reopened, withdrawn |
| Document rung | no | catalog kind only (next, decided) | missing, drafted, approved, stale, published |
| Workflow | no | due and blocked are worked out per call; runs are log lines | idle, due, blocked, running, failed |
| Record | no | live or held draft lives in the gate, not on the machine | drafted, held, live, stale, superseded |
| Element | derived only | its statechart is in `element-state.ts`, outside the machine | absent, started, operating, degraded, retired |
| Capability | derived only | worked out from the position on each call | locked, unlocked |
| Connection (a tool an agent uses) | no | `it/connections/<id>.json` has no lifecycle | declared, connected, failing, revoked |
| Sync link of a working copy | no | state sits in `.naive/sync.json` | linked, ahead, behind, conflicted, unlinked |
| Model access (gateway or own key) | no | does not exist yet | unset, active, failing, revoked |
| Business folder page | no | a rendered view of a document; it is the document rung's reading copy, not its own object | none of its own |

Derived state may stay derived, because a replay over the event stream works it out, but it still has to be a kind on the one machine, so propagation and the Lean model cover it.

### 3.4 Permissions are configuration, not decisions (decided 2026-12-06)

Torian, 2026-12-06: "permissions are not decisions necessarily... Permissions belong to configurations." He agreed to the proposal below, including moving decision rights out of the decision matrices.

Today one role's permissions sit in four places:

| Permission | Where today |
|---|---|
| Write reach | derived by `functionWrites` in `engine/agents/reach.ts` from the record types the data model gives the function; each `agent.md` `Writes:` line must match it (`check-functions.ts`) |
| Decision rights | each `functions/<id>/decisions.json` and the venture's `governance/decision-rights.json` |
| Grants | `governance/delegation.json` |
| Tools | nowhere (section 3.2) |

After: one permission configuration record per role, holding its write reach, its grants, its decision rights and its tooling. IT owns it, because APQC 8.0 puts identity and access management under IT. The founder's delegation is the ceiling, and no record may exceed it. Tightening a record is a plain write. Widening one files a `security-loosening` decision, the class the sandbox proposals already use. A decision record keeps only questions and answers; it never holds who may decide. The record sits under `.naive/`, and the IT page in the visible folder shows it as "who can do what".

## 4. The business folder a person sees

A person sees their business. That is one folder per function they run, named in plain words, and each folder holds readable pages and its own open decisions. One file of rules for agents stays visible. Everything else is hidden.

```text
Steadfast Coaching/
  AGENTS.md                      rules for any agent working here (section 5)
  Strategy/
    Business plan.md
    Strategic plan.md
    SWOT analysis.md
    Competitive analysis.md
    Decisions/                   questions strategy needs you to answer
  Products/
    Product roadmap.md
    Decisions/
  Marketing and sales/
    Marketing plan.md
    Price sheet.md
    Decisions/
  Finance/
    AGENTS.md                    rules for this function only, such as "never move money"
    Budget.md
    Financial projections.md
    Decisions/
  .naive/                        hidden: you never need to open it
    business.json                who you are, phase and settings (venture.json and naive.config.json merged)
    records/                     the facts behind every page, as data
    history/                     every change, hash-chained (provenance and stored versions)
    rules/                       roles, decision rights, delegation, detectors, sources of truth
    sync.json                    link to the hosted store (no keys here)
  .claude/                       hidden: subagents, settings and CLAUDE.md for Claude Code
  .cursor/rules/                 hidden: the same rules for Cursor
```

Every page name above is a document kind in Naive's catalog, filed under the function the catalog gives it (section 4.3).

| Today (`naive new`, src layout) | Proposed |
|---|---|
| `venture.json` and `naive.config.json` at the top | One file, `.naive/business.json` |
| `src/<function>/` | `Strategy/`, `Products/` and so on at the top, only the functions the business runs |
| `decisions/` at the top | `Decisions/` inside the function the question comes from, rendered from the decision records |
| `provenance.jsonl`, `governance/`, `knowledge/`, `evidence/`, `raw/`, `_drafts/` | Inside `.naive/` |
| `public/` | Inside `Marketing/`, once the business runs marketing |
| `repo/<name>/` for a ported project | Left where it is and linked in the sources of truth, unless the person asks to move it |

### 4.1 Two shapes, and the one this document picks

Both shapes give a person the same folder. They differ in which files are the business and which are a view of it.

| | Shape A: a fourth layout that files records under function folders | Shape B: the store moves into `.naive/`, and the function folders are rendered from it |
|---|---|---|
| What the function folders hold | The records, filed there by a new mapping in `venture-paths.ts` | Pages rendered from the records, which stay in `.naive/` |
| Where a decision goes | The router must file each decision under the function its class names, so a record's place on disk depends on what it says | Nowhere new. A decision stays at its route, and the rendering puts it in its function's `Decisions/` with the grouping the decision queue already computes (`by_function`) |
| Who owns each fact | The record file, which a person and an agent can both edit in place | The record in `.naive/`. A page is derived, and an edit to a page becomes a write through the router |
| New code | A layout, a filing rule in the router, a read-back for edited records | A layout that puts the whole store under `.naive/`, and the Obsidian mirror's renderer and read-back pointed at the business folder |

This document picks shape B. Each fact has one owner, the record in `.naive/`. Each change has one path, the router. A person or an agent outside Naive never edits a record by accident, because the records are not where they work. Most of shape B is built. `packages/naive/src/interfaces/harness/obsidian.ts` already writes a business as one folder per function, with its documents first and one note per record, and `obsidian-read.ts` already reads a person's edits back as writes through the router.

### 4.2 How shape B works

- **Routes do not change.** `packages/naive/src/core/venture-paths.ts` maps every record's logical path to a place on disk by layout (`flat`, `structured`, `src`). The new layout puts every path under `.naive/`, except the rule files in section 5 and the rendered function folders. `naive upgrade --layout` moves an existing business onto it, as EE-118 step 8 did for `src`.
- **Sync keeps working.** `syncable` in `packages/naive/src/engine/sync.ts` refuses logical paths under `.naive/`. Records keep their logical paths, so nothing changes there. `.naive/sync.json` stays local, as it is today.
- **Decisions show under their function.** The rendering places each open decision in the `Decisions/` folder of the function the decision queue gives it. A decision whose class belongs to no single function shows under Strategy. A person still gets one list of everything that needs them across functions, as a view and never as a folder (`naive need-now`, the decision queue).
- **Pages are rendered and read back.** The function folders hold readable Markdown, rendered from the records and the document catalog. A person may edit a page. The read-back runs on `naive watch` and before `naive sync push`, and turns each edit into a recorded write in the person's name. An edit that read-back cannot place, such as a row added to a gathered table, is filed as a decision. It is never dropped and never overwritten.
- **The view never goes stale silently.** The renderer rewrites a page after every write to the records behind it, and only a page it wrote. A file a person adds to a function folder is left alone and offered to the importer.

### 4.3 What the folder is built from, already defined in Naive

The folder and the plugin add no new kinds of thing. They show what Naive already defines.

| Defined in Naive | Where | What it becomes in the folder and the plugin |
|---|---|---|
| 54 document kinds, each with its function, purpose, audience, sections, the records each section reads, and its formats | `packages/naive/src/functions/documents.json` (EE-218, EE-230, EE-282) | The pages in each function folder. Strategy shows Business plan, Strategic plan, SWOT analysis and Competitive analysis; Finance shows Budget, Financial projections and Capitalization table; and so on for all 13 functions. A page appears once the records it reads exist, and a fact no record holds yet shows as a hole |
| Six formats on one ladder: Markdown, PDF and Word as the reading copy, then slides (PowerPoint) or an interactive page (HTML), then the live site | `documents.json` `formats` and `ladder` | Pages render as the Markdown reading copy. A PDF, Word or slide copy is built by the harness skill the adapter names, and a rung is built only once a person approved the rung below |
| 13 audiences, from founder and team to investor, regulator and public | `packages/naive/src/functions/audiences.json` (EE-303) | Each page's title block says who it is written for. A page written for anyone outside the team never shows a private field |
| Document elements, each with one home record and field (strategy first: 8 documents, 29 elements) | `packages/naive/src/functions/strategy/elements.json` (EE-283) | The sections of the strategy pages, and what read-back writes an edit to |
| 92 library roles, each with its O*NET occupation, its APQC elements by RACI part, its artifacts and who verifies it | `packages/naive/src/roles/<id>/role.json` and `SKILL.md` (EE-229, EE-232) | The plugin's subagents. A business's own roles overlay the library in `.naive/rules/roles/` |
| 13 function agents and the leads, derived from each function module (agent, workflows, decision matrix, skills, write reach) | `packages/naive/src/engine/agents/` (EE-124), `packages/naive/src/functions/<function>/` | One subagent per function the business runs, with its brief from `mentura_agent_brief` |
| Naive's own roles, such as the architect, the technical writer and the chief of staff | `agents/` (EE-238) | The importer and the chief of staff in the plugin listing |
| Digital workers (instances of a role) and teams | `operations/workers/`, `operations/teams/` (EE-235, EE-276) | Hosted workers in step 8 of section 2. A role is the class and a worker is the instance (naive#295) |
| 400 function workflows | `packages/naive/src/functions/<function>/workflows/` | What hosted workers run when `naive due` says a workflow is due |
| The element anatomy, 24 parts per APQC element | `packages/naive/src/functions/anatomy-parts.json` (EE-302) | How a function folder reports what is complete, through `naive anatomy` |

What is missing is the link from these definitions to what a person sees. The renderer in section 4.2 reads the catalog to decide which pages a function folder shows, and the plugin generates its subagents from the role library and the function agents. Neither link is built.

## 5. Where the rules for agents live, and what enforces them

### 5.1 The rules are files the harness already reads

`naive new` already writes an `AGENTS.md` at the top of the business folder (`packages/naive/src/engine/init-venture.ts`): write through the router, not by editing files; a failed write comes back as a draft for a person; never send `_private/` to a model; a deeper `AGENTS.md` adds to this one for the routes under it, and the nearer one wins; and the code-over-docs sentence (EE-225). Naive ships adapters for Claude Code, Codex and Cursor (`packages/naive/src/interfaces/adapters/`), and `mentura adapters verify` checks each one reaches `AGENTS.md`.

So the rules stay where harnesses look for them, which is the top of the folder and the folder being worked in. They never move into `.naive/`.

- `AGENTS.md` at the top: Naive's rules, and a section that is the person's own.
- `AGENTS.md` in a function folder, where that function needs rules of its own.
- `.claude/CLAUDE.md`, which imports `AGENTS.md`; `.claude/agents/`, the 13 function agents generated as subagents with their briefs and write reach; and `.claude/settings.json`, the settings in 5.2.
- `.cursor/rules/`, the same rules for Cursor. Codex reads `AGENTS.md` itself.

### 5.2 Rules alone are a request, so four things back them

An agent that is not ours can ignore `AGENTS.md` and edit files. The promise Naive makes is therefore stated in layers.

```mermaid
flowchart TB
  A["Any agent in the folder"] --> R{"Writes through Naive's MCP server or CLI?"}
  R -->|yes| G["Router gate: schema, decision rights, reach, provenance"]
  R -->|no| H{"Harness settings installed?"}
  H -->|yes| X["Direct edit to .naive/ is denied"]
  H -->|no| E["File changes on disk"]
  E --> W["naive watch: unattributed change filed as keep or undo decision"]
  G --> P["naive sync push"]
  W --> P
  P --> S["Hosted store runs every change through its own router"]
```

1. **The router gate, locally.** Every write through the MCP server or the CLI meets the schema, the gate, decision rights, agent reach and provenance, with no hosted service. Built.
2. **Harness settings that deny direct edits.** `naive sandbox claude-code` prints an Edit deny rule and a sandbox `denyWrite` for every place that holds a record, and allows the Naive MCP server; Codex gets a read-only sandbox. Built, but nothing installs it. The plugin installs it into `.claude/settings.json` at setup.
3. **`naive watch`.** It finds every record whose bytes no provenance line explains and files one decision per change, keep or undo, for a person. Built.
4. **The hosted store.** On push the host writes every accepted change through its own router, so an edit that breaks a rule cannot enter the business. This is the guarantee. Not built.

So rules are visible locally, enforced through Naive's MCP server, and guaranteed at the hosted store.

## 6. How hosted agents reach models

Naive names no model vendor and holds no key (AGENT_STACK_2026-12-01.md, sections 4 and 14). Hosted workers reach models through one model port with two adapters. The port is the host's, beside the `judge` and `agent` hooks.

```mermaid
flowchart LR
  W["Hosted worker"] --> P["Model port"]
  P --> A1["Our gateway (default)"]
  P --> A2["Your provider keys"]
  A1 --> J["Jev judge sites on"]
  A2 --> J2["Jev: add-on, or rules only"]
```

| | Our gateway (recommended) | Your own keys |
|---|---|---|
| Who holds the key | We do, at our Vercel AI Gateway | The customer, stored once in the host's secret store; never in the folder, never shown to an agent |
| Who pays the model | Metered on the customer's plan | The customer pays the provider |
| Jev | On: lints, routing, write checks and triage read meaning | Ours either way: sold as an add-on, or each judge site says "not asked" and falls back to its rule, as it does today with no judge |
| What the customer does | Signs in | Adds keys, then signs in |

Vercel's AI Gateway can itself take a customer's provider keys, so both adapters may be one gateway with two credential modes. Confirm that before building the port.

A person's interactive agent in their own harness is outside the port. It runs on their own subscription and reaches Naive through the MCP server.

## 7. Each pushback and its answer

| Pushback | Answer |
|---|---|
| A hidden folder hides the rules, so outside agents follow none | Rules stay in visible `AGENTS.md` files and in the harness folders each tool reads (5.1) |
| Rules in a file are only a request | Four layers back them, and the hosted store is the guarantee (5.2) |
| Readable pages drift from the records when a person edits them | Read-back turns each edit into a recorded write, and refuses with a decision what it cannot place (section 4.2) |
| Filing records under function folders makes a record's place depend on what it says | Shape B keeps records at their routes and renders the function folders (section 4.1) |
| Decisions by function lose the one list of what needs the person | The list stays, as a view (section 4) |
| A decision may belong to no single function | It goes under Strategy |
| Moving an existing project into the folder breaks its worktrees, links and processes | It stays where it is and is linked, unless the person asks for `naive port` |

## 8. Open questions for Torian

1. The folder's name and owner. Is it a Mentura folder or Naive's business folder? This decides where the plugin and the host each live.
2. Who holds the keys. Our gateway by default with the customer's keys allowed, as proposed, or our gateway only at first.
3. Jev with the customer's keys. It may be an add-on, included, or off with rule fallback.
4. Where importing runs. It runs on the person's own model in their harness (works today) or as a hosted worker (needs the host).

## 9. Build plan, when Torian says go

One item per pull request, against main.

| # | Item | Verifier |
|---|---|---|
| 1 | The layout that puts the whole store under `.naive/`, with `business.json` merging `venture.json` and `naive.config.json` | every logical path resolves under the new layout and back; the example ventures check clean after `naive upgrade --layout`; `syncablePaths` lists the same paths before and after |
| 2 | The business folder renderer, from the Obsidian mirror: function folders in plain names, pages first, decisions under their function, Strategy by default | the coaching example renders every function it runs; each open decision appears once, under the function the decision queue gives it |
| 3 | `naive new` writes the new layout with `AGENTS.md`, `.claude/` and `.cursor/rules/`, and installs the `naive sandbox` settings | a direct Edit to `.naive/` is denied in Claude Code; `mentura adapters verify` passes |
| 4 | Read-back of page edits on `naive watch` and before `naive sync push` | an edit to a page becomes a provenance line in the person's name; an edit read-back cannot place becomes a decision |
| 5 | Agent tooling (section 3.2): the `tooling` field on roles and function modules, its checks, the brief, and the plugin listing and subagents generated from it | every role and function agent names its required and preferred tooling by cluster; the listing and subagent files regenerate with no hand edits |
| 6 | The model port with its two adapters, after the open questions are answered | a hosted worker runs on each adapter; no key appears in the folder or a provenance line |
| 7 | Function agent as a role: `products-agent` and the other twelve as role records, the lead roles folded in, `functionAgent` reading them | `naive graph --role products-agent` shows its workflows, records and document kinds; the brief is unchanged byte for byte |
| 8 | Permission configuration per role (section 3.4), merging write reach, decision rights, grants and tooling; decision matrices emptied of rights | `check-delegation.ts` refuses a record wider than the delegation; the router's reach and decision rulings are the same on the example ventures before and after |
| 9 | Decision and document as kinds on the venture graph machine, with the `binds` edge | `node scripts/graph-lean.ts --check` passes with both tables; editing a bound record marks the document rung stale |

The hosted store, tenants, the hosted runner, the hosted MCP server and billing are the host's (HOSTED_WORKING_COPY_2026-11-07.md) and are not in this plan.

## 10. Statecharts, checked with TLC

Every object this spec names is drawn here as a statechart. Each one is a TLA+ model that TLC checked, drawn by pstack's `statechart` tool (pstack 0.15.51, TLA+ tools 1.8.0). The models, their views and the charts are in [statecharts/plugin-setup/](statecharts/plugin-setup/). To redraw one, run `TLA2TOOLS=<tla2tools.jar> <pstack>/skills/statechart/scripts/statechart <Model>.tla --config <Model>.cfg --view view.mjs --out <new folder>` from its folder.

Each chart hides only the steps that leave the state as it is, such as an agent adding a candidate or a worker writing. Every rule listed held, and no state is unreachable or stuck.

One finding from the worked path. The model lets the roadmap be approved, and its page built, while the version scope is still only proposed. Committing the scope later then makes the roadmap stale, so the work is done twice. A roadmap section that binds a version scope should require the scope committed (the EE-217 `requires` shape) before the agent drafts it.

### The plugin front door, from install to hosted work

Rules checked: `ImportNeedsPerson`.

```mermaid
---
title: "Plugin setup, from install to hosted work"
---
stateDiagram-v2
  s0: Plugin not installed
  s1: Installed
  s2: Existing project read, migrate decisions open
  s3: Business folder ready
  s4: Linked to the host
  s5: Hosted worker running
  [*] --> s0
  s0 --> s1: a person installs the plugin
  s1 --> s3: naive new scaffolds the folder [new project]
  s1 --> s2: agents read the project into records [existing project]
  s2 --> s3: a person decides the migrate decisions
  s3 --> s4: a person links to the host
  s4 --> s5: a hosted worker runs a workflow
  s5 --> s4: the package syncs back
```

### Role

Rules checked: `DurableNeedsPerson`, `RetiredStays`.

```mermaid
---
title: "Role (products-agent and every other role)"
---
stateDiagram-v2
  s0: Durable
  s1: Proposed
  s2: Retired
  s3: Temporary, one business
  [*] --> s0
  [*] --> s1
  s0 --> s2: a person retires it
  s1 --> s2: a person drops the proposal
  s1 --> s3: a lead or person adopts it for this business
  s3 --> s2: a person retires it
  s3 --> s0: a person accepts the promote decision
```

### Permission configuration

Rules checked: `WithinCeiling`, `OnlyWhatWasGranted`.

```mermaid
---
title: "Permission configuration (one per role, owned by IT)"
---
stateDiagram-v2
  s0: Drafted
  s1: Active
  s2: Superseded
  s3: Widening asked, decision open
  [*] --> s0
  s0 --> s1: a person activates it [within the delegation ceiling]
  s1 --> s2: a new version replaces it
  s1 --> s3: IT asks to widen it (security-loosening decision)
  s3 --> s1: a person denies or a person allows
```

### Digital worker (built)

Rules checked: `ActiveNeedsPerson`.

```mermaid
---
title: "Digital worker (built)"
---
stateDiagram-v2
  s0: Proposed
  s1: Active, writes inside its permission
  s2: Ended
  s3: Suspended
  [*] --> s0
  s0 --> s1: a person activates it
  s0 --> s2: it ends or expires
  s1 --> s2: it ends or expires
  s1 --> s3: it is suspended
  s3 --> s1: a person resumes it
  s3 --> s2: it ends or expires
```

### Function workflow

Rules checked: `RunsOnlyWhenAllowed`.

```mermaid
---
title: "Function workflow (for example the weekly product review)"
---
stateDiagram-v2
  s0: Idle
  s1: Blocked on prerequisites
  s2: Due
  s3: Running
  s4: Failed
  [*] --> s0
  s0 --> s1: its schedule, event or request fires
  s0 --> s2: its schedule, event or request fires
  s1 --> s2: the records it needs go live
  s2 --> s3: an active worker starts it
  s3 --> s4: the run fails
  s3 --> s0: the run's proof verifies
  s4 --> s2: a person says start again
```

### Record

Rules checked: `LiveHasAuthority`.

```mermaid
---
title: "Record (for example a version scope)"
---
stateDiagram-v2
  s0: Not written
  s1: Held draft, waits for a person
  s2: Live
  s3: Stale
  s4: Superseded
  [*] --> s0
  s0 --> s1: an agent writes and the gate holds it
  s0 --> s2: an agent writes and the gate passes it or a person writes it
  s1 --> s0: a person rejects the draft
  s1 --> s2: a person accepts the draft
  s2 --> s1: an agent writes and the gate holds it
  s2 --> s3: its freshness lapses or a source changes
  s2 --> s4: a newer record replaces it
  s3 --> s2: an agent writes and the gate passes it or it is revalidated or a person writes it
  s3 --> s1: an agent writes and the gate holds it
```

### Decision

Rules checked: `OnlyPersonDecides`.

```mermaid
---
title: "Decision"
---
stateDiagram-v2
  s0: Open
  s1: Withdrawn
  s2: Decided
  [*] --> s0
  s0 --> s1: a person withdraws it
  s0 --> s2: a person picks an option
  s2 --> s0: a person reopens it [Discovery or Validation] or a person reopens it with an override and a reason [past Validation]
```

### Document, by rung

Rules checked: `LadderHolds`, `PublishedNeedsDecision`.

```mermaid
---
title: "Document (for example the product roadmap), by rung"
---
stateDiagram-v2
  direction LR
  state "At the same time" as all {
    state "Reading copy" as r0 {
      s0: Missing
      s1: Drafted
      s2: Approved
      s3: Stale
      [*] --> s0
      s0 --> s1: the agent drafts it from records
      s1 --> s2: a person approves it
      s2 --> s3: a record it binds changes
      s3 --> s1: the agent drafts it from records
    }
    --
    state "Live page" as r1 {
      s4: Missing
      s5: Drafted
      s6: Approved
      s7: Stale
      s8: Published
      [*] --> s4
      s4 --> s5: the agent builds the live page [when Approved]
      s5 --> s6: a person approves the page
      s5 --> s7: a record it binds changes
      s6 --> s7: a record it binds changes
      s6 --> s8: it publishes [public-commitment decided]
      s7 --> s5: the agent builds the live page [when Approved]
      s8 --> s7: a record it binds changes
    }
  }
```

### Connection (agent tooling)

Rules checked: `UsedOnlyWhenConnected`.

```mermaid
---
title: "Connection (a tool an agent requires or prefers)"
---
stateDiagram-v2
  s0: Declared by the agent, not filled
  s1: Connected
  s2: Failing
  s3: Revoked
  [*] --> s0
  s0 --> s1: a person connects a tool for it
  s1 --> s2: calls to it fail
  s1 --> s3: a person revokes it
  s2 --> s1: calls succeed again
  s2 --> s3: a person revokes it
```

### Model access

Rules checked: `NoConsentWithoutAccess`.

```mermaid
---
title: "Model access for hosted agents"
---
stateDiagram-v2
  s0: Not set
  s1: Our gateway
  s2: Business's own key
  s3: Failing
  [*] --> s0
  s0 --> s1: a person picks our gateway
  s0 --> s2: a person adds their own key
  s1 --> s2: a person adds their own key
  s1 --> s3: model calls fail
  s2 --> s0: a person revokes the key
  s2 --> s3: model calls fail
  s3 --> s0: a person revokes the key
  s3 --> s1: calls succeed on the gateway
```

### Sync link

Rules checked: `PushOnlyWhenNothingMissing`.

```mermaid
---
title: "Sync link of a working copy"
---
stateDiagram-v2
  s0: Not linked
  s1: In step
  s2: Local changes to push
  s3: Store changes to pull
  s4: Both changed
  s5: Conflict, decision open
  [*] --> s0
  s0 --> s1: a person links it (device sign-in)
  s1 --> s0: a person unlinks it
  s1 --> s2: someone edits locally
  s1 --> s3: the store changes
  s2 --> s1: push
  s2 --> s4: the store changes
  s3 --> s1: pull
  s3 --> s4: someone edits locally
  s4 --> s2: pull merges cleanly
  s4 --> s5: pull finds a same-field conflict
  s5 --> s2: a person decides the conflict
```

### Worked path: weekly review to a public product roadmap

Rules checked: `CommittedNeedsDecision`, `PublishedNeedsAll`, `PageNeedsApprovedCopy`.

```mermaid
---
title: "Worked path: weekly review to a public product roadmap"
---
stateDiagram-v2
  s0: Worker proposed
  s1: Worker active
  s2: Scope proposed, decision open, no roadmap
  s3: Scope committed, no roadmap
  s4: Scope proposed, decision open, roadmap drafted
  s5: Scope committed, roadmap drafted
  s6: Scope committed, roadmap stale
  s7: Scope proposed, decision open, roadmap approved
  s8: Scope committed, roadmap approved
  s9: Page drafted, public-commitment decision open
  s10: Page drafted, public commitment decided
  s11: Roadmap published
  [*] --> s0
  s0 --> s1: a person activates the products worker
  s1 --> s2: the weekly review proposes a version scope
  s2 --> s3: a person commits the scope
  s2 --> s4: the agent drafts the roadmap from records
  s3 --> s5: the agent drafts the roadmap from records
  s4 --> s6: a person commits the scope
  s4 --> s7: a person approves the roadmap
  s5 --> s8: a person approves the roadmap
  s6 --> s5: the agent drafts the roadmap from records
  s7 --> s6: a person commits the scope
  s7 --> s9: the agent builds the roadmap page
  s8 --> s9: the agent builds the roadmap page
  s9 --> s10: a person decides the public commitment
  s9 --> s6: a person commits the scope
  s10 --> s6: a person commits the scope
  s10 --> s11: it publishes
  s8 --> s10: the agent builds the roadmap page
```

## Sources

- `.claude-plugin/plugin.json`; `packages/naive/src/interfaces/skills/naive-create/` and `naive-setup/`.
- `packages/naive/src/core/venture-paths.ts`; `packages/naive/src/engine/init-venture.ts`.
- `docs/design/HOSTED_WORKING_COPY_2026-11-07.md`; `docs/design/AGENT_STACK_2026-12-01.md`, sections 4, 6, 12 and 14.
- AGENTS.md: `naive sync`, `naive migrate`, `naive port`, `naive sandbox`, `naive watch`, `naive obsidian --read`, the judge hook, EE-225 and EE-227.
