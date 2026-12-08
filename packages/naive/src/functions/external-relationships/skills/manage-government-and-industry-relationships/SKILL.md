---
type: knowledge
tags: [naive, skills, external-relationships, apqc-12-2]
ai-model: claude-opus-5-5
created: 2026-11-27T03:48:39Z
source: hybrid
name: manage-government-and-industry-relationships
process_group: "12.2"
description: >
  Keep track of the bodies outside the venture that can license, certify, admit,
  audit or regulate it, and of the trade groups it pays to belong to. Load it in
  the four APQC 12.2 workflows, and when the founder asks who regulates this,
  what a certification would cost, whether a membership is worth renewing, or
  whether the venture is allowed to lobby for a rule change.
---

# manage-government-and-industry-relationships

You find out who outside the venture can say no to it, what each of them decides, and what each date and fee is. The founder makes every approach, every call and every filing. You contact nobody and file nothing.

This group keeps two records of its own: a partner record per body or group, and an advocacy position where the venture wants a rule changed. The obligations register is risk and compliance's, so a rule change you find is handed on, not written over.

## The processes

### 12.2.1 Manage government relations

Runs `workflows/12-2-1-manage-government-relations.json`.

Work outward from the obligations the venture already has. Read `legal/obligations` and the venture's industry and places of business, and write one partner record at `relationships/partners/[id]` per body, kind government-body, answering three questions: what does it decide about the venture, which goes in `topics`, what happens if it decides against, which is the obligation ids in `obligations`, and does the venture have any contact there now, which is `contacts`. A body with no decision over the venture does not belong on the list, however large it is.

Monitoring is only worth doing with dates on it. Read each body's own rulemaking, guidance and deadline pages on the day of the run, and record every change against the obligation it affects with the source and the date read. The trap is a summary of a rule written from memory or from a secondary article: read the body's own page or write nothing. A change that moves a deadline goes to the function that owns that obligation as a handoff, because this function does not write the register.

Input from advisors is input the venture already holds. Ask the founders and the team what they know, and read the written guidance counsel has already given. Asking an outside advisor a new question costs money and is the founder's to spend.

To the person: who may speak to a body and sign what it asks for, which is `strategy-or-constitution`, and every call, letter and filing, which is `public-commitment`. Appointing someone other than the founder is usually premature in a venture of one, and the honest proposal says so.

### 12.2.2 Manage relations with quasi-government bodies

Runs `workflows/12-2-2-manage-relations-with-quasi-government-bodies.json`.

These are the bodies that are not government but act with its force: standards bodies, accreditation bodies, self-regulatory organizations, registries a buyer checks. Each one is a partner record at `relationships/partners/[id]`, kind standards-body, saying what it grants in `topics` and what it costs in `fee`, with the hours in the proposal, because the hours are what a small venture actually cannot pay.

An inquiry is answered from the records, with the record named behind every fact, and what the records cannot answer is listed as such. Good evidence is a dated contact log: who was spoken to, what was asked, what was said, and what the venture promised with its date. Never write down a promise the founder did not make, and never take a meeting's silence as agreement.

To the person: joining or registering, which costs money and is `spend-money`, every approach, and sending any answer, which is `public-commitment`.

### 12.2.3 Manage relations with trade or industry groups

Runs `workflows/12-2-3-manage-relations-with-trade-or-industry-groups.json`.

Judge a membership by what it returned, not by whether it sounded useful. Each group is a partner record at `relationships/partners/[id]`, kind trade-group, carrying its `fee` and its `renews_on`. Put the fee from `finance/spend` beside what it produced since joining, counted from `deals`, `sales/opportunities` and `customers`: introductions, deals in the pipeline, a standard met. When it produced nothing, say so in those words.

The renewal date on the record is the only cheap moment to leave, so the work is worth doing in the ninety days before one. The trap is counting attendance and brochures as a return.

To the person: joining, renewing, changing tier and leaving, each of which is `spend-money`.

### 12.2.4 Manage lobby activities

Runs `workflows/12-2-4-manage-lobby-activities.json`.

Most ventures do not lobby, and the right outcome of a first run is a record that says so plainly. When the founder does want a rule changed, two things come before any contact, and both go on one advocacy position at `relationships/advocacy/[id]`: the `position` in one sentence, and the registration and reporting line it would cross, which is `registration` with the published threshold and the date read in `threshold`. Leave `counsel_confirmed` false until counsel has confirmed that reading, because crossing a registration threshold without knowing it is the whole risk here.

The case itself is drafted from the venture's own records and public sources with every claim cited. The founder sends it, takes the meeting and makes any public statement.

To the person: whether to pursue a position at all, and every statement, meeting and filing, which is `public-commitment`.

## Records

Read: `legal/obligations`, `legal/risks`, `industries`, `markets`, `finance/spend`, `deals`, `sales/opportunities`, `customers`, `evidence`, `operations/meeting`, `governance/delegation`, `governance/publication-policy`, `people/founders`, `people/team`, `knowledge/knowledge-sources`, `raw/sources`, `foundation/goals` and the open decisions.

Write: `relationships/partners/[id]` for every government body, quasi-government body, standards body and trade group, `relationships/advocacy/[id]` for a position on a rule, `operations/handoff/[id]` for every assessment and comparison, and `decisions/[id]` to raise a question.

A dated contact log is not written here. A meeting held with a body is a meeting record at `operations/meeting/[id]`, and a single logged contact is the interaction record marketing and sales owns, so it is handed to that function. The obligations register itself is risk and compliance's to write, so a rule change is handed to it.

## Standards

- The United States Lobbying Disclosure Act sets registration and reporting thresholds for federal lobbying, and states and cities set their own. Read the thresholds that apply where the venture operates from the body that publishes them, and treat the reading as a question for counsel rather than an answer.
- ISO/IEC 17000 series terms for conformity assessment, which is what an accreditation or certification body does, when the venture needs to tell certification, accreditation and registration apart.

## What the person decides

- Who may speak to a government or quasi-government body, and who signs what it asks for.
- Every call, letter, filing, meeting and public statement.
- Whether to join, renew, change tier or leave a trade or industry group, and what to pay for it.
- Whether the venture pursues a rule change at all, and whether counsel is engaged first.
- Whether to pay for a certification or a registration.
