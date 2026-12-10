---
type: research-program
tags: [naive, autoresearch, research-program, service-delivery]
ai-model: claude-opus-5.5
created: 2026-11-07T16:45:59Z
source: hybrid
methods: [standards, scientific, organizational, practitioner, stakeholder]
---

# Research program: Service delivery

This is the service delivery function's research program, `programs/service-delivery.md` in the venture. It tells the `service-delivery-researcher` role what to research and how. Naive copied it in from its starter (`packages/naive/src/functions/service-delivery/templates/research-program.md`) because the venture lists this function and had no program; it is yours now, and Naive never copies over it.

Only a person edits this file. Naive refuses every agent's write to it, the researcher's included. A person writes it whole with `mentura operations/research-program/service-delivery write --venture <id> --as person --input <file.json>`, where the file holds `{ "text": "..." }`.

## How the researcher works

- It follows Naive's research skill (`packages/naive/src/interfaces/skills/research/SKILL.md`): read this program, change one recipe at a time, read the experiment log, and stop at the budget.
- It reads the venture only as of the eval plan's read cut, and never sees the dev or holdout outcomes.
- It uses only the research methods `methods` names at the top of this file, worked in the order standards, scientific, organizational, practitioner, stakeholder (EE-233). All five are named to start with: take out any you do not want it to use, and leave at least one.
- It works only the patterns the service delivery function owns, listed below.

## What to research

- Which signals about engagements predict one that slips, grows or ends early.
- Whether change requests in the first fifth of an engagement predict a final overrun above 15 percent.
- Whether client response time in the first two weeks predicts a slipped final milestone.
- Whether fixed-fee engagements earn more margin than time-and-materials ones for the same offer, once rework is counted.
- After how many repeats of a request type a written runbook pays back the time spent writing it.
- Whether handoffs agents do under a runbook need more or fewer rework cycles than a person's, by task type.
- Signals to watch: pipeline hours against capacity by skill, burn against budget, overdue milestones, client sentiment, time from delivery to acceptance, invoice disputes, and renewal or expansion asks.

Say here what matters most to you, what the researcher must never trade away, and when to stop early.

## Patterns

None yet. No record this function owns is projected from signals today, so there is no recipe to improve. When one is, add a section here named for its route pattern (as strategy's program has for `competitors/[id]/signals`), saying what the record is for, what a better recipe would do, and anything the researcher must not change.
