# Naive across the agent stack

Status: proposed, for Torian. Written 2026-12-01 from the project thread "Think through OpenShell and NVIDIA's agent layers". Discussion and design only: nothing here is built, and no step below starts until Torian says so.

## 1. Why

Torian, 2026-12-01: "we need to understand this stack and our place in it, and how we build for the other layers in the stack. if we dont build with an awareness of this stack, we will incidentally build a system that doesn't interact well with the other layers. we may also end up building the other layers unnecessarily."

And, the same afternoon: "Naive is the knowledge layer. I do believe that my ambition is to build across this entire stack. ... I shared open shell because im curious how we integrate. also, i believe our strategy should be to complement the labs like nvidia does, rather than try to replace them."

So this document settles three things:

1. What the stack is, in the words of the people who named it.
2. Where Naive sits in it, and the rule for building in the layers it does not own.
3. How Naive integrates with OpenShell, the runtime NVIDIA ships for the sandbox layer.

## 2. The stack as NVIDIA states it

At GTC Berlin 2026 Jensen Huang named five elements of an agent: "Models, sandbox, harness, knowledge, and tools. These are the five elements of an agent." The agentic AI session that followed restated them as five building blocks:

| Element | NVIDIA's words | Examples |
|---|---|---|
| Model | "perceives, reasons, and plans" | Claude, GPT, Grok, Nemotron, gpt-oss |
| Harness | "coordinates the work"; Huang's "exoskeleton", which holds memory and calls tools | Claude Code, Codex, Cursor, OpenCode, OpenClaw |
| Secure runtime (sandbox) | "controls what agents can access and execute" | OpenShell |
| Knowledge foundation | "gives the agent context from your company's structured and unstructured data" | retrieval services, data stores |
| Tools | "let the agent simulate, experiment, and act" | APIs, solvers, simulators, MCP servers |

This is not Huang's "five-layer cake" (energy, chips, infrastructure, models, applications). The cake describes the industry. It says nothing about how Naive is built, and this document leaves it out.

NVIDIA builds a piece in every one of the five: open models (Nemotron), harness libraries (the Agent Toolkit, integrated into open harnesses), a runtime (OpenShell, with Sentry on BlueField-4 as an optional hardware layer), retrieval (NeMo Retriever) and accelerated tools (CUDA-X). Each piece is open source or optional and plugs into a stack someone else assembled. None of them asks a customer to stop using Claude or Codex. Every piece raises demand for the one thing NVIDIA owns outright, its GPUs. That is what "complement the labs" means in practice.

## 3. Where Naive sits

Naive has four layers of its own (docs/design/TOP_DOWN_REORGANIZATION_2026-11-30.md): A the record store, B the framework, C the harnesses, D the agents. They map onto NVIDIA's five like this:

| NVIDIA element | Naive today | Our stance |
|---|---|---|
| Model | Nothing built. Agents run on the labs' models through `NAIVE_AGENT_CMD`; the judge seam calls a judge through `NAIVE_JUDGE_CMD` | Never build. Use any lab's model and open models |
| Harness | Layer C: the Claude Code, Codex and Cursor adapters (`packages/naive/src/interfaces/adapters/`), skills, hooks, the MCP server, the CLI | Plug in. Ship plugins, skills, hooks and adapters into existing harnesses. Never a parallel harness |
| Secure runtime | Hosted mode (`packages/naive/src/core/runtime.ts`) and the recipe sandbox (`packages/naive/src/engine/recipes/sandbox.ts`) | Integrate. OpenShell or an equal does this; Naive tells it what each worker may do (section 6) |
| Knowledge foundation | Layer A: the version-controlled record store with provenance, as-of reads and the gate, plus the records and documents layer B defines | Own. This is the anchor |
| Tools | The MCP server and local API (Naive as a tool), connectors and connections (outside systems as tools) | Own Naive's own tool surface; integrate outside rails per the integrations rule |

Two refinements to "Naive is the knowledge layer":

1. **Naive is the structured, writable half of the knowledge foundation.** When NVIDIA says knowledge foundation, it mostly means retrieval: indexes and vectors over a company's documents. Naive is the system of record that retrieval reads from. It governs writes, keeps history and says who stood behind each fact. Naive does not build vector search; it exposes records cleanly (the record API, OpenAPI, MCP) so any retrieval service can index them.
2. **Naive also holds the layer NVIDIA leaves out.** The five elements describe one agent. A business is many workers and people: roles, teams, decision rights, phases, what work is due and who may do it. NVIDIA says only that "enterprises write the policies". Layer B is where those policies come from. Naive's roles are the classes and its digital workers the instances (G-041 in the vault), and every element below takes its instructions from there.

```mermaid
flowchart TB
  subgraph BUS[Business layer: Naive layer B]
    R[Roles, teams, decision rights, phases, workflows]
    W[Digital workers: role instances]
  end
  subgraph AGENT[One agent: NVIDIA's five elements]
    M[Model: the labs, open models]
    H[Harness: Claude Code, Codex, Cursor + Naive plugin]
    S[Secure runtime: OpenShell]
    K[Knowledge foundation: Naive record store, layer A + retrieval services]
    T[Tools: Naive MCP and API, connections to outside rails]
  end
  R --> W
  W -->|brief, skills, reach| H
  W -->|generated policy| S
  H --> M
  H -->|MCP or API, inside the policy| K
  H --> T
  S -. mediates every call .- H
```

## 4. The rule

This section was rewritten on 2026-12-07 (EE-307). The rule it replaced said Naive ships an interface to every layer it does not own and never builds a harness that competes with the labs' own.

**Naive owns a harness for business workflows; the labs' harnesses plug in for open-ended work.** Naive's harness is the workflow runner, agent sessions and a reasoning loop, built on Effect and the venture graph's machine, acting under the gate. Claude Code, Codex and the other harnesses stay first-class adapters through MCP and plugins, for open-ended work and for people at their own desk. Naive does not race the labs on general coding or browsing, and never builds a frontier model. The design is `HEADLESS_HARNESS_2026-12-07.md` in the project's design folder; none of the harness is built beyond the runner.

Why the earlier rule fell: its order rested on a discovery goal that was withdrawn on 2026-12-06; the labs sell harness SDKs so that others build harnesses on their models, so a harness complements them where a model would compete; and business-critical runs that depend on an outside harness run prompts and behaviour Naive cannot see, pin, test or model-check.

**Models.** A model is reached through the model port by one of three adapters: a person's or business's own API key, held by a gateway and never written into records; a lab's partner sign-in where one exists (Sign in with ChatGPT, since 2026-09-29); or Naive's own keys, only where Naive chooses to carry the cost. This replaces the 2026-11-06 rule that users run agents only on their own subscriptions. Anthropic does not allow Pro or Max sign-ins in third-party tools, and no lab's API key comes with a subscription. Whether early phases run hosted or local is settled by the cheaper-verified-outcomes bet (cost per verified outcome against a general harness on the same workflow), not assumed.

The three tests below still apply to work in a layer Naive does not own other than the harness:

1. It works with Claude Code, Codex and Grok unchanged, and with any model they run.
2. It is optional: a business that ignores it loses nothing it had.
3. It makes the anchor more useful: it brings work, records or people to the record store and the business layer.

## 5. What Naive already builds outside the anchor

An audit of the pieces that sit in another layer, with what to do with each.

| Piece | Layer | Keep, freeze or move |
|---|---|---|
| Harness adapters, skills, the citation Stop hook, the MCP server | Harness, tools | Keep. This is the plug-in shape the rule asks for |
| `naive agent run`, `naive workflow run`, `naive loop` | Harness | Keep as orchestration of business work: which workflow is due, which role runs it, what proves it ran. Each step is handed to the harness through `NAIVE_AGENT_CMD` today; since EE-307 Naive's own reasoning loop may run a step, as one adapter of the agent port (not built) |
| Worker memory (`operations/workers/<id>/memory.json`) | Harness | Keep only for what the business should remember about the worker's work. The agent's working memory and context compaction belong to the harness |
| Skill suggestion (`packages/naive/src/engine/agents/skill-suggest.ts`) | Harness | Freeze. Harnesses already pick skills from their descriptions; ours duplicates it. Keep it only for harnesses that load every skill at once, and revisit once the adapters say which those are |
| Model cascade (`packages/naive/src/engine/cascade.ts`) | Model routing | Freeze. Choosing a cheap or strong model per call is routing, which harnesses and model gateways (and OpenShell's inference routing) already do. Its per-field check is a judge site and may stay |
| Recipe sandbox | Secure runtime | Keep, narrow: it runs pure recipe code with no I/O. It is not a runtime for agents and must not become one |
| Hosted mode's `sandbox` hook | Secure runtime | Keep. Today it runs only a handoff's bash done-criterion. Section 6 adds the hook that runs agents |
| The judge seam | Model | Keep. It calls a judge as a command and names no vendor |

## 6. Integrating with OpenShell

### 6.1 What OpenShell is (version 0.1.11)

OpenShell is an Apache 2.0 runtime that sits under a harness. Facts from its documentation:

- Each agent runs in its own sandbox. Filesystem access is limited by Landlock and system calls by seccomp, and both are fixed at sandbox creation.
- The workload has no network of its own. Every connection goes through a supervisor outside the sandbox, which checks it against a declarative YAML policy (`version: 1`, with `filesystem_policy`, `process`, `network_policies` and `network_middlewares`). Network rules can change while the sandbox runs.
- Network rules can inspect requests: REST method and path, GraphQL operations, JSON-RPC methods, and MCP methods and tool names (`protocol: mcp`, over Streamable HTTP).
- Credentials live in **providers** at the gateway. The agent sees a placeholder; the supervisor adds the real credential only on a request to an endpoint the provider profile allows.
- When a request is blocked, the agent (or OpenShell itself) can propose a narrower network rule through the **policy advisor**. A proposal waits for a person by default (`openshell rule get <sandbox> --status pending`, then `openshell rule approve` or `openshell rule reject --reason`). Automatic approval is opt-in.
- The **policy prover** checks with an SMT solver that a policy grants nothing beyond a boundary policy (`openshell-prover check candidate.yaml --boundary boundary.yaml`), and checks each proposal for added risk.
- An **agent trace relay** forwards the agent's OpenTelemetry traces, tagged with the sandbox id, to an operator's collector.

### 6.2 The split of responsibility

| Question | Who answers |
|---|---|
| May this process open this file, make this system call, reach this host? | OpenShell |
| May this worker write this record, and does a person have to decide first? | Naive's router and gate |
| Which credential goes on this request? | OpenShell's providers |
| Which outside system may this worker act on, and which actions need a person? | Naive's connection records |
| What is the most this worker may ever do? | Naive's worker record, inside its role's and deployer's reach |

Neither replaces the other. OpenShell cannot tell a spend-money decision from a draft; Naive cannot stop a compromised process from sending a key to the wrong host.

### 6.3 What the integration gives Naive

1. **The router becomes enforced at run time.** Today "every write goes through the router" is held by checks and tests (`check-write-scope.ts`, `check-direct-writes.ts`). A worker in a sandbox gets no writable copy of the business folder at all, so the only way it can change a record is the API, and the API is the router.
2. **Signed identity.** Run proof says today that "signed identity is not built: a role and a session are declared through the environment". A worker in a sandbox cannot choose who it is: the supervisor adds the worker's token to every request to Naive's API, and the API reads the worker from the token.
3. **One approval queue.** A blocked request becomes a Naive decision, so a person approves record writes and network reach in one place.
4. **One ceiling, proven twice.** Naive proves in Lean that a worker's writes never widen (`packages/naive/lean/Naive/Workers.lean`). OpenShell's prover proves the generated policy stays inside a boundary. The boundary is generated from the same worker record.

### 6.4 Mapping a worker record to an OpenShell policy

One pure function, `policyFor(worker, role, connections, workspace)`, returns three things: the sandbox policy, the boundary policy and the provider attachments.

| Naive source | OpenShell output |
|---|---|
| `worker.writes` (globs over routes) | A `rest` network rule on Naive's API host: `GET` on the business's routes it may read, `PUT` only on `/ventures/<venture>/<route>` paths that match its writes. The router checks again on every write |
| The role's `reads` | `GET` rules for those routes only, where the role names them; otherwise read of the whole business |
| Naive's MCP tools, once served over Streamable HTTP | An `mcp` network rule allowing only the tools the role may call |
| The worker's model endpoint | An inference provider, so the model key never enters the sandbox |
| Each connection the worker's function owns: `access` scopes and `actions` | A provider profile per outside system, with read-only or read-write REST rules from its scopes. An action with an approval class gets no rule, so it can only happen through a Naive decision |
| Nothing | `filesystem_policy`: read-only system paths and a scratch folder; no business folder |
| The worker's role and sponsor | The boundary policy, the most any worker of that role may have in this business |
| `worker.id` | A Naive API token held as a provider credential, injected only on requests to Naive's API |

A connection may name `endpoints` (host, port, protocol), decided in EE-304. `providerProfiles` in `packages/naive/src/engine/runtime-providers.ts` turns the connections a function owns into provider profiles. Wiring those profiles into `policyFor` is not built.

### 6.5 The two statecharts

A worker's sandbox follows its statechart (`packages/naive/src/engine/agents/worker-state.ts`). Nothing new is added to the worker's states; the sandbox is a consequence of them.

```mermaid
stateDiagram-v2
  [*] --> proposed: deploy
  proposed --> active: a person activates / create sandbox from policyFor, prover checks boundary
  active --> suspended: suspend / stop sandbox (generation ends; tokens stop answering until resume)
  suspended --> active: a person resumes / delete the stopped sandbox, new generation, policy regenerated
  active --> ended: end or expire / tokens revoked, delete sandbox
  suspended --> ended: end or expire / delete sandbox
  proposed --> ended: end
  ended --> [*]
```

A policy proposal from OpenShell becomes a Naive decision, and only a person decides it.

```mermaid
stateDiagram-v2
  [*] --> blocked: worker request denied by supervisor
  blocked --> proposed: advisor proposal or OpenShell draft
  proposed --> decision_open: Naive files a sandbox decision for the worker, class from the target (spend-money, public-commitment, legal-or-terms, else reach)
  decision_open --> approved: a person decides allow / openshell rule approve, rule recorded on the worker
  decision_open --> rejected: a person decides deny / openshell rule reject with the reason
  rejected --> blocked: agent may propose narrower
  approved --> [*]
```

Automatic approval stays off. A rule a person approves widens network reach only; it never widens `worker.writes`, which only a new deployment can change.

### 6.6 System design

```mermaid
flowchart LR
  subgraph Host[Host: Mentura, or a laptop with OpenShell]
    GW[OpenShell gateway: providers, settings]
    SUP[Supervisor: policy check, credential injection]
    subgraph SB[Sandbox for one worker]
      HAR[Harness: Claude Code or Codex + Naive plugin]
    end
    API[Naive API: router, gate, provenance]
    RS[(Record store)]
    BR[Naive OpenShell bridge]
  end
  HAR -->|every call| SUP
  SUP -->|PUT and GET within rules, worker token added| API
  SUP -->|model calls, key added| MODEL[Model provider]
  SUP -->|scoped calls, key added| EXT[Outside systems]
  API --> RS
  BR -->|create, stop, delete sandbox; apply policy| GW
  BR -->|pending proposals| GW
  BR -->|decisions| API
  SUP -->|OpenTelemetry traces| API
```

The bridge is the only new component. It watches worker records and decisions and drives the OpenShell CLI or gateway. It lives behind a new host hook, `agent`, beside the existing `judge`, `site`, `trace`, `sandbox`, `git` and `sql`, so Naive names no vendor: OpenShell is one implementation of the hook, and a laptop without it keeps `NAIVE_AGENT_CMD`.

The trace relay lands in Naive's own traces (`naive trace append`), which already use OpenTelemetry's GenAI conventions, so a worker's run is recorded without the agent knowing where the collector is.

## 7. Gaps this exposes in Naive (not built)

1. Hosted mode has no hook that runs an agent. `NAIVE_AGENT_CMD` is ignored when hosted, and the `sandbox` hook only runs bash done-criteria.
2. The API trusts the `x-mentura-actor` header. It needs worker tokens and a token-to-worker lookup.
3. The MCP server speaks stdio only. Run inside a sandbox, it would read the business folder directly and skip the point of the sandbox. It needs Streamable HTTP, served outside the sandbox.
4. Connection records name scopes and, since EE-304, optional endpoints. `providerProfiles` turns those into provider profiles. Wiring them into `policyFor` is not built.
5. Roles do not yet list the routes they read in a form a policy can use.

## 8. Build plan, when Torian says go

Each step is one pull request, in this order. Apart from step 0, none starts before the 2027-01-31 goal is met unless a business on Naive needs it sooner.

0. Tier 0 and tier 1 for the folder (section 12): `naive watch` and generated harness configuration, plus the route-not-path lint (P5, P6). This one helps the first outside businesses directly, so it need not wait for the goal.
1. Worker tokens in the API, and the provenance line names the worker from the token (closes gap 2, useful with or without OpenShell).
2. `policyFor`, pure, with tests and the prover run in CI against a generated boundary (no OpenShell needed to test the mapping).
3. The `agent` host hook and the OpenShell bridge for create, stop and delete, driven by the worker statechart.
4. Proposals as decisions (section 6.5).
5. Streamable HTTP for the MCP server, and `mcp` rules in the policy.
6. `endpoints` on connections and provider profiles from them (EE-304). Wiring the profiles into `policyFor` is not built.
7. Stack-layer tags in `scripts/layers.json` and the check that keeps implementation out of the model, harness and runtime layers (P2).
8. The retrieval export: records as cited documents for any index (P4).

## 9. What we do not do

- Train or fine-tune a frontier model.
- Build a harness that competes with Claude Code, Codex, Cursor or Grok.
- Build a sandbox runtime. OpenShell, or another runtime behind the same hook, does that.
- Build vector search or a retrieval service.
- Turn on OpenShell's automatic approval for anything that touches credentials or records.

## 10. The six layers defined, and how Naive complements what already exists

Torian, 2026-12-01: "we do need to define each layer of the stack and how to complement every solution that exists." Each layer below has a definition, its boundary, the products in it today and what Naive does beside each kind. NVIDIA's five elements are layers 2 to 6; layer 1 is the one NVIDIA leaves to "enterprises". The product lists are as of 2026-12-01 and name categories with examples, not every vendor.

Two things cut across every layer and are listed after the six: identity and observability.

```mermaid
flowchart TB
  L1[1 Business layer: roles, decision rights, work, records of the business]
  L2[2 Model: reasons and plans]
  L3[3 Harness: runs the agent loop, memory, tool calls]
  L4[4 Secure runtime: isolates the agent, enforces policy, holds credentials]
  L5[5 Knowledge foundation: system of record + retrieval]
  L6[6 Tools: actions on outside systems]
  X[Cross-cutting: identity, observability]
  L1 -->|policy, briefs, reach| L3
  L1 -->|generated policy| L4
  L3 --> L2
  L3 --> L5
  L3 --> L6
  L4 -. mediates .- L3
  X -.- L1
  X -.- L4
```

### 10.1 Business layer (Naive owns it)

**Definition.** What the business is and how it works: its functions, roles and teams, who may decide what, which work is due, what proves it was done, and the records the business keeps about itself. In standard terms, the organizational model and its governance, the part of an enterprise resource planning (ERP) system that is not a rail.

**Boundary.** It decides who and what. It never runs an agent, calls a model or touches the network.

**Who is here.** ERP and operations suites (NetSuite, Odoo, Rippling), CRMs (Salesforce, HubSpot, Attio), workspaces with agents (Notion, Microsoft Copilot Studio, Salesforce Agentforce).

**How Naive complements.** This is the one layer where Naive competes, and it says so: a composable ERP on a version-controlled record store. It still complements each kind: it imports from and syncs with the suites a business already has (the integrations rule: build where the value is the data model, integrate where it is a regulated rail), and it exports its policies downward, to harnesses as briefs and to runtimes as sandbox policies, so the other layers obey the business without a Naive-specific runtime.

### 10.2 Model

**Definition.** The model that perceives, reasons and plans, served behind an API.

**Boundary.** Takes context in and gives tokens out. Holds no business state.

**Who is here.** Closed frontier models (Anthropic Claude, OpenAI GPT, xAI Grok, Google Gemini); open models (NVIDIA Nemotron, OpenAI gpt-oss, Meta Llama, Mistral, Qwen, DeepSeek); serving (Ollama, vLLM, NVIDIA NIM); routers (OpenRouter, LiteLLM).

**How Naive complements.** Naive never builds or tunes a model. It makes every model better at a business by handing it what it lacks: the schema of each record type, the layout a route gives before acting, the questions a judge step asks, and the records to cite. Models are reached only through commands (`NAIVE_AGENT_CMD`, `NAIVE_JUDGE_CMD`) or a host hook, so any model works and none is preferred.

### 10.3 Harness

**Definition.** The program that runs the agent loop: it builds the context, keeps working memory, calls tools, runs sub-agents and asks a person when unsure. Huang's "exoskeleton".

**Boundary.** It decides how a task is worked. It does not decide which tasks the business wants done or who may do them.

**Who is here.** Agent CLIs and IDEs (Claude Code, Codex, Cursor, Gemini CLI, GitHub Copilot CLI, OpenCode, OpenClaw); desktop and chat apps (Claude, ChatGPT, Grok); agent SDKs (Claude Agent SDK, OpenAI Agents SDK, NVIDIA's Agent Toolkit libraries, LangGraph).

**How Naive complements.** Naive is a plug-in to every harness: a plugin, skills, hooks, AGENTS.md and the MCP server, with one adapter per harness in `packages/naive/src/interfaces/adapters/` (Claude Code, Codex and Cursor today). Since EE-307 Naive also owns a harness for business workflows (section 4): the runner chooses which workflow is due and which role runs it, and a step goes either to an outside harness or to Naive's own reasoning loop, which is not built.

### 10.4 Secure runtime

**Definition.** What isolates an agent from everything it should not touch and enforces a policy on files, system calls, network and credentials, outside the agent's control.

**Boundary.** It enforces. It does not decide what the policy should be for a business.

**Who is here.** OpenShell; the harnesses' own sandboxes (Claude Code's sandbox and its standalone `@anthropic-ai/sandbox-runtime`, on Seatbelt for macOS and bubblewrap for Linux; Codex's sandbox modes, on Seatbelt for macOS and Landlock with seccomp for Linux); containers (Docker, Podman, dev containers); cloud sandboxes and microVMs (E2B, Daytona, Modal, Vercel Sandbox, Cloudflare Sandbox, Firecracker, gVisor); Kubernetes.

**How Naive complements.** Naive is the policy source for all of them and the enforcer for none. One pure function per runtime turns a worker record into that runtime's configuration: OpenShell YAML (section 6.4), the sandbox runtime's settings, Codex's `config.toml`, a container's mounts and network. They sit behind the one `agent` host hook (section 6.6).

### 10.5 Knowledge foundation

**Definition.** What gives an agent the business's context. It has two halves:
- the **system of record**, where facts are written, governed and kept with their history;
- **retrieval**, which indexes text and data so an agent finds the part it needs.

**Boundary.** The system of record decides what is true and who stood behind it. Retrieval decides what is relevant to a question.

**Who is here.** Systems of record (Notion, Airtable, Attio, Salesforce, QuickBooks, Xero, Google Drive, Obsidian); semantic layers and ontologies (Palantir Foundry's Ontology, NVIDIA's auto-ontology, dbt's MetricFlow, Cube, the Open Semantic Interchange spec); retrieval (NVIDIA NeMo Retriever, pgvector, Pinecone, Turbopuffer, LlamaIndex, Glean).

**How Naive complements.** Naive is the system of record for the business's own working knowledge: strategy, goals, decisions, roles, customers, products and their history. Beside each kind:
- **Other systems of record:** import and sync connectors, each with a connection record that says which system is authoritative for which fields.
- **Semantic layers:** an export of goal measures in the Open Semantic Interchange shape when a business with a warehouse needs it (held since 2026-11-28).
- **Retrieval:** an export that turns each record into retrieval-ready documents carrying the route, the field, provenance and freshness, so a retrieved chunk cites `route#field` and the citation check (`packages/naive/src/engine/citations.ts`) can verify it. Naive builds no index.

### 10.6 Tools

**Definition.** What lets an agent act on the world: APIs, services, simulators and solvers, today mostly offered as MCP servers.

**Boundary.** A tool does one thing when called. It does not decide whether it should be called.

**Who is here.** Vendors' own MCP servers; tool platforms (Composio, Zapier, Pipedream); regulated rails (Stripe, Ramp, Plaid, QuickBooks, Gusto, Avalara); NVIDIA's CUDA-X libraries for simulation and compute.

**How Naive complements.** Naive is itself a tool (its MCP server and API) and governs the others: a connection record says which outside system a worker may use, with which scopes, and which actions need a person's decision first (spend-money, public-commitment, legal-or-terms). A tool's result comes back as a record written through the router, with provenance.

### 10.7 Cross-cutting: identity and observability

**Identity.** Who is acting. Today identity providers (Okta, Microsoft Entra, Google) know people; few know agents. Naive knows both: people in `people/people.json`, digital workers in their worker records. It complements an identity provider by signing people in through it and by issuing worker tokens itself (section 6.3), which a runtime's credential store then holds.

**Observability.** What happened. OpenTelemetry's GenAI conventions are the standard; Langfuse, LangSmith and Arize Phoenix read them. Naive already writes its traces in that shape (`naive trace append`) and joins them to provenance, so it complements each by exporting spans in the standard, never by adopting a vendor's SDK.

## 11. Each pushback and its solution

Every pushback raised in the thread, with what solves it and where the solution lands.

| # | Pushback | Solution | Lands in |
|---|---|---|---|
| P1 | NVIDIA's five elements describe one agent; a business is many | Name the business layer as layer 1 and make its only outputs policies the other layers read: briefs for harnesses, generated policies for runtimes, connection rules for tools | Section 10.1; this doc |
| P2 | Naive already builds pieces of other layers (agent loop, skill suggestion, model cascade) | The rule in section 4, the audit in section 5, and a check so it holds: tag every source file in `scripts/layers.json` with its stack layer, and fail a file tagged model, harness or runtime that is not under `interfaces/` (an adapter or plug-in) and not listed with a reason | Build step 7 |
| P3 | Building across the stack before the anchor has won spreads the work too thin | A piece outside the anchor is built only when a business on Naive needs it, recorded as a decision that names the business and the need. The OpenShell steps carry that trigger | Section 4; section 8 |
| P4 | "Knowledge foundation" usually means retrieval, which Naive should not build | Naive is the system of record half; a retrieval export gives any index records as cited documents | Section 10.5; build step 8 |
| P5 | On a laptop the gate only detects a direct write after the fact | Tiers (section 12): generated harness configuration that denies agents direct writes, a watcher that turns any unattributed change into a decision at once, and a sandbox for unattended work | Section 12; build step 0 |
| P6 | The folder layout is not an API | Every adapter, skill and integration reaches records by route (MCP, the API), never by path; a lint on skills and adapters flags a hard-coded record path; people keep the Obsidian mirror, which is generated from routes | Build step 0 |
| P7 | Docker alone means building the runtime layer ourselves | Use Docker or Podman only as a compute driver underneath OpenShell or a harness sandbox. Naive writes configuration; it never orchestrates containers | Section 12 |
| P8 | OpenShell needs a Linux VM on a Mac and is at version 0.1 | The interactive laptop tier uses the harness's own sandbox, which runs natively on macOS. OpenShell is the unattended tier. Pin its version, and test `policyFor` in CI with the standalone `openshell-prover`, which needs no gateway or VM | Section 12; build step 2 |
| P9 | A laptop sleeps, so unattended workers there are unreliable | Locally a worker runs and exits; workflow runs are durable (`durable.engine`), so a run cut off resumes without repeating finished steps. Always-on work runs on a host: Mentura, or a small server with OpenShell | Section 12 |
| P10 | The MCP server speaks stdio, so it runs inside the agent's process with the folder's permissions | Add a Streamable HTTP transport served by `naive api` outside the sandbox; keep stdio for the interactive laptop tier | Build step 5 |
| P11 | The API trusts an actor header the agent sets | Worker tokens, issued by Naive, held by the runtime's credential store, read by the API | Build step 1 |
| P12 | Connection records name scopes but no hosts, so no network rule can be generated | Add `endpoints` (host, port, protocol) to connections, by its own decision. Built as EE-304. The join into `policyFor` is not built | Build step 6 |

## 12. The local file system and its sandbox tiers

The folder is one storage backend of the knowledge layer (the filesystem connector), not the layer itself. The layer is the records, their schemas, the router and gate, and the history in `provenance.jsonl` and the blob store. The hosted store is another backend, and `naive sync` moves records between them.

One rule for the folder:
- **Anyone may read it.** Agents grep and read files; that is fast and harness-native.
- **A person may write it.** Editing in Obsidian or an editor is a feature. Naive adopts the edit through the Obsidian read-back or a baseline.
- **An agent writes only through the router.** Each tier below makes that true more strongly.

| Tier | When | How agents are held to the router | What runs it |
|---|---|---|---|
| 0 Detect | Always, every business | A watcher (`naive watch`, not built) compares each changed record with its last provenance line. A change no provenance line explains files a decision at once: adopt it as a named person's edit, or restore the last version from the blob store | Naive alone |
| 1 Deny | A person working with an agent on a laptop | Naive generates the harness's own configuration from the worker record: Claude Code permission rules that deny edits to record paths, and its sandbox with the business folder outside the writable roots; Codex in workspace-write mode with the same roots; the Naive MCP server allowed. Writes then go through MCP | The harness's sandbox, native on macOS and Linux |
| 2 Isolate | A worker running unattended on a laptop or a small server | OpenShell, with Docker or Podman as its compute driver: no writable business folder, the Naive API as the only write path, credentials held by the gateway (section 6) | OpenShell, in a Linux VM on a Mac |
| 3 Host | Always-on workers for a business | OpenShell on Kubernetes in Mentura, the same policy | Mentura |

```mermaid
stateDiagram-v2
  [*] --> changed: a record file changes
  changed --> attributed: its bytes match a provenance line
  changed --> unattributed: no provenance line explains it
  unattributed --> decision_open: Naive files an adopt-or-restore decision
  decision_open --> adopted: a person adopts it as their edit / baseline line in their name
  decision_open --> restored: a person restores / last blob written back through the router
  attributed --> [*]
  adopted --> [*]
  restored --> [*]
```

The tier is chosen per worker by how unattended it is, never by the business's size, and a business can run all four at once.

## 13. Open questions for Torian

1. Freeze skill suggestion and the model cascade, as section 5 proposes?
2. Should the OpenShell integration wait for the 2027-01-31 goal, or do the worker tokens (step 1) go ahead now because they close a gap on their own?
3. Should step 0 (the folder watcher and generated harness configuration) go ahead now for the first outside businesses?
4. Is Mentura, as the hosted stack, where OpenShell runs first, or should a founder be able to run their own workers under OpenShell on a laptop?

## 14. Ports and adapters (decided 2026-12-05)

Torian, 2026-12-05, asked whether the other layers should be defined as plugins and whether all of them are reached through the API, the CLI or MCP. The answer he accepted: define each layer Naive does not own as a port, and each product that fills it as an adapter, the terms of hexagonal architecture (Cockburn, "Hexagonal Architecture", 2005). A plugin runs inside the host. Here the other layer is someone else's product, and Naive only declares what it needs from it.

The rule has two directions.

- **In: one router.** Every other layer reaches the business layer and the knowledge layer through the CLI, the MCP server or the HTTP API, and all three run over `packages/naive/src/router/router.ts`, so every write meets the gate, reach and provenance. This holds today.
- **Out: one port per layer.** Naive reaches each other layer through a port with a written contract. The adapter speaks whatever that product already speaks, so no layer learns Naive to work with it.

```mermaid
flowchart LR
  subgraph IN[Inbound: CLI, MCP, HTTP API]
    H1[Harnesses] --> R
    W1[Workers and people] --> R
  end
  R[Router: gate, reach, provenance] --> B[Business layer and knowledge layer]
  B --> PM[Model port]
  B --> PH[Harness port]
  B --> PR[Runtime port]
  B --> PT[Tools port]
  PM --> AM[Adapter: judge or agent command]
  PH --> AH[Adapter: Claude Code, Codex files]
  PR --> AR[Adapter: OpenShell CLI]
  PT --> AT[Adapter: tool HTTP or MCP endpoint]
```

What each port is today, and what it lacks:

| Layer | Port today | Adapter today | Not built |
|---|---|---|---|
| Model | the `judge` host hook and `NAIVE_AGENT_CMD` | a command on the laptop, a host function when hosted | one written contract for both; the model cascade stays frozen (section 5) |
| Harness | the adapter files in `packages/naive/src/interfaces/adapters/` | Claude Code and Codex: skills, hooks, MCP settings | installing Codex's settings, a machine-level file (`naive sandbox claude-code --install` installs Claude Code's) |
| Runtime | the `agent` host hook in `packages/naive/src/core/runtime.ts` | OpenShell through its CLI (`packages/naive/src/engine/agents/openshell-bridge.ts`) | none required: a sandbox is optional per worker |
| Tools | connection records with endpoints, and `registerConnector` in `packages/naive/src/store/connectors/index.ts` | each tool's own HTTP or MCP endpoint | provider profiles joined into `policyFor` |

The direction this sets for later work:

1. Every port is registered one way, with `registerHook` in `packages/naive/src/core/runtime.ts`. An environment command such as `NAIVE_JUDGE_CMD` becomes the laptop default for that hook rather than a second mechanism. Not built.
2. Each port gets a contract in its README: what Naive sends, what it expects back, and how it fails closed when no adapter is registered. Not built.
3. A new piece of work in another layer is an adapter behind an existing port, or a new port with a contract, and it still passes the three tests of section 4.

## Runtime view

How a digital worker runs in a sandbox, step by step, and what happens when a step fails.
Laptop means a builder's machine with OpenShell.
Hosted means Mentura's servers.
Each scenario says what is built and what is not.

### State model checked first

The worker's status, its token and its sandbox were modelled in TLA+ before this section was written (`docs/design/models/hosted-worker/Worker.tla`).
The bridge runs only when someone runs `naive workers sandbox sync`, so the model lets the status move first and the sandbox follow later, one pending action at a time.
TLC checked four rules: a token stays unrevoked only until the worker ends, every sandbox OpenShell holds is one the bridge logged, at most one sandbox runs, and once the worker has ended and sync has caught up no sandbox is left.

On the code as it was, TLC broke the last three:

1. A create that fails halfway (3 steps): a person activates the worker, and sync runs `openshell sandbox create`, which succeeds, then `openshell policy apply`, which fails. The hook threw, the bridge logged nothing, and the sandbox kept running. The next sync made a second one beside it, and an end later deleted only the second.
2. Resume (9 steps, `Resume.cfg`): a person activates the worker, suspends it, resumes it and ends it, and sync runs after each. Sync creates generation 1, stops it, creates generation 2 and deletes generation 2. Generation 1 stays stopped at OpenShell for good, because the bridge's view holds only the newest sandbox id.

```mermaid
stateDiagram-v2
  direction LR
  [*] --> none: deploy, then a person activates
  none --> running: sync creates generation 1
  running --> stopped: suspend, sync stops it
  stopped --> both: resume, sync creates generation 2
  both --> leftover: end, sync deletes generation 2
  leftover: generation 1 still stopped (broke the rule)
```

The fixes: the OpenShell hook deletes the sandbox it made before it reports a failure, and a resume deletes the stopped sandbox it replaces before it creates the next generation, under its own log key, so a create that then fails is still pending on the next sync.
With both, TLC finds no broken rule (`Fixed.cfg`, which sets `CleanupRule` to `resume`, 295 distinct states; `Worker.cfg` and `Resume.cfg` set it to `current`, the code before the fix).
The model does not cover a crash between a create that succeeded and the line the bridge then logs, which can still leave a sandbox the bridge does not know about.
`packages/naive/src/engine/agents/openshell-bridge-test.ts` replays both paths: each fails on the old code and passes on the new.

### 1. Deploy, activate and hand over a token

Trigger: an agent or a person deploys a worker for a task.
Authority: only a person activates, and only a person issues a token.

```mermaid
sequenceDiagram
  autonumber
  actor P as Person
  participant L as Lead or function agent
  box Laptop or Hosted
    participant N as naive workers
    participant R as Router and gate
    participant B as Bridge (sandbox sync)
    participant T as Token store (.naive/worker-tokens.json)
  end
  box Outside
    participant O as OpenShell
  end
  L->>N: deploy <role> --sponsor <person>
  N->>R: write operations/workers/<id>.json, status proposed
  P->>N: activate <id> --by <person>
  N->>R: status active (an agent's activate is refused)
  P->>N: token <id> --by <person>
  N->>T: keep the sha256, print the token once
  P->>B: sandbox sync --api <host:port>
  B->>B: policyFor(worker), refused if wider than its role
  B->>O: openshell-prover check --boundary (when installed)
  B->>O: sandbox create, policy apply, provider attach worker-token
  alt a step after create fails
    B->>O: sandbox delete <id>
    B-->>P: error, nothing logged, the next sync tries again
  else all succeed
    B->>B: append create to .naive/sandboxes.jsonl
  end
```

End state: one sandbox running, its policy no wider than the worker's role, and the worker token held by the person who gives it to the sandbox's provider.
Built: all of it on a laptop.
Not built: the person handing the token to OpenShell is a manual step, and hosted sync refuses (scenario 5).

### 2. The worker writes, and a write is refused

Trigger: the harness inside the sandbox calls the Naive API.

```mermaid
sequenceDiagram
  autonumber
  box Sandbox
    participant H as Harness and Naive plugin
    participant S as OpenShell supervisor
  end
  box Laptop or Hosted
    participant A as Naive API
    participant R as Router and gate
    participant V as Provenance
  end
  H->>S: PUT /ventures/<v>/<route>
  S->>S: allowed by the policy? (PUT only on worker.writes)
  S->>A: same call, Authorization Bearer <token> added
  A->>A: token not revoked, worker active and unexpired
  alt token no longer answers
    A-->>H: 401
  else route outside the worker's writes
    A->>R: write
    R-->>H: refused, rule worker-reach
  else allowed
    A->>R: write as the worker
    R->>R: schema, gate (an agent's write may be held as a draft)
    R->>V: provenance line with agent.token
    A-->>H: 200
  end
```

Built: tokens, the 401, worker-reach and the provenance line.
Not built: `naive api --require-token` is off unless passed, so without it the API still takes the `x-mentura-actor` header.

### 3. Suspend and resume

Trigger: the deployer, the worker or a person suspends; only a person resumes.

```mermaid
sequenceDiagram
  autonumber
  actor P as Person
  participant N as naive workers
  participant A as Naive API
  participant B as Bridge
  participant O as OpenShell
  P->>N: suspend <id>
  Note over A: the token stops answering at once (worker not active)
  P->>B: sandbox sync
  B->>O: sandbox stop generation 1
  P->>N: resume <id> --by <person>
  Note over A: the same token answers again
  P->>B: sandbox sync
  B->>O: sandbox delete generation 1
  B->>O: sandbox create generation 2, policy regenerated
```

Suspend does not revoke tokens, so a resumed worker needs no new one.
Between a status change and the next sync, the sandbox keeps running as it was, though its API calls are refused.
Built: all of it.
Not built: sync on every status change.

### 4. End or expire

Trigger: someone ends the worker, or `naive workers expire` finds its expiry passed.

```mermaid
sequenceDiagram
  autonumber
  participant N as naive workers
  participant T as Token store
  participant B as Bridge
  participant O as OpenShell
  N->>N: status ended (absorbing)
  N->>T: revoke every token of the worker
  B->>O: sandbox delete (at the next sync)
```

End state: no token answers and, after sync, no sandbox is left.
A gap the model names: until sync runs, the sandbox can still reach the model endpoint and any host a person approved, though not the Naive API.

### 5. Hosted today

```mermaid
sequenceDiagram
  autonumber
  participant M as Mentura host
  participant B as Bridge
  M->>B: sandbox sync with NAIVE_RUNTIME=hosted
  B->>B: hostHook("agent")
  B-->>M: missingHook refusal, nothing created
```

Mentura registers only the `judge` hook (`packages/platform/integrations/typesafe-judge.ts` in tchjhnsn/mentura3), so a hosted worker run is refused today.
Not built: an `agent` hook on Mentura, and the checkout and commit around a hosted sync, which `HOSTED_WORKING_COPY_2026-11-07.md` describes for other commands.

## Sources

- Alistair Cockburn, "Hexagonal Architecture" (2005): https://alistair.cockburn.us/hexagonal-architecture/
- Claude Code sandboxing: https://code.claude.com/docs/en/sandboxing
- Codex sandboxing: https://developers.openai.com/codex/concepts/sandboxing

- GTC Berlin 2026 keynote transcript: https://www.nvidia.com/assets/nvod/md/gtcberlin26-sb61112.md
- "Agentic AI in Production" session transcript: https://www.nvidia.com/assets/nvod/md/gtcberlin26-sb61091.md
- OpenShell overview: https://docs.nvidia.com/openshell/about/overview
- OpenShell architecture: https://docs.nvidia.com/openshell/about/architecture
- Sandbox policies: https://docs.nvidia.com/openshell/how-it-works/policies/overview
- Network rules, including MCP: https://docs.nvidia.com/openshell/how-it-works/policies/network-rules
- Policy advisor: https://docs.nvidia.com/openshell/how-it-works/policies/advisor
- Policy prover: https://docs.nvidia.com/openshell/how-it-works/policies/prover
- Providers: https://docs.nvidia.com/openshell/how-it-works/providers/overview
- "Add Runtime Controls to AI Agents with NVIDIA OpenShell": https://developer.nvidia.com/blog/add-runtime-controls-to-ai-agents-with-nvidia-openshell
