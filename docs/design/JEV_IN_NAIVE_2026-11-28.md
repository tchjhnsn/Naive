# Jev in Naive: where a classifier replaces generation

Date: 2026-11-28. Decisions: EE-252 (item 1, one judge seam), EE-255 (one agent command), EE-253 (item 2, question files and `check-judges.ts`), EE-254 (item 3, the engine field), EE-256 (item 4, feed-decisions on Jev), EE-257 (item 5, task routing and the independent write check), EE-258 (item 6, raw triage and customer case triage), EE-259 (item 7, guardrails on untrusted input), EE-260 (item 8, fetch-first answers and citation checks) and EE-261 (item 9, proof of work review) are built. Items 10 and 11 of the build plan are design only.

## Summary

Naive uses Jev, TypeSafe's System 1 model, in about 20 places, and the plumbing exists: a judge service, a judgment cache and detector lines. What was missing is a rule for when a step uses Jev, a generative model, code or a person. Without that rule, most judgments still go to a generative model or to whichever agent called.

The review read TypeSafe's docs (use-case map, API, pricing, patterns, primitives, known weaknesses, 14 cookbooks, two evaluations) and checked every Naive module and all 2,263 workflow steps against them.

Findings:

- 73 places where Jev fits: 13 P0, 35 P1 and 25 P2. Eleven of them are TypeSafe use cases Naive had never considered.
- The biggest single one is the feed-decisions step. It appears 364 times, ending nearly every function workflow. A generative model does it today, but matching a finding to an open decision is a classification.
- A first pass over the 2,263 steps found 297 that belong to a person, 295 judgments, 68 code, 258 code followed by a judgment and 1,345 that generate text. Of the generating steps, 185 hide a judgment that should become its own step.
- The docs and the code disagreed in nine places. Two modules called TypeSafe directly, and model steps never used the judge hook. Item 1 fixed most of them (see the last section).

What to build:

- One judge seam that every call goes through. Built (EE-252).
- An `engine` field on every workflow step, set to code, judge, generate or person, and checked by `check-functions.ts`. Built (EE-254); a person's review of each function's assignments is not built.
- The P0 sites, in about nine pull requests. Feed-decisions (EE-256), task routing and the independent write check (EE-257), raw triage and customer case triage (EE-258), guardrails (EE-259), the citation checks on copy (EE-260) and proof of work review (EE-261) are built; the rest are not built.

Cost and speed, from TypeSafe's docs: a judgment costs about $0.00015 and takes about 150 ms. A frontier model doing the same judgment costs 40 to 100 times more and takes 10 to 50 times longer. TypeSafe's own cascade measurement: a cheap model with Jev checks, escalating only on a failed check, was 96.5% correct at $0.49 per 1,000 tasks; a reasoning model on everything was 98.1% correct at $1.89 per 1,000 tasks. Naive keeps no price: the answer log records the model and the input tokens, and pricing them is the host's.

## How Jev works and where it is weak

Jev reads one state (text, JSON or an image) and answers many named questions about it in one request, all in parallel. It does not write prose and is not an agent: code owns the control flow.

| Question type | Answers with | Use for |
|---|---|---|
| Noul | the probability of yes | a single yes or no condition |
| Choice | one of up to 255 options, with probabilities and a confidence | classification and routing |
| Score | a position on 2 to 10 described levels, with a confidence | severity, quality, fit |
| Box | a region of an image | scans and screenshots |

All four are in Naive's protocol, `packages/naive/src/core/judge-protocol.ts` (EE-252). A Score is zero-based, as TypeSafe's provider in `repos/effect/packages/ai/typesafe` types it.

- Cost and speed: $0.042 per million input tokens, output free, about 100 to 150 ms a call, 64k tokens of context per request (262k with a long-context header).
- Calibration: outcomes given 0.2 happen about 20% of the time across many answers. TypeSafe measured how often an answer changes when the same question is asked again: 3.8% to 4.0% for Jev, against 6.2% to 34.8% for generative models.
- Customization: none by training. All tuning lives in the instructions, the option descriptions and examples placed inside the criteria. One good example moved a split answer from confidence 0.28 to 0.94.
- Starting lines, TypeSafe's defaults: a Noul is yes above 0.7 and no below 0.3, with the band between its own outcome; a Choice is trusted above a top probability of 0.7 to 0.9, depending on risk; a Score below confidence 0.5 goes to triage. The protocol module keeps the Noul pair as `LINES`.
- Model pinning: TypeSafe advises the versioned model id, because `jev-latest` changes with each release. Naive pins no model (EE-252). The judge behind the seam pins it, and its answer names the versioned id, which the log keeps.
- Known weaknesses (TypeSafe's model-jaggedness page): literal reading, math and numbers, date and time comparison, indirection, a large state full of irrelevant detail, adversarial content, contradictory instructions, Choice option order, and generation. So counting, sums and date arithmetic stay in code, the state is trimmed to what the question needs, and untrusted text is screened before it reaches an agent.

## The rule: an engine for every step

Built (EE-254), and the observed runner acts on it (EE-256, below). Each workflow step gets an `engine` field with one of four values.

| engine | What decides | Examples |
|---|---|---|
| code | a deterministic rule | counts, sums, dates, set differences, schema checks, the gate |
| judge | Jev, within a line a detector calibrates | classify, route, match, check against criteria, find a duplicate, screen |
| generate | a generative model through the agent harness (`NAIVE_AGENT_CMD`, EE-255) | write, draft, summarize, propose a new record |
| person | a person | decisions, values, commitments, relationships (EE-179), signatures, filings, approvals |

```mermaid
flowchart TD
  S[A workflow step] --> R{Can a rule decide it?}
  R -- yes --> C[engine: code]
  R -- no --> P{Is it a decision, a value, a commitment or a relationship?}
  P -- yes --> PE[engine: person]
  PE -.-> PR[Jev may rank or flag the options, never decide]
  P -- no --> K{Is the answer one of a known set, a yes or no, or a level on a scale?}
  K -- yes --> A{Does it need arithmetic or date comparison?}
  A -- yes --> C
  A -- no --> J[engine: judge]
  K -- no --> G[engine: generate]
  G --> CI{Does the text cite records?}
  CI -- yes --> J2[a judge step checks the citations]
  CI -- no --> D[done]
```

What `check-functions.ts` would enforce:

- A judge step names its questions, with their type, options and criteria, and its detector.
- A step whose activity is a person kind, or that raises a one-way door, cannot give its deciding part to a judgment or to generation.
- A generate step that writes cited content is followed by a judge step that checks the citations.
- A judge step whose criteria need arithmetic or date comparison is refused, because those go to code.

The first pass sorted the shipped steps by verb, so a person needs to review it.

| engine | steps |
|---|---|
| person | 297 |
| judge | 295 |
| code | 68 |
| code then judge | 258 |
| generate | 1,345 |

Of the generate steps, 185 should split into a judge step followed by a generate step. The feed-decisions step is one of these: the match goes to Jev, and only the write-up is generated.

## Where Jev was already in Naive

| Site | What it did | Change, and whether item 1 made it |
|---|---|---|
| `engine/triage.ts` (raw triage) | One Noul per venture and per duplicate candidate; duplicates by shared words | Built (EE-258): a Choice of where each fragment belongs over the caller's destinations with a companion Noul, code drawing at most three duplicate candidates by shared terms and a same, related or different Choice for each, and `triageEntry` asking through the seam. The one-way door Noul was already there. One Choice over the ventures is not built: the venture is still one Noul per venture. Item 1 removed its pinned model and its stale path. |
| `core/effect/host.ts` and `engine/caching.ts` | The Judge service and the judgment cache | Every call goes through them. Built for the five callers below, frames and the internal answer route. |
| `router/orchestration/model-steps.ts` | Generic classify, Noul, Choice and Score steps; read `MENTURA_MODEL_CMD` and never the judge hook | Built: judgments go through the seam and its hook, drafts through `NAIVE_AGENT_CMD`. |
| `engine/venture-type.ts` | One Noul per type at a line of 0.5; refused every hosted run | Built: it asks through the seam, hosted included. One Choice with a companion Noul is not built; the 0.5 line stays. |
| frames, the packages question matrix, the idea map and graph, site presence, the discovery harness, validation scores, docket eval | Built on the judge | Keep them. Item 1 removed their pinned `jev-latest`. The idea graph asks a Noul for every pair of ideas; screening each idea with a Noul first is not built. |
| `engine/feedback-route.ts` | Keyword fallbacks, designed for an injected client never built, and a `TYPESAFE_API_KEY` read | Built: one Choice over the five destinations through the seam, accepted at 0.95, the keyword fallback otherwise. The companion Noul is not built. |
| `product-anatomy/anatomy.ts`, `design-coverage/check.ts` | Called TypeSafe's API directly and pinned `jev-latest` and `jev-1.13.0` | Built: both ask through the seam, with `--send` as the person's consent. |
| `terms/operating-rules.json` Jev lines and the five detector files | Lines at 0.7 and 0.3 that nothing reads | Built (EE-253): every judge site has a detector and reads its line from its question file, which `check-judges.ts` holds equal to the detector's. |
| `engine/need-now.ts` | Claimed Jev re-scores its priors | Item 1 marked the sentence not built. |

## Architecture of the seam (built, EE-252)

```mermaid
flowchart LR
  subgraph Callers
    MS[model-steps.ts]
    VT[venture-type.ts]
    AN[product-anatomy/anatomy.ts]
    DC[design-coverage/check.ts]
    FR[feedback-route.ts]
    FM[frames.ts and system/judge]
  end
  Callers --> J["judge() in engine/caching.ts"]
  J --> V{request valid under core/judge-protocol.ts?}
  V -- no --> E[refused: not a judgment request]
  V -- yes --> CA{answer in the judgment cache?}
  CA -- every question --> OUT[answers, cache hit]
  CA -- some missing --> CS{"send passed by the caller, or judge.send with judge.set_by a person?"}
  CS -- no --> W1["JudgeWithheld not-consented: the caller's offline rule"]
  CS -- yes --> AJ["askJudge in core/effect/host.ts"]
  AJ --> H{NAIVE_RUNTIME hosted?}
  H -- yes --> HK[the host's judge hook]
  H -- no --> CMD[NAIVE_JUDGE_CMD]
  AJ -- no judge --> W2["JudgeWithheld no-judge: the caller's offline rule"]
  HK --> P[parse: versioned model id, input tokens, typed answers]
  CMD --> P
  P --> ST[store each answer in the cache]
  ST --> LOG[".naive/judge-answers.jsonl (record type judge-answer)"]
  LOG --> OUT2[answers, model, input tokens]
  HK -.-> M[Mentura's TypeSafe client: the key, the pinned model, retries]
```

- One seam. Every judge call in the five callers goes through `judge()` behind the judgment cache, which asks through `askJudge`. On a laptop it runs `NAIVE_JUDGE_CMD`; hosted, it uses the host's judge hook and spawns nothing. Naive holds no TypeSafe key and calls no TypeSafe endpoint. Mentura owns the client, the key, model pinning and retries on 429 and 529 (EE-041); that client is item 11 and is not built.
- Protocol. Naive's protocol has Noul, Choice, Score and Box, and the response carries the versioned model id and the input tokens. A malformed answer is dropped as unanswered, never passed on.
- Answer log. Every call from a venture appends one line to `.naive/judge-answers.jsonl` with the site, the model, the questions, which were cached and which asked, the input tokens and the answers, which a private request leaves out. A report of cost per site, or of drift after a model release, is not built.
- Privacy. Nothing leaves the machine until the caller passes `send` after reading a person's consent itself, or the venture's `naive.config.json` sets `judge.send` true with `judge.set_by` naming a person. `check-config.ts` accepts the keys. Feedback routing passes `send` only when `beta.jev.send` and `beta.jev.set_by` allow it, so `beta.jev` keeps working. Redaction before a state leaves the machine is not built; private and sensitive fields are kept out of a model step's state, as they were.
- Offline. With no judge, or no consent, `judge()` throws `JudgeWithheld` and each site falls back to its own rule and says so: the venture type is picked from the list, feedback routing uses its keyword rule, Product Anatomy exits 3 and asks for the answers file, design coverage says to use `--quick`, and a model step's judgment becomes uncertain and goes to the founder.
- Lines in force. The defaults are 0.7 and 0.3. The existing lines are kept and documented where they are used: feedback routing accepts at 0.95 (`feedback-accept`), the venture type classifier at 0.5, design coverage counts a question answered above 0.5, and model steps keep their threshold 0.7 on max(p, 1 - p), which is the same pair as 0.7 and 0.3 for a Noul.
- Not yet behind the seam: the harness adapters `interfaces/harness/site.ts` and `interfaces/harness/run.ts` still run the judge command themselves, and frames checks for a judge itself before asking.

## Question files (built, EE-253)

Each judge site keeps its questions, criteria and line in `<site>.questions.json` beside its module, held to `packages/naive/src/records/question-file.schema.json`. A question is the Noul, Choice, Score or Box of `packages/naive/src/records/judge-question.schema.json`, and the judge protocol's question types are generated from that schema, so there is one definition. A file names its detector, its line (TypeSafe's default, 0.7 and 0.3, or another with a reason), whether its state may leave the machine with a redaction note, and the fills its `{placeholders}` take. A site loads it with `questionsBeside` and `question` in `packages/naive/src/core/judge-questions.ts`. Feed decisions, citation checks and customer case triage are shared files that workflow judge steps name by path, and `check-functions.ts` accepts a path only when it resolves to one. `check-judges.ts` checks every file and every judge step.

```mermaid
flowchart LR
  file["site.questions.json"] -->|schema| qs["question-file.schema.json"]
  qs -->|questions| jq["judge-question.schema.json"]
  jq -->|generated types| proto["core/judge-protocol.ts"]
  file -->|questionsBeside, question| site["the site's module"]
  step["workflow judge step"] -->|questions path| file
  file -->|detector, same line| det["template/governance/detectors/id.json"]
  site -->|request| seam["judge() in engine/caching.ts"]
  check["checks/check-judges.ts"] -.-> file
  check -.-> step
  check -.-> det
```

Every judge site has a detector file with TypeSafe's default line or the site's own, and the placeholder judge steps share one, `step-criteria`. A site reads its line from its question file, and `check-judges.ts` holds the file's line equal to its detector's; the sites that already read a detector at run time (raw triage, feedback routing) still do.

Still design only:

- Lines earn authority. A line moves only through the detection ledger (Wilson intervals and d' on outcomes a person confirmed), proposed as a decision a person accepts. Not built.
- Pre-write checks. The independent write check runs in the router's write path as one Effect step before the gate, writing only `confidence` and `confidence_by` (built, EE-257, below). Citation checks are not built. Guardrails run where untrusted text comes in, not in the write path (built, EE-259, below).
- Fan-out. Each site asks every question it might need over one state in one request. The five moved callers already do.

## P0 sites to build

Task routing, the independent write check, guardrails, raw triage, customer case triage and the citation checks on copy are built (EE-257, EE-258, EE-259, EE-260, and the section after this table says how routing, the write check and guardrails differ from the rows here); the other rows are not built, except feed-decisions and proof of work review (sections below). These run on every write, every task, every case or every workflow, so they carry most of the cost and speed gain.

| Site | Questions | Routing | Pattern |
|---|---|---|---|
| feed-decisions, 364 steps (built, EE-256) | A Choice over the open decisions in scope, staged by function above 255 (staging not built). A Choice of effect: confirms, changes or unrelated. A companion Noul: is it none of them. | Attach as evidence at 0.8. A "changes" answer at 0.7 raises it to the lead. Otherwise the agent writes it up. | retrieval with a companion Noul |
| Task routing (`route-task.ts` rule 1, `mentura_route_task`) | One Noul for each of the 13 functions. A Choice over the venture's measures, with a companion Noul. One Noul per decision class. | Any one-way door or never-redelegated class at 0.3 or above goes to a person. A function in the 0.3 to 0.7 band widens the route to the lead. | fan-out, function calling |
| Independent write check (gate-confidence) | Is this write within the step. Did it raise a class the step did not declare. Does it contradict a record a person adopted. Is every new claim cited. | The lowest probability becomes the provenance confidence, marked `confidence_by: judge`. The gate stays code and holds the write below its line. | guardrail, verification |
| Customer case triage (built, EE-258) | A severity Score on the bug scale. A Choice of contact reason. A Choice of the capability or open bug it concerns, or none. A same, related or different Choice against the nearest other cases. One Noul per escalation rule. A Choice of route. | A field is proposed only at 0.7 or above. Any escalation at 0.3 or above, or unanswered, goes to the founder at once, who decides it. | support next action |
| Raw triage (built, EE-258) | As in the table above. | Unsure labels hold the entry. | companion Noul, entity alignment |
| Copy and cited drafts (support check built, EE-260) | Per cited record, a Choice: supports, contradicts or silent. A Noul for fabricated detail. A voice Score. | Built: every candidate is filed with what the check found in its why, and the person still chooses. Not built: dropping and regenerating a contradicted candidate once, the fabricated-detail Noul and the voice Score. | citation check, model cascade |
| Proof of work review (`run-proof.ts`) | Per step: do the records do what the step says (a Noul), and how completely (a Score). Built (EE-261). Wrote outside scope and irreversible action permitted are not built. | A flag beside the code verdict, which stays authoritative. | agent run review |
| Guardrails on untrusted input (raw sources, sync pulls, site pages, migrate text, web reads) | A Noul for injected instructions and a Noul for harm, on each chunk. | At 0.5, quarantine the chunk and tell the person before any agent reads it. | LLM guardrails, RAG passage classes |

The customer case and feed-decisions sites depend on the engine field. The other six depend only on the judge seam, which is built. Feed-decisions and proof of work review are built (sections below); the line in force is the detector's, 0.7 and 0.3, not the 0.8 the table names, because a line moves only through the detection ledger as a decision a person accepts.

## Judge steps in the observed runner (built, EE-256)

`naive workflow run` (`packages/naive/src/engine/workflow-run.ts`) sends each step to its engine. A judge step goes to `packages/naive/src/engine/step-judge.ts`, which builds the state its questions need and asks all of them in one request through `judge()`. The runner builds a state for feed-decisions only: the records the run wrote in its earlier steps, private fields kept out, and the venture's open decision records, ranked. Above 254 decisions only the highest ranked are offered, because staging by function is not built. The call is read against the step's detector line and goes to the step named `<id>-write`.

```mermaid
flowchart TD
  S[next step of the run] --> E{engine}
  E -- person --> SK[skipped for a person: no agent runs it, it stays on naive skipped]
  E -- code --> CA[the agent runs it: a code step's runner is not built, and the result says so]
  E -- generate --> GA[the agent runs it through NAIVE_AGENT_CMD]
  E -- judge --> ST{state the runner can build?}
  ST -- no: another site, inline questions --> FB[the agent runs it, saying why]
  ST -- feed-decisions --> R{an open decision record and a finding?}
  R -- no --> RU[rule: nothing to record, no judge asked]
  R -- yes --> J["judge(): decision Choice with none, effect Choice, companion Noul, one request"]
  J -- no judge, no consent, judge failed --> FB
  J --> L{read against the detector line}
  L -- match --> M[nothing to record citing the answer line; write step runs as generate, told the decision]
  L -- none --> N[nothing to record; write step records nothing to record, no agent started]
  L -- unsure --> U[nothing to record; write step runs as generate told it was unsure, or waits for a person]
  RU --> N
  M --> P[run proof: a judge step's evidence is its answer log line, by hash]
  N --> P
  U --> P
```

- A match is a decision Choice at or above the yes line with the companion Noul at or below the no line and an effect that is not unrelated. None is the companion Noul at or above the yes line with no decision picked above it, or none picked above it. Anything else is unsure.
- The write step attaches evidence and raises a change to its lead. It never decides a decision.
- A person's step is skipped for a person, so it is on the skipped ledger. A code step goes to the agent, because no step names a code criterion yet and a code runner is not built.
- The loop's auto mode starts a workflow through this runner in its own process, which records the run. `naive agent run`, a free task given to a role, still hands the whole task to the agent.
- The judgment cache answers a repeat of the same state and questions without asking again.

## Proof of work review (built, EE-261)

`naive runs verify <run>` adds the judge's review beside the code verdict (`reviewRun` in `packages/naive/src/engine/run-proof.ts`). For each step with evidence, one request asks whether the records it wrote do what the step's sentence says (a Noul whose criteria hold the step's `do`) and how completely (a Score from 0 to 4), from `packages/naive/src/engine/proof-review.questions.json` with the detector `proof-review`. The records are read from the blob store, private fields kept out.

- Each step gets `review: { answer, p, completeness, line }`, the answer yes, no or unsure against the detector's line, and the run a `flags` list naming each step the judge doubts: a no, an unsure, or a yes with completeness 1 or less.
- A flag never changes a verdict or the exit code. The code verdict stays the authority, and a person reads the flags.
- With no consent, or no judge, each review is `not asked` with why.
- Reviewing a run when it is recorded, and in loop auto mode before a run counts as done, is not built.

## Task routing, the write check and guardrails (built, EE-257, EE-259)

```mermaid
flowchart TD
  subgraph Routing["Task routing (EE-257)"]
    T["task text: naive agent route, mentura_route_task"] --> R1[redact]
    R1 --> CT["judge(): route-task questions"]
    CT -- JudgeWithheld --> F1["not labelled: functions come from whoever asks, and the answer says so"]
    CT --> RC["readClassification: labels at or above the no line, none never a label"]
    RC --> D1{"one-way door above 0.3, or unanswered?"}
    D1 -- yes --> PER[a person, rule 2]
    D1 -- no --> D2{"one function, below 0.7?"}
    D2 -- yes --> LEAD[the lead whose portfolio holds it]
    D2 -- no --> RT["routeTask: pure rules 2 to 5"]
  end
  subgraph Write["Independent write check (EE-257)"]
    W[writeRecord] --> A{"agent write, consent, a confidence_below rule covers it, not private?"}
    A -- no --> G
    A -- yes --> WC["judge(): satisfies, unsupported, on the redacted record"]
    WC -- answered --> C1["confidence = min(p satisfies, 1 - p unsupported), confidence_by judge, agent_confidence kept"]
    WC -- withheld or failed --> C2["the agent's number, confidence_by agent, and why"]
    C1 --> G["gate.ts: reads confidence, calls no model"]
    C2 --> G
    G --> PV[provenance line with confidence and confidence_by]
  end
  subgraph Screen["Guardrail screen (EE-259)"]
    U["untrusted text: raw source, remote signal, sync pull, site page, migrate file"] --> S1{"secret-shaped, by code?"}
    S1 -- yes --> Q[quarantine, nothing sent]
    S1 -- no --> S2{"judge consent?"}
    S2 -- no --> OKC["passes, screened by code only, and the note says so"]
    S2 -- yes --> S3["judge(): each redacted 8000-character chunk, three Nouls"]
    S3 -- "a yes at or above 0.7" --> Q
    S3 -- "between 0.3 and 0.7" --> LOOK["passes, listed for a quick look"]
    S3 -- below --> OK[passes]
    Q --> SITE["the site's own path: refuse an agent's raw source, leave a signal out, file a sync conflict, mark a page not read, leave a file behind; a person decides"]
  end
```

Where the build differs from the P0 rows above:

- Task routing asks a Choice over the 13 functions and none, a Choice over the delegation's classes and none, and one Noul for a one-way door, in one request, not one Noul per function and per class. A Choice with probabilities gives every function its own number, and a none option does the companion Noul's work. The measure is not asked: it is passed in, because the lead plans bind measures and a task names them seldom. A one-way door the judge left unanswered goes to a person.
- The write check asks two questions, whether the record satisfies its route and whether it claims what it does not support, built from the route and its schema's description, because a write has no step to compare with until a run names one. The provenance confidence is the lower of p(satisfies) and 1 - p(unsupported). It runs only when a gate rule with `confidence_below` covers the write, since nothing else reads the number, and only on `writeRecord`, not on prose, raw sources or appends. Contradicting a record a person adopted and citations are not built.
- The guardrail screen asks three Nouls, prompt injection, instructions to the agent and off-topic, at 0.7, not two at 0.5: the default line holds until the `guardrail-screen` detector has confirmed outcomes. Harm is not asked. Secret-shaped content is code's and always runs, judge or not. A judge that fails leaves the code half and says so, so the screen fails open with a note rather than blocking every pull. Web reads the harness passes in are screened only as site pages; no other web read exists in Naive.

## P1 and P2 sites

The P1 sites below are built (EE-262 for lints and matching, EE-263 for the weekly reviews and agent cost), as the two sections after this list say, except the parts those sections name as not built. The P2 sites are not built. The full rows are in the inventory that came with the review.

- Lints that read words instead of meaning (P1): artifact-lint `section-cited` (a Choice per block: supports, contradicts or silent), publish-lint claims (a claim Noul first), premise-lint vagueness (a vagueness Noul instead of a 29-word list), premise-lint conflict and restates (a same, related or contradicts Choice over a Jaccard shortlist), and `activity-kinds.ts` (EE-179, a Choice over kinds plus a person-kind Noul).
- Matching across records (P1): duplicate decisions in the queue (EE-185), tools against spend, spend lines in the monthly review, migrate plans against their source text, interview coding down the problem tree (EE-219) and done criteria against handoff evidence. A person still decides every merge, withdrawal or acceptance.
- Weekly reviews (P1): bug severity and capability, pipeline stage criteria, real-lead screening during campaigns, new compliance duties (their dates stay code), postmortem triggers and bet evidence screening.
- Agent cost (P1): skill suggestion over Naive's skills, in two staged requests. TypeSafe measured wrong skill loads falling from 15.7% to 7.9% and needless loads from 14.0% to 5.2% on its own skill set.
- P2: channel of an activity for tool recommendations, re-ranking O*NET suggestions, semantic grep for agent files, sync conflicts that say the same thing, personal data flags before redaction, skipped-work recommendations, bet kind checks, competitor screening, intake coverage, session attribution and re-ranking in the decision index.

### Lints and matching (built, EE-262)

The lints and the matching sites in the first two bullets above are built. Each has a question file, a detector at Typesafe's default lines (0.7 yes, 0.3 no) and a test with a stand-in judge, and each keeps its old rule with no judge or no consent and says so. Code chooses what reaches the judge and keeps every number and date; the judge reads meaning; a person decides.

```mermaid
flowchart LR
  subgraph lints["Lints: the rule stays, the judge reads beside it"]
    PL["publish lint claims"] -->|claim Noul| CL{claim?}
    CL -->|yes, record source| CC["citation check (EE-260)"]
    PR["premise lint"] -->|vague Noul and term Choice| VG["undefined-term"]
    PR -->|"pair Choice over Jaccard >= 0.3"| RS["restates, contradicts or cleared"]
    AK["activity kinds"] -->|kind Choice and person Noul| PK["person at >= 0.3, else the verb rule"]
  end
  subgraph matching["Matching: code short-lists, the judge settles, a person decides"]
    SL["alignment.ts shortlist"] --> DD["duplicate decisions"] --> WD["mentura withdraw --duplicate-of, run by a person"]
    SL --> SM["spend lines and tools"] --> SE["seams run and spend reviews"]
    MP["migrate plan items"] --> CC
    HR["handoff self-proof and review"] --> CC
    IC["interview"] -->|staged Choice down the tree, three Nouls| PE["proposed problems entry"]
  end
  CC --> P["a person decides"]
  WD --> P
  SE --> P
  PE --> P
```

- Publish lint (`engine/publish-lint.ts`, `publish-claims.questions.json`): a claim Noul per sentence, then the citation check for each claim whose page names a record source. A claim with no source is an error, a claim in the band at most a warn, and a claim its source contradicts an error.
- Premise lint (`checks/premise-lint.ts`, `premise-lint.questions.json`): a vagueness Noul and a term Choice per statement beside the word list, and a same, related or contradicts Choice for restated bets and exit criteria over pairs at Jaccard 0.3 or more. A sure related clears a pair Jaccard flagged, a sure contradicts names a contradiction, and an unsure pair keeps Jaccard's call at most warn. Phase-mismatch keeps its Jaccard rule and asks nothing.
- Activity kinds (`engine/activity-kinds.ts`, `activity-kinds.questions.json`, `naive activities defaults --judge`): a Choice over the kinds and other and a person-kind Noul. At or above 0.3 a person performs it; an agent does only on a clear no with a sure other; the venture's own assignment still wins. The agent brief still reads the verb rule alone (not built).
- The artifact lint's `section-cited` is not asked of a judge: it stays a code protocol rule, because `section-supported` (EE-260) already asks the support Choice per section.
- Duplicate decisions (`engine/decision-duplicates.ts`): open decisions sharing two terms or more are asked same question, related or different, and a sure same is printed as the withdrawal command a person runs.
- Spend (`engine/spend-match.ts`): unlinked active spend lines against connected tools no line pays for, and pairs of active lines. The seams run passes the links to the sensor, which then reports an unlinked spend line instead of an unpaid tool. The monthly spend review's `find-unused` step and the quarterly access review's `match-spend` step name the question file; the observed runner builds no state for them yet (not built), so their agent runs the command.
- Migrate (`router/orchestration/migrate-venture.ts`): each plan item's sentence-like fields go through the citation check against its source files; the judge's least support replaces the confidence and the agent's is kept; an item below 0.7 is named in its decision note. Asking for the route with a Choice and each field's meaning against its schema are not built.
- Interview coding (`engine/interview-coding.ts`): a staged Choice down `foundation/problem.json`, then three Nouls on the form reached, proposed for a person to write. Nothing is sent without the interview's consent, and one form per interview is reached (more is a person's, not built).
- Handoff review (`engine/handoff-review.ts`): conformance and missing evidence are code; each self-proof and review criterion is read against its evidence output through the citation check, suggesting accept, rework or unsure to the requester. A clarity Score over the brief is not built.

## TypeSafe use cases Naive had not considered

Verify answers against their sources, guardrails and agent run review are built (EE-260, EE-259, EE-261). Skill suggestion and simple memory for meetings are built (EE-263). The model cascade's check and config are built and its runtime is not (EE-263). Quiet-function sentinels are planned only. The P2 and later rows are not built.

| Use case (TypeSafe source) | Where it goes in Naive | Plan |
|---|---|---|
| Verify answers against their sources | every agent write that cites records | P0, the fetch-first section below |
| Guardrails and RAG passage classes | raw sources, sync pulls, site pages, web reads | P0 |
| Agent run review (71.6% accuracy, $0.0003 and 0.5 s a case) | proof of work (EE-227), and loop auto mode before a run is recorded done | P0 |
| Model cascade | copy, migrate, documents, handoff evidence | P1: a cheap model drafts, Jev checks each field, a stronger model runs only on a failed check |
| Simple memory | meetings and agent transcripts | P1: Nouls for lasting fact, decision made and commitment, proposed as open decisions a person accepts (built for meetings, EE-263) |
| Skill suggestion | agent briefs | P1 |
| Quiet-function sentinels | every judged write | P1: one Noul per sentinel wakes a function agent only when it fires |
| Self-consistency | every detector | P2: ask the same state several times and log the spread beside the ledger |
| Closed-set function calling | plain language to a naive command or route | P2 |
| Re-ranking and semantic find | the decision index, need-now, agent grep | P2 |
| Feature discovery | telemetry and detection ledgers | P2 |
| Images (scanned documents, Box) | receipts, contracts and screenshots | later: Naive holds no image records yet |

## Fetch-first answers (built, EE-260)

A record is fetched, not regenerated: in conversation, an agent quotes what a record says and does not restate it from memory.

1. Answer format. A reply that states what a record says carries the sentence, the record's exact words on lines starting `> `, and `Source: <route or path>#<field>`. The rendered form, a block and then ``Source: `<path>` (`<field>`)``, is read the same way. `parseCited` in `packages/naive/src/engine/citations.ts` reads both. The writing-documents skill states the format; the agent brief does not yet (not built).
2. Code check first. `stringCheck` reads the cited record and field. A quote not in the field, verbatim up to whitespace, is fabricated with no model call. A record or field the venture lacks is unresolved. Words that are the field's own are supported by code.
3. Jev check second, only on what passed. `checkCitations` asks the citation-check question file's support Choice for every remaining claim in one request through the seam: supports at or above 0.7 is supported, contradicts at or above 0.7 is contradicted, and anything else is unsupported. The paraphrase Noul (`unquoted`) is in the file but not asked, and marking a reply below 0.8 for a person is not built; the line is the file's, 0.7.
4. With no judge or no consent, only the code check runs, and every caller says the support check was not asked.

```mermaid
flowchart LR
  A["answer, copy candidate or rendered block"] --> P["parseCited: claim, quote, Source"]
  P --> R{"cited record and field exist?"}
  R -- no --> U[unresolved]
  R -- yes --> Q{"quote in the field verbatim?"}
  Q -- no --> F["fabricated (no model)"]
  Q -- yes --> V{"claim is the field's own words, or no claim?"}
  V -- yes --> S1[supported by code]
  V -- no --> J{"judge and consent?"}
  J -- no --> N["not asked, and it says so"]
  J -- yes --> C["citation-check support Choice through judge()"]
  C --> S2[supported]
  C --> X[contradicted]
  C --> Y[unsupported]
```

Where it runs:

| Site | What it does |
|---|---|
| `naive copy draft` (`marketing/copy.ts`) | Checks every candidate's cites before its decision is filed and writes the findings into the candidate's why. The person still chooses. |
| artifact lint `section-supported` | A design rule, warn by default, set under `artifact_lint.rules`. It runs in `lintVenture` because it reads records; the protocol rule `section-cited` stays code. |
| Claude Code | `interfaces/harness/citation-hook.ts`, named in the adapter's `hooks` on Stop, checks the agent's last answer and prints each claim that is not supported; `--block` stops the agent once. A venture installs it in `.claude/settings.json` (`packages/naive/src/interfaces/README.md`). |
| Cursor, Codex and others | No hook on the reply. A check when the reply is written as a record through the router is not built. |
| Mentura | Running the check on every reply it renders is Mentura's and is not built. |

No harness can stop a model from paraphrasing. What Naive can do is catch a paraphrase and say so.

## Raw triage and customer case triage (built, EE-258)

```mermaid
flowchart TD
  E[raw entry] --> RQ["request: kind, venture and function Nouls, door Noul, urgency Score"]
  RQ --> D["destination Choice over the caller's destinations, plus a fits-none Noul"]
  E --> PF["code: at most three existing records by shared terms"]
  PF --> DU["same, related or different Choice per candidate"]
  D --> J1["judge() as site triage"]
  DU --> J1
  J1 --> DE{"decide: every label sure?"}
  DE -- yes --> FI[filings, with destination and builds_on]
  DE -- no --> H[held for a person]
  J1 -. no judge .-> H
  C[support case] --> CQ["severity Score, reason Choice, concerns Choice, route Choice, a Noul per escalation rule"]
  C --> CP["code: at most three nearest other cases"]
  CP --> CE["same issue, related or different Choice per candidate"]
  CQ --> J2["judge() as site case-triage"]
  CE --> J2
  J2 --> PR["proposed case: only fields at 0.7 or above"]
  J2 --> ES{"escalation not a clear no?"}
  ES -- yes --> PE[a person decides the escalation]
  PR --> W["the agent or a person writes it through the router"]
```

- Raw triage (`engine/triage.ts`). Where each fragment belongs is one Choice over the destinations the caller may file to, with a companion Noul that it fits none. Duplicates are two steps: code draws at most three existing records by shared terms, and a Choice per candidate says same, related or different. `decide` keeps its rules: a Noul is sure at or above the line or at or below one minus it, a Choice when its confidence is at or above the line, sure labels file, unsure ones hold, and a possible one-way door goes to a person. `triageEntry` asks through the seam; with no judge or no consent every label is held. Naive does not yet derive the destinations from a venture's routes; the caller passes them.
- Customer case triage (`engine/case-triage.ts`). `triageCase(dir, id)` is the runtime of the `classify` and `route` steps. The reasons are the support policy's, or a default list labelled unvalidated. The concerns Choice lists live and building capabilities, open bugs and none. It writes nothing and returns the proposed case; `support-case.schema.json` gained `severity` and `capability` for it. With no judge it proposes no change and sends every escalation rule to a person.

## Weekly reviews as judge steps (built, EE-263)

The judge step of the observed runner is now a registry: `SITES` in `packages/naive/src/engine/step-judge.ts` maps a question file's site to a `JudgeSite`, whose `prepare` either decides by rule (no judge asked) or returns the first request, an optional `next` that stages one more request from the answers so far (at most six), and `read`, which turns every answer into one call. feed-decisions is one entry, and the six weekly sites are in `packages/naive/src/engine/weekly-judges.ts`, each with a question file beside it and a detector in `packages/naive/template/governance/detectors/`. The call goes to the step named `<id>-write`, else to the next step. A screen's none (`screen: true`) settles the rest of the run, and run proof accepts those steps by the judge's answer line, or by the rule when no judge was asked.

```mermaid
flowchart TD
  S[judge step] --> P{"site's prepare"}
  P -- nothing to judge --> RU["rule: nothing to record, engine.by rule, no judge asked"]
  P -- request --> J["judge(): one request"]
  J --> N{"next stage?"}
  N -- yes, at most six --> J
  N -- no --> R["read: one call over every answer"]
  J -. no judge, no consent .-> FB["the agent runs the step, saying why"]
  R -- none --> NO["nothing to record; the write step records nothing; a screen settles the rest of the run"]
  R -- a call --> W["the taker (id-write, else the next step) runs, told the task"]
  W --> PS[a person decides or sends anything that commits]
```

| Site | Step | What the judge answers | What stays code |
|---|---|---|---|
| bug-triage | products/weekly-product-review `triage-bugs` | severity as a Score over P3 to P0, and the capability as a Choice per level down the product tree, staged | which bugs are new: open or in progress, with no capability or live since the last run |
| pipeline-stages | marketing-and-sales/weekly-pipeline-review `check-stages` | one Noul per criterion of the opportunity's own stage and the next | the stage age; a move is proposed only when every next-stage criterion is yes |
| lead-screen | marketing-and-sales/campaign-daily-review `screen-leads` | whether each lead is a buyer, and whether it is urgent | which leads wait for a first response; the founder sends every reply |
| compliance-duties | risk-and-compliance/weekly-compliance-check `catch-new` | whether each new lease or grant creates each duty | every due date (83(b) at 30 days, a lease notice at end minus notice days, insurance at start) |
| postmortem-trigger | capabilities/postmortem `check-trigger` | customer-visible, data loss, a reversed door, a postmortem asked for | failed twice: two attempts and not done |
| bet-screen | strategy/bet-review `screen-evidence` | whether new evidence is relevant, its stance, and whether a registered exclusion applies | which evidence is new; a person still resolves every bet (EE-221) |

- Lines stay at 0.7 and 0.3 at every site. The inventory suggested 0.8 for a stage move and 0.2 for a lead screen; a line moves only through the detection ledger as a decision a person accepts.
- With no judge every step does what it did before, run by the agent, and says why.
- The build-handoff check's four risks are not built.

## Skill suggestion for agent briefs (built, EE-263)

`packages/naive/src/engine/agents/skill-suggest.ts` asks which skills a task needs before an agent runs, in at most two requests from `skill-suggestion.questions.json` with the detector `skill-suggestion`. `naive agent run` and the MCP tool `mentura_agent_brief` with a task carry only the suggested skills, with their SKILL.md text, and `skill_suggestion` in the brief says which were picked or why every skill was kept.

```mermaid
flowchart TD
  T[role and task] --> G{"skill groups the role may use"}
  G -- one: a function agent or worker --> S2
  G -- several: a lead's portfolio, or every function --> S1["request 1: Choice over the groups with none, and a group-none Noul"]
  S1 -- a group at or above 0.7, none at or below 0.3 --> S2["request 2: Choice over the group's skills, each with its SKILL.md description, and a skill-none Noul"]
  S2 -- a skill at or above 0.7, none at or below 0.3 --> B["the brief carries the top skill and up to two more at or above 0.3"]
  S1 -- anything else --> A["every skill kept, with why"]
  S2 -- anything else --> A
  T -. no judge, no consent .-> A
```

## Simple memory for meetings (built, EE-263)

A closed meeting is already the memory agents read: its takeaways and its outcome, and nothing copies a meeting into a second record. `packages/naive/src/engine/meeting-memory.ts` (`naive memory propose <meeting>`) adds no store. It asks three Nouls per line of the minutes, and of the transcript when `recording.transcript` names a file inside the venture, from `meeting-memory.questions.json` with the detector `meeting-memory`.

```mermaid
flowchart TD
  M[closed meeting] --> L["lines: minutes, then the transcript it names"]
  L --> J["one request: lasting-fact, decision-made and commitment Nouls per line"]
  J -. no judge, no consent .-> X["nothing proposed; the takeaways stay a person's"]
  J --> F["facts and commitments at or above 0.7"]
  J --> D["decisions made at or above 0.7"]
  J --> U["between the lines: listed, never proposed"]
  F --> MD["open decision memory-meeting: one candidate patching takeaways (EE-211)"]
  D --> DD["open decision meeting-meeting-n per line, unless its agenda item names a decision"]
  MD --> P[a person chooses; mentura merge writes the takeaways]
  DD --> P2[a person answers recorded or not-a-decision]
```

- A fact goes to every attendee, a commitment to the one who made it. A rerun files nothing it filed before, and proposes no takeaway the meeting already has.
- An agent's own transcript outside a meeting is not built: the meeting schema keeps memory in meetings alone.

## Model cascade (check and config built, runtime not built, EE-263)

TypeSafe's sde_cascade: a cheap model drafts, the judge checks each field, and a stronger model runs only on a failed check. `packages/naive/src/engine/cascade.ts` holds the plan and the check, pure, with `cascade-check.questions.json` and the detector `cascade-check`. The config is `cascade` in `naive.config.json`: `set_by` a person, and per site the environment variables that hold each command, never a command line. `copy-draft` is the only site the schema takes.

```mermaid
flowchart TD
  C["cascade.sites.copy-draft and set_by"] --> PL{"cascadePlan: the draft variable set?"}
  PL -- no, or no cascade, or hosted --> ONE["NAIVE_AGENT_CMD alone, as before"]
  PL -- yes --> CH["the cheap model drafts (NAIVE_DRAFT_CMD, say)"]
  CH --> SC{"schema"}
  SC -- fails --> ST
  SC -- passes --> J["judge: one field-wrong Noul per field"]
  J --> K{"cascadeCheck: every field at or below 0.3?"}
  K -- yes --> KEEP[the cheap draft is kept]
  K -- no, unsure, unanswered, no judge --> ST["the stronger model drafts (escalate, default NAIVE_AGENT_CMD)"]
  KEEP --> P[a person still chooses every candidate]
  ST --> P
```

- Not built: running the cascade inside `naive copy draft`, which still asks `NAIVE_AGENT_CMD` alone, and the design's other sites (migrate, documents, handoff evidence).

## Quiet-function sentinels (plan, not built)

A function whose agent is idle most weeks should not run on a schedule to find nothing. A sentinel is one Noul a function declares about writes it does not own ("does this write change what the finance function must do?"), asked on every judged write, so the judge that already reads the write wakes the function agent only when the Noul fires.

```mermaid
flowchart TD
  W[a write the router accepts] --> WC{"the write check already asks the judge?"}
  WC -- no --> Z[no sentinel is asked: nothing extra is sent]
  WC -- yes --> SN["the same request adds one Noul per sentinel of each quiet function"]
  SN --> L{"at or above the yes line?"}
  L -- no --> Z2[the function sleeps]
  L -- yes --> D["one open decision or a due occurrence for that function's agent, citing the write"]
  D --> LP["the loop's mode for that function decides whether its agent starts"]
```

- Sentinels would live in each function module as `sentinels.questions.json`, with a detector per sentinel. A sentinel never writes a record and never starts an agent itself: it files a decision, or marks a workflow due, and the loop mode governs what starts.
- They ride on the write check's request, so they add no request and no consent of their own.
- Open questions for when it is built: which functions count as quiet (no finished run in a period, from `.naive/workflow-runs.jsonl`), and how a sentinel that keeps firing is turned off (through its detector, as a decision a person accepts).

## Where Jev must not decide

| Site | Why |
|---|---|
| The gate (`gate.ts`) | The gate never calls a model. Jev may only supply the confidence number upstream. |
| The term engine (EE-095) and `check-citations.ts` | Deterministic, and proven in Lean. Jev may suggest candidates, but an unconfirmed candidate never passes. |
| The signal render, recipes and scoring | They run in a sandbox with no network. Jev may act only as a signal producer upstream. |
| Element state, detection arithmetic, the decision index, due, loop, prerequisites, phase gate | Rules and arithmetic, where Jev is weak. |
| Secret and leak gates | They must fail closed and never send a secret out. |
| Every person's decision (EE-058, EE-179, EE-210, EE-220, EE-221, EE-235, merges, withdrawals, publishing, one-way doors) | Jev's probabilities may appear on the decision as a recommendation, but only a person decides. |

## Build plan

One pull request per item in tchjhnsn/naive, plus one in Mentura's repository for the client. Each names its decision, and each judge site ships with a test that uses a stand-in judge.

1. One judge seam (EE-252). Built: Choice and Box in the protocol, the model id and tokens in the response, model steps, the venture type classifier, Product Anatomy, design coverage and feedback routing on the seam, the answer log and the send gate. EE-255, one agent command, went with it.
2. Question files and `check-judges.ts` (EE-253). Built: a question file beside every judge site, shared files for feed decisions, citation checks and customer case triage, a detector per site, and `check-judges.ts` with its failing-copy test.
3. The engine field on workflow steps, filled by script across all steps and enforced by `check-functions.ts` (EE-254). Built, except that the generate steps holding a judgment in passing are not split and a person's review of each function's assignments is not built.
4. feed-decisions on Jev. Built (EE-256): the observed runner asks judge steps through the seam, feed-decisions with a state, and a judge step's evidence is its answer log line.
5. Task routing and the independent write check (EE-257). Built: `engine/classify-task.ts` with `route-task.questions.json` and the `route-task` detector, `naive agent route` and `mentura_route_task` with task text, and `router/write-check.ts` with `write-check.questions.json` under the `gate-confidence` detector.
6. Raw triage and customer case triage (EE-258). Built.
7. Guardrails on untrusted input (EE-259). Built: `engine/screen.ts` and `core/guardrails.ts` with `guardrails.questions.json` and the `guardrail-screen` detector, at raw sources, remote signals, sync pulls, site pages and migrate.
8. Fetch-first answers and citation checks (EE-260). Built for copy candidates, the artifact lint and the Claude Code hook.
9. Proof of work review. Built (EE-261): `naive runs verify` adds a review and flags beside the code verdict.
10. P1 sites: lints, matching, weekly reviews, skill suggestion, memory, model cascade. Built (EE-262, EE-263), except as the lines below say.
    - Lints and matching built (EE-262): the publish lint's claims, the premise lint's vagueness and pairs, activity kinds, duplicate decisions, spend matching, migrate grounding, interview coding and handoff review, as in the section above; the artifact lint's `section-cited` is left to `section-supported`.
    - EE-263 built the weekly reviews as judge steps, skill suggestion for agent briefs, simple memory for meetings and the model cascade's plan, check and config; running the cascade inside copy drafting is not built, and quiet-function sentinels are planned only, in their sections above.
11. Mentura's TypeSafe client behind the host's judge hook, with a pinned model and retries, in Mentura's repository. Not built.

Cost check: a business with 50 agent writes, 20 tasks and 40 feed-decisions a day would make about 110 judge calls a day. At about 3,500 input tokens each, that is about $0.016 a day at TypeSafe's published price.

The three questions the review asked were settled on 2026-11-28: the design is approved; the agent command has one name, `NAIVE_AGENT_CMD` (EE-255); and TypeSafe's default lines, 0.7 and 0.3, stay the default until each detector has enough confirmed outcomes, with the lines already in force kept.

## Where the docs and the code disagreed

| Disagreement found by the review | Now |
|---|---|
| `triage.ts` said Jev answers only Noul and Score, and that a choice is one Noul per option. Jev has Choice and Box. | Fixed: its header says the protocol has Choice and Box and that triage still asks one Noul per option. |
| `triage.ts` pointed to `platform/integrations/jev.mjs`, which moved to Mentura's repository. | Fixed: it names the judge protocol and the seam. |
| AGENTS.md says hosted Naive reaches nothing outside the tenant and names no vendor, yet `anatomy.ts` and `design-coverage/check.ts` called TypeSafe's API directly, pinning `jev-latest` and `jev-1.13.0`. | Fixed: both ask through the seam and pin nothing. |
| `feedback-route.ts` read `TYPESAFE_API_KEY`, though its header said the client is injected. | Fixed: no key read; it asks through the seam. |
| `venture-type.ts` refused every hosted run though the judge hook exists, and `model-steps.ts` never read the hook. | Fixed: both ask through the seam, which uses the hook when hosted. |
| `need-now.ts` said Jev re-scores its priors, with no scorer and no "not built". | Fixed: the sentence says not built. |
| The Jev lines in `operating-rules.json` (0.7 and 0.3) are read by nothing; the lines in force differ by site (0.95, 0.5 and 0.7). | Fixed by EE-253: each site reads its line from its question file, and `check-judges.ts` holds that line equal to its detector's. The operating-rules lines are still read by nothing. |
| The agent command had three names, and migrate fell back to `claude -p`. | Fixed by EE-255: `NAIVE_AGENT_CMD` only, and migrate prints the prompt when it is missing. Mentura's agent-upgrade kit still reads `MENTURA_AGENT_CMD` in Mentura's repository. |
| The research note `TYPESAFE_JEV_VS_LLM_2026-11-02.md` recommends sentinels for quiet functions; they are not built, and nothing adopted the note as a decision. | Open: sentinels are P1 above, not built. |

Found while building item 1:

- The layer integration lists (`packages/naive/src/records/layers/knowledge/tooling/integrations.json` and the evidence layer's) still name `TYPESAFE_API_KEY` as the credential for Jev. That is the outside service's credential, held by the judge command or Mentura's client, never read by Naive.
- The harness adapters `interfaces/harness/site.ts` and `interfaces/harness/run.ts` run the judge command themselves instead of going through the seam.
- The research note's prices and the test benchmarks name `jev-latest`, which describes the runs they recorded.

Found while building items 5 and 7:

- This design said item 3 was not built, though EE-254 built the engine field. Fixed above.
- The `gate-confidence` detector named `provenance.confidence` as its sensor, but the provenance line's schema had no confidence field and the router never wrote one; the gate read only what a caller passed. Fixed: the schema has `confidence`, `confidence_by` and `agent_confidence`, and the router writes them for an agent's write.
- `route-task.ts` said a model labels the task, but nothing in Naive did, and `mentura_route_task` required the caller's functions. Fixed: `classify-task.ts` labels it through the seam.
- The P0 row for guardrails named a line of 0.5 and a harm question with no detector or reason for leaving Typesafe's default. The build uses 0.7 and the questions above.
- A sync conflict decision holds the store's text, so an agent that reads decisions can still read quarantined text. Open.

Found while building items 6 and 8:

- The brief for item 8 named a Noul for the support check; the shipped `citation-check.questions.json` asks a supports, contradicts or silent Choice, which tells a contradiction from silence. The Choice is used.
- `case-triage.questions.json` asked about "an earlier case for the same customer", and the support-triage skill says within seven days. Case triage now draws candidates from other open cases and the same customer's cases by shared terms, with no date window, because a date window is code that was not asked for.
- The support case record had no field for severity or for the capability a case concerns, which the design's case triage asks. Both are added.
- `engine/README.md` said raw triage asks up to five duplicate candidates; it is now three, as the design's "at most a few".
- The artifact lint's header said every rule is pure. `section-supported` reads records and may ask a judge, so it runs in `lintVenture`, and the header says so.
- The design's raw triage row asked for one Choice over the ventures; this build added the destination Choice the item 6 brief asked for and left the venture as one Noul per venture.

Found while building item 10 (lints and matching):

- This design's P1 row said a vagueness Noul "instead of" the 29-word list. The build asks it beside the list, as its brief said, so a listed word is still flagged with no judge.
- The inventory's pair Choice had a fourth option and a line of 0.8. The build uses same, related and contradicts, and Typesafe's 0.7.
- The monthly spend review's `find-unused` step asks for lines "renewing soon" in the same sentence as unused tools. A renewal date is code's; only the matching is the judge's.
- Workflow steps that name a judge question file other than feed decisions fall back to their agent, because `step-judge.ts` builds state for feed decisions alone; `spend-match.questions.json` is one.
- The migrate prompt asked the agent for a confidence from 0 to 1, and nothing read it. It is now kept as `agent_confidence` beside the judge's.
- `naive activities` strips `--venture`, so the judged defaults are reached with `--judge`, which passes the current venture.

