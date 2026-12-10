# How Naive uses Effect: the generator, gaps and uses

Dec 7, 2026 · @Torian

This audit reads Effect 4.1.5, the version Naive pins and vendors at `repos/effect`, against Naive's main branch at commit d30a83f. Every count below comes from a grep over the 929 code files in `packages/naive/src`, `scripts`, `frameworks` and `packages/create-venture`, 605 of them not tests.

## The short answer

Naive uses Effect as an island, not as its foundation. 146 of 929 files import it. Inside those files the code is mostly idiomatic, but the islands are entered and left 118 times with `runSync` and `runPromise`, so most of what Effect gives (typed errors, services, interruption, tracing, retries) stops at each boundary. The rest of the code base is plain Node: 577 `readFileSync`, 468 `try` blocks, 273 `throw new Error`, 1,109 `await`. AGENTS.md already says that code which reads files, can fail or needs a service is written with Effect (EE-125), so most of this gap is the rule not yet applied, not a new decision.

The largest new finding is in Effect's own unstable modules. `effect/ai` ships a `DecisionModel` whose four decision kinds (classify, rate, probability, locate) are the same four question shapes as the judge protocol (Choice, Score, Noul, Box), plus `LanguageModel`, `Tool`, `Toolkit`, `Chat`, `McpServer` and `McpClient`. `effect/workflow` ships `DurableDeferred` and `DurableClock`, which are exactly what a workflow step waiting on a person, or a timer like a worker's expiry, needs. Naive hand-rolls all of these today.

## The generator, explained

### What you write

```ts
const program = Effect.gen(function* () {
  const record = yield* readRecord(route)        // Effect<Record, NotFound, VentureFs>
  const verdict = yield* gate(record)            // Effect<Verdict, Refused, Gate>
  if (verdict.held) return yield* new Held({ route })
  return yield* appendProvenance(record)         // Effect<Line, WriteFailed, Provenance>
})
// program: Effect<Line, NotFound | Refused | Held | WriteFailed, VentureFs | Gate | Provenance>
```

It reads like `async` and `await`, with `yield*` in place of `await`. The difference is in the type on the last line. The compiler collects every way the program can fail and every service it needs from the effects it yields. An `async` function returns `Promise<Line>` and says nothing about either.

### What it does, from the source

1. **Nothing runs when you call it.** `Effect.gen` is `suspend(() => fromIteratorUnsafe(body()))` (`internal/effect.ts`, line 1290). It returns a description. Each time the description runs, the body is called again and a new generator starts. A Promise starts the moment it is made; an Effect starts only when a runtime runs it.
2. **`yield*` hands the effect to the runtime.** Every Effect has a `Symbol.iterator` that returns a single-shot generator yielding the effect itself (`internal/core.ts`, line 102). So `yield* someEffect` passes `someEffect` out of your generator, and whatever is passed back in becomes the value of the expression.
3. **The runtime drives the generator.** `fromIteratorUnsafe` (`internal/effect.ts`, line 1489) is a primitive the fiber understands. It calls `next(value)` on your generator. If the generator is done, the result is the success value. If it yielded an effect that has already finished successfully, it loops at once without touching the stack, which is the fast path. If it yielded a failure, the program stops there and fails with it. Otherwise the iterator pushes itself on the fiber's stack and returns the yielded effect for the fiber to run. When that effect finishes, the fiber pops the iterator and calls `next` with the result.
4. **A failure never comes back into your code.** There is no exception to catch inside the generator. A failed yield ends the program, and you handle it outside with `Effect.catchTag`, `Effect.catchTags` or `Effect.catch`.
5. **Errors can be yielded.** Classes made with `Data.TaggedError` or `Schema.TaggedError` are effects that fail, so `return yield* new Held({ route })` fails the program with a typed error. The `return` tells TypeScript the code below does not run.

```mermaid
sequenceDiagram
  participant F as Fiber
  participant I as Iterator primitive
  participant G as Your generator
  F->>I: run
  I->>G: next(undefined)
  G-->>I: yields readRecord
  I->>F: push self, run readRecord
  F->>I: record
  I->>G: next(record)
  G-->>I: yields gate(record)
  I->>F: push self, run gate
  F->>I: Refused (failure)
  I-->>F: program fails with Refused, generator never resumes
```

### Three consequences that matter for Naive

- **A generator cannot be saved and resumed.** JavaScript generators are single shot: you cannot copy one or rewind it. So a durable workflow cannot store a half-run generator. `effect/workflow` instead runs the body again from the start after a crash, and each `Activity` returns its journaled result instead of running twice. That is why everything a workflow body reads must come from an activity, and why the TLC model of `workflow-run.ts` found that a crash between an agent's write and its journal line reruns the agent.
- **The program is a value.** Because nothing runs until it is run, you can wrap the whole program in a retry, a timeout, a span or a different set of services after it is written: `program.pipe(Effect.retry(policy), Effect.timeout("30 seconds"), Effect.provide(TestLayer))`.
- **Interruption is built in.** A fiber can be stopped between any two yields, and finalizers run. An `async` function cannot be cancelled from outside.

### `Effect.fn`, the reusable form

When a function's body is a generator, Effect asks for this form, not a function that returns `Effect.gen`:

```ts
export const readRecord = Effect.fn("readRecord")(function* (route: string): Effect.fn.Return<Record, NotFound, VentureFs> {
  const fs = yield* VentureFs
  ...
})
```

`Effect.fn("name")` adds a tracing span and a stack frame under that name. `Effect.fnUntraced` does neither, for hot paths and small helpers. Extra behaviour, such as a retry, is passed as more arguments, not with `.pipe`. Effect's own guide for agents (`repos/effect/LLMS.md`) says to avoid functions that only wrap and return `Effect.gen`.

## Gaps in how Naive uses Effect

Ranked by what each costs Naive today.

| # | Gap | Evidence | What to do |
| --- | --- | --- | --- |
| 1 | Effect is run in the middle of programs, not at the edge | 94 `runSync` and 24 `runPromise` in 55 files; the router runs its own Effect write path with `runPromise` (`router/router.ts`, line 528) | Run effects only at the entry points (CLI, MCP, HTTP API). Start with the router, so a write composes with the caller's services, spans and interruption |
| 2 | Most code is not Effect at all | 146 of 929 files import Effect; 577 `readFileSync`, 169 `writeFileSync`, 468 `try`, 1,109 `await`; `VentureFs` is used in 90 files | Convert unit by unit, checkers first, because they only read files and `MemoryFs` makes their tests run without a disk |
| 3 | Wrappers instead of `Effect.fn` | 233 functions of the form `(...) => Effect.gen(...)`; 4 `Effect.fn` and 8 `Effect.fnUntraced` | A mechanical codemod. Traces (EE-121) get one span per named function for free |
| 4 | Errors are untyped | 273 `throw new Error`; 8 `Data.TaggedError`, 0 `Schema.TaggedError`; 161 yielded errors | A thrown error inside Effect becomes a defect that no `catchTag` sees. Move each to a tagged error in `core/effect/errors.ts` |
| 5 | Untrusted data is parsed by hand | 516 `JSON.parse`; `Schema` imported in 4 files and never used to decode | Records stay canonical as JSON Schema. Effect 4 can build an Effect Schema from a Draft 2020-12 document (`SchemaRepresentation`, `FromJsonSchemaOptions`) and emit JSON Schema from one (`Schema.toJsonSchemaDocument`), so a decode could return a typed record with Effect's error tree. Worth a spike against `validate.ts`, not a swap |
| 6 | Durable workflows use only half the module | `Workflow.make` and `Activity.make` in 4 files; no `DurableDeferred`, `DurableClock` or `DurableQueue` | A person's step is skipped today. `DurableDeferred` lets a run wait for a person's decision across restarts. `DurableClock` fits worker expiry, time boxes and judged-by dates |
| 7 | The judge is a hand-rolled protocol | `judge` in `engine/caching.ts` sends the question file through `NAIVE_JUDGE_CMD` or the host hook | `effect/ai` `DecisionModel.decide` and `decideSettled` answer classify, rate, probability and locate decisions over one schema-typed input in one provider call, keeping valid answers when others fail. The seam could become a `DecisionModel` service with Jev as one provider. Detectors and lines stay Naive's |
| 8 | The harness and MCP server are hand-rolled | `interfaces/mcp/server.ts` (262 lines), the Streamable HTTP transport, and the own harness designed under EE-307 | `effect/ai` has `LanguageModel`, `Tool`, `Toolkit`, `Chat`, `McpServer` and `McpClient`. Read them before building the harness loop |
| 9 | Interfaces are plain Node | CLI parsed by hand (`naive.ts` 897 lines, `mentura.ts` 586); 696 `process.exit`; HTTP API hand-rolled with its own OpenAPI generator | `effect/cli` and `HttpApi` (with `OpenApi`) exist. `effect/cli` was deferred until stable and is still marked unstable, so keep it deferred |
| 10 | Little concurrency or retry | `Effect.forEach` or `Effect.all` 6 times, a `concurrency` option once, `Effect.retry` or `repeat` twice, `Schedule` in 2 files | Checkers, signal pulls and sync's 409 retry are where these pay off |
| 11 | Logging is `console` | 1,658 `console` calls, 0 `Effect.log`; 12 `withSpan` | Effect's `Logger` carries spans and levels, and the OTLP modules export both |
| 12 | Child processes are synchronous | 115 `spawnSync` or `execSync` | `effect/process` `ChildProcess` gives timeouts and interruption. This matters for agent and judge commands |
| 13 | Resources are released by hand | `acquireRelease` or `Effect.scoped` 4 times; locks under `.naive/` and sandbox create, stop and delete are hand-managed | The hosted-worker model found a half-failed sandbox create left an orphan. `acquireRelease` makes that cleanup structural |
| 14 | Tests do not use Effect's test services | tests are Node scripts; time is pinned with `NAIVE_NOW` | `TestClock` moves time inside a test without an environment variable |

One good habit is worth naming: the graph machine (`platform/graph/machine.ts`) imports no Effect and stays pure, which is right. The gap is the shell around it (read, step, write, raise a decision), which should be one `Effect.fn`.

## Where generators would serve Naive

Each item is a program that today is split across `async` code, `runSync` calls and hand-written error handling.

1. **Workflows as programs.** The design Torian approved on 12-07 (workflows as Effect programs, Shape A). Each step is a `yield*` of an activity, a person's step is a `yield*` of a `DurableDeferred`, and the pilot is strategy/competitor-review.
2. **The router's write path.** Gate, write check, door, schema, provenance and triggers as one generator that callers yield into, instead of a `runPromise` inside the router.
3. **The node-kind shell.** Read the record, call the pure `step`, append the timeline line, raise any decision: one `Effect.fn` per kind, the same for all seven kinds.
4. **Judge sites.** The staged questions in `SITES` (`next`, at most six requests) are a loop over `yield* decide(...)`, with `decideSettled` keeping the answers that came back.
5. **The harness reasoning loop.** Model call, tool call through the router, compaction, steering, each a yield. The TLA+ rule that a cancel drains the tool call at the router is interruption with a finalizer.
6. **People in the loop.** Onboarding slots, staffing and recycle are conversations: a generator that yields a question to a person and resumes on the answer, durable across restarts.
7. **Sync.** Pull, merge, push, and on a 409 pull and retry at most twice, which is `Effect.retry` with a two-attempt `Schedule`.
8. **Loops and timers.** `naive loop watch` on `Schedule` or `Cron`, worker expiry and time box ends on `DurableClock`.
9. **Sandboxes and locks.** `acquireRelease` around a sandbox generation and around `.naive/loop.lock` and the timeline lock.
10. **Checkers.** Each `check-*.ts` as an `Effect.fn` over `VentureFs`, run with `concurrency` across files and tested on `MemoryFs`.
11. **Signal pulls and research.** Fetch, screen, render, commit, with retries and timeouts per source.
12. **Agent and judge commands.** `ChildProcess` with a timeout, so a hung harness is interrupted, not waited on.

## What I would do, in order

1. Codemod the 233 wrappers to `Effect.fn` or `Effect.fnUntraced`. Mechanical, one PR, and traces improve at once.
2. Push `runPromise` out of the router to the entry points, then the other 54 files.
3. Add `DurableDeferred` for a person's step as part of the workflows-as-Effect pilot.
4. Spike the judge seam as a `DecisionModel` service and read `effect/ai` before the harness build. Both are unstable, as are `Workflow` and `Graph`, which Naive already uses.
5. Convert the checkers unit by unit onto `VentureFs` and tagged errors.

Keep `effect/cli` and `HttpApi` deferred. Keep JSON Schema canonical for records.
