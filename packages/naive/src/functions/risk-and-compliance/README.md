# risk-and-compliance

Up: [functions](../README.md)

## What this is

In the box this module is one function node of the 13, the root of the APQC elements beneath it (process group, process and activity) and the home of the workflows that perform them and the records they write.

The legal, risk and compliance function (APQC 11.0, Manage Enterprise Risk, Compliance, Remediation, and Resiliency). Its governance side is policies, the risk register, contract approval; its operations side is filings, contract work, privacy requests. This module holds the skills, templates and frameworks Naive ships for it (EE-118 step 7). A function exists even when it ships nothing yet (EE-115), so the folder is here either way.

## Where things are

Every workflow listed below has a TypeScript module beside its JSON, `workflows/<id>.ts`, which is the source the JSON is
generated from (`node scripts/workflow-json.ts`, [`../../engine/workflow-module.ts`](../../engine/workflow-module.ts)). `node scripts/workflow-module.ts` wrote the ones
that were JSON alone, and a step with no code body and no test goes to its engine as before.

This function has 9 code steps, of which 2 carry a body: `find-due` in the weekly compliance check, which raises every
obligation past its alert date, most urgent first, and `follow-the-risk-process` in
[11.1.2](./workflows/11-1-2-oversee-and-coordinate-enterprise-risk-management.ts), which checks that every risk of the
register carries a likelihood range, an impact range, an owner and a review date. The other 7 each write a record
(`legal/risks/[id]`, `operations/handoff/[id]`, `legal/obligations/[id]`), and a body settles its step as nothing to
record before the step reaches its engine, so a body there would drop the write: those steps keep their engine until a
code body can write through the router, which is not built. 8 of the 14 steps to consider carry a test in code, over
the business's phase, its functions, its risk register, its obligations and whether anyone is owed a report; the other
6 keep a sentence a person or the agent reads, because each asks something no record holds. The bodies and the tests
are tested by `node packages/naive/src/functions/risk-and-compliance/workflows/risk-and-compliance-code-test.ts`.

| Path | Holds |
|---|---|
| [function.json](./function.json) | The function's manifest: purpose, intake workflow, measures and capability clusters |
| [record-types.json](./record-types.json) | The record types this function defines as data (F-record-types): `policy` (`legal/policies/[id]`), `policy-exception` (`legal/policy-exceptions/[id]`), `control` (`legal/controls/[id]`), `control-test` (`legal/control-tests/[id]`), `audit` (`legal/audits/[id]`), `audit-finding` (`legal/audit-findings/[id]`), `corrective-action` (`legal/corrective-actions/[id]`), `continuity-plan` (`legal/continuity-plans/[id]`), `exercise` (`legal/exercises/[id]`), `legal-hold` (`legal/legal-holds/[id]`), `filing` (`legal/filings/[id]`), `authority-notice` (`legal/authority-notices/[id]`). `node scripts/record-catalog.ts` generates each one's schema, transitions block, data-model entry, route and need-now priors; edit this file, never the generated ones. |
| [agent.md](./agent.md) | The risk and compliance agent's instructions |
| [decisions.json](./decisions.json) | The decision matrix. It has no `security-tightening` row: the connections (`it/connections/[id]`) are the IT function's to write and this function only reads them, so a control to tighten goes to the IT agent as a handoff naming the control and the duty or risk behind it, and IT decides it ([functions/it/decisions.json](../it/decisions.json)) |
| [workflows/intake.json](./workflows/intake.json) | Workflow: learn the venture's legal duties and risks. Its steps for records need-now suggests only after Discovery, or never, are steps to consider that name the phase they start in (check-functions.ts). Its summarize step writes decisions, so the decision it raises is the evidence the run proof reads. |
| [workflows/weekly-compliance-check.json](./workflows/weekly-compliance-check.json) | Workflow: check the compliance calendar each week |
| [workflows/quarterly-risk-review.json](./workflows/quarterly-risk-review.json) | Workflow: review the risk register each quarter |
| [skills/compliance-calendar](./skills/compliance-calendar) | Skill: keep the obligations register (`legal/obligations/[id]`), raise each duty in time and record its evidence |
| [skills/risk-register](./skills/risk-register) | Skill: keep the risk register (`legal/risks/[id]`) short, owned and ranked by expected loss |
| [templates/research-program.md](./templates/research-program.md) | Template: the function's starter research program (autoresearch). Init and `naive upgrade` copy it to a venture's `programs/risk-and-compliance.md` once, when the venture lists this function in venture.json departments and has no program; the copy is then the founder's, and only a person writes it |

## APQC processes

Every level 3 process of APQC category 11.0 has one workflow, named by its hierarchy id and naming that id in its `process` field, and every level 2 process group has one skill, naming its id in the skill's `process_group` frontmatter (EE-226). These workflows are triggered on request and are locked until a meeting has walked [workflows/intake.json](./workflows/intake.json), so process work never starts before the founder has been asked. The three hand-written workflows above keep their own triggers.

| Process | APQC name | Workflow | Skill |
|---|---|---|---|
| 11.1.1 | Establish the enterprise risk framework and policies | [workflows/11-1-1-establish-the-enterprise-risk-framework-and.json](./workflows/11-1-1-establish-the-enterprise-risk-framework-and.json) | [skills/manage-enterprise-risk](./skills/manage-enterprise-risk) |
| 11.1.2 | Oversee and coordinate enterprise risk management activities | [workflows/11-1-2-oversee-and-coordinate-enterprise-risk-management.json](./workflows/11-1-2-oversee-and-coordinate-enterprise-risk-management.json) | [skills/manage-enterprise-risk](./skills/manage-enterprise-risk) |
| 11.1.3 | Manage business unit and function risk | [workflows/11-1-3-manage-business-unit-and-function-risk.json](./workflows/11-1-3-manage-business-unit-and-function-risk.json) | [skills/manage-enterprise-risk](./skills/manage-enterprise-risk) |
| 11.2.1 | Establish compliance framework and policies | [workflows/11-2-1-establish-compliance-framework-and-policies.json](./workflows/11-2-1-establish-compliance-framework-and-policies.json) | [skills/manage-compliance](./skills/manage-compliance) |
| 11.2.2 | Manage regulatory compliance | [workflows/11-2-2-manage-regulatory-compliance.json](./workflows/11-2-2-manage-regulatory-compliance.json) | [skills/manage-compliance](./skills/manage-compliance) |
| 11.3.1 | Create remediation plans | [workflows/11-3-1-create-remediation-plans.json](./workflows/11-3-1-create-remediation-plans.json) | [skills/manage-remediation-efforts](./skills/manage-remediation-efforts) |
| 11.3.2 | Contact and confer with experts | [workflows/11-3-2-contact-and-confer-with-experts.json](./workflows/11-3-2-contact-and-confer-with-experts.json) | [skills/manage-remediation-efforts](./skills/manage-remediation-efforts) |
| 11.3.3 | Identify/dedicate resources | [workflows/11-3-3-identify-dedicate-resources.json](./workflows/11-3-3-identify-dedicate-resources.json) | [skills/manage-remediation-efforts](./skills/manage-remediation-efforts) |
| 11.3.4 | Investigate legal aspects | [workflows/11-3-4-investigate-legal-aspects.json](./workflows/11-3-4-investigate-legal-aspects.json) | [skills/manage-remediation-efforts](./skills/manage-remediation-efforts) |
| 11.3.5 | Investigate damage cause | [workflows/11-3-5-investigate-damage-cause.json](./workflows/11-3-5-investigate-damage-cause.json) | [skills/manage-remediation-efforts](./skills/manage-remediation-efforts) |
| 11.3.6 | Amend or create policy | [workflows/11-3-6-amend-or-create-policy.json](./workflows/11-3-6-amend-or-create-policy.json) | [skills/manage-remediation-efforts](./skills/manage-remediation-efforts) |
| 11.4.1 | Develop the business resilience strategy | [workflows/11-4-1-develop-the-business-resilience-strategy.json](./workflows/11-4-1-develop-the-business-resilience-strategy.json) | [skills/manage-business-resiliency](./skills/manage-business-resiliency) |
| 11.4.2 | Perform continuous business operations planning | [workflows/11-4-2-perform-continuous-business-operations-planning.json](./workflows/11-4-2-perform-continuous-business-operations-planning.json) | [skills/manage-business-resiliency](./skills/manage-business-resiliency) |
| 11.4.3 | Test continuous business operations | [workflows/11-4-3-test-continuous-business-operations.json](./workflows/11-4-3-test-continuous-business-operations.json) | [skills/manage-business-resiliency](./skills/manage-business-resiliency) |
| 11.4.4 | Maintain continuous business operations | [workflows/11-4-4-maintain-continuous-business-operations.json](./workflows/11-4-4-maintain-continuous-business-operations.json) | [skills/manage-business-resiliency](./skills/manage-business-resiliency) |
| 11.4.5 | Share knowledge of specific risks across other parts of the organization | [workflows/11-4-5-share-knowledge-of-specific-risks-across-other.json](./workflows/11-4-5-share-knowledge-of-specific-risks-across-other.json) | [skills/manage-business-resiliency](./skills/manage-business-resiliency) |

Each workflow names its `goal`, what one run must make true, and the telos measure kinds it moves, which are a subset of this function's in `function.json`; `agent.md` names what the agent works toward, the routes it writes, what to do when it does not know, and when to load each skill in this module (EE-215). `node packages/naive/src/checks/check-functions.ts` fails on any drift between the three.

Each workflow's done criterion `records-valid` runs `node packages/naive/src/platform/check-records.ts "$NAIVE_VENTURE"`: it validates the business's records, the folder the handoff runner names in `NAIVE_VENTURE`, not Naive's own.

## Engines (EE-254)

Every step of these workflows names its `engine`, what decides its output: code, judge, generate or person. Each `feed-decisions` step is a judge match of findings to open decisions followed by `feed-decisions-write`, which writes them up; a step whose words cite records is followed by a judge step that checks the citations. The engines were filled by `node scripts/fill-engines.ts` as a first pass for a person to review; the rules, and what `node packages/naive/src/checks/check-functions.ts` refuses, are in [the functions README](../README.md). Since EE-253 a shared judge step names its questions by path: each `feed-decisions` step reads [`feed-decisions.questions.json`](../../engine/feed-decisions.questions.json) under the `feed-decisions` detector, and a citation check, where a workflow has one, reads [`citation-check.questions.json`](../../engine/citation-check.questions.json), so the questions live in one file and `node packages/naive/src/checks/check-judges.ts` checks them.

Since EE-263 `weekly-compliance-check` asks a judge step, `catch-new`, which duties each new lease or grant creates, and `catch-new-write` is a person's; every due date is code (`packages/naive/src/engine/weekly-judges.ts`).
