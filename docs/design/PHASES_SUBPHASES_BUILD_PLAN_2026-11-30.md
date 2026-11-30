# Build plan: subphases, checkpoints, capabilities and exit playbooks

Status: plan. Torian approved the design (docs/design/PHASES_SUBPHASES_AND_PLAYBOOKS_2026-11-30.md, PR #304) on 2026-11-30 and said to continue with pstack. Written with pstack's multi-phase plan playbook.

## What changes

Phases gain subphases as data, each with entry and exit checkpoints. Code works out where a business is. A capability registry, enforced by the router, unlocks the website, booking, outreach and payments only when their checkpoint is met. Exit playbooks become experiments from *Testing Business Ideas*, run through one experiment workflow, and the conversation loop (book, meet, record, follow up) becomes a workflow that finally writes the interviews Discovery's gate counts.

Research note: the book's 44 experiments split into discovery and validation, and each is scored on cost, setup time, run time and evidence strength, against desirability, feasibility and viability. Third-party summaries confirm that structure but not every experiment's exact title, so the catalog marks each title as "to confirm against the book" until a person checks it.

## PRs in landing order

| Id | Change | Depends on | Branches from |
|---|---|---|---|
| P1 | Subphases and checkpoints as data, with a check | none | trunk |
| P2 | `positionOf(venture)`, `naive position`, route `system/position` | P1 | trunk after P1 |
| P3 | Lean model of subphase position and joins | P2 | trunk after P2 |
| P4 | Experiment catalog from *Testing Business Ideas*, with a check | none | trunk |
| P5 | One experiment workflow, parameterized by catalog id | P4, P1 | trunk after both |
| P6 | Capability registry and router lock; site workflows locked behind D3 | P1, R3 (#303) | trunk after both |
| P7 | Conversation loop: external invitee on meetings, follow-up message record, the loop workflow writing interviews | P6 | trunk after P6 |
| P8 | need-now suggests what the next unlock needs | P2 | trunk after P2 |
| P9 | Workspace: a position view (where you are, what is next, what unlocks) | P2 | trunk after P2 |

```mermaid
flowchart LR
  P1 --> P2 --> P3
  P2 --> P8
  P2 --> P9
  P4 --> P5
  P1 --> P5
  P1 --> P6
  R3[#303] --> P6
  P6 --> P7
```

Independent now: P1 and P4. P6 edits the router, so it lands after R3 and coordinates with the reorganization's R7, which also edits the router.

## P1. Subphases and checkpoints as data

- [ ] Depends on: nothing.
- [ ] Files: `packages/naive/src/phases/<id>/phase.json` (a `subphases` array) or one `subphases.json` per phase, `packages/naive/src/records/phase-module.schema.json` or its equivalent, `packages/naive/src/checks/check-phases.ts` and its test, AGENTS.md.
- [ ] Change: each subphase has an id, a title, `runs` (`in-order` or `parallel` with a region group), an entry checkpoint and an exit checkpoint, each a `requires` object in the shape EE-217's prerequisites lock reads (records, meetings, decisions). Discovery D1 to D5 and Validation V1 to V3 in full, the later phases as the first pass in the design.
- [ ] Result: `check-phases.ts` fails on a checkpoint naming a route the router does not serve, a meeting workflow that does not exist, two subphases with one id, or a parallel group with no join after it.
- [ ] Unit: the check's test breaks each rule on a copy.
- [ ] Live: `node packages/naive/src/checks/check-phases.ts` passes on trunk with the new data.
- [ ] Perf: n/a.

## P2. Where a business is

- [ ] Depends on: P1.
- [ ] Files: `packages/naive/src/engine/position.ts` and its test, `naive position` in the CLI, route `system/position` in the route table, AGENTS.md, site `stages.json`.
- [ ] Change: a pure function from a venture's records to its active subphases (several while parallel regions are open), each checkpoint met or unmet with what it still needs. Nothing stored.
- [ ] Result: `naive position` on the example software venture prints its phase, active subphases and the next unmet checkpoint.
- [ ] Unit: cases for in-order progress, an open parallel region, a join waiting on one region, a recycle back to an earlier phase, and a draft that does not count.
- [ ] Live: run `naive position` on a copy of the example venture, add the records D1 needs, and see D2's three regions open.
- [ ] Perf: under 1 second on the example venture.

## P3. Lean model

- [ ] Depends on: P2.
- [ ] Files: `packages/naive/lean/Naive/Subphases.lean`, a generated cases file checked against `position.ts`, as `Workers.lean` and `Gaps.lean` are.
- [ ] Change: prove that a subphase is active only if its entry checkpoint is met, a join passes only when every parallel region has exited, a recycle never skips, and position is a function of records alone.
- [ ] Result: `lake build` passes and the generated cases match.
- [ ] Unit, live: `lake build`; the cases generator's `--check`.
- [ ] Perf: n/a.

## P4. Experiment catalog

- [ ] Depends on: nothing.
- [ ] Files: `packages/naive/src/functions/strategy/experiments.json`, its schema, `packages/naive/src/checks/check-experiments.ts` and its test, a references entry for *Testing Business Ideas*, AGENTS.md.
- [ ] Change: each experiment has an id, a title (marked to confirm against the book), its phase (discovery or validation), themes (desirability, feasibility, viability), cost, setup time, run time and evidence strength as the book scores them, whether it is public (needs the site), the site page kind, the records it writes, and a pre-registration template with example thresholds labelled as examples.
- [ ] Result: the check fails on an unknown phase or theme, a page kind the site does not have, or a record type the data model lacks.
- [ ] Unit: the check's test.
- [ ] Live: the catalog lists every catalog experiment the design names for D4 and V2a. The design named two more that neither source book holds, a paid pilot and a landing page showing the price; the catalog does not invent a provenance for them and the design's lists no longer name them.
- [ ] Perf: n/a.

## P5. The experiment workflow

- [ ] Depends on: P4, P1.
- [ ] Files: `packages/naive/src/functions/strategy/workflows/run-experiment.json`, a skill beside it, check-functions passing.
- [ ] Change: pre-register (from the catalog's template) → build the page if public (needs P6's capability) → run → record results → a person decides the verdict. Several can run at once, one per parallel region in D4 or V2.
- [ ] Result and checks: check-functions passes; a run on a copy of the example venture produces a pre-registration, a result and a decision.
- [ ] Perf: n/a.

## P6. Capability registry and router lock

- [ ] Depends on: P1, and R3 (#303), whose route-lock hook it reuses.
- [ ] Files: `packages/naive/src/functions/capabilities.json` or similar (capability id, the checkpoint that unlocks it, the routes and workflows it covers), the framework registering a route lock with the router, `site-copy` and `site-documents` gaining `requires` on the D3 checkpoint, tests.
- [ ] Change: site build, site publish, booking, outreach and payments are refused until their checkpoint is met. A brand is never required. Site publish and outreach also require an offer statement (`marketing/message`), which P1 left off D4's entry so that non-public experiments are not gated on public words. Outside effects keep their decision classes.
- [ ] Result: on a fresh venture the site workflows are blocked with "needs: problem, customer profile, coded interviews"; after D3 they open.
- [ ] Unit: lock and unlock cases; the beta gate still works beside it.
- [ ] Live: `naive blocked` and a site write through the API, before and after the D3 records.
- [ ] Perf: a write through `route()` within 10% of trunk.

## P7. The conversation loop

- [ ] Depends on: P6.
- [ ] Files: `meeting.schema.json` (an external invitee), a `follow-up` record type (drafted by an agent, sent only with a person's approval), `validation/interviews/[id]` written by a workflow step at last, the loop workflow, tests.
- [ ] Change: book → meeting → transcript through a connector → meeting memory and interview coding → interview or feedback record → follow-up approved and sent → evidence toward the experiment's threshold.
- [ ] Result: Discovery's exit evidence for interviews has a producing workflow.
- [ ] Unit, live: a stand-in transcript runs through the loop on a copy of the example venture, ending with an interview record and a held follow-up.
- [ ] Perf: n/a.

## P8. need-now follows checkpoints

- [ ] Depends on: P2.
- [ ] Change: need-now ranks the records the next unmet checkpoint needs above its phase priors.
- [ ] Unit: need-now tests; live: `naive need-now` on the example venture names the next checkpoint's records first.

## P9. Workspace position view

- [ ] Depends on: P2.
- [ ] Change: Home shows the business's phase, active subphases, the next checkpoint with what it needs, and what it will unlock, read from `system/position` through the API.
- [ ] Live: the view on localhost against the example venture. This changes an interaction, so it waits for Torian's review before merge.

## What stays unproven

- Exact experiment titles from the book, until a person confirms them.
- The Beachhead, Scale and Platform subphases, which are a first pass.
