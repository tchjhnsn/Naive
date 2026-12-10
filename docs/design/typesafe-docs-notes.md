# Jev by Typesafe: docs notes (read 2026-11-28)

Source: docs.typesafe.ai (use-case-map, how-to-build-with-system-one, api/system-one, confidence, models, primitives, machine-learning-primer), evals.typesafe.ai (customer_service, agent_trace_observability).

## API
- POST https://api.typesafe.ai/v1/systemone, Bearer key. Body: model (jev-latest = jev-1.14.0; pin a versioned id when thresholds are tuned), state (text/JSON/array), questions keyed by name, optional image assets.
- Question types: noul (yes probability 0..1, no confidence; |2p-1| as a proxy), choice (1 to 255 options; choice, probabilities, confidence = (pmax-1/n)/(1-1/n)), score (1 to 10 ordered levels; weighted score, confidence by spread), box (image region).
- Response carries the versioned model id and usage tokens. 400, 422, 429 on rate limit.
- Limits: 64k tokens per request, 32k per question; long-context header raises both to 262k (slower, less accurate). No cap on question count. Text, PNG, JPEG only.
- All questions over one state run in parallel; "ask a lot of questions" in one request.

## Cost and speed
- $0.042 per million input tokens ($42 per billion); output free. About 100 to 150 ms per call.
- Claims: about 100x cheaper than a frontier LLM; 13 batched questions 12.2x cheaper and 11.8x faster than separate calls; security triage 0.3 s per case vs 3.4 to 66 s for frontier models.
- Evals: customer service workflow 76.0% accuracy, $0.0001 per case, 0.4 s. Agent trace review 71.6% accuracy, $0.0003 per case, 0.5 s.

## When to use (Typesafe's signs)
- You ask an LLM for JSON then parse, validate, retry.
- Too much data for an LLM at practical cost.
- The LLM answers the same input differently.
- Too slow.
- A person reads each item to decide a detail an informed person sees at a glance.
- Mistakes are costly, so uncertain cases must reach a person.
- Jev is not an agent: code owns control flow and deterministic rules stay code. Slow reasoning is split into small questions.

## Combining
- Cascade: cheap model drafts, Jev checks each field, a reasoning model runs only when a check fires (FIRE_T 0.7).
- Low confidence goes to a person or a reasoning model. Companion Noul ("does any option fit"). Two-request staging. Speculative fan-out. Screen with a Noul first. Routing by confidence or probability. Composite scoring.
- Thresholds seen: Noul 0.7 yes / 0.3 no; citation_check auto-accept 0.8; verify_llm_outputs review at 0.2; classification review when confidence < 0.8. "Start conservative, test on your data, adjust."

## Training and drift
- RLCD (calibrated decisions). Same weights for every account; no fine-tuning; customize only through state, instructions, criteria (examples inside criteria). Not trained on customer requests.
- jev-latest moves with releases; log the versioned id; track scores over time; self-consistency cookbooks measure stability without labels.

## Use-case map (five groups)
- Business process: invoice pay decisions, OCR value checks, pre-parsed value extraction, dates, plain-text structure, SEC industry classification (fallback to division when unsure), many questions on one document, security alert triage; ideas: claims, KYC, risk.
- Real time: tick notes off a live transcript, order to cart, plain-language commands, chat filtering; ideas: voice end-of-turn, call routing.
- Search and labeling: line-by-line semantic find, re-ranking, staged choice among thousands, sheet search, hierarchical classification, entity alignment, feature discovery; ideas: contradiction detection, forecasting features.
- Agents and verification: guardrails, citation checks, verify an answer against its paragraphs, review finished agent runs, classify RAG passages, model cascade, skill suggestion, support next action, simple memory, function calling; ideas: tool-call checks, scoring LLM answers, model router, semantic code lint.
- Images and video: scanned records, camera frames.

## Patterns (docs.typesafe.ai/patterns)
- Speculative fan-out: later questions use the same state, so ask them all in one request; code ignores the irrelevant ones.
- Screen with a Noul first: when the next step is costly (bigger state, slower LLM, a person). YES above 0.7, NO below 0.3, middle to a quick-look queue.
- Companion Noul: a Choice that must be able to say none fits gets a Noul "does any option apply"; trust the Choice only when its top probability > 0.7. Avoid an `other` option.
- Routing by confidence (Score): confidence < 0.5 to triage, else thresholds on the score; or sum probabilities on one side of a boundary.
- Routing by probability (Choice): each action has its own threshold; riskier actions need more (0.7 vs 0.9); confirmation still needed.
- Composite scoring: one Score per dimension, normalized score/(levels-1), weighted in code.

## Primitives
- Choice up to 255 options, name and description both sent; hierarchies by one Choice per level with beam search.
- Score 2 to 10 levels; describe situations not degrees (numeric labels split answers); one dimension per Score; levels may carry `what` and `examples`, and one good example moved 1.48/0.28 to 1.04/0.94.
- Noul: one condition each, phrased so high means yes.
- Structured instructions and criteria may be objects or arrays, e.g. a record or taxonomy.
- State: keep content in state and the judgment in questions; object recommended.

## Known weaknesses (model-jaggedness)
Literal reading; math and numbers; date and time comparison; indirection; large state full of irrelevant detail; adversarial content; contradictory instructions and criteria; Choice option order (reorder to test consistency); generation. Count and do date arithmetic in code. Score interpolation is not reliable.

## Errors and limits
Body at most 32 MiB, nesting at most 64, gzip or zstd. 400, 401, 413, 415, 422, 429 (back off), 529 (overloaded, retry). No numeric rate limits published; SDKs retry.

## Agent skill
Claude Code: `claude plugin marketplace add typesafe-ai/skills`, `claude plugin install typesafe@typesafe-ai`. Others: `npx skills add typesafe-ai/skills --skill typesafe-ai`. Advice: keep questions and thresholds in one file.

## Changelog
Jev 1.14 (2026-10-14, jev-1.14.0): multilingual, Box type, images, long context header.

## Cookbooks most relevant to Naive (jev-1.14.0, Nov 2026)
- sde_cascade: cheap model drafts JSON, six Noul rule checks (P rule broken), escalate to a reasoning model when any > 0.7 or schema fails. On 1,000 tasks: cheap alone 92.6% at $0.156/1k; reasoning alone 98.1% at $1.89/1k; cascade at 0.58 gives 94.9% at $0.261 (2.7% escalated), at 0.29 gives 96.5% at $0.490, at 0.18 gives 98.1% at $1.307. Jev checks $0.04 per 1,000 tasks.
- citation_check: string match first (missing quote = fabricated, no model call); one Choice supports / contradicts / says_nothing; auto-accept at confidence 0.8, else a person.
- verify_llm_outputs: three Noul (answerable, declines, supported); risk = 1 - supported (or answerable when declining); review at risk >= 0.2. On 1,000 answers (88.5% right): 73% pass at 95.7% right, 84 of 115 wrong answers held back.
- skill_suggestion: two requests over 194 skills (Choice over all plus action Nouls, then Choice over top 3 plus fits Noul per candidate). Wrong skill loads 15.7% to 7.9%, needless loads 14.0% to 5.2%; 0.07 to 0.25 s.
- basic_memory: Noul "does this state a lasting fact", save at >= 0.5; routing 3/6 to 6/6 with memory.
- llm_guardrails: input and output batteries of Noul plus a severity Score; strict review 0.35, action 0.70, block at severity >= 2.0.
- consistency_noul: Jev least-stable question changes 3.8% on the average claim vs 6.2% to 34.8% for LLMs; Jev $0.000045 at 97 ms vs $0.000330 at 6,133 ms (GPT-6 Luna) and $0.000621 at 4,464 ms (Claude Haiku 5.5).
- consistency_choice: 4.0% vs 6.6% to 20.9% for LLMs; Jev $0.000066 at 103 ms vs Claude Opus 5.5 $0.027427 at 7,841 ms.
- classifying_rag_passages: four Noul (relevant, evidence, contradicts premise, injection); injection > 0.70 exclude, contradicts > 0.70 conflict, relevant < 0.45 exclude, evidence > 0.55 include.
- hierarchical_classification: one Choice per tree level, beam width 3, path score geometric mean.
- entity_alignment: Score 0 different / 1 related / 2 same; < 0.5 unlinked, 0.5 to 1.5 curator, >= 1.5 merge.
- semantic_find: Choice over line ids plus Noul "exists"; >= 0.7 answered, < 0.35 not there.
- function_calling: Choice of function, Choice per closed argument, Noul "stated" to omit; confidence = minimum of all.
- langchain_safety_gate: Choice run / review / refuse with review under confidence 0.4; 24/24 agreement, median 0.06 s, vs 14 to 16/24 for name rules.
