---
type: research-program
tags: [naive, autoresearch, research-program, risk-and-compliance]
ai-model: claude-opus-5.5
created: 2026-11-07T16:45:59Z
source: hybrid
methods: [standards, scientific, organizational, practitioner, stakeholder]
---

# Research program: Legal, risk and compliance

This is the legal, risk and compliance function's research program, `programs/risk-and-compliance.md` in the venture. It tells the `risk-and-compliance-researcher` role what to research and how. Naive copied it in from its starter (`packages/naive/src/functions/risk-and-compliance/templates/research-program.md`) because the venture lists this function and had no program; it is yours now, and Naive never copies over it.

Only a person edits this file. Naive refuses every agent's write to it, the researcher's included. A person writes it whole with `mentura operations/research-program/risk-and-compliance write --venture <id> --as person --input <file.json>`, where the file holds `{ "text": "..." }`.

## How the researcher works

- It follows Naive's research skill (`packages/naive/src/interfaces/skills/research/SKILL.md`): read this program, change one recipe at a time, read the experiment log, and stop at the budget.
- It reads the venture only as of the eval plan's read cut, and never sees the dev or holdout outcomes.
- It uses only the research methods `methods` names at the top of this file, worked in the order standards, scientific, organizational, practitioner, stakeholder (EE-233). All five are named to start with: take out any you do not want it to use, and leave at least one.
- It works only the patterns the legal, risk and compliance function owns, listed below.

## What to research

- Which public signals (filings, rules, cases) change an obligation the venture has, and how soon.
- Which internal write patterns predict a later legal-or-terms escalation, so the gate can hold the draft earlier with fewer false alarms, scored by the detector ledger's hit and false alarm rates.
- How well quantified risk ranges match 12 months of outcomes, compared with ordinal scores.
- What lead time between an obligation's alert and its due date keeps deadlines from being missed without alert fatigue.
- Which contract clauses (auto-renewal, liability caps, exclusivity) most often become a cost or a dispute.
- Signals to watch: an agent trying to accept terms, equity grants with no 83(b) record by day 20, new contributors with no IP assignment, integrations that touch personal data, public statements about fundraising, revenue or user counts crossing statutory thresholds, regulator actions in the sector, and expiry dates.

Say here what matters most to you, what the researcher must never trade away, and when to stop early.

## Patterns

None yet. No record this function owns is projected from signals today, so there is no recipe to improve. When one is, add a section here named for its route pattern (as strategy's program has for `competitors/[id]/signals`), saying what the record is for, what a better recipe would do, and anything the researcher must not change.
