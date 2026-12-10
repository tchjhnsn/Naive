---
type: knowledge
tags: [everything-ecosystem, skills, purpose, strategy, experiments, pre-registration]
ai-model: claude-opus-5.5
created: 2026-11-30T19:41:51Z
source: hybrid
name: run-experiment
description: >
  Run one experiment from Naive's catalog end to end: draft the plan it is a
  template for, have a person set every line and date and register it, build
  the page first when the experiment is public, run the method as registered,
  write what the run produced as records, record each measure against its
  registered line, and bring the founder the verdict. One run is about one
  experiment (naive workflow run strategy/run-experiment --for <experiment>),
  and several experiments run at once, each with its own plan and its own run.
  MANDATORY TRIGGERS: run an experiment, which experiment, test interest,
  smoke test, landing page test, customer interview, concierge, wizard of oz,
  presale, mock sale, letter of intent, experiment catalog, Testing Business
  Ideas, test this assumption, how do we test this, evidence strength, what
  would prove this, D4, V2a, exit playbook.
---

# Run one experiment from the catalog

Strategy function. The workflow is [`../../workflows/run-experiment.json`](../../workflows/run-experiment.json) and the catalog is [`../../experiments.json`](../../experiments.json) (record type `experiment-catalog`, checked by `node packages/naive/src/checks/check-experiments.ts`). One run is about one experiment:

```
naive workflow run strategy/run-experiment --for customer-interview
```

The catalog holds the ways a venture tests a business idea, after Bland and Osterwalder, *Testing Business Ideas* (2019). Each entry carries what the experiment tests, its cost, setup time, run time and evidence strength, whether it is public, the page kind it needs, the record types a run writes, and a pre-registration template. Naive ships no threshold: every number in a template is an example.

## What this skill is for

An experiment that runs without a plan tells you whatever you want to hear afterwards. The order here is the whole point: the standard of proof is fixed first, by a person, and only then is anything observed.

## Which experiment

An experiment's `phase` in the catalog is how the book files it, not which subphase may run it. The subphase says which experiments it offers: Discovery D4 and Validation V2a each name their own list (`docs/design/PHASES_SUBPHASES_AND_PLAYBOOKS_2026-11-30.md`), and Simple Landing Page, filed under validation in the book, is a D4 experiment. Never offer an experiment by filtering the catalog on `phase`.

Weigh the four scores against what the venture can spend now, and prefer the cheapest experiment that could still fail the thesis. Evidence strength 1 is what people say about a hypothetical; 5 is what they did when it cost them money or a signature.

## Steps

1. **Read the entry.** What it tests, what one run costs, whether it is public, and which record types a run writes. Say what the venture already holds for it.
2. **Draft the plan.** `naive prereg draft <id> --experiment <experiment>` writes the pre-registration the experiment is a template for: the template's thesis, assumptions, method, exclusions and the two actions, every measure with no line and no date, and the catalog's examples in the record's note, named as examples. Then put the venture's own words in: the thesis as this business states it, what would falsify it here, and the method as it will really be run, recruitment included.
3. **The lines are the founder's.** Bring them each measure with the catalog's example named as an example and offered as nothing more. Write the line and the date they give. Propose a number only as a `strategy-or-constitution` decision, never as the answer. They register it with `naive prereg register <id> --by <person>`, and from then on the thesis, assumptions, method, measures, thresholds, dates, exclusions and the two actions never change (`skills/pre-registration`).
4. **The page comes before a public run.** When the catalog marks the experiment public, hand the page to `marketing-and-sales/site-copy`, which has the founder approve each element's words as a record first. That approval is the gate on a public run today. The capabilities `site-build` and `site-publish` are the ones a checkpoint unlocks (`packages/naive/src/phases/discovery/phase.json`), and `naive publish` refuses a site channel while `site-publish` is locked, then deploys only what the founder decided and calls it live only once the host serves it. A route lock on the site build is not built, so the founder's approval of the words is still the gate on drafting the page. Build no page yourself.
5. **Run the method as registered.** Until the dates the measures are judged by. Anything done differently is appended to `deviations` with what, why and when; the method itself does not change.
6. **Write what the run produced.** One record per thing observed, in the record types the entry's `writes` names that strategy owns: `validation/interviews/[id]`, `validation/feedback/[id]`, `validation/solution`, `validation/pricing`, `purpose/competitor/[id]`. For a record type another function owns (a meeting, a raw source, a signal, a telemetry event, a marketing message, an opportunity, an account), open a handoff to that function instead: the router refuses the write, and reaching around it is not an option.
7. **Record each measure.** `naive prereg result <id> --measure <measure>=<value> --evidence <ref>`, with one `--measure` per measure in a single command: a write of the plan waits for the founder, so a second command would not see the first. The pass or fail is the observed value against the registered line, which is arithmetic. A measure named with nothing observed is refused rather than read as zero. Leave out anything a registered exclusion rules out, and state the denominator.
8. **Bring the verdict.** The registered plan unchanged, each measure's observed value with its pass or fail, the deviations, and the action the plan said it would take. The founder writes the verdict, once, and decides to persevere, pivot or stop (`continue-or-stop`).

## Several at once

Discovery D4 and Validation V2a run one region per experiment the founder chose. Each run names its own experiment, so each has its own pre-registration, its own run in `.naive/workflow-runs.jsonl` (the line carries `for`) and its own verdict. A run with no experiment named is refused, and so is one naming an experiment the catalog does not hold.

## What to refuse

- A threshold or a date you chose, and an example from the catalog written in as a line.
- Running the method before a person has registered the plan.
- Publishing anything for a public experiment before its words are approved. The capability is not enforced yet, so this one is on you.
- Reading the verdict off the results, or writing it.
- Changing the registered method mid-run instead of appending a deviation.
- An observation a registered exclusion rules out, counted anyway.
