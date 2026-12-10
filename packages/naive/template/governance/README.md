# governance

Up: [template](../README.md)

## What this is

The authority half of the empty box: who may decide what, and which moves are a person's, as the defaults a business starts from and may tighten.

The governance half of the venture template: the defaults a venture starts from and may tighten in its own `governance/` folder. The folder moved here from `governance/venture-template/` in EE-118 step 8, and `templatePath` in [`packages/naive/src/core/venture-paths.ts`](../../src/core/venture-paths.ts) still rewrites the old path, so a venture whose delegation extends the old one keeps working.

Three of its files are read as data by Naive's own code. Two are vault-era documents about what a company is, kept here because nothing else has replaced them.

## Where things are

| Path | Holds |
|---|---|
| [`decision-rights.json`](./decision-rights.json) | Who may decide what (EE-017): the decision classes and the level each sits at, after RAPID and DACI (decide, decide-inform, recommend-approve, escalate). A venture tightens a class in its own `governance/decision-rights.json` and loosens one only by an owner decision. Read by the route table ([`records/routes/routes.ts`](../../src/records/routes/routes.ts)), `check-team.ts` and `check-data-model.ts`, and named by every function's decision matrix. |
| [`delegation.json`](./delegation.json) | The default delegation, checked by `node packages/naive/src/checks/check-delegation.ts`. See below. |
| [`detectors/`](./detectors) | Naive's default detectors, one per yes or no line. See below. |
| [`index.md`](./index.md) | What a company is: the three-pillar reference, written 2026-05-14. A vault-era document, with its wikilinks and its frontmatter unchanged. |
| [`pillars/`](./pillars) | Its per-pillar expansions, [`product.md`](./pillars/product.md), [`brand.md`](./pillars/brand.md) and [`business.md`](./pillars/business.md), from the same day. |
| [`COMPANY_VAULT_DEFINITION_2026-10-25.md`](./COMPANY_VAULT_DEFINITION_2026-10-25.md) | How a company's vault is laid out, 2026-10-25. Also vault-era, and about the vault rather than this repository. |

Roles are not in this folder. Every role, agent or person, is one module in the role library at [`packages/naive/src/roles/`](../../src/roles/README.md) (EE-229), and a venture's own roles at `<venture>/governance/roles/<id>/role.json` overlay it. The role templates, the role registers and the vault-era role files that sat here are archived in `docs/archive/roles-2026-11/`.

## The default delegation

`delegation.json` is the default delegation that `node packages/naive/src/checks/check-delegation.ts` checks. The spend register's classes, `spend-register-upkeep` and `cancel-or-downgrade`, go from the founder straight to the finance agent (`founder-to-finance-agent`, scope `finance/`), because both are never re-delegated (lead agents design, build item 2). The chief of staff grants each lead (growth-lead, product-lead, finance-lead, strategy-lead) `accept-verified-work` and `defer-or-route` over the venture, and `set-priorities`, a two-way door, over its own lead plan (scope `operations/leads/<lead>`) and over each folder where its portfolio's functions keep their records (`chief-of-staff-to-<lead>-priorities-<folder>`, for example `finance/` and `money/` for finance-lead), because the function matrices name the lead the approver of `set-priorities`; a folder another function's records share, such as `governance/` or `people/`, is not granted, though each of the human capital function's own folders under `people/` (`people/org-units/`, `people/schedules/`, `people/skills/`, `people/timesheets/`, `people/training-plans/`, `people/training-records/`) is granted to strategy-lead, as `relationships/` is for the external relationships function; for that the founder's grant to the chief of staff now includes `set-priorities` (lead agents build item 3, defaults 3 and 4). No lead holds a one-way door or a never-redelegated class.

## Default detectors

`detectors/<id>.json` holds one detector record (`packages/naive/src/records/detector.schema.json`) for each yes or no threshold Naive already had, with today's constant as its line, `set_by: "default"`. A call site reads its line through `packages/naive/src/engine/detectors.ts`: the venture's own `governance/detectors/<id>.json` first, then the default here, then the constant in the code. A venture moves a line by keeping its own copy with the person who set it. `init-venture.ts` does not copy these files, so a venture without its own copy follows Naive's default.

`detectors/triage-accept.json` is new with raw triage (build item 1, `docs/design/RAW_TRIAGE_2026-11-09.md`) rather than a moved constant: the line Jev's labels on a raw entry clear, 0.95 like `feedback-accept`. A label at or above it, or at or below one minus it, files; one between is held for the founder. Its score is Jev's certainty, max(p, 1 - p), with `yes_when: below`, so a yes call is a held label, as at the gate: a held label the founder answers as Jev guessed is a false alarm, and a filed label the founder changes is a miss.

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
| `borrowed-parts` | yes 0.7, no 0.3 | at or above | `packages/naive/src/engine/borrowed-parts.ts` `readRanking`, through `borrowed-parts.questions.json` (EE-268) |
| `cascade-check` | yes 0.7, no 0.3 | at or above | `packages/naive/src/engine/cascade.ts`, through `cascade-check.questions.json` (EE-263); yes means a field is wrong, and a field passes only at or below the no line |

Seam detectors (lead agents design, "Seam detectors") are detectors whose sensor is a check over two functions' records, with `assign_to` naming the lead a yes call's decision is put to. Only tools against spend is built; the others wait on records that do not exist yet (`node packages/naive/src/checks/check-seams.ts` lists them).

Judge sites (EE-253): every judge site has a detector here, and its question file (`<site>.questions.json`) names it with the same line. A new one starts at Typesafe's default, yes 0.7 and no 0.3, and a site whose code already used another line keeps it and says why in its question file. `node packages/naive/src/checks/check-judges.ts` fails when a question file or a workflow's judge step names a detector that is not here, or when a question file's line differs from its detector's. Since EE-256 the observed runner asks each judge step through the judge seam (`packages/naive/src/engine/step-judge.ts`), so `feed-decisions` is read at run time: a match clears its yes line and the companion Noul its no line before the write step attaches the finding. `proof-review` (EE-261) is the line at which `naive runs verify` flags a step whose records do not do what its sentence says; the flag sits beside the code verdict, which stays the authority. `route-task` (EE-257) is the line at which a task's function labels are read before the routing rule, and `guardrail-screen` (EE-259) the line at which untrusted text is quarantined before it enters a record or a prompt.

Model steps have no detector here: each step's line is its own `threshold` in the step record, and a step's question is its own, so one detector cannot stand for them.

## How a venture reads these defaults

`node packages/naive/src/engine/init-venture.ts` copies no file from this folder, and that is the rule rather than a gap: every default here is read from this folder where it is used, and a venture's own file in its `governance/` folder overlays it. A venture's `governance/decision-rights.json` is read first and this one is the fallback (`packages/naive/src/engine/decision-queue.ts`, `check-connections.ts`), a venture's `governance/detectors/<id>.json` comes before the default here (`packages/naive/src/engine/detectors.ts`), and a venture's delegation names this one in `extends` and only adds to its one-way doors (`delegationTemplate` in `packages/naive/src/core/venture-paths.ts`, `oneWayDoors` in `packages/naive/src/engine/decisions.ts`). A venture that has not written its own file follows Naive's default, including when a later Naive changes it, which a copy made at init would not. Init copies template files only on the src layout, and then only `packages/naive/template/src` and `packages/naive/template/public`.

## Not built

- The company documents have no variant per entity class. What a new venture starts with does vary by class: each venture type in `packages/naive/src/engine/venture-types.json` (a software startup, a services business, a creator or media venture, a nonprofit and five more) sets the departments, package folders and first decisions init writes for it, and the roles `create-venture` offers its founder. But `index.md` and `pillars/` are prose that assumes a default modern technology company, every venture's pillar stubs point at the same three guides (`pillars.guides` in `packages/naive/src/engine/scaffold/defaults.json`), and no prose variant for an open-source tool, a service company or a content company is built.
