---
type: design
source: thread "Audit everything as a stateful graph object", Torian 2026-12-07 03:19Z
created: 2026-12-07
tags: [naive, harness, reasoning-loop, effect, graph-machine, headless]
---

# A harness of our own, headless first

Status: design for discussion. Nothing here is built.

## The goal, and the rule it would change

Torian asked: design the harness layer as if we were going to replace it, start headless, and say what our reasoning loop would look like and what else we would have to design, build and plan.

This reverses a recorded rule. `docs/design/AGENT_STACK_2026-12-01.md` section 4 says Naive ships an interface to every layer it does not own and "never builds a harness that competes with the labs' own". Designing it is fine. Building it is Torian's call to change that rule, and the last section gives my recommendation.

A harness is the program that runs the agent loop: it builds the context, keeps working memory, calls tools, runs sub-agents and asks a person when unsure (section 10.3 of the agent stack). Headless means no screen: the harness runs as a service behind the HTTP API, the CLI and the MCP server, and every surface is a view added later.

## What a harness has to do, and where Naive stands

| # | Part | What it does | Naive today |
|---|---|---|---|
| 1 | Session | one agent working one task over many model calls, resumable | not built |
| 2 | Reasoning loop | ask the model, run its tool calls, feed results back, stop | not built (pilot doc has a minimal one) |
| 3 | Context assembly | build each prompt from the brief, the step, records, memory and tools within a token budget | briefs built (`engine/agents/brief.ts`); assembly and budget not built |
| 4 | Compaction | fold old turns into a summary when the window fills | not built |
| 5 | Model port | providers, streaming, prompt caching, retries, rate limits, cost | the `judge` hook and `NAIVE_AGENT_CMD` only; cascade frozen |
| 6 | Tools | a registry, argument schemas, execution, parallel calls | router routes and MCP tools exist; no registry for a loop |
| 7 | Permissions | what may run without a person | the gate, reach, decision classes, worker reach: built |
| 8 | Approvals | pause for a person and resume | held drafts and decisions built; pause inside a session not built |
| 9 | Sandbox | files, shell, network under a policy | the `agent` hook and OpenShell bridge built; no loop uses them |
| 10 | Sub-agents | spawn a helper with its own context and budget | temporary workers built; their sessions not built |
| 11 | Memory | working memory in a session, long-term memory across sessions | worker memory and meeting memory built; working memory not built |
| 12 | Hooks | code that runs before and after a tool call or at stop | citation Stop hook built for Claude Code only |
| 13 | Steering and cancel | a person redirects or stops a running agent | not built |
| 14 | Streaming | live tokens and events to a surface | OpenTelemetry spans built (EE-121); live stream not built |
| 15 | Observability and cost | traces, tokens, money per run | spans built; tokens and cost not recorded |
| 16 | Evals | know a change to a prompt, model or tool made things better | recipe scoring and detectors built for other uses; harness evals not built |
| 17 | Identity and keys | who the agent is, which keys it may use | worker tokens built; model keys by variable name only |
| 18 | Triggers | what starts an agent | `naive due`, `naive loop`, triggers: built |

So the business half of a harness (who may do what, when, and what proves it) is already Naive. The agent half (sessions, context, the loop, the model port, compaction, steering, evals) is the new work.

## The shape

```mermaid
flowchart TB
  subgraph Surfaces[Surfaces, headless first]
    API[HTTP API: sessions, events stream]
    CLI[naive session]
    MCPs[MCP server]
  end
  subgraph Harness[Headless harness: Effect services]
    S[Session service<br/>node kind: session]
    L[Reasoning loop<br/>node kind: reasoning-loop]
    C[Context assembler<br/>pure, budgeted]
    K[Compactor]
    T[Tool registry<br/>derived from reach]
    H[Hooks<br/>Effect middleware]
    E[Event stream]
  end
  subgraph Naive[Business and knowledge layers]
    R[Router: gate, reach, provenance]
    G[Graph machine and timeline]
    W[Workers, workflows, decisions]
  end
  subgraph Ports[Ports out]
    PM[Model port<br/>Anthropic, OpenAI-compatible incl. Ollama]
    PR[Runtime port<br/>OpenShell sandbox]
    PT[Tools port<br/>MCP and HTTP connections]
  end
  API --> S
  CLI --> S
  MCPs --> S
  S --> L
  L --> C
  C --> K
  L --> T
  T --> H
  H --> R
  T --> PR
  T --> PT
  L --> PM
  S --> G
  L --> G
  E --> API
  W --> S
```

Each box in the harness is an Effect service with a tagged error type, so it is tested with stand-ins exactly as the router is today. Every move of a session or a loop is an event on the one timeline, so a session is replayed like any other node.

## The node kinds

**Session** (new). One agent on one task. States: `open`, `working`, `waiting` (for a person or an approval), `ended`, `cancelled`, `failed`. The last three absorb. Events: `start` (system or a person), `ask` and `answer` (system), `compact` (system), `steer` (a person, or a lead agent for its own worker), `await` (system), `resume` (a person, for an approval), `cancel` (a person), `end` and `fail` (system). The transcript is the session's journal: one line per turn on the timeline, hash-chained like the run log.

**Reasoning loop** (from the pilot doc). One turn cycle inside a session step. States `asking`, `calling`, `feeding`, `done`, `out-of-budget`, `stopped`.

**Workflow run** (the pilot). A generate step of a run opens one session, with session id `run:<run>/<step>`, the id evidence is already gathered by.

**Worker** (built). A sub-agent is a temporary worker plus its own session. The child session's id is derived from the parent session and the call, for the reason the pilot's model found for child runs: a fresh id per attempt starts a second child after a crash.

A tool call is an event on the loop, not a kind of its own: it has no life after its answer.

## The reasoning loop in full

```ts
// packages/naive/src/harness/loop.ts (proposed; harness is a new unit, layer C)
export interface Turn {
  readonly ask: ModelRequest;               // the assembled context, hashed
  readonly reply: ModelReply;               // text, tool calls, or a final output
  readonly results: ReadonlyArray<ToolResult>; // one per tool call: written, held, refused, read, failed
  readonly usage: Usage;                    // input, cached, output tokens, cost
}
export const runLoop = (step: LoopInput): Effect.Effect<LoopResult, ModelError | BudgetSpent | Cancelled, Model | Tools | Context | Timeline> => notImplemented();
```

Each turn:

1. **Assemble.** The context assembler builds the request (next section). Its hash is logged so a turn can be replayed exactly.
2. **Ask.** The model port streams the reply. Prompt caching marks the pinned prefix (brief, step prompt, tool list), which stays byte-identical across turns.
3. **Run the tools.** Tool calls in one reply run concurrently when each is a read, and in order when any writes, so two writes in one reply land in the order the model gave. Before-hooks may refuse a call; after-hooks see each result.
4. **Feed back.** Every result goes back, including held and refused writes (the rule the pilot's model checked).
5. **Stop or continue.** It stops on a final output that passes the step's schema, on the call or token budget, on a cancel, or on an error class that cannot be retried.

Errors are tagged: `ModelUnavailable` and `RateLimited` retry with backoff on Effect's `Schedule`; `ContextTooLong` compacts and retries once; `SchemaInvalid` goes back to the model and costs a call; `ToolRefused` goes back to the model; `BudgetSpent` and `Cancelled` end the loop.

## Context assembly and compaction

The assembler is a pure function of the session's state: `(brief, step, reads, memory, transcript, tools, budget) -> request`. Its parts, in order:

| Part | Source | Pinned |
|---|---|---|
| Role brief with scope, team, element | `engine/agents/brief.ts` | yes |
| Step prompt | the skill section the step names | yes |
| Tool list | derived from the role's reach and the step's writes | yes |
| The task and the subject | the run | yes |
| Unread steering messages | the session | yes, until read |
| Records the step reads | the router, as of the run's start, with citations | no |
| Memory | the worker's memory record | no |
| Transcript | the session journal | no, compacted |

Records are read as of the run's start through `readAsOf`, so a long session does not mix two versions of a record. Text from outside (web pages, connection results) passes the guardrail screen (`engine/screen.ts`) before it enters the context.

Compaction folds the oldest turns into one summary turn written by the model and kept as a record with its citations to the turns it replaced. The model found one way to get it wrong: a steering message that arrives during a tool call and is folded into the summary before the model ever saw it is lost (`model/report-SessionLose.md`, 6 moves). The rule: compaction keeps unread steering messages verbatim and pinned.

## Session statechart (TLC checked)

Model: `model/Session.tla`. `Session.cfg` passes; `SessionLose.cfg` (compaction may fold an unread steering message) and `SessionNoDrain.cfg` (cancel ends at once) each break one rule.

```mermaid
stateDiagram-v2
  s0: Building context, about to ask the model
  s1: Tool call at the router
  s2: Cancelled
  s3: Cancelled, waiting for the router's answer
  s4: Ended
  [*] --> s0
  s0 --> s1: the model is asked [context fits the window]
  s0 --> s2: a person cancels
  s1 --> s0: the router answers
  s1 --> s3: a person cancels during a tool call
  s0 --> s4: the model gives its output [no unread steering] or the call budget runs out
  s3 --> s2: the router answers and the outcome is recorded
```

Rules that hold: the context never passes the window; no steering message is lost; every tool call's outcome is known when the session ends; no dead end. The second finding: if a cancel ends the session while a write is at the router, nobody knows whether the write landed (2 moves). So a cancel drains: it waits for the router's answer and records it, then ends.

## Tools

The tool list is derived, never configured by hand: the role's reach (`engine/agents/reach.ts`), narrowed by the worker record's globs and the step's writes, gives the router routes the agent may write; reads are the routes the step reads. On top of those:

| Tool | Runs through | Built |
|---|---|---|
| Read, write, query records | the router | yes |
| Propose a decision, add a candidate | the decision door | yes |
| Hand off to another role | handoffs and the claim | yes |
| Spawn a helper | worker deploy plus a child session | worker yes, session no |
| Web search and fetch | the runtime port, under the sandbox's network policy | no |
| Run code | the runtime port, in the worker's sandbox scratch folder | sandbox yes, tool no |
| A connection's own API | the tools port, through MCP or HTTP | endpoints yes, client no |

No tool writes a file in the business folder: records go through the router, and the sandbox keeps the business folder out of reach, as `policyFor` already does.

## Sub-agents and parallel work

A lead or a function agent spawns a helper as a temporary worker (built) whose session is a child of the caller's. The child gets its own context, a budget carved from the parent's, and only the reach both the role and the deployer have. The parent waits on the child's end state, and cancelling the parent cancels the child, the same guard the pilot's run model checked.

## Memory

Working memory is the session: its transcript and summaries. Long-term memory is the worker memory record (EE-277), written only by that worker or a person, and meeting memory. A session ends by proposing memory entries, which the worker writes through the router. Search over memory is the first retrieval need; vector search waits until keyword search fails a real task.

## Hooks and skills

Hooks are Effect middleware around three points: before a tool call (may refuse), after a tool call (may annotate), and at stop (may send the model back, as the citation hook does). They are code in Naive, not shell commands, so they are typed and tested. A skill is the prompt text of a step and nothing more: the order of work is the workflow program.

## Streaming, observability, cost and evals

- **Streaming.** Session and loop events go to one event stream that the HTTP API serves as server-sent events and the MCP server as notifications.
- **Traces.** Each turn and tool call is an OpenTelemetry GenAI span, already the format of `<venture>/traces/` (EE-121).
- **Cost.** Each turn records input, cached and output tokens and their price on the turn line, so cost per run, per workflow and per worker is a query.
- **Evals.** A workflow's eval set is a frozen set of business states with the records a good run writes, scored the way recipes are scored (`engine/recipes/scoring.ts`), so a change of model, prompt or tool is kept only if it scores at least as well. This is the part a harness lives or dies by, and the part we have the least of.

## Security and keys

Model keys stay in the environment by variable name, or behind a gateway: OpenShell's inference routing holds the key and the sandbox never sees it. The harness runs each worker in its sandbox when the `agent` hook is registered, and a laptop runs it in-process. Prompt injection from tool results is screened before it enters the context, and the gate still decides every write, so an injected instruction can at most propose a draft.

## Surfaces, headless first

The first surfaces are the HTTP API (`POST /sessions`, `GET /sessions/<id>`, `GET /sessions/<id>/events`, `POST /sessions/<id>/steer`, `POST /sessions/<id>/cancel`), `naive session start|show|steer|cancel`, and MCP tools for the same. A chat screen in Mentura is a view over these, later.

## Runtime view: a hosted competitor review step

**Trigger.** The loop starts `strategy/competitor-review` in auto mode on the hosted runtime. **Actors.** The runner, the session, the model, the router, the founder. **Where.** The tenant's runtime, the session inside the strategy worker's sandbox.

```mermaid
sequenceDiagram
  participant P as runner
  participant S as session run:<run>/identify-competitors
  participant M as model port
  participant R as router
  participant F as founder
  P->>S: start (brief, step prompt, reads as of run start, budget)
  S->>M: ask (pinned prefix cached)
  M-->>S: web_search("...")
  S->>S: runtime port fetches, guardrail screen passes
  S->>M: results fed back
  M-->>S: write purpose/competitor/acme
  S->>R: write as strategy worker
  R-->>S: written
  F->>S: steer "focus on companies selling to clinics"
  S->>S: context nears the window: compact, steering kept pinned
  S->>M: ask with the steering message
  M-->>S: final output
  S->>S: schema passes
  S-->>P: ended, evidence gathered from provenance
```

| Step | Node and state | Route and its state | Authority |
|---|---|---|---|
| start | session: open to working | none | system, for a workflow the loop may start |
| write | session: working | `purpose/competitor/[id]`: open | strategy worker under the gate |
| steer | session: working | none | the founder |
| compact | session: working | none | system |
| end | session: working to ended; step proven | none | system, guarded by the schema |

Failure scenarios: the provider is down (retries, then the step fails and the run fails); a write is refused (fed back); the founder cancels during the write (drains, then cancelled); the budget runs out (step fails); a fetched page carries an injection (screened out, listed).

## What we would have to design, build and plan

**Design next** (each with its model checked first): the model port contract; the tool registry and argument schemas; the eval set format and the score; compaction's summary record; the session's HTTP and event contract; budgets (who sets them, how a child's is carved).

**Build, in order:**

1. Model port with one adapter (OpenAI-compatible, which covers Ollama and many gateways), streaming, retries, usage.
2. Session and reasoning-loop kinds, registered, Lean tables generated.
3. Context assembler and the tool registry over the router.
4. The harness as the `agent` hook's in-process adapter, so `naive workflow run` can use it with no `NAIVE_AGENT_CMD`.
5. Compaction, steering, cancel with drain.
6. Event stream and the session endpoints.
7. Web and code tools through the runtime port.
8. Sub-agent sessions.
9. Cost on every turn.
10. Eval sets for the first ten workflows, then a rule that no model or prompt change lands below its score.
11. A second model adapter (Anthropic) with prompt caching.

**Plan and research:** provider APIs and their caching and tool formats; what the labs' harnesses do in compaction and context editing; eval sets per workflow (the hardest and longest piece); hosting cost per run; key handling with OpenShell's gateway.

## Pushback and my recommendation

- **Subscriptions.** Torian decided users run agents on their own subscriptions through the labs' harnesses, never API keys. A harness of ours runs on API keys or a gateway, paid per token. That is fine for hosted business workflows and wrong as a replacement on a founder's laptop.
- **Parity is expensive.** The labs' harnesses get better every month at coding, browsing and long tasks. Matching them at general work is a race we lose.
- **Where ours wins.** Business workflows: the harness knows the graph, the roles, the gate, the evidence and the business's own records, so its context and tools are exact where a general harness guesses. That is a real product: a venture runtime.

So my recommendation is to build this as **Naive's own headless harness for business workflows**: the hosted runtime, the fallback with no harness set, and the engine under Mentura's agents. It plugs into the agent port like any other adapter. The labs' harnesses stay first-class adapters for people working at their own desk. That changes section 4's rule from "never a competing harness" to "our harness runs business workflows; the labs' run open-ended work", which is a decision for Torian.

