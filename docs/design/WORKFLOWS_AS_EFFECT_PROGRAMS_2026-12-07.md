---
type: design
source: thread "Audit everything as a stateful graph object", Torian 2026-12-07 02:41Z and 02:49Z
created: 2026-12-07
tags: [naive, graph-machine, effect, workflows, pilot]
---

# Workflows as Effect programs: the pilot on competitor review

Status: approved by Torian on 2026-12-07. Built: the evidence-first rule (the workflow-run kind is its own pull request), the typed workflow module and its builders (`packages/naive/src/engine/workflow-module.ts`), the JSON generator (`scripts/workflow-json.ts`) and the competitor review as a module whose code steps and `when` tests the runner settles by rule. Not built: `mark-guesses`, because an interview record does not name the competitor it speaks of, so matching the two is meaning for the judge and not a rule; skill sections as prompts; the run kind driven by the runner's events; and the other workflows.

## The goal

Every workflow in Naive becomes an Effect program, a workflow run becomes a node kind on the graph machine, and a skill shrinks to the prompt text of one generate step.
We prove it on one workflow, `strategy/competitor-review`, before touching the other 399.

## What is true today

- 400 workflows are JSON files under `packages/naive/src/functions/<fn>/workflows/`. None is an Effect program.
- One runner, `packages/naive/src/engine/workflow-run.ts`, already reads a JSON workflow and runs it as one Effect `Workflow.make`, with one durable activity per step (`activityStep` in `core/effect/durable.ts`). The JSON is data the runner interprets, not a program.
- A step's `engine` is `code`, `judge`, `generate` or `person`. A code step's runner is not built, so every code step goes to the agent.
- A run is a line in `.naive/workflow-runs.jsonl` written at the end. Nothing holds its state while it runs, and it is not a node kind. Graph coverage lists 5 kinds and covers 4 of 95 stateful things.
- 242 SKILL.md files tell agents what to do in prose, including the order of work, which the workflow JSON also says.

## What the checked model found in today's runner

The TLA+ model of a run (below) breaks the rule "an agent is started once per step" in five moves:

1. The program starts the run.
2. The agent writes a step's records. Their provenance lines exist.
3. The process crashes before the durable journal records the step.
4. The process resumes from the journal.
5. The agent is started on the same step again.

This is the shipped runner. `runEngineStep` is the activity body, and on resume an activity with no journal entry runs its body again. The body starts `NAIVE_AGENT_CMD` without first looking for the evidence the first attempt already wrote under the session `run:<run>/<step>`. The second agent writes again, and the step's evidence then holds both attempts.

The fix is one rule: before a generate or code step starts anything, it reads its own evidence from provenance. If there is some, it journals that evidence and starts nothing. With that rule TLC passes all five rules over 61 states.

## Two shapes, and the pick

Following pstack's architect skill, two structurally different shapes.

**A. One run kind, steps as data.** A `workflow-run` node kind whose data carries each step's result. The program fires the run's events. Each piece of state has one owner: the run owns its steps.

**B. A step kind plus a derived run.** A `run-step` node kind per step, and the run derived from its steps, like the route kind is derived.

Pick: **A**. In B, the order of the steps and the rule "finished means every required step is proven" live in neither kind, so they would sit in code outside the machine. In A the guard on `finish` holds that rule, the Lean tables get it for free, and a step result stays what it is today, a result with evidence.

```mermaid
flowchart LR
  M[workflow module .ts<br/>metadata + step programs] --> R[runner<br/>Effect Workflow, one activity per step]
  R -- fires events --> K[workflow-run node kind<br/>graph machine]
  R -- generate step --> A[agent<br/>prompt = skill text]
  A -- writes through router --> P[provenance.jsonl]
  R -- code step --> C[code<br/>checks and arithmetic]
  R -- judge step --> J[judge seam]
  R -- person step --> D[decision record]
  K -- replay --> T[timeline]
  M -. generates .-> G[workflow JSON<br/>during migration only]
```

## The workflow-run kind

| State | Stage | Absorbing |
|---|---|---|
| absent | before | no |
| running | doing | no |
| waiting | doing | no |
| finished | done | yes |
| failed | done | yes |
| abandoned | done | yes |

| Event | From | To | Who may fire it | Guard |
|---|---|---|---|---|
| start | absent | running | the program (system) | prerequisites met (EE-217) |
| step-done | running | running | the program | the step's evidence is in provenance, or it is a judge or rule step with its answer line |
| await-person | running | waiting | the program | the next step's engine is person |
| answer | waiting | running | a person only | the answer names the waiting step |
| step-fail | running | failed | the program | the step is required |
| finish | running | finished | the program | every step proven, considered or reasoned, and every required step proven |
| abandon | running, waiting | abandoned | a person only | a reason is given |

An agent's attempt at `answer` or `abandon` is refused, not held, because a held answer would leave the run waiting anyway. A new run after a failure is a new node, so `failed` never reopens. `finished` implies the run proof verifies, which `naive runs verify` checks today after the fact.

## The workflow as a TypeScript module

The JSON becomes a typed module. Checks, the element graph and the docs keep reading the metadata; the steps become Effects.

```ts
// packages/naive/src/functions/strategy/workflows/competitor-review.ts (proposed)
export default workflow({
  id: "competitor-review",
  goal: "...", trigger: { kind: "schedule", cadence: "monthly" },
  requires: { records: ["foundation/problem", "foundation/icp"] },
  reads: ["decisions/*", "icp", "problem", "product", "purpose/competitor", "competitor-signals", "validation/*"],
  steps: [
    code("name-the-decision", openDecisionsAbout("competitors")),
    generate("identify-competitors", { prompt: skill("competitor-research", "identify"), output: Competitor, writes: ["purpose/competitor/[id]"] }),
    code("check-sources", everyClaimHasDatedSource("purpose/competitor/*")),
    generate("identify-alternatives", { prompt: skill("competitor-research", "alternatives"), output: Competitor, activity: "1.1.1.3" }),
    code("mark-guesses", guessUnlessAnInterviewSupports("purpose/competitor/*")),
    generate("evaluate", { prompt: skill("competitor-research", "evaluate"), output: Evaluation, activity: "1.1.1.2" }),
    consider(generate("predict-next-move", { ... }), when(hasSignalsSince("competitor-signals", "last-run"))),
    consider(person("try-the-product", { asks: "Sign up under the business's own name and record what you saw" })),
    consider(code("win-loss", countWonAndLost("validation/*")), when(atLeastClosedDeals(5))),
    consider(generate("propose-stance", { raises: "strategy-or-constitution", files: "decision" }), when(stanceMissingOrStale)),
    judge("feed-decisions", { questions: "engine/feed-decisions.questions.json", detector: "feed-decisions" }),
    generate("feed-decisions-write", { writes: ["decisions/*"], raises: "set-priorities" }),
  ],
  done: [code("records-valid", recordsValid), review("every-claim-sourced", { by: "strategy-lead" })],
});
```

`code`, `generate`, `judge`, `person`, `consider` and `when` are typed builders whose bodies are not implemented yet. `when` takes a predicate in code, not a sentence, so nothing judges a `when` by reading prose. `skill(name, section)` reads the prompt text of one section of a SKILL.md; the skill no longer says the order of work.

The alternative was a free-form `Effect.gen` program per workflow. It is more flexible, but the checks could no longer read what a step writes or which activity it performs without running it, so the element graph and coverage checks would go blind. The builder keeps that metadata as data and keeps each step body as an Effect.

During migration a generator writes the JSON from the module, with a stale check, so every reader of the JSON keeps working until it is moved.

## What changes in competitor review

| Step | Today | In the program | Why |
|---|---|---|---|
| name-the-decision | generate | code | reading open decisions is a query |
| identify-competitors | labelled code, run by an agent | generate, then a code check | it is web research; the label was wrong. Code checks each claim cites a dated source |
| identify-alternatives | generate | generate, then code marks guesses | "guess unless an interview supports it" is a rule |
| evaluate | generate | generate | judgment on evidence |
| predict-next-move | consider, prose `when` | consider, code `when` | "only with new signals" is a date comparison |
| try-the-product | generate | person | it signs up under the business's real name; an agent must not |
| win-loss | generate | code | counting won and lost deals is arithmetic |
| propose-stance | generate, raises a class | generate options, filed through the decision door | only a person decides |
| feed-decisions | judge | judge | unchanged; already on the judge seam |
| feed-decisions-write | generate | generate | unchanged |
| done criteria | prose and a shell line | code checks plus the lead's review | |

## Runtime view: one monthly run

**Trigger.** `naive loop tick` finds `strategy/competitor-review` due (schedule, monthly) and its loop mode is auto.
**Actors.** The program (system), the strategy agent (generate steps), the judge, the founder (person step and decisions).
**Where it runs.** The founder's laptop or the hosted runtime; the agent through `NAIVE_AGENT_CMD` or the `agent` hook.

```mermaid
sequenceDiagram
  participant L as loop tick
  participant P as program (runner)
  participant K as workflow-run node
  participant A as strategy agent
  participant R as router + provenance
  participant F as founder
  L->>P: start competitor-review
  P->>K: start (absent -> running)
  P->>R: name-the-decision (code, reads decisions/*)
  P->>R: look for evidence of identify-competitors
  P->>A: identify-competitors (no evidence yet)
  A->>R: write purpose/competitor/[id]
  P->>K: step-done
  P->>R: check-sources (code)
  Note over P: crash here and resume: the evidence is found, the agent is not started again
  P->>A: identify-alternatives, evaluate
  P->>K: await-person (try-the-product)
  K-->>F: waiting on you
  F->>K: answer (waiting -> running)
  P->>R: win-loss (code count)
  P->>R: feed-decisions (judge), feed-decisions-write
  P->>K: finish (every required step proven)
```

| Step | Node and state | Route written and its state | Authority |
|---|---|---|---|
| start | run: absent to running | none | system; refused if `foundation/problem` or `foundation/icp` is not live |
| identify-competitors | run: running | `purpose/competitor/[id]`: open, or held if the gate holds the draft | agent under the gate |
| try-the-product | run: running to waiting | none | only the founder answers |
| propose-stance | decision: absent to open | `decisions/*`: open | agent proposes, founder decides |
| finish | run: running to finished | none | system, guarded |

**Failure scenarios** (each from the model):

1. A crash between the agent's write and the journal. Today the agent runs again. After the fix the step journals its existing evidence.
2. A required step fails. The run ends failed; the next tick starts a new run node, and `naive loop` asks first because the last run failed.
3. An agent tries to answer the person step. Refused; the run stays waiting.
4. The founder never answers. The run waits. A timeout is not in this design (open question 2).

**Loop end.** The run reaches finished, failed or abandoned and never leaves it. The next month starts a new node.

**Built today.** The Effect runner, durable activities, the judge seam, evidence from provenance, run proof, the graph machine and the Lean generator.
**Not built.** The workflow-run kind, the evidence-first rule, the code step runner, the typed workflow module and its builders, skill sections as prompts, and the JSON generator.

## Statechart (TLC checked)

Model: `models/workflows-as-effect/Run.tla` with `models/workflows-as-effect/Run.cfg` (evidence-first, passes) and `models/workflows-as-effect/RunNoCheck.cfg` (shipped behaviour, breaks). Reports: `models/workflows-as-effect/report-fixed.md`, `models/workflows-as-effect/report-shipped.md`.

```mermaid
stateDiagram-v2
  s0: Not started
  s1: Running steps
  s2: Failed
  s3: Crashed, durable journal kept
  s4: Abandoned
  s5: Waiting on a person
  s6: Finished
  [*] --> s0
  s0 --> s1: the program starts the run
  s1 --> s2: a required step fails
  s1 --> s3: the process crashes
  s1 --> s4: a person abandons the run
  s3 --> s1: the process resumes from the journal
  s3 --> s4: a person abandons the run
  s1 --> s5: the program reaches a person's step
  s5 --> s3: the process crashes
  s5 --> s1: a person answers the step
  s5 --> s4: a person abandons the run
  s3 --> s5: the process resumes from the journal
  s1 --> s6: every step settled [required ones proven]
```

Rules that hold with evidence-first: finished means every required step proven; an agent is started once per step; only a person leaves waiting; the end states stay; no dead end.

## The build, once approved (one PR each)

1. **Evidence-first resume** in today's runner, with a crash test. A real bug fix, worth landing on its own.
2. **The workflow-run kind** in `engine/kinds/workflow-run.ts`, registered, Lean tables regenerated, coverage moved, the runner firing its events.
3. **The code step runner and the typed builders**, with `competitor-review.ts` as the first module and the JSON generated from it.
4. **Skill sections as prompts**: `competitor-research` SKILL.md loses its order of work and keeps prompt sections.
5. Then the batch plan for the other 399, to Cursor, one function per PR.

## Why our own machine and not LangGraph (decided 2026-12-07, Torian asked)

LangGraph is MIT open source and runs without LangChain's platform, so lock-in is not the reason. LangGraph runs one agent's flow: nodes, a shared state, edges, a checkpoint per step. Our machine holds the lifecycle of every business object, with who may fire each event, held and refused attempts, absorbing states, replay from the one event stream, and Lean proofs. LangGraph has none of those, so it could only ever replace the runner, and there it would add a second state store beside `provenance.jsonl` and a second runtime beside Effect. The machine, the door and the timeline are about 925 lines of TypeScript and a 467-line Lean model. We keep them, and we close the gaps below instead. Mentura's LangGraph agents (`meeting-graph.ts`, `triage-graph.ts` in reflect `packages/platform/agents`) move onto this runner after the pilot.

## Closing the gaps with LangGraph's strengths

| LangGraph strength | What we have | What we build | Order |
|---|---|---|---|
| Pause for a person, resume | Effect `DurableDeferred` | the run's `waiting` state, answered on a decision record | pilot |
| A person edits state mid-run | a person writes the record through the router | nothing new | built |
| Parallel branches and a join | Effect concurrency; subphase parallel groups | parallel step groups in a workflow module, the join as the guard on the next step | 1 |
| Subgraphs | none | a `calls` step: a child run node with a `child-of` edge; the parent waits on the child's end state | 2 |
| Time travel, fork from a checkpoint | replay is a left fold; as-of reads | `naive workflow rerun <run> --from <step>`: a new run node carrying the proven steps before that step | 3 |
| Streaming | run events on the timeline; OpenTelemetry spans (EE-121) | a stream of run events over MCP and the HTTP API | 4 |
| Visual debugger (Studio) | mermaid charts from each kind's table; `naive trace show` | `naive runs show <run>`: the kind's chart with the current state marked, and each step with its evidence | 5 |
| Memory across runs | worker memory (EE-277), meeting memory, retrieval export | search over memory records; vector search stays not built until a need shows | 6 |
| Ready-made agent loops | the harnesses; the `agent` hook | a minimal reasoning loop as one implementation of the agent port (next section) | 7 |

### The run kind with these added

Events added to the table: `child-started` and `child-ended` (system, for a `calls` step), and `rerun` on a new node, which only a person fires and which names the failed run and the step. A parallel group is steps as data with a `group` id; the guard on the step after a group holds only when every step of the group is proven.

The child's id is derived from the parent run and the step (`<parent run>/<step>`), never minted per attempt. The model shows why: with a fresh id per attempt, a crash after the child started and before the parent recorded it starts a second child on resume (`models/workflows-as-effect/report-runplus-nokey.md`, 7 moves). With the derived id the resumed step finds the child it already started.

Model: `models/workflows-as-effect/RunPlus.tla` (`RunPlus.cfg` passes; `RunPlusNoKey.cfg` breaks). Rules that hold: the join holds before the step after a group starts; one child per step; abandoning a parent abandons its running child, so no child is left running under an ended parent; a finished parent means its child finished; a rerun carries only steps that were proven; no dead end.

```mermaid
stateDiagram-v2
  s0: First step running
  s1: Parallel group running
  s2: Crashed
  s3: Abandoned
  s4: Failed
  s5: Waiting on the child run
  s6: Rerun from step c started
  s7: Finished
  [*] --> s0
  s0 --> s1: step a is proven
  s0 --> s2: the process crashes
  s0 --> s3: a person abandons the run
  s1 --> s2: the process crashes
  s1 --> s3: a person abandons the run
  s2 --> s0: the process resumes from the journal
  s2 --> s3: a person abandons the run
  s1 --> s4: a group step failed
  s2 --> s1: the process resumes from the journal
  s4 --> s6: a person reruns from step c
  s1 --> s5: the join holds and the child run starts
  s5 --> s2: the process crashes
  s5 --> s3: a person abandons the run
  s5 --> s4: the child run failed
  s5 --> s1: the child run finished
  s1 --> s7: every step proven
```

## A reasoning loop of our own: narrow, as one adapter

Torian leans yes. My position: yes, but as one implementation of the agent port, not a replacement for the harnesses.

- **For it.** Hosted runs have no Claude Code, and nothing implements the `agent` hook in Mentura today. A loop of ours is an Effect program and a node kind, so every model call and tool call is traced, gated and on the same timeline, and it runs on any model, Ollama included.
- **Against replacing the harnesses.** Torian decided users run agents on their own subscriptions through Claude Code, Codex and the like, never API keys; a loop of ours needs a key. The labs improve their loops every month, and Naive complements the labs.
- **So.** The loop is used for hosted and headless runs and as the fallback when no harness is set. Laptops keep the harnesses. The PCF says nothing about it: the PCF defines what work a business does down to tasks, and the loop is how one step is carried out, below the task.

### The reasoning-loop kind

| State | Absorbing |
|---|---|
| asking (the model is called) | no |
| calling (a tool call is at the router) | no |
| feeding (the router's answer goes back to the model) | no |
| done | yes |
| out-of-budget | yes |
| stopped | yes |

Rules, each checked in `models/workflows-as-effect/Reason.tla`:

1. Every tool is a router route or an MCP tool of Naive, so every write meets the gate and provenance. The loop holds no tool of its own.
2. Whatever the router says, written, held or refused, goes back to the model as its next input. Dropping a refusal breaks this in three moves (`ReasonDrop.cfg`), which is why it is a rule and not a habit.
3. A final output counts only if it passes the step's output schema; otherwise the model is told why and asked again.
4. The number of model calls never passes the step's budget; running out ends in `out-of-budget`, which fails the step.
5. Only a person stops a loop, from any state but an end.

```mermaid
stateDiagram-v2
  s0: Asking the model
  s1: Tool call at the router
  s2: Done, output valid
  s3: Stopped by a person
  s4: Result going back to the model
  s5: Out of budget
  [*] --> s0
  s0 --> s1: the model calls a tool
  s0 --> s2: the model answers [output passes its schema]
  s0 --> s3: a person stops it
  s1 --> s4: the router writes, holds or refuses
  s1 --> s3: a person stops it
  s4 --> s3: a person stops it
  s4 --> s0: the result goes back to the model
  s0 --> s5: the budget runs out
```

### Its program shape

```ts
// packages/naive/src/engine/agents/loop.ts (proposed)
export const reasoningLoop = (input: {
  run: string; step: string;            // the session run:<run>/<step>, so evidence is gathered as today
  prompt: string;                        // the step's skill section
  output: Schema.Schema<unknown>;        // the step's output schema
  tools: ReadonlyArray<RouteTool>;       // routes the step may write and read, never anything else
  budget: number;                        // model calls
}): Effect.Effect<LoopResult, ModelError | BudgetSpent, Model | Router | Timeline> => notImplemented();
```

`Model` is a port with one adapter per provider (an OpenAI-compatible endpoint first, which covers Ollama). Keys come from the environment by variable name only, as today.

### Runtime view: a hosted generate step

Trigger: the runner reaches `identify-competitors` in a hosted run, where the `agent` hook is the loop. Actors: the program, the model, the router, the founder. Where: the tenant's runtime.

```mermaid
sequenceDiagram
  participant P as program (runner)
  participant L as reasoning-loop node
  participant M as model
  participant R as router
  P->>L: start (prompt, schema, routes, budget)
  L->>M: ask
  M-->>L: tool call: write purpose/competitor/acme
  L->>R: write as strategy-agent, session run:<run>/identify-competitors
  R-->>L: held as a draft for a person
  L->>M: "held as a draft" fed back
  M-->>L: final output
  L->>L: output passes the schema: done
  L-->>P: result; evidence gathered from provenance
```

Failure scenarios: a refused write is fed back and the model must change course; a schema failure is fed back and costs one call; the budget runs out and the step fails, so a required step fails the run; a person stops the loop and the step fails. Not built: all of it. Built: the router, the gate, provenance, the agent hook, evidence gathering.

## The build, in order

The pilot first (PRs 1 to 4 above), then: 5 parallel groups, 6 child runs, 7 rerun from a step, 8 the run event stream, 9 `naive runs show`, 10 memory search, 11 the reasoning loop with one model adapter, then Mentura's LangGraph agents moved onto the runner. Each one gets its model checked again before code.

## Open questions

1. Should the typed module replace the JSON at once for this one workflow, or should both live side by side with the stale check? I recommend side by side until all 400 move.
2. Should a waiting run expire after a set time, as a worker does? I recommend no timer in the pilot, and a reminder decision instead.
3. Is `try-the-product` right as a person step? I think so: it acts in the world under the business's name.
