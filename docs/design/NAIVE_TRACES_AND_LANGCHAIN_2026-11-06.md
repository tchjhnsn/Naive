---
type: design
source: master architecture thread, Torian 2026-11-06 17:22Z to 17:43Z
created: 2026-11-06T17:55:00Z
ai-model: claude
tags: [naive, mentura, traces, observability, langchain, grokbot]
status: proposed; implementation starting with step 1
---

# Traces in the file system, and exactly what Naive takes from LangChain

## Goal

Every agent run on a Naive venture leaves a trace in the venture's own files, readable and checkable offline, next to the provenance log. Naive works with LangChain without importing it. LangSmith is one place a trace can be sent, never where it lives.

Agreed stack (Torian, 17:36Z):
1. Grokbot's always-on agents at the top.
2. Function agents built with deepagents underneath (subagents, planning, tools, system prompts).
3. Naive's router as the only way to read or write records.
4. File triggers, such as Jev, that start agents.

## What exists today

- `provenance.jsonl`: one hash-chained line per write (entity, route, activity, agent, derived_from, sha256, prev, hash). It is the record of what changed. `check-provenance` verifies it.
- `core/instrumentation.mjs`: `emit()` sends events (router calls, judgments, provenance lines) to listeners and, when turned on, to `.naive/events.jsonl`. The events hold routes, sizes and times, never record content. It is off by default and not hash-chained.
- The harness writes a `trace.json` tree, and `NAIVE_TRACE_CMD` ships it. Mentura's `platform/integrations/langsmith.mjs` uploads that tree to LangSmith.

**What's missing:**
- Events cover only Naive's own calls, not the agent's model calls, tool calls or subagents.
- Events are not chained.
- Nothing links a provenance line to the agent step that caused it.
- The format is ours, not a standard.

## Design

### 1. The trace is a record kind in the venture (Naive)

- **Where:** `traces/<session>.jsonl`, one file per agent session, in the venture folder. On the src layout it sits beside `provenance.jsonl`, never in `public/`.
- **Line format:** one span per line, following the OpenTelemetry GenAI semantic conventions. That's the standard LangSmith, and most other tools, ingest.

  ```json
  {"trace_id":"…","span_id":"…","parent_span_id":"…","name":"execute_tool naive_write",
   "kind":"tool","start":"…","end":"…","status":"ok",
   "attributes":{"gen_ai.operation.name":"execute_tool","gen_ai.agent.name":"strategy",
                 "gen_ai.request.model":"…","gen_ai.usage.input_tokens":0,"naive.route":"…"},
   "prev":"…","hash":"…"}
  ```
- **Span kinds:** `agent` (an agent or subagent run), `model` (one model call), `tool` (one tool call), `call` (one Naive router call, the event we have today), `judgment` (one Jev or scored check), `trigger` (a file trigger firing).
- **Chained:** each line carries the previous line's hash, as provenance does.
- **Linked to provenance:** a write made inside a span records that `span_id` in its provenance line, so "what changed" points to "which step changed it".
- **Content off by default:** a span holds names, routes, sizes, times, tokens and status. Inputs and outputs are kept only when `naive.config.json` turns on `traces.content`. Even then they pass the same redaction (`engine/redact.mjs`) and private-record rules (`check-private`), because a trace is still internal.
- **The API, with no vendor:**
  - JavaScript `span(dir, {...})` and `withSpan()` in `core/instrumentation.mjs`, beside `emit()`.
  - `naive trace append --venture <dir>`, which reads span lines on stdin, so any harness can write (Grokbot included).
  - `naive trace show <session>` and the route `system/traces`.
- **Check:** `check-traces` verifies each file's chain and that every agent-made provenance line names a span in some trace.

### 2. The agent filesystem over the router (Naive)

Deep agents work through file tools (`ls`, `read`, `write`, `edit`, `glob`, `grep`). Naive exposes those six operations over its router, so an agent's "files" are records, and every write meets the gate, decision rights, provenance and a span. The operations are plain functions with no LangChain import. Writes to gated routes come back as drafts, the same as for any agent today.

### 3. The LangChain side (Mentura)

- **A deepagents backend,** a few lines, wrapping Naive's agent filesystem as `BackendProtocolV2`.
- **A LangChain callback handler** that turns agent, model, tool and subagent events into Naive spans through Naive's API. Local first, always.
- **An exporter** that ships a session's trace file to LangSmith over OpenTelemetry when online and a key is set. It replaces `langsmith.mjs`'s tree upload. Offline, nothing is lost: the file is the trace.

### 4. Grokbot at the top (Mentura)

- Grokbot agents reach function agents as MCP tools. Each function agent is one tool on an MCP server Mentura runs beside Naive's.
- Grokbot passes its session id (`MENTURA_SESSION`), so its calls, the function agent's spans and the provenance lines share one trace.
- Grokbot never writes records directly.

### What Naive takes from LangChain: nothing at runtime

| | Naive (framework, offline, no vendor) | Mentura (platform) |
|---|---|---|
| Trace format and storage | Owns it (OTel GenAI conventions, files, chain, check) | Writes to it |
| Agent file operations | Owns them (over the router) | Wraps them as a deepagents backend |
| Agent conventions | Owns them (role, function, delegation, run bounds, instructions, skills) | Builds agents to them |
| deepagents, langgraph, @langchain/core | Not imported | Used |
| LangSmith (Observability, Evaluation, Engine, LLM Gateway) | Not named | Optional destination and tools |

## Statechart: one function agent run

```mermaid
stateDiagram-v2
  [*] --> Triggered: Grokbot asks, or a file trigger fires
  Triggered --> Running: open agent span (traces/<session>.jsonl)
  Running --> CallingModel: model span
  CallingModel --> Running
  Running --> UsingTool: tool span
  UsingTool --> Reading: read, ls, glob or grep through the router (call span)
  UsingTool --> Writing: write or edit through the router (call span)
  Reading --> Running
  Writing --> Recorded: not gated; provenance line names the span
  Writing --> Drafted: gated; draft waits for a person
  Recorded --> Running
  Drafted --> Running
  Running --> Delegating: subagent span
  Delegating --> Running
  Running --> Done: close agent span
  Running --> Failed: error span; raised as a decision
  Done --> Shipped: online and key set, exporter sends OTel to LangSmith
  Done --> [*]: offline, the file is the trace
  Shipped --> [*]
  Failed --> [*]
```

## Implementation, one PR each

1. **Naive:** trace spans in files (`span`, `withSpan`, chain, provenance `span` field, `naive trace append` and `show`, `system/traces`, `check-traces`, tests, READMEs). Today's `call` and `judgment` events become spans when traces are on.
2. **Naive:** the agent filesystem over the router (six operations, gate and draft behaviour, tests).
3. **Mentura:** the LangChain callback handler and the deepagents backend, with a test agent run offline against a stand-in model, writing a trace and a provenance line that link.
4. **Mentura:** the OTel exporter to LangSmith (replacing the tree upload), and a test against a recorded request.
5. **Mentura:** the first function agent and its MCP tool for Grokbot, with a dataset and evaluators.
