# Naive's judge on Effect's DecisionModel

Status: built as a spike, one site converted. Written 2026-12-07, from the audit that found the judge hand-rolled though `effect/ai` ships `Decision` and `DecisionModel` (Effect 4.1.5, the pinned version). Naive's judge protocol (EE-252) and Effect's decisions say the same four things in different words, so this is a translation, not a new idea.

## 1. Why

Naive's judge seam is three hand-written pieces: the request and answer shapes in [packages/naive/src/core/judge-protocol.ts](../../packages/naive/src/core/judge-protocol.ts), the question files per site ([packages/naive/src/records/question-file.schema.json](../../packages/naive/src/records/question-file.schema.json), EE-253), and `judge()` in [packages/naive/src/engine/caching.ts](../../packages/naive/src/engine/caching.ts), which caches, asks for consent, sends and logs. Each site builds its request as a plain object, reads the answers with its own code, and gets no types from either.

Effect ships the same protocol as a typed service. `Decision.make` pairs an input schema with named decisions; `DecisionModel.decide` encodes the input, asks a provider for every decision in one call, and validates each answer; `DecisionModel.decideSettled` does the same and reports each decision separately, so valid answers survive when others fail. Effect's own Typesafe provider ([repos/effect/packages/ai/typesafe/src/TypeSafeDecisionModel.ts](../../repos/effect/packages/ai/typesafe/src/TypeSafeDecisionModel.ts)) maps the four decision kinds onto the four System One question types, which is Naive's protocol exactly, because Naive took its protocol from the same place.

So a site can declare what it wants to know as a typed definition, and the provider under it can stay Naive's. Jev stays the one provider. The detector lines, the consent rule, the judgment cache and the answer log stay Naive's, unchanged.

## 2. The shape

```mermaid
flowchart TB
  subgraph site["A judge site"]
    QF["&lt;site&gt;.questions.json<br/>the words, the line, the detector"]
    DEF["Decision.make<br/>input schema plus named decisions"]
    READ["the site's own pure reader<br/>at the file's line"]
  end
  subgraph map["core/judge-decision.ts (pure)"]
    TODEC["probabilityOf, classifyOf,<br/>rateOf, locateOf"]
    TOQ["questionOf"]
    BACK["judgeAnswersOf"]
    PROV["providerAnswerOf"]
  end
  subgraph model["engine/judge-model.ts"]
    DM["DecisionModel.make<br/>validates every answer"]
    CALL["JudgeCall reference<br/>venture, site, consent"]
  end
  subgraph seam["engine/caching.ts: judge()"]
    CACHE["the judgment cache"]
    CONSENT["judge.send with judge.set_by"]
    LOG[".naive/judge-answers.jsonl"]
  end
  TRANSPORT["askJudge (core/effect/host.ts)<br/>the host's judge hook, else NAIVE_JUDGE_CMD"]
  JEV["Jev"]

  QF --> TODEC --> DEF
  DEF -->|"DecisionModel.decideSettled"| DM
  CALL --> DM
  DM -->|"the decisions"| TOQ --> CACHE
  CACHE --> CONSENT --> TRANSPORT --> JEV
  JEV -->|"answers in the judge protocol"| CACHE --> LOG
  CACHE -->|"each answer"| PROV --> DM
  DM -->|"validated answers"| BACK --> READ
```

Three modules, and nothing else moved:

| Module | What it is |
|---|---|
| [packages/naive/src/core/judge-decision.ts](../../packages/naive/src/core/judge-decision.ts) | The mapping, pure, both ways. A question file's question as a decision, a decision as the question the judge is sent, and a validated decision answer back in Naive's answer shape. |
| [packages/naive/src/engine/judge-model.ts](../../packages/naive/src/engine/judge-model.ts) | `JudgeDecisionModel`, a `DecisionModel` whose provider is `judge()`. `JudgeCall`, a `Context.Reference` holding which venture and site the next decision is asked under. `withJudge`, both at once. `withheldOf`, Naive's own refusal read back out of a failed decision. |
| [packages/naive/src/engine/classify-task.ts](../../packages/naive/src/engine/classify-task.ts) | The pilot: task routing rule 1 (EE-257), converted end to end. |

### Why a reference and not a service in VentureLayer

Which venture a judgment is for, and which site is asking, change per call, not per process, so they are a `Context.Reference` with a default of no venture and `system/judge`. A site sets its own with `withJudge`, and the layer itself needs no venture.

The layer is not in `VentureLayer` ([packages/naive/src/core/effect/runtime.ts](../../packages/naive/src/core/effect/runtime.ts)). That module is layer A and the judge seam it would have to import is in the engine, which layer A may not import (`scripts/layer-rules.ts`). A site provides the layer itself, which is one call.

## 3. The mapping

| Naive question | Decision kind | Answer the judge gives | Answer Naive reads back |
|---|---|---|---|
| `noul` | `Decision.probability` | `{ type: "noul", noul }` | `{ type: "noul", noul }` |
| `choice` | `Decision.classify` | `{ type: "choice", choice, probabilities, confidence }` | the same, with a probability for every option |
| `score` | `Decision.rate` | `{ type: "score", score, probabilities, confidence, legend }` | the same, keyed by level index, legend rebuilt from the decision |
| `box` | `Decision.locate` | `{ type: "box", box, confidence }` | the same, when the judge gave a confidence |

Two details follow from the shapes rather than from choice:

- **A score's levels are zero-based in Naive and labelled in a decision.** A level's label is therefore its index (`"0"`, `"1"`) and its description is the level's own entry. A `Decision.rate` a site writes with words for labels keeps them: the provider sends the descriptions as the score's criteria and maps the index keys of the answer back to the labels, as Effect's Typesafe provider does.
- **A decision's confidence is optional and Naive's is not.** A choice or a score answered without one takes the answered option's own probability, which is a number the judge gave. A located box has none to fall back on, so an answer without a confidence is no Naive box answer.

### Images and the cache

`DecisionModel` replaces each `Decision.Image` in the encoded input with a reference string and hands the images to the provider separately. It draws that reference at random on every call, which would key Naive's judgment cache differently each time and ask the same judgment again for ever. So the provider renames each asset by what it is, the sha256 of its format and its bytes, and names it that way in the state. The same judgment with the same image is then asked once. [packages/naive/src/engine/judge-model-test.ts](../../packages/naive/src/engine/judge-model-test.ts) holds that: the second ask of a decision with an image reaches no judge.

## 4. What does not map

Nothing below is invented around. The mapping refuses what it cannot carry and says why: every constructor returns a `Result`, so a refusal is a `NotADecision` value and never a throw, as `cellOf` returns a `RuleDefect` ([packages/naive/src/engine/anatomy/cells.ts](../../packages/naive/src/engine/anatomy/cells.ts)). `decisionErrors` prints each one for a check, and an Effect caller fails on one with `Effect.fromResult`.

| What | Why | Where it stands |
|---|---|---|
| A choice over one option | Naive's protocol allows one (`CHOICE_OPTIONS.min`); a `Decision.classify` classifies between two or more. | No shipped question file ships one. A site whose options arrive at ask time could fill one; today every such site adds `none`, so it has two. |
| Null instructions, or a score level with no description | Naive's schema allows null anywhere an entry is allowed; a decision's instructions and a rated level's description are never null. A classify option's description may be null, and that one passes through. | No shipped question file uses null for either. |
| A box question with no image field | Naive's box reads an image the state names by a placeholder; `Decision.locate` names a field path of the decision's input. | The caller gives the path. Naive ships no box question at all today, so nothing is held up. |
| A located box with no confidence | Naive's box answer asks for one; a `LocateAnswer`'s is optional. | `judgeAnswerOf` gives null, and the site sees the decision as unanswered. |
| A judge that scores nothing | `DecisionModel` validates a distribution over every label that sums to 1. Naive's `readAnswer` takes a partial one, and a site reads it at its line, so an option left out is one below the line. | A partial distribution is spread over the decision's labels at zero, which is faithful and is what a site already reads. A judge that gives no probabilities at all is reported `NoDistribution`, and its pick and confidence are lost, where `labelsOf` in `classify-task.ts` would have used them. This is the one behaviour the change narrows. |
| A staged second request | One `Decision.make` is one provider call. A staged site builds its next request from the answers so far (`next` in [packages/naive/src/engine/step-judge.ts](../../packages/naive/src/engine/step-judge.ts)). | Two definitions and two calls, which is two cache entries and two log lines, exactly as it is today. No new mechanism. |
| The option-order bias test | `reverseOptions` and `optionOrderStable` ([packages/naive/src/core/judge-questions.ts](../../packages/naive/src/core/judge-questions.ts)) take a `ChoiceQuestion`, and `check-judges.ts` runs them over the question files. | Unchanged, and still right: the order a decision's options carry is the order its file or its fill gave. A pair over a `Decision.Classify` is not built. |
| A model named on the request | Naive's `JudgeRequest` may name one; `ProviderOptions` does not, because Effect names the model on the layer (`AiModel.make`). | Naive's judge layer names none, as the app's Jev client pins the versioned model today (EE-041). |
| `judge()` as an Effect | The provider crosses the Promise boundary once with `Effect.tryPromise`. | `judge()` stays a Promise. Moving the seam itself to Effect is its own change and nothing here waits on it. |

## 5. The plan for the other 32 sites

33 question files ship; `route-task` is converted. Two things about a site decide how much work it is, and they cut across each other, so the order below is by what each step teaches rather than by a partition.

**Step 1, the 11 sites whose question keys are fixed.** `borrowed-parts`, `decision-duplicates`, `design-coverage`, `feed-decisions`, `feedback-route`, `guardrails`, `interview-coding`, `skill-suggestion`, `spend-match`, `venture-type`, `write-check`. Each asks the same named questions every time, so each becomes one `Decision.make` with a `Schema` for the state it builds by hand today, which is the whole win. `route-task` is the worked example, including a site whose Choice options arrive at ask time: `classifyOf(question(FILE, name, fills))` takes the filled question, so the fill stays where it is.

**Step 2, the 21 sites that build a key per item.** `activity-kinds`, `bet-screen`, `bug-triage`, `cascade-check`, `case-triage`, `citation-check`, `compliance-duties`, `docket-eval`, `frames`, `idea-graph`, `idea-map`, `lead-screen`, `meeting-memory`, `pipeline-stages`, `postmortem-trigger`, `premise-lint`, `presence`, `product-anatomy`, `proof-review`, `publish-claims`, `triage`. These name their questions after what they are asked about (`severity:<bug>`, `support:<claim>`, `pair:<a>:<b>`), so the decisions record is built at call time. `Decision.make` takes it, and the per-key answer types widen to the union, so these sites keep reading through `judgeAnswersOf` rather than by name. Worth doing after step 1, because the gain is smaller: the state is already a list the site assembled.

**Step 3, the staged sites, last.** `feed-decisions` and the six weekly sites in `SITES` ([packages/naive/src/engine/step-judge.ts](../../packages/naive/src/engine/step-judge.ts), EE-263) stage a second request from the first answers, and `skill-suggestion` and `interview-coding` stage their own. One definition per stage, and the runner's loop unchanged. Last because the observed runner reads these answers and a judge step's proof of work cites its answer log line (EE-256), so nothing about the line may move while the rest is in flight.

Two things should land before step 3, and neither is in this spike:

- **`judge()` as an Effect**, so the provider stops crossing a Promise boundary and a failure keeps its tagged error rather than being read back out of an `AiError`.
- **A check that every question file maps**, by running `decisionErrors` over all 33 in `check-judges.ts`. That is the cheapest way to keep the mapping honest as the files change, and it is a few lines once the second site needs it.
