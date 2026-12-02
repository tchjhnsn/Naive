---
type: design
tags: [everything-ecosystem, finance, forecasts, projections, statechart, verification, labels]
ai-model: claude-opus-5.5
created: 2026-12-02T06:01:27Z
source: hybrid
description: >
  Three capabilities for Naive, proven first on the real-ventures dataset: a forecast
  record with a lifecycle that watches its assumptions and records outcomes, with
  scoring of past forecasts; and machine verification of extracted facts and labels
  with no person in the loop (EE-285).
---

# Forecasts with a lifecycle, events, and machine verification

Date: 2026-12-02. Decision: EE-285. Status: proposed as Naive capabilities. Both are built only in the real-ventures dataset (tchjhnsn/Dogfood, `library/datasets/ventures/`); nothing below is built in Naive.

## The ask

Torian, 2026-12-02: "could forecast be put on a state machine that monitors the conditions of the forecast and can record the outcomes? and also even retro-actively review the outcomes of previous forecast." Then, after the dataset work: "lets also note this as a feature or capability within naive." Earlier the same night: "i dont want to have to do human in the loop work yet. it is not a high yielding activity for me."

## 1. Forecasts

Terms follow the AICPA guide on prospective financial information. A forecast is what management expects, given the conditions it expects. A projection is what would happen if a stated assumption held. A budget is the plan for a period, measured against actuals. A target is a level the business aims to reach and stays a strategy goal measure. A pro forma restates history as if an event had happened; small businesses often use the word for projections.

A forecast record holds its kind, the measure, period, typed value and unit per line, who made it and when, its horizon and scenario, the hypothetical condition of a projection, the assumptions it rests on (each with an observable measure), a tolerance set at issue, and `supersedes`. Once issued none of these change; a revision is a new forecast, as with pre-registrations (EE-220).

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> issued: a person issues it
  issued --> monitoring: the horizon starts
  monitoring --> at_risk: an assumption breaks or actuals leave tolerance
  at_risk --> monitoring: the condition recovers
  monitoring --> superseded: a person issues a revision
  at_risk --> superseded: a person issues a revision
  monitoring --> resolved: the actual arrives
  at_risk --> resolved: the actual arrives
  superseded --> resolved: still scored
  resolved --> reviewed: a person records which assumptions held
  reviewed --> [*]
```

Resolved carries hit, missed high, missed low or void (a projection whose condition never held). Monitoring moves on new actuals and events through the triggers (EE-161), not a schedule. At risk raises a decision. Only a person issues, revises or reviews; resolution is arithmetic. Scores: signed error, bias, interval coverage, Brier where probabilities are given (as bets, EE-221), and an outcome per assumption.

Looking back: every record is dated and reads are bitemporal (`readAsOf`), so past forecasts rebuilt from filings or old records resolve against actuals written later, never earlier. A reconstructed forecast states no tolerance, so a default rule fixed before scoring is recorded as `tolerance_source: default-rule`. Across businesses this gives base rates of optimism by industry and stage, for reference-class checks of a founder's numbers.

Proven on the dataset: Willamette's twelve yearly bottling forecasts 2009 to 2020 (4 within 5%, 9 within 10%, mean absolute error 6.5%, bias +1.3%) and Debellation's 2020 five-year projection (Year 1 revenue 81% low after a three-month late opening; Year 3 24% low; Year 2 revenue unresolvable because its income statement and Form C fields disagree).

In Naive it would sit beside goals (EE-210), bets (EE-221) and gaps (EE-267): a `forecast` record type owned by finance, its statechart modelled in Lean and checked through the EE-095 term engine with generated cases, as `Gaps.lean` is. Not built.

## 2. Events

One record per real-world event (an opening, a land purchase, a financing closed, a licence granted), dated by when it happened and not by when it was reported, so ten documents restating one purchase cite one event instead of becoming ten facts. Each event has a kind, a date with its precision, planned or achieved, and the planned milestone an achieved one fulfils (PMBOK: a milestone is a significant event marking progress, planned or reached). The materiality rule is code: a listed kind is always an event, and any other purchase is one when its typed amount exceeds a set share of total assets at the time, an unvalidated prior the business replaces. A sentence holding an achieved event and a plan is split into two. Restatements are found by code and point to their event.

Proven on the dataset: 199 events from the strategy facts of two businesses, 17 split from compound sentences. In Naive it would extend milestones and the content-addressed ids signals already use. Not built.

## 3. Machine verification

Facts and labels a business's agents extract (from documents, transcripts or filings) carry a review status that machines set:

- machine-verified: the quote is found word for word in the stored source, the source has a grade, two independent taggers agree at the judge's yes line, and no conflict is open.
- machine-adjudicated: only the taggers' agreement failed, and a stronger model ruled after reading the fact, its ruling then checked by the judge choosing between the two labels in both orders.
- proposed: anything else, with what failed.
- person-verified: reserved; the person in the loop comes later, from the business itself, not from the founder.

Labels are kept in their own versioned table joined by id, so a codebook change never rewrites the facts. Calibration needs no person: ground truth that already exists (audited XBRL values, a state registry, structured filing fields) scores the taggers. "Machine-verified" means consistent and corroborated, not proven true.

Proven on the dataset: 1,605 distinct strategy facts, 966 machine-verified and 639 machine-adjudicated. In Naive it would extend the judge seam (EE-252) and the citation check (EE-260). Not built.
