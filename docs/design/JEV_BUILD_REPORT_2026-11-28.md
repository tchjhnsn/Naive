---
type: report
source: Jev in Naive build thread
created: 2026-11-28T22:55:00Z
tags: [naive, jev, judge, report]
---

# Jev in Naive: build report

All 11 items of the approved design are built and merged.

## Merged

- Naive #243: judge steps in the runner and the proof review (EE-256, EE-261).
- Naive #245: task routing, the independent write check and the guardrail screen (EE-257, EE-259).
- Naive #246: raw and case triage, fetch-first citations, the citation hook and section-supported (EE-258, EE-260).
- Naive #249: judges for duplicate decisions, spend matching, premise lint, publish claims, activity kinds, migrate grounding, interview coding, handoff review, the weekly reviews, skill suggestions, meeting memory and the cascade plan (EE-262, EE-263).
- Earlier items 1 to 3 (the judge seam, question files and detectors, the engine field on every step) landed before these.
- Mentura #366: the naive-framework pin moves to b57644b7, the client imports Naive's judge protocol and the local copy is deleted. It also follows Naive's newer rules: a step whose engine is person waits for a person in meetings, a refused phase move says what proof is missing in founder words, and the prompt says who must allow judging.

## Not built, or left for you

- `TYPESAFE_API_KEY` must be set where Mentura runs, and a person must allow judging per business (`judge.send` with `judge.set_by`). Mentura has no console form for that consent yet.
- `hosted/run.ts` registers no judge hook.
- The cascade runtime inside `naive copy draft`; sentinels (planned only).
- The step-judge state for spend-match, citation-check and inline step-criteria steps; a runner for code steps (they go to the agent).
- A person should review the engine assignment on the shipped steps (a first pass filled 2,715 steps).
- The Mentura console has no forms for the records a phase proof asks for (interview, solution, product-market fit, pricing).

## Where the docs and the code disagreed

Fixed in the PRs:
- triage.ts asked only Noul and Score and pointed at a stale jev.mjs path; Product Anatomy and design coverage called Typesafe directly; feedback-route read the key itself.
- The engine README said triage carries a model and used five duplicate candidates (now none and three).
- The core README said the judge protocol imports nothing.
- The gate-confidence detector named a provenance field that did not exist.
- route-task.ts said a model labels the task; nothing did.
- artifact-lint and AGENTS.md said every rule is pure; section-supported is not.
- The governance template README and the design doc still marked built parts as not built.
- Mentura's bridge pointed founders to a console README that does not exist.

Still open:
- harness/site.ts, run.ts and frames.ts still run the judge command themselves instead of the seam.
- tooling/integrations.json lists `TYPESAFE_API_KEY`, which Naive no longer reads.
- Operating-rules lines about Jev are not read by any code.
- The idea map and the inventory use a 0.8 line in places; the approved line is 0.7 / 0.3.
- The judge question schema offers `options_from` a route, but feed-decisions fills its options in code, and nothing scopes decisions to the function as its file says.
- case-triage's question says "earlier case for the same customer", the skill says "within seven days", and no code checks the window.
- finance monthly-spend-review mixes a date check into a judge step.
- The relay example's recipe-ready detector names a sensor that is not a role.
- Older Mentura decisions list affects under platform/ though the code is under packages/platform/.
- Stand-in judges in tests must be .mjs: Node 22.19 parses a .ts file with top-level await and no import as CommonJS. Local runs did not reproduce it; CI did.
