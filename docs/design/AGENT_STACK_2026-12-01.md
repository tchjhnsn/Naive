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

**For every layer Naive does not own, Naive ships an interface or a plug-in, never a replacement.** A new piece of work in another layer passes three tests before it is built:

1. It works with Claude Code, Codex and Grok unchanged, and with any model they run.
2. It is optional: a business that ignores it loses nothing it had.
3. It makes the anchor more useful: it brings work, records or people to the record store and the business layer.

A piece that fails the first test replaces a lab's product and is not built. Two things are never built: a frontier model and a harness that competes with the labs' own.

The ambition to build across the whole stack stands. The rule only fixes the shape: NVIDIA's shape, open pieces that plug into other people's stacks around one anchor. Mentura is then the assembled, hosted stack, the way NVIDIA ships reference architectures beside its parts.

**Order.** NVIDIA builds out the other layers because its anchor has already won. Naive's anchor has not yet: the goal is three outside people running a real business on Naive weekly by 2027-01-31. Work in another layer is built only when a business on Naive needs it, and the OpenShell integration below waits until a worker runs unattended for someone other than Torian.

## 5. What Naive already builds outside the anchor

An audit of the pieces that sit in another layer, with what to do with each.

| Piece | Layer | Keep, freeze or move |
|---|---|---|
| Harness adapters, skills, the citation Stop hook, the MCP server | Harness, tools | Keep. This is the plug-in shape the rule asks for |
| `naive agent run`, `naive workflow run`, `naive loop` | Harness | Keep as orchestration of business work: which workflow is due, which role runs it, what proves it ran. Each step is handed to the harness through `NAIVE_AGENT_CMD`; how the agent works through the step stays the harness's job. Never grow an agent loop of our own here |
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

Connections record scopes but not hosts. The mapping needs each connection's API host, so a connection would add `endpoints` (host, port, protocol). That is a schema change and its own decision.

### 6.5 The two statecharts

A worker's sandbox follows its statechart (`packages/naive/src/engine/agents/worker-state.ts`). Nothing new is added to the worker's states; the sandbox is a consequence of them.

```mermaid
stateDiagram-v2
  [*] --> proposed: deploy
  proposed --> active: a person activates / create sandbox from policyFor, prover checks boundary
  active --> suspended: suspend / stop sandbox (generation ends, tokens revoked)
  suspended --> active: a person resumes / new sandbox generation, policy regenerated
  active --> ended: end or expire / delete sandbox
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
4. Connection records name scopes but no hosts.
5. Roles do not yet list the routes they read in a form a policy can use.

## 8. Build plan, when Torian says go

Each step is one pull request, in this order. None starts before the 2027-01-31 goal is met unless a business on Naive needs it sooner.

1. Worker tokens in the API, and the provenance line names the worker from the token (closes gap 2, useful with or without OpenShell).
2. `policyFor`, pure, with tests and the prover run in CI against a generated boundary (no OpenShell needed to test the mapping).
3. The `agent` host hook and the OpenShell bridge for create, stop and delete, driven by the worker statechart.
4. Proposals as decisions (section 6.5).
5. Streamable HTTP for the MCP server, and `mcp` rules in the policy.
6. `endpoints` on connections and provider profiles from them (its own decision).

## 9. What we do not do

- Train or fine-tune a frontier model.
- Build a harness that competes with Claude Code, Codex, Cursor or Grok.
- Build a sandbox runtime. OpenShell, or another runtime behind the same hook, does that.
- Build vector search or a retrieval service.
- Turn on OpenShell's automatic approval for anything that touches credentials or records.

## 10. Open questions for Torian

1. Freeze skill suggestion and the model cascade, as section 5 proposes?
2. Should the OpenShell integration wait for the 2027-01-31 goal, or do the worker tokens (step 1) go ahead now because they close a gap on their own?
3. Is Mentura, as the hosted stack, where OpenShell runs first, or should a founder be able to run their own workers under OpenShell on a laptop?

## Sources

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
