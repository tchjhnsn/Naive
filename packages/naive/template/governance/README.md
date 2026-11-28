---
type: venture-template-readme
ai-model: claude
source: hybrid
created: 2026-05-14
last-reviewed: 2026-05-14
authorship: hybrid
authors: [the author, Claude]
ip-sensitivity: normal
scope: global
scope-entity: "[[everything-ecosystem]]"
tags: [venture-template, methodology, three-pillars, reference, 2026-05-14]
related:
  - "[[sad/SAD_SKILL_v3]]"
  - "[[_ideas/build-roadmap-and-html-orchestration-2026-05-12]]"
  - "[[sad/pipeline-canonical-view-2026-05-14]]"
---

# `venture-template/` — what this folder is

The **Company Template** is the reference description of what a company *is*. It is **outside the methodology** but the methodology references it.

The methodology (the four-lane pipeline at `methodology/`) describes *how work moves*. The company template describes *what the work is building toward*. The two compose: the methodology brings the company template to life, version by version.

## The three-layer formalization

Per [[_ideas/build-roadmap-and-html-orchestration-2026-05-12|build-roadmap idea-dump §33]]:

1. **Layer 1 — The methodology** (`everything-ecosystem/methodology/`). The four-lane pipeline + rituals.
2. **Layer 2 — The company template** (this folder). What a company is — three pillars + teams + roles + overlap zones.
3. **Layer 3 — Deliverable templates** (`everything-ecosystem/deliverables/`, to be authored). Per-pillar, per-product-type, plus Tier 3 idea-discovered.

Glue: skills (auto-running) + hooks (lifecycle events) + selective slash commands (often as buttons in the per-project orchestration HTML).

## Folder contents

```
venture-template/
├── README.md                   ← This file
├── index.md                    ← Master reference — what a company is
├── pillars/
│   ├── product.md              ← Product pillar reference
│   ├── brand.md                ← Brand pillar reference
│   └── business.md             ← Business pillar reference
└── detectors/              ← Naive's default detectors, one per threshold (below)
```

Roles are not in this folder. Every role, agent or person, is one module in the role library at `packages/naive/src/roles/<id>/` (EE-229), and a venture's own roles at `<venture>/governance/roles/<id>/role.json` overlay it. The role templates, the role registers and the vault-era role files that sat here are archived in `docs/archive/roles-2026-11/`.

## Default detectors

`detectors/<id>.json` holds one detector record (`packages/naive/src/records/detector.schema.json`) for each yes or no threshold Naive already had, with today's constant as its line, `set_by: "default"`. A call site reads its line through `packages/naive/src/engine/detectors.ts`: the venture's own `governance/detectors/<id>.json` first, then the default here, then the constant in the code. A venture moves a line by keeping its own copy with the person who set it. `init-venture.ts` does not copy these files, so a venture without its own copy follows Naive's default.

`detectors/triage-accept.json` is new with raw triage (build item 1, `docs/design/RAW_TRIAGE_2026-11-09.md`) rather than a moved constant: the line Jev's labels on a raw entry clear, 0.95 like `feedback-accept`. A label at or above it, or at or below one minus it, files; one between is held for the founder. Its score is Jev's certainty, max(p, 1 - p), with `yes_when: below`, so a yes call is a held label, as at the gate: a held label the founder answers as Jev guessed is a false alarm, and a filed label the founder changes is a miss.

`delegation.json` is the default delegation that `node packages/naive/src/checks/check-delegation.ts` checks. The spend register's classes, `spend-register-upkeep` and `cancel-or-downgrade`, go from the founder straight to the finance agent (`founder-to-finance-agent`, scope `finance/`), because both are never re-delegated (lead agents design, build item 2). The chief of staff grants each lead (growth-lead, product-lead, finance-lead, strategy-lead) `accept-verified-work` and `defer-or-route` over the venture, and `set-priorities`, a two-way door, over its own lead plan (scope `operations/leads/<lead>`) and over each folder where its portfolio's functions keep their records (`chief-of-staff-to-<lead>-priorities-<folder>`, for example `finance/` and `money/` for finance-lead), because the function matrices name the lead the approver of `set-priorities`; a folder another function's records share, such as `governance/` or `people/`, is not granted; for that the founder's grant to the chief of staff now includes `set-priorities` (lead agents build item 3, defaults 3 and 4). No lead holds a one-way door or a never-redelegated class.

| Detector | Line | yes when | Read at |
|---|---|---|---|
| `gate-confidence` | 0.7 | below (strict) | the gate's `confidence_below`, through `configFor` in `naive-config.ts`; `naive.config.json` `thresholds.confidence` and a number in the rule still win |
| `feedback-accept` | 0.95 | at or above | `feedback-route.ts` `route`; an `accept` option still wins |
| `idea-map-tag` | 0.8 | at or above | the idea map's tag threshold, through `configFor`; `naive.config.json` `thresholds.idea-map` still wins |
| `decision-index-note` | 0.25 | at or above | the `threshold` the decision index records |
| `validation-recommend` | 0.6 | at or above | `check-validation.ts --score` |
| `noul-judgment` | yes 0.7, no 0.3 | at or above | not read yet (`operating-rules.json` `jev` is record-only) |
| `standing-earn-low`, `standing-earn-costly` | 0.8, 0.9 | at or above | not read yet (`operating-rules.json` `questions.standing` is not enforced) |
| `standing-loss` | log 19 | at or above | not read yet (`operating-rules.json` `questions.loss` is not enforced) |
| `seam-tools-spend` | 1 | at or above | `packages/naive/src/router/orchestration/seams.ts`, once per connection or spend line; a new detector (lead agents build item 6), not a threshold Naive had, tier costly, `assign_to: "finance-lead"` |
| `triage-accept` | 0.95 | below (strict) | `triage.ts` `lineFor`, on Jev's certainty max(p, 1 - p) |
| `venture-type` | 0.5 | at or above | `venture-type.ts` `classify`, through `venture-type.questions.json` |
| `product-anatomy` | yes 0.7, no 0.3 | at or above | not read: Product Anatomy weighs the answers per phase |
| `design-coverage` | 0.5 | above (strict at the site) | `design-coverage/check.ts`, through `design-coverage.questions.json` |
| `frames` | yes 0.7, no 0.3 | at or above | `frames.ts` `verdicts`, through `frames.questions.json` |
| `docket-eval` | yes 0.7, no 0.3 | at or above | not read: the evaluation takes the surest pick |
| `presence` | 0.6 | at or above | `presence.ts` `score`, through `presence.questions.json` |
| `idea-graph` | 0.5 | at or above | `graph.ts` `build`, through `idea-graph.questions.json` |
| `feed-decisions` | yes 0.7, no 0.3 | at or above | `step-judge.ts` `feedCall`: every feed-decisions judge step names it, and the observed runner reads the line (EE-256) |
| `citation-check` | yes 0.7, no 0.3 | at or above | `citations.ts` `checkCitations`, through `citation-check.questions.json` (EE-260); the check-citations workflow steps name it and fall back to their agent, since the runner builds no state for them |
| `case-triage` | yes 0.7, no 0.3 | at or above | `case-triage.ts` `decideCase`, through `case-triage.questions.json` (EE-258); `customer-service/case-triage` names it |
| `step-criteria` | yes 0.7, no 0.3 | at or above | not read yet: every judge step still asking its placeholder Noul names it |
| `decision-duplicates` | yes 0.7, no 0.3 | at or above | `decision-duplicates.ts` `decideDuplicates`, through `decision-duplicates.questions.json` (EE-262) |
| `spend-match` | yes 0.7, no 0.3 | at or above | `spend-match.ts` `decideSpend`, through `spend-match.questions.json`; the spend review steps name it (EE-262) |
| `premise-lint` | yes 0.7, no 0.3 | at or above | `premise-lint.ts` `decidePremises`, through `premise-lint.questions.json` (EE-262) |
| `publish-claims` | yes 0.7, no 0.3 | at or above | `publish-lint.ts` `judgeClaims`, through `publish-claims.questions.json` (EE-262) |
| `activity-kind` | yes 0.7, no 0.3 | at or above | `activity-kinds.ts` `judgedKind`, through `activity-kinds.questions.json`; a person performs at the no line or above (EE-262) |
| `interview-coding` | yes 0.7, no 0.3 | at or above | `interview-coding.ts` `descend` and `decideCodes`, through `interview-coding.questions.json` (EE-262) |
| `bug-triage`, `pipeline-stages`, `lead-screen`, `compliance-duties`, `postmortem-trigger`, `bet-screen` | yes 0.7, no 0.3 | at or above | the weekly review judge sites in `packages/naive/src/engine/weekly-judges.ts` (EE-263), through each site's question file |
| `skill-suggestion` | yes 0.7, no 0.3 | at or above | `packages/naive/src/engine/agents/skill-suggest.ts`, through `skill-suggestion.questions.json` (EE-263) |
| `meeting-memory` | yes 0.7, no 0.3 | at or above | `packages/naive/src/engine/meeting-memory.ts`, through `meeting-memory.questions.json` (EE-263) |
| `cascade-check` | yes 0.7, no 0.3 | at or above | `packages/naive/src/engine/cascade.ts`, through `cascade-check.questions.json` (EE-263); yes means a field is wrong, and a field passes only at or below the no line |

Seam detectors (lead agents design, "Seam detectors") are detectors whose sensor is a check over two functions' records, with `assign_to` naming the lead a yes call's decision is put to. Only tools against spend is built; the others wait on records that do not exist yet (`node packages/naive/src/checks/check-seams.ts` lists them).

Judge sites (EE-253): every judge site has a detector here, and its question file (`<site>.questions.json`) names it with the same line. A new one starts at Typesafe's default, yes 0.7 and no 0.3, and a site whose code already used another line keeps it and says why in its question file. `node packages/naive/src/checks/check-judges.ts` fails when a question file or a workflow's judge step names a detector that is not here, or when a question file's line differs from its detector's. Since EE-256 the observed runner asks each judge step through the judge seam (`packages/naive/src/engine/step-judge.ts`), so `feed-decisions` is read at run time: a match clears its yes line and the companion Noul its no line before the write step attaches the finding. `proof-review` (EE-261) is the line at which `naive runs verify` flags a step whose records do not do what its sentence says; the flag sits beside the code verdict, which stays the authority. `route-task` (EE-257) is the line at which a task's function labels are read before the routing rule, and `guardrail-screen` (EE-259) the line at which untrusted text is quarantined before it enters a record or a prompt.

Model steps have no detector here: each step's line is its own `threshold` in the step record, and a step's question is its own, so one detector cannot stand for them.

## How the methodology references this template

- **Articulate lane** populates the template per V[N]. The end of Articulate is "the company template is fully populated for this version" — every Tier 1 + Tier 2 deliverable in [[index]] has at least a draft.
- **Build lane** translates the populated template into running reality — code (Product), assets shipped (Brand), operational surfaces online (Business).
- **Ship lane** makes the template's commitments verifiable in production.
- **Operate lane** maintains and evolves the template, amending the methodology when the template proves insufficient.

## What this template is NOT

- **Not a one-size-fits-all prescription.** Not every project needs every pillar; not every pillar needs every team. The template is reference material, not a compliance checklist.
- **Not an org chart.** Roles describe *responsibilities*, not headcount. A solo operator may play multiple roles; an established company may split one role across many people.
- **Not entity-class specific (yet).** The current template assumes a default modern tech company. Variants for other entity-classes (open-source-tool, hobby, content-company, service-company) are queued for authoring as those project shapes accumulate enough reference material to generalize from.
- **Not the methodology.** The methodology lives at `methodology/`. This template is what the methodology *fills*.

## Status

- **2026-05-14:** Initial scaffold. index + 3 pillars + 1 role (CEO) authored. Other roles + product-type-specific variants queued.
- **2026-11-28:** The roles moved to the role library, `packages/naive/src/roles/` (EE-229).

## Where ideas about this template go

Idea-dumps about the company template structure go to `vault/Torian/everything-ecosystem/_ideas/` with frontmatter `scope-entity: [[everything-ecosystem]]` and tag `venture-template`. The dump at [[_ideas/build-roadmap-and-html-orchestration-2026-05-12|build-roadmap]] §33–§34 currently holds the structural thinking that produced this folder.
