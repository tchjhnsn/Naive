# Naive's architecture

> Read `VENTURE_IN_A_BOX_2026-12-03.md` first (EE-301). It is the top-level frame: Naive is a venture in a box, one live model of a business in which everything the business is and does is a stateful object in one graph. This document is unchanged and still holds. Its eight viewpoints are views of that graph, and it is where each stakeholder concern, each governing check and each "not built" lives.

Date: 2026-11-28. This is an architecture description after ISO/IEC/IEEE 42010:2022, not a plan. It describes the system that is in this repository at this commit. Every claim about the system was read in the code, and each one names the file it was read from. The stakeholders and their concerns are the one judgement in it. Anything the code does not do says "not built" in the sentence that mentions it.

It replaces two documents as the overview: `docs/design/NAIVE_SYSTEMS_2026-11-01.md`, which described the six question systems before the role library, the judge seam and proof of work existed, and `docs/design/MONOREPO_ROUTER_INVERSION_2026-11-05.md`, which described the unit layering while it was still being built. Both stay as the record of what was decided then.

The decisions this describes are in `docs/decisions/decisions.json`, cited by id. The ones that shaped the structure most are EE-118 (Naive in its own repository), EE-125 (Effect), EE-126 (phase modules), EE-159 (the compiled package), EE-161 (durable work), EE-178 (offline sync), EE-217 (prerequisites), EE-220 (pre-registration), EE-221 (bets), EE-227 (proof of work), EE-229 to EE-251 (the role library and the roles of each function), EE-235 (digital workers), EE-236 (staffing), EE-237 (role programs), EE-252 to EE-263 (the judge seam, question files, step engines and the judge sites).

## Contents

- [Stakeholders and their concerns](#stakeholders-and-their-concerns)
- [Viewpoints](#viewpoints)
- [View 1. Units and the order they import in](#view-1-units-and-the-order-they-import-in)
- [View 2. Records, routes and sources](#view-2-records-routes-and-sources)
- [View 3. The write path](#view-3-the-write-path)
- [View 4. The judge seam](#view-4-the-judge-seam)
- [View 5. Roles, agents and workers](#view-5-roles-agents-and-workers)
- [View 6. Workflows, step engines and proof of work](#view-6-workflows-step-engines-and-proof-of-work)
- [View 7. Phases, prerequisites, due work and the loop](#view-7-phases-prerequisites-due-work-and-the-loop)
- [View 8. Distribution, runtime and the boundary with an app](#view-8-distribution-runtime-and-the-boundary-with-an-app)
- [Correspondences and how to check this description](#correspondences-and-how-to-check-this-description)
- [Where the documents and the code disagree](#where-the-documents-and-the-code-disagree)
- [What is not built](#what-is-not-built)

## Stakeholders and their concerns

| Stakeholder | Concerns |
| --- | --- |
| The founder, who owns Naive | That no agent decides anything a person must decide. That work an agent reports is proved by the venture's own log. That a change to one part does not reach another part it should not touch. |
| A founder using Naive on a venture | That records are theirs, readable as files, and never lost when the network is gone. That the order of work is enforced rather than remembered. That nothing private leaves the machine without their word. |
| A role that builds Naive, agent or person (`agents/`) | Where a change belongs, which unit may import which, and which check proves the change. |
| An agent acting in a venture | What it may read, what it may write, and what it must prove. |
| An app that embeds Naive, today Mentura | A stable package boundary, no vendor inside Naive, and hooks for everything the host owns. |
| A verifier, the founder or the requirements engineer | That each claim in a description traces to code and to a check that fails when the code changes. |

## Viewpoints

Each viewpoint frames some of those concerns, has one model kind, and is governed by code that fails when a view and the system disagree.

| Viewpoint | Frames | Model kind | Governing code |
| --- | --- | --- | --- |
| Module | Change isolation, where code belongs | Unit import graph | `scripts/dependency-rules.ts` |
| Information | Records as the system of record, their shape and their home | Record types, routes, connectors | `packages/naive/src/records/data-model.json`, `packages/naive/src/checks/check-data-model.ts` |
| Behaviour, write | Who may write what, and what is refused, held or recorded | Ordered write path | `packages/naive/src/router/router.ts`, `packages/naive/src/interfaces/tests/gate-test.ts` |
| Behaviour, judgement | Where a classifier answers, and who allowed it | Request and answer sequence | `packages/naive/src/engine/caching.ts`, `packages/naive/src/checks/check-judges.ts` |
| Allocation | Which role does which work, and what a running agent may touch | Roles, reach, workers | `packages/naive/src/roles/roles.ts`, `packages/naive/src/checks/check-roles.ts` |
| Process | How work runs and how a run is proved | Workflow, step, run package | `packages/naive/src/engine/workflow-run.ts`, `packages/naive/src/engine/run-proof.ts` |
| Control | What may start, when, and on whose word | Triggers, locks, loop modes | `packages/naive/src/engine/due.ts`, `packages/naive/src/engine/prerequisites.ts`, `packages/naive/src/engine/loop.ts` |
| Deployment | What ships, where it runs, and what the host owns | Package and runtime | `scripts/build.ts`, `packages/naive/src/core/runtime.ts`, `packages/naive/src/checks/check-boundary.ts` |

## View 1. Units and the order they import in

A unit is a folder of `packages/naive/src`, another folder of `packages/naive`, another package under `packages/`, or a tracked top-level folder. `unitOf` in `scripts/dependency-rules.ts` decides which. Units import each other without cycles, and `scripts/dependency-rules.json` now lists no known cycle, so any cycle fails the check.

The graph below is the one `node scripts/dependency-rules.ts --graph` prints at this commit. An arrow points from the importer to what it imports.

```mermaid
flowchart BT
  core["core: venture paths, provenance, blobs, judge protocol, Effect services"]
  records["records: schemas, data model, route table, validator"]
  phases["phases: one module per lifecycle phase"]
  terms["terms: the EE-095 term engine and the ontology"]
  store["store: connectors, as-of reads, record writes"]
  frameworks["frameworks: telos and ambition-tier adapters"]
  engine["engine: the framework's logic"]
  checks["checks: the check and lint programs"]
  functions["functions: the 13 function modules"]
  roles["roles: the role library"]
  router["router: call, writes, reads, gates, orchestration"]
  interfaces["interfaces: CLI, MCP, HTTP API, harness adapters, skills"]
  records --> core
  phases --> core
  terms --> records
  terms --> core
  store --> core
  store --> records
  frameworks --> core
  engine --> core
  engine --> records
  engine --> store
  engine --> phases
  engine --> frameworks
  checks --> engine
  checks --> terms
  functions --> engine
  functions --> terms
  engine --> roles
  checks --> roles
  router --> engine
  router --> checks
  router --> functions
  router --> terms
  interfaces --> router
  interfaces --> checks
  interfaces --> functions
```

The measured edge counts, importer to imported, from the same command:

| Unit | Imports |
| --- | --- |
| `packages/naive/src/records` | core 4 |
| `packages/naive/src/phases` | core 2 |
| `packages/naive/src/terms` | records 4, core 3 |
| `packages/naive/src/store` | core 25, records 3 |
| `frameworks` | core 1 |
| `packages/naive/src/engine` | core 340, records 85, store 33, phases 8, frameworks 4 |
| `packages/naive/src/checks` | core 146, engine 97, records 61, store 9, terms 6, phases 2, frameworks 1 |
| `packages/naive/src/functions` | engine 24, core 14, records 5, terms 4, store 2, phases 1 |
| `packages/naive/src/roles` | core 2, checks 1 |

The table is the measurement of 2026-11-28. Since then the role library's loader has moved from `engine/agents/` to `packages/naive/src/roles/roles.ts` (TOP_DOWN_REORGANIZATION R2), so `engine` and `checks` import `roles`, and `roles` imports only `core`.
| `packages/naive/src/router` | engine 91, core 73, records 17, store 9, checks 1, functions 1, terms 1, frameworks 1 |
| `packages/naive/src/interfaces` | engine 117, router 95, core 78, store 14, functions 13, records 10, checks 8, frameworks 1 |

Four things in that table are easy to get wrong, so they are stated plainly.

- `engine` does not import `terms`. The term engine is read by `checks`, `functions` and one dynamic import in `router/raw-source.ts`.
- `phases` sits directly above `core` and is imported by `engine`, `checks` and `functions`. A phase's name, question and gate are defined in `packages/naive/src/phases/<id>/phase.json` and read only through `packages/naive/src/phases/phases.ts`.
- `frameworks` is a top-level unit, not part of `packages/naive/src`. It holds the swappable frameworks for thinking, and `packages/naive/src/engine/canonical.ts` reads a venture's telos through its adapter.
- `checks` imports `roles`, not the other way round. A library role may ship a role program beside its `role.json`, and that `role.ts` imports only types from `packages/naive/src/checks/role-program.ts`; it reads records through `ctx.recordsOf`, which the program runner passes in.

Two rules beyond the cycle rule are in `scripts/dependency-rules.json`. `packages/naive/src/records/index.ts` is a leaf, so the resolver every unit reads imports nothing outside itself. `packages/naive/src/engine/signals` is private, so only its own files and `packages/naive/src/engine/signals.ts` may import it. The fourth rule holds every dependency to one version across the root manifest and its workspaces; the root declares no `workspaces`, so today it covers the root alone.

Why the order is this way. A record type and its schema are data, so they sit at the bottom and nothing in them can call back up. The gate, the reach rules and the freeze rules are pure functions in `engine`, and the router composes them, so the rules can be tested without a router and the router cannot be bypassed by a module that holds a rule. What becomes harder is a rule that needs to run a route. That rule belongs in `router/orchestration/`, which is why the seam detectors and the signal commit live there and not beside the checks they call.

## View 2. Records, routes and sources

A venture is a folder of JSON records. `packages/naive/src/records/data-model.json` names every record type, the layer that owns it, the function that owns it, its schema, where its records live and what it references. At this commit it holds 194 record types across six layers, with 175 schema files in `packages/naive/src/records`. Of those types, 122 are a venture's, 64 are the method's and 8 are a workspace's.

Three fields on a record type decide how it behaves.

- `writer` says who may write it. 19 types are a function's, 3 are a person's alone, and 2 are the signal projector's. The rest have no writer and are open to any actor the gate allows. `writerRule` in `packages/naive/src/engine/gate.ts` is the one place that reads it.
- `data` says what kind of data it is: master, reference, transactional or derived. A log is held to transactional (EE-184).
- `function` is one of the 13 ids in `packages/naive/src/functions/departments.json`, or null when several functions share the type.

The route table is generated from the data model and the kit manifests, never written by hand, so it cannot drift from the files. `routes()` in `packages/naive/src/records/routes/routes.ts` returns 273 routes at this commit: 182 record routes and 91 command routes. `docs/reference/ROUTES.md` is the generated reference and matches the table exactly. The conventions follow the Next.js App Router (EE-032), which `packages/naive/src/router/router.ts` documents at its head: `[id]` for a collection item, `layout` for the context an agent is given, `not-found` answering with a template, route groups by phase, and `@slot` for `system/overview`.

A record is read and written through the connector for the source it lives in, so a record type can live in a GitHub repository or in the venture's own folder without the route changing.

```mermaid
flowchart TD
  dm["data-model.json: 194 record types"] --> table["route table: 273 routes"]
  kits["kit manifests"] --> table
  table --> call["router call"]
  call --> conn["store/connectors: the source for this record type"]
  conn --> venture["the venture's own folder, the default"]
  conn --> other["another source named in knowledge/sources.json"]
  call --> prov["provenance.jsonl: one hash-chained line per write"]
  prov --> blob[".naive/blobs: the bytes each line names"]
  blob --> asof["store/as-of.ts: a record as it was at a transaction time"]
```

Every write through the router appends one line to the venture's `provenance.jsonl` and writes the bytes to the blob store first, so a line written since blobs exist always has its blob. `packages/naive/src/core/blobs.ts` holds the store, keyed by the line's own SHA-256. `readAsOf` in `packages/naive/src/store/as-of.ts` reads a record as it was at a transaction time from those blobs, and returns null for a version written before blobs existed, because nothing backfills them. This is what makes an as-of read, a researcher's read clamp, a sync base copy and proof of work all read the same history.

## View 3. The write path

Every write through the router goes through one function, `writeRecord` in `packages/naive/src/router/router.ts`, an Effect over `VentureFs` and `Provenance`. `call` runs it with `runPromise`. Every refusal and every held draft below is in that function, in this order. The order is the architecture. A rule that must be a refusal rather than a draft sits before the gate, and a rule that depends on the record being valid sits after the schema.

```mermaid
flowchart TD
  start["call: write a record route"] --> own["one writer per file: ownerOfWrite"]
  own --> claim["handoff claim and brief: handoff-claim.ts"]
  claim --> reach["agent and worker reach: agents/reach.ts"]
  reach --> life["goal and worker lifecycle: goals.ts, agents/workers.ts"]
  life --> wsr["workspace rules: looseningRefusal, EE-264"]
  wsr --> pre["prerequisites lock: prerequisiteOfWrite, EE-217"]
  pre --> schema["the schema, through RecordValidator"]
  schema --> freeze["pre-registration and bet freezes: EE-220, EE-221"]
  freeze --> check["independent write check: write-check.ts, EE-257"]
  check --> gate["the gate: engine/gate.ts, reads the number, calls no model"]
  gate --> settle["only a person settles a decision or a goal, or commits a version: EE-058, EE-210, EE-264"]
  settle --> write["write through the connector, or hold a draft in _drafts/"]
  write --> log["provenance line, blob, detection ledger trial"]
  own -. refusal .-> stop["refused, nothing written"]
  reach -. refusal .-> stop
  life -. refusal .-> stop
  wsr -. refusal .-> stop
  pre -. refusal, or a person's override on the line .-> stop
  schema -. refusal .-> stop
  freeze -. refusal .-> stop
  gate -. refusal .-> stop
  gate -. hold .-> draft["a draft for a person to accept"]
  settle -. hold .-> draft
```

What each step does, and where it is.

- One writer per file. `ownerOfWrite` in `packages/naive/src/router/gate-hooks.ts` refuses every actor but the signal projector for a projection record, and every agent for a person-only record such as a research program. It runs before the schema, the gate and any source.
- Reach. `reachRefusal` in `packages/naive/src/engine/agents/reach.ts` holds a `<function>-agent` to decisions, handoffs and its own function's routes, and a digital worker to the globs its deployment record names, narrowed on every write to its role's reach and its deployer's. A worker whose record is missing, is not active or has expired has no reach at all.
- Lifecycle refusals. A goal's status, a worker's status and a handoff's claim move only along their state machines. `goalWriteRefusal`, `workerWriteRefusal` and `handoffWriteRuleEffect` are pure functions over the stored record and the input.
- Workspace rules. A venture's `naive.config.json` may tighten a rule its workspace set in a decided decision and never loosen it, so `looseningRefusal` in `packages/naive/src/engine/workspace-rules.ts` refuses such a write for a person and an agent alike (EE-264).
- The prerequisites lock. `prerequisiteOfWrite` refuses a write to a route that only blocked function workflows write, for an agent and for a person alike, and fails closed on an entry it cannot resolve. A person may pass an override, which the provenance line keeps. An agent never may.
- The schema. `schemaFailureEffect` validates the whole record before anything reaches any source, so a record that does not match its schema is never written anywhere.
- The freezes. Once a person registers a pre-registration, its thesis, method, measures, thresholds and decision rules never change, for a person too, and a bet's claim freezes the same way. `packages/naive/src/router/pre-registration.ts` and `packages/naive/src/router/bets.ts` hold the rules, and they are refusals rather than drafts, so there is nothing for anyone to accept.
- The independent write check. With a person's judge consent, and only when a gate rule with `confidence_below` covers the write, `packages/naive/src/router/write-check.ts` asks the judge about the redacted record and sets `confidence` to the lower of its two readings, with `confidence_by` judge. The agent's own number is kept as `agent_confidence` and never wins. With no judge the agent's number stands and the answer says why.
- The gate. `evaluate` in `packages/naive/src/engine/gate.ts` reads `naive.config.json`, the package rules and the record's decision class, and answers refuse, hold or pass. It imports `node:fs`, `node:path`, `packages/naive/src/platform/access.ts` and `packages/naive/src/engine/naive-config.ts` and nothing else, so it calls no model. It reads the number the step before it left.
- Settling. An agent's write that marks a decision decided, names who approved it, or moves a goal's status is held as a draft whatever the class, so a person accepting the draft is the person's act.
- The write. A held draft goes to `_drafts/`. A write to another source goes through that source's connector, and a pull-request source opens a draft pull request, which merging accepts. An attribute mastered elsewhere (EE-042) is written to its own system of record as its own object, and the record keeps the rest.
- The record. One provenance line per file written, with the bytes in the blob store, and a trial appended to the detection ledger when the venture keeps the gate's detector.

Everything above runs inside the Effect program, so a failure is a tagged error from `packages/naive/src/core/effect/errors.ts` and not a thrown string, and a test provides `MemoryFs` instead of touching a disk. `packages/naive/src/platform/check-write-scope.ts` runs the router and engine tests with a preload that fails on any write outside the venture under test.

The router addresses a venture by default. A call with `scope: "global"` (`mentura decisions/<id> write --scope workspace`) addresses the workspace instead, the folder at or above it that holds `naive-workspace.json`, and serves only `decisions` and `decisions/[id]`, so a workspace decision meets the same write path and lands in `decisions/` beside the workspace file with its provenance line. A decided workspace decision that sets fields of `naive.config.json` flows down: `configFor` and the premise, artifact and publish lints read each venture's config with those settings over it (EE-264).

Code outside the router writes a record only through `writeRecord` in `packages/naive/src/store/record-write.ts`, which checks the schema and appends the provenance line but runs no gate. `packages/naive/src/platform/check-direct-writes.ts` fails on any other direct write that is not named with its reason in `packages/naive/src/platform/direct-writes.json`, a list that only shrinks.

## View 4. The judge seam

Naive asks a classifier, not a generative model, wherever the answer is one of a known set, a yes or no, or a level. There is one seam. `judge()` in `packages/naive/src/engine/caching.ts` answers a typed request with every answer it can reuse and asks the judge only the rest, in one request.

```mermaid
sequenceDiagram
  participant Caller as a site, a lint, a lifecycle or a workflow step
  participant Q as its question file, beside its module
  participant Judge as judge in engine caching.ts
  participant Host as the judge, NAIVE_JUDGE_CMD or the host hook
  participant Log as the judge answer log
  Caller->>Q: load the questions, fill the placeholders
  Caller->>Judge: one state and every question over it
  Judge->>Judge: reuse cached answers, keep what is left to ask
  Judge-->>Caller: JudgeWithheld "not-consented" unless judge.send with judge.set_by names a person
  Judge-->>Caller: JudgeWithheld "no-judge" when no judge answers here
  Judge->>Host: the remaining questions, redacted by the caller
  Host-->>Judge: the answers with probabilities
  Judge->>Log: one line with the site, the question ids, the model and the tokens
  Judge-->>Caller: the answers
  Caller->>Caller: read each answer against the detector's line, else fall back to the offline rule
```

Four pieces make a judge site, and each has its own check.

- The questions are data. Each site keeps them in `<site>.questions.json` beside its module and loads them through `questionsBeside` and `question` in `packages/naive/src/core/judge-questions.ts`, which fills placeholders and refuses a missing one by name. There are 32 question files at this commit. The question kinds are the Noul, Choice, Score and Box of `packages/naive/src/records/judge-question.schema.json`, the one definition the protocol's types come from.
- The line is a detector's. `packages/naive/template/governance/detectors/` ships 40 detectors, each at Typesafe's default line of 0.7 and 0.3 until a person accepts a change through the detection ledger. A venture's own copy overrides the shipped one.
- Consent is a person's. `judgeConsented` in `packages/naive/src/engine/caching.ts` requires `judge.send` true and `judge.set_by` naming a person in `naive.config.json`. A caller passes `send` itself only when it read a person's consent of its own, such as the beta's feedback routing or a person's `--send` flag. With no consent nothing is sent, the call throws `JudgeWithheld`, and the caller runs its offline rule and says it was not asked.
- `packages/naive/src/checks/check-judges.ts` holds the four together. It fails on a site that is not its file's name, a module that does not name the site, a detector Naive does not ship or whose line differs from the file's, Choice options that differ only in case or spacing, criteria that need arithmetic or a date, and an unused or undeclared placeholder.

Judge sites that a workflow step can be handed to are a registry. `SITES` in `packages/naive/src/engine/step-judge.ts` holds seven: `feed-decisions`, and the six weekly reviews in `packages/naive/src/engine/weekly-judges.ts`. A site prepares either a rule, which settles the step with no judge asked, or a request with an optional next request staged from the answers so far, at most six, and a reader that turns the answers into one call. The 559 judge steps in the shipped workflows fall into three groups. 370 name a question file whose site is in the registry, 364 of them `feed-decisions` and one each of the six weekly sites. 92 name a question file whose site is not in the registry, `citation-check`, `case-triage` or `spend-match`, and the runner builds no state for those sites yet. 97 carry their questions inline instead of naming a question file, all of them on the `step-criteria` detector, and the runner builds a state only for a question file. In the last two groups the step goes to the agent harness with the reason in its result (not built).

Judgement elsewhere follows the same shape without a workflow step. The guardrail screen (`packages/naive/src/engine/screen.ts`) quarantines untrusted text before it enters a record or a prompt, finding secret-shaped content in code first and sending nothing when it does. The citation check (`packages/naive/src/engine/citations.ts`) checks a quote in code before asking the judge whether the field supports the claim. Task routing, the lints that read meaning, interview coding, meeting memory and skill suggestion each keep their rule and ask the judge beside it. In every one of them a judge proposes and a person decides.

## View 5. Roles, agents and workers

A role is a module, read in one place. `packages/naive/src/roles/roles.ts` reads the library at `packages/naive/src/roles/<id>/role.json` beside the role's SKILL.md, a venture's own roles at `<venture>/governance/roles/<id>/role.json`, which overlay the library role of the same id whole, and Naive's own roles at `agents/<id>/role.json`, a scope of their own that no venture sees. The library has 88 roles at this commit and Naive's own scope has 7. The function agents, `<function>-agent` and `<function>-researcher`, are derived from the 13 functions and are in no file.

```mermaid
flowchart TD
  lib["the role library, 88 roles"] --> merged["the role as it is read"]
  vrole["a venture's own role of the same id"] --> merged
  nrole["Naive's own roles in agents, 7 of them"] --> merged
  fn["the 13 functions in departments.json"] --> agent["the function agents and the researchers"]
  agent --> merged
  merged --> brief["the agent brief, engine agents brief.ts"]
  merged --> reach["the write reach, engine agents reach.ts"]
  merged --> prog["the role program, checks role-program.ts"]
  merged --> worker["a digital worker record in operations workers"]
  worker --> reach
  brief --> run["naive agent run, or the agent brief over MCP"]
  worker --> staff["the staffing plan, engine staffing.ts"]
  prog --> rolecheck["naive role check"]
```

- A role says what it reads, what it makes, which APQC elements it answers for and who verifies it. `packages/naive/src/checks/check-roles.ts` holds every one of those links: a verifier that is a known role and never itself, at most one role accountable for an element, an accountable role inside its function or a lead whose portfolio covers it, an O*NET code with the same title, and a person role that grants no agent tier.
- A role program is the deterministic check of what a role makes. `packages/naive/src/checks/role-program.ts` derives a default program from the role's own `role.json`, and a library role may add checks in `role.ts` beside it. Naive never imports a venture's `governance/roles/<id>/role.ts`, because the venture folder is data that agents write and sync copies between machines.
- A running agent is a digital worker, recorded at `operations/workers/<id>.json`. Its status moves only along the worker kind's table in `packages/naive/src/engine/kinds/worker.ts`, run by the one machine of the venture graph (EE-300), and only a person activates or resumes one. `packages/naive/lean/Naive/Workers.lean` proves three properties of that table over any run of events: ended absorbs, only a person activates, and a worker's writes never widen. `node scripts/graph-lean.ts` writes the table and every state, event, guard reading and actor of it as a case into `packages/naive/lean/Naive/Generated/GraphTables.lean` and `packages/naive/lean/Naive/Generated/GraphCases.lean`, which `lake build` checks against the model, so the TypeScript and the proof cannot drift apart silently.
- Staffing is where the role library becomes a staffed business. `packages/naive/src/engine/staffing.ts` asks the specification gates in `packages/naive/src/phases/spec-gates.json` of the venture's own records, refuses to draft a plan while a question through 1B is unanswered, and files the plan as one open decision whose candidates are sets of proposed workers. Only a person decides it and only a person applies it.

The identity an actor claims is declared, not proved. `packages/naive/src/router/acting.ts` reads the acting role from the call or from `MENTURA_ACTOR_ID`, and refuses only the projector's reserved id. Signed identity is not built.

## View 6. Workflows, step engines and proof of work

A function module ships its workflows as data. At this commit the 13 modules hold 398 workflows with 2,722 steps. Every step names the engine that decides its output (EE-254), and `packages/naive/src/engine/step-engine.ts` holds the four and the rules `packages/naive/src/checks/check-functions.ts` enforces.

| Engine | What decides the step | Steps at this commit |
| --- | --- | --- |
| `generate` | a generative model through the agent harness | 1,566 |
| `judge` | a classifier within a detector's line | 559 |
| `person` | a person: a decision, a value, a commitment, a relationship or a one-way door | 445 |
| `code` | a deterministic rule: counts, sums, dates, set differences, the gate | 152 |

```mermaid
flowchart TD
  run["naive workflow run, one function workflow"] --> lock["blocked by prerequisites, EE-217"]
  lock -->|blocked| refuse["refused, exit 3"]
  lock -->|clear| step["one durable activity per step"]
  step --> judge["judge, through the seam, its call to the write step"]
  step --> gen["generate, NAIVE_AGENT_CMD under the step's own session"]
  step --> person["person, skipped so it stays on the skipped ledger"]
  step --> code["code, to the agent, because its runner is not built"]
  judge --> result["one result per step, from done to skipped"]
  gen --> result
  person --> result
  code --> result
  result --> gather["the runner gathers evidence from the provenance log by session"]
  gather --> log["the run log, the run and its package"]
  log --> verify["verifyRun, pure, each result against the log and the blobs"]
  verify --> verdict["proven, considered, reasoned, unproven, skipped, missing or not allowed"]
  verdict --> review["the judge's review flags steps it doubts, and never changes a verdict"]
```

An agent's word that it finished a step is not evidence. `packages/naive/src/engine/run-proof.ts` checks each step's result against what the venture recorded: every provenance line the step claims must be in this log after any chain break, under the step's session, by the role that ran the run or a digital worker of its function, inside the step's window, written through the router to a route the step may write, and with its bytes in the blob store. A judge step writes nothing, so its evidence is its line in `.naive/judge-answers.jsonl`, named by hash. The agent never lists its own evidence. `packages/naive/src/engine/workflow-run.ts` gathers it from the log.

`verifyRun` is pure, which is what lets the same function check a run the runner observed and a run a person recorded by hand with `naive due record`. Reading the venture around it is an Effect over `VentureFs`. `packages/naive/src/engine/phase-proof.ts` lifts the same proof to a phase: each record type the gate names has a file whose bytes match its last recorded write or a person's baseline, and the latest finished run of each phase workflow verifies, so `naive phase` refuses a phase change without proof unless a person overrides it.

## View 7. Phases, prerequisites, due work and the loop

Four modules decide what may happen next, and they are separate on purpose. One says what a workflow needs before anyone may run it, one says what is due, one says how far the system may go on its own, and one says what the phase expects.

```mermaid
flowchart TD
  phase["the venture's phase module, phase.json, EE-126"] --> active["the workflows active in this phase"]
  flow["a workflow trigger, intake, schedule, event or request"] --> due["naive due, due, blocked or not due"]
  req["requires, records, meetings and decisions"] --> prereq["prerequisitesOf, met or missing, fails closed"]
  prereq --> due
  active --> due
  box["an open time box, a campaign or a sprint, EE-186"] --> mode
  due --> loop["naive loop plan and tick"]
  cfg["loops in naive.config.json, venture, function, workflow"] --> mode["the mode, manual, ask or auto"]
  mode --> loop
  loop -->|manual| nothing["starts nothing"]
  loop -->|ask| decision["one open decision per occurrence, start or skip"]
  loop -->|auto| runner["the observed runner, as the function agent"]
  decision --> runner
  runner --> gate["every write still meets the gate as that role"]
  runner --> proof["the run is recorded with its proof"]
```

- Prerequisites are the lock on the order of work (EE-217). `prerequisitesOf` in `packages/naive/src/engine/prerequisites.ts` is the one verdict every caller reads, and it fails closed, so an entry it cannot resolve counts as missing. The chain Naive ships is data in the workflow files, strategy before products and products before what is sold. Only a person loosens an entry, because the schema holds `prerequisites` in `naive.config.json` to a `set_by` person.
- `packages/naive/src/engine/due.ts` reads each workflow's trigger, the run log and the provenance log, and says which workflows are due and why. A failed run does not move a schedule. A skipped run settles the occurrence the way a finished one does.
- The loop never goes past the gate. In `auto` it starts the workflow through the observed runner as the function agent, and every write that agent makes meets the gate as that role, a held write still waits for a person, and a one-way door is still a person's. A tick holds `.naive/loop.lock`, so two loops do not start the same workflow.
- The phase module is the only place a phase's name, question, gate and active workflows are defined. `packages/naive/src/engine/lifecycle.ts`, need-now and Product Anatomy read them through `packages/naive/src/phases/phases.ts`.

What is left behind is a record of its own. `packages/naive/src/engine/skipped.ts` lists every occurrence a person skipped and every step a finished run left out, in the order APQC's framework gives, and the loop never acts on one.

## View 8. Distribution, runtime and the boundary with an app

Naive ships as one npm package, `naive-framework`, built from this repository. Node does not strip types under `node_modules`, so the package cannot ship `.ts` files for an app to import. `scripts/build.ts` writes `dist/`, a mirror of the files `npm pack` lists, at the same relative paths, with every `.ts` and `.mjs` outside fixtures compiled to `.mjs` and every other file copied unchanged (EE-159). A module that finds its JSON, its templates or a script by its place in the tree finds them in `dist/` too. The package's `exports` and `bin` point into `dist/`, and each export's types condition names the source file, so an import by its `.mjs` name is typed from the `.ts` source. The repository's own tests and CLIs run the source.

```mermaid
flowchart LR
  src["the source tree: packages/, frameworks/, schema/, docs/reference/"] --> build["scripts/build.ts"]
  build --> dist["dist/: the compiled mirror, exports and bin point here"]
  dist --> app["an app: Mentura's console and platform, in another repository"]
  app -->|hooks and environment commands| naive["Naive at run time"]
  naive --> laptop["a laptop: NAIVE_JUDGE_CMD, NAIVE_AGENT_CMD, git, the file system"]
  naive --> hosted["hosted: NAIVE_RUNTIME=hosted, only the host's registered hooks"]
  copy["a working copy of a business's records"] -->|naive sync push| store["the business store at a host"]
  store -->|naive sync pull| copy
```

- The boundary is checked, not trusted. `packages/naive/src/checks/check-boundary.ts` fails on any import or string literal in Naive's code that names a path under `platform/` or `console/`, and on any connector in the registry that fetches, opens a socket or holds a credential. An app hands Naive its modules by configuration instead, through an environment variable or through `registerConnector` in `packages/naive/src/store/connectors/index.ts`.
- One module reads `NAIVE_RUNTIME`. `packages/naive/src/core/runtime.ts` says whether a run is hosted and holds the hooks a host registers for judge, site, trace, sandbox, git and SQL. A hosted run spawns no command an environment variable names, and every feature that needs a hook the host did not register refuses with a message naming the feature and why. On a laptop none of it is consulted.
- Durable work is a choice of engine, not a dependency. `packages/naive/src/core/effect/durable.ts` runs on memory by default, on SQLite under the venture's own folder, or on the host's SQL client from the `sql` hook, so Naive depends on no database driver.
- Offline sync rests on the same split (EE-178). `packages/naive/src/engine/sync.ts` keeps the sync point, each record's base version and its base content hash in the working copy's own `.naive/sync.json`, reads each base copy from the blob store, merges base, local and store, files each same-field conflict as an open decision, and moves the sync point last, so a pull that stopped halfway runs again and ends in the same place. `syncable(path)` is the one filter both directions use, and it passes only a JSON record the data model owns that a record route takes writes for, so a host cannot push a path into a working copy that the copy would never send. Naive names no vendor. The host is a flag or `sync.host` in `naive.config.json`, and the token lives in the operating system's keychain, never in the business folder.

The dependency this view rests on is Effect, pinned exactly at 4.1.5 as a peer dependency and a dev dependency, with its source vendored read-only at `repos/effect` at the same tag. `node scripts/vendored.ts` fails when the pin and the vendored copy differ.

## Correspondences and how to check this description

ISO/IEC/IEEE 42010 asks an architecture description to say how its parts correspond and how a reader knows it is still true. Here each concern has a view and a command that fails when the view and the code disagree.

| Concern | View | What fails when it drifts |
| --- | --- | --- |
| Change isolation between units | 1 | `node scripts/dependency-rules.ts` |
| A record's shape, home and writer | 2 | `node packages/naive/src/checks/check-data-model.ts`, `node packages/naive/src/platform/check-records.ts` |
| Nobody writes what is not theirs | 3 | `node packages/naive/src/interfaces/tests/gate-test.ts`, `node packages/naive/src/interfaces/tests/agent-reach-test.ts`, `node packages/naive/src/interfaces/tests/workers-test.ts` |
| Nothing is sent to a judge without consent | 4 | `node packages/naive/src/checks/check-judges.ts`, `node packages/naive/src/interfaces/tests/write-check-test.ts` |
| A role's links and what it makes | 5 | `node packages/naive/src/checks/check-roles.ts`, `node packages/naive/src/checks/role-check.ts` |
| A step's engine, and a run that is proved | 6 | `node packages/naive/src/checks/check-functions.ts`, `node packages/naive/src/engine/run-proof.ts` |
| The order of work, and what may start | 7 | `node packages/naive/src/engine/prerequisites.ts`, `node packages/naive/src/engine/due.ts` |
| The package and the boundary with an app | 8 | `node packages/naive/src/checks/check-boundary.ts`, `node scripts/build-test.ts`, `node scripts/vendored.ts` |
| Every claim in this document | all | `node packages/naive/src/checks/check-docs-claims.ts docs/design/ARCHITECTURE_2026-11-28.md` |

`node test.ts` runs all of them and reports each one, and CI runs it on every pull request.

The counts in this document were measured at this commit with these commands.

```
node scripts/dependency-rules.ts --graph                       the unit graph and its edge counts
node -e 'import("./packages/naive/src/records/routes/routes.ts").then(m=>{const r=m.routes();console.log(r.length,r.filter(x=>x.kind==="record").length,r.filter(x=>x.kind==="command").length)})'
node -e 'const m=require("./packages/naive/src/records/data-model.json");console.log(m.records.length,m.layers.length)'
ls packages/naive/src/records/*.schema.json | wc -l            the schema files
ls -d packages/naive/src/roles/*/ | wc -l                      the library roles
ls -d agents/*/ | wc -l                                        Naive's own roles
ls packages/naive/template/governance/detectors/*.json | wc -l  the shipped detectors
find . -name '*.questions.json' -not -path './node_modules/*' | wc -l
node -e 'const{readdirSync,readFileSync,existsSync}=require("node:fs");let f=0,s=0;const e={};for(const d of readdirSync("packages/naive/src/functions",{withFileTypes:true}).filter(x=>x.isDirectory())){const w=`packages/naive/src/functions/${d.name}/workflows`;if(!existsSync(w))continue;for(const x of readdirSync(w).filter(n=>n.endsWith(".json"))){f++;for(const t of JSON.parse(readFileSync(`${w}/${x}`,"utf8")).steps??[]){s++;e[t.engine]=(e[t.engine]??0)+1}}}console.log(f,s,e)'
```

## Where the documents and the code disagree

Each of these was found while reading the code for this description. None of them is fixed here, because this document describes and does not change. The file that owns each one is named so its owner can correct it.

1. `AGENTS.md` lists the unit order as core, records, terms and store, engine, checks, router, then interfaces. The measured graph has four more units in that order: `phases` above core, `frameworks` as a top-level unit that `engine` imports, `functions` between engine and router, and `roles` above checks. `engine` does not import `terms` at all.
2. `AGENTS.md` contradicts itself about `naive signals emit`. Its one-writer paragraph calls the command not built, and its signal paragraph documents what the command does. It is built. `packages/naive/src/interfaces/cli/naive.ts` dispatches it, and `EMIT_HINT` in `packages/naive/src/engine/gate.ts` is the refusal's hint.
3. The head comment of `packages/naive/src/engine/due.ts` says the loop is not built. `packages/naive/src/engine/loop.ts` is built (EE-183).
4. The head comment of `packages/naive/src/core/blobs.ts` says the file is kept as `.mjs` rather than `.ts` so that an app can load it. The file is a `.ts` file today, and the compiled package (EE-159) is what makes that safe, so the comment's reason no longer holds.
5. `packages/create-venture/package.json` still names `tchjhnsn/everything-ecosystem` as its repository. Naive moved to its own repository in EE-118.
6. `docs/design/README_DOCS_CONVENTIONS_2026-11-02.md` recommends that `docs/design/` be an archive with a README and a status per file, and that live reference move to `docs/reference/`. This document is live reference in `docs/design/`, as the work asked, and `docs/design/README.md` does not exist (not built).
7. `docs/design/NAIVE_SYSTEMS_2026-11-01.md` still describes an `identity/` folder replacing `foundation/`. The code keeps `foundation/` and has no `identity/` record type. That document now carries a note at its top pointing here.

## What is not built

Named here because an architecture description that leaves a hole unmarked reads as a promise.

- The observed runner builds a state only for the seven judge sites in `SITES`, and only for a step that names a question file. The 92 judge steps whose site is `citation-check`, `case-triage` or `spend-match`, and the 97 that carry inline questions on the `step-criteria` detector, go to the agent harness with the reason in the step's result.
- A code step has no runner, so `packages/naive/src/engine/workflow-run.ts` hands it to the agent and records that it did.
- Signed identity for a run is not built. A role and a session are declared through the call or the environment.
- Sync does not carry a record that is not JSON, the append-only logs, a file a record does not name by hash, or the gate on a merged record, and it does not resolve a whole-record conflict from a decision.
- Capability levels 4 and 5 in `packages/naive/src/engine/element-state.ts` need a measure bound to an element with results recorded against it, which Naive does not keep. No element is derived retired, because retirement has no record.
- Retries inside a loop tick, and a watch that survives a restart, are not built.
- Workspace decisions flow down only for the levels Naive can order (a lint rule's off, warn or error under the premise, artifact and publish lints, and `gate.fail_closed`). The fail-open and fail-closed modes of the other lints, gate rules, delegation and decision rights do not flow down, and a venture that holds ventures does not pass its own decisions down.
- Running the model cascade inside copy drafting is not built, and the quiet-function sentinels are design only.
