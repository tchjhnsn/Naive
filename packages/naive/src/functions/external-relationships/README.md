# external-relationships

Up: [functions](../README.md)

## What this is

In the box this module is one function node of the 13, the root of the APQC elements beneath it (process group, process and activity) and the home of the workflows that perform them and the records they write.

The external relationships function (APQC 12.0, Manage External Relationships). Its governance side is who may speak for the venture; its operations side is investor relations, partners, press and government affairs. This module holds the skills, templates and frameworks Naive ships for it (EE-118 step 7). A function exists even when it ships nothing yet (EE-115), so the folder is here either way.

## Where things are

Every workflow listed below has a TypeScript module beside its JSON, `workflows/<id>.ts`, which is the source the JSON is
generated from (`node scripts/workflow-json.ts`, [`../../engine/workflow-module.ts`](../../engine/workflow-module.ts)). `node scripts/workflow-module.ts` wrote the ones
that were JSON alone, and a step with no code body and no test goes to its engine as before.

This function has 6 code steps, of which 1 carries a body: `check-holders` in the monthly investor update, a guard
that stops the run when nobody holds equity, a SAFE or a note in the venture besides its founders. The other 5 each
write a record (`operations/handoff/[id]`, `investor-relations/raises/[id]`), and a body settles its step as nothing
to record before the step reaches its engine, so a body there would drop the write: those steps keep their engine
until a code body can write through the router, which is not built. 3 of the 28 steps to consider carry a test in
code, over the cap table, the investor records, the board seats, the marketing messages and what the venture has
published. The other 25 keep a sentence, most of them because the `when` turns on what somebody outside the venture
has asked or what the founder means to do, which no record holds. The bodies and the tests are tested by
`node packages/naive/src/functions/external-relationships/workflows/external-relationships-code-test.ts`.

| Path | Holds |
|---|---|
| [function.json](./function.json) | The manifest: purpose, intake, measures, capability clusters |
| [record-types.json](./record-types.json) | The record types this function defines as data (F-record-types): `partner` (`relationships/partners/[id]`), `advocacy-position` (`relationships/advocacy/[id]`), `press-release` (`relationships/press-releases/[id]`), `board-meeting` (`relationships/board-meetings/[id]`), `contract` (`relationships/contracts/[id]`), `legal-matter` (`relationships/matters/[id]`), `ip-asset` (`relationships/ip/[id]`). `node scripts/record-catalog.ts` generates each one's schema, transitions block, data-model entry, route and need-now priors; edit this file, never the generated ones. |
| [holders.ts](./holders.ts) | Who holds the venture besides its founders, read from the cap table and the investor records. The monthly investor update's `check-holders` body and the intake's first-update test both turn on it, so it is read in one place |
| [agent.md](./agent.md) | The external relationships agent's instructions |
| [decisions.json](./decisions.json) | The decision matrix |
| [workflows/intake.json](./workflows/intake.json) | Workflow: learn the venture's investors and raise. It waits on a live problem record, live goals and a meeting that walked `strategy/intake` and closed with its goal reached (EE-217), so nobody is asked for money before the venture can say what it is for. Its steps for records need-now suggests only after Discovery, or never, are steps to consider that name the phase they start in (check-functions.ts). |
| [workflows/monthly-investor-update.json](./workflows/monthly-investor-update.json) | Workflow: draft the monthly investor update; its first step, `check-holders`, stops the run unless someone besides the founders holds equity or a SAFE |
| [workflows/weekly-raise-review.json](./workflows/weekly-raise-review.json) | Workflow: review an open raise each week |
| [skills/fundraise](./skills/fundraise) | Skill: Run a fundraise as a bounded project in a raise record: the ask and milestone, start and stop dates, the securities exemption, materials, target investors and every meeting with its follow-up |
| [skills/stakeholder-update](./skills/stakeholder-update) | Skill: Compose a stakeholder update for audience ids from the audience catalog (EE-303), on a cadence. |
| [templates/research-program.md](./templates/research-program.md) | Template: the function's starter research program (autoresearch). Init and `naive upgrade` copy it to a venture's `programs/external-relationships.md` once, when the venture lists this function in venture.json departments and has no program; the copy is then the founder's, and only a person writes it |

## APQC processes

Every level 3 process of APQC category 12.0 (Manage External Relationships) has one workflow, named by its hierarchy id and carrying it in its `process` field, and every level 2 process group has one skill. These workflows run on request, and each waits on a meeting that walked [workflows/intake.json](./workflows/intake.json) and closed with its goal reached (EE-217).

| Process | APQC name | Workflow | Skill |
|---|---|---|---|
| 12.1.1 | Plan, build, and manage lender relations | [12-1-1-plan-build-and-manage-lender-relations.json](./workflows/12-1-1-plan-build-and-manage-lender-relations.json) | [build-investor-relationships](./skills/build-investor-relationships) |
| 12.1.2 | Plan, build, and manage analyst relations | [12-1-2-plan-build-and-manage-analyst-relations.json](./workflows/12-1-2-plan-build-and-manage-analyst-relations.json) | [build-investor-relationships](./skills/build-investor-relationships) |
| 12.1.3 | Communicate with shareholders | [12-1-3-communicate-with-shareholders.json](./workflows/12-1-3-communicate-with-shareholders.json) | [build-investor-relationships](./skills/build-investor-relationships) |
| 12.2.1 | Manage government relations | [12-2-1-manage-government-relations.json](./workflows/12-2-1-manage-government-relations.json) | [manage-government-and-industry-relationships](./skills/manage-government-and-industry-relationships) |
| 12.2.2 | Manage relations with quasi-government bodies | [12-2-2-manage-relations-with-quasi-government-bodies.json](./workflows/12-2-2-manage-relations-with-quasi-government-bodies.json) | [manage-government-and-industry-relationships](./skills/manage-government-and-industry-relationships) |
| 12.2.3 | Manage relations with trade or industry groups | [12-2-3-manage-relations-with-trade-or-industry-groups.json](./workflows/12-2-3-manage-relations-with-trade-or-industry-groups.json) | [manage-government-and-industry-relationships](./skills/manage-government-and-industry-relationships) |
| 12.2.4 | Manage lobby activities | [12-2-4-manage-lobby-activities.json](./workflows/12-2-4-manage-lobby-activities.json) | [manage-government-and-industry-relationships](./skills/manage-government-and-industry-relationships) |
| 12.3.1 | Report financial results | [12-3-1-report-financial-results.json](./workflows/12-3-1-report-financial-results.json) | [manage-relations-with-board-of-directors](./skills/manage-relations-with-board-of-directors) |
| 12.3.2 | Report audit findings | [12-3-2-report-audit-findings.json](./workflows/12-3-2-report-audit-findings.json) | [manage-relations-with-board-of-directors](./skills/manage-relations-with-board-of-directors) |
| 12.4.1 | Create ethics policies | [12-4-1-create-ethics-policies.json](./workflows/12-4-1-create-ethics-policies.json) | [manage-legal-and-ethical-issues](./skills/manage-legal-and-ethical-issues) |
| 12.4.2 | Manage corporate governance policies | [12-4-2-manage-corporate-governance-policies.json](./workflows/12-4-2-manage-corporate-governance-policies.json) | [manage-legal-and-ethical-issues](./skills/manage-legal-and-ethical-issues) |
| 12.4.3 | Develop and perform preventive law programs | [12-4-3-develop-and-perform-preventive-law-programs.json](./workflows/12-4-3-develop-and-perform-preventive-law-programs.json) | [manage-legal-and-ethical-issues](./skills/manage-legal-and-ethical-issues) |
| 12.4.4 | Ensure compliance | [12-4-4-ensure-compliance.json](./workflows/12-4-4-ensure-compliance.json) | [manage-legal-and-ethical-issues](./skills/manage-legal-and-ethical-issues) |
| 12.4.5 | Manage outside counsel | [12-4-5-manage-outside-counsel.json](./workflows/12-4-5-manage-outside-counsel.json) | [manage-legal-and-ethical-issues](./skills/manage-legal-and-ethical-issues) |
| 12.4.6 | Protect intellectual property | [12-4-6-protect-intellectual-property.json](./workflows/12-4-6-protect-intellectual-property.json) | [manage-legal-and-ethical-issues](./skills/manage-legal-and-ethical-issues) |
| 12.4.7 | Resolve disputes and litigations | [12-4-7-resolve-disputes-and-litigations.json](./workflows/12-4-7-resolve-disputes-and-litigations.json) | [manage-legal-and-ethical-issues](./skills/manage-legal-and-ethical-issues) |
| 12.4.8 | Provide legal advice/counseling | [12-4-8-provide-legal-advice-counseling.json](./workflows/12-4-8-provide-legal-advice-counseling.json) | [manage-legal-and-ethical-issues](./skills/manage-legal-and-ethical-issues) |
| 12.4.9 | Negotiate and document agreements/contracts | [12-4-9-negotiate-and-document-agreements-contracts.json](./workflows/12-4-9-negotiate-and-document-agreements-contracts.json) | [manage-legal-and-ethical-issues](./skills/manage-legal-and-ethical-issues) |
| 12.5.1 | Manage community relations | [12-5-1-manage-community-relations.json](./workflows/12-5-1-manage-community-relations.json) | [manage-public-relations-program](./skills/manage-public-relations-program) |
| 12.5.2 | Manage media relations | [12-5-2-manage-media-relations.json](./workflows/12-5-2-manage-media-relations.json) | [manage-public-relations-program](./skills/manage-public-relations-program) |
| 12.5.3 | Promote political stability | [12-5-3-promote-political-stability.json](./workflows/12-5-3-promote-political-stability.json) | [manage-public-relations-program](./skills/manage-public-relations-program) |
| 12.5.4 | Create press releases | [12-5-4-create-press-releases.json](./workflows/12-5-4-create-press-releases.json) | [manage-public-relations-program](./skills/manage-public-relations-program) |
| 12.5.5 | Issue press releases | [12-5-5-issue-press-releases.json](./workflows/12-5-5-issue-press-releases.json) | [manage-public-relations-program](./skills/manage-public-relations-program) |

Each workflow names its `goal`, what one run must make true, and the telos measure kinds it moves, which are a subset of this function's in `function.json`; `agent.md` names what the agent works toward, the routes it writes, what to do when it does not know, and when to load each skill in this module (EE-215). `node packages/naive/src/checks/check-functions.ts` fails on any drift between the three.

Each workflow's done criterion `records-valid` runs `node packages/naive/src/platform/check-records.ts "$NAIVE_VENTURE"`: it validates the business's records, the folder the handoff runner names in `NAIVE_VENTURE`, not Naive's own.

## Engines (EE-254)

Every step of these workflows names its `engine`, what decides its output: code, judge, generate or person. Each `feed-decisions` step is a judge match of findings to open decisions followed by `feed-decisions-write`, which writes them up (until 2026-11-28 the write step in these workflows also carried the id `feed-decisions`, so the judge's match could not reach it); a step whose words cite records is followed by a judge step that checks the citations. The engines were filled by `node scripts/fill-engines.ts` as a first pass for a person to review; the rules, and what `node packages/naive/src/checks/check-functions.ts` refuses, are in [the functions README](../README.md). Since EE-253 a shared judge step names its questions by path: each `feed-decisions` step reads [`feed-decisions.questions.json`](../../engine/feed-decisions.questions.json) under the `feed-decisions` detector, and a citation check, where a workflow has one, reads [`citation-check.questions.json`](../../engine/citation-check.questions.json), so the questions live in one file and `node packages/naive/src/checks/check-judges.ts` checks them.
