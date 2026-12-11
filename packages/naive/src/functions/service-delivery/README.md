# service-delivery

Up: [functions](../README.md)

## What this is

In the box this module is one function node of the 13, the root of the APQC elements beneath it (process group, process and activity) and the home of the workflows that perform them and the records they write.

The service delivery function (APQC 5.0, Deliver Services). Its governance side is service standards; its operations side is delivery runbooks and engagements. This module holds the skills, templates and frameworks Naive ships for it (EE-118 step 7). A function exists even when it ships nothing yet (EE-115), so the folder is here either way.

## Where things are

Every workflow listed below has a TypeScript module beside its JSON, `workflows/<id>.ts`, which is the source the JSON is
generated from (`node scripts/workflow-json.ts`, [`../../engine/workflow-module.ts`](../../engine/workflow-module.ts)). A module holds a code step's body as
an Effect program and a step to consider's `when` as an Effect test, so nothing judges either by reading prose.

This function has 5 code steps and 18 steps to consider. Five steps to consider now carry a test, and the other 13 keep
their prose `when`, because nothing in the business's records says whether they hold: most ask whether the founder
already works a certain way, or whether a person has the time, and no record holds either. No code step carries a body
yet. Four of the five write records (`measure-performance` in
[5-1-1](./workflows/5-1-1-establish-service-delivery-governance.json), `forecast-accuracy` in
[5-2-1](./workflows/5-2-1-manage-service-delivery-resource-demand.json), `check-against-the-promise` in
[5-3-4](./workflows/5-3-4-assure-service-delivery-system-service.json) and `confirm-delivery-per-contract` in
[5-4-3](./workflows/5-4-3-complete-service-delivery.json)), and a code body cannot write one: it settles its step as
nothing to record, and the router is out of a module's reach
([`../../engine/workflow-module.ts`](../../engine/workflow-module.ts), `scripts/dependency-rules.json`), so each of
those four stays with its agent. The fifth, `check-margin-and-capacity` in
[weekly-engagement-review](./workflows/weekly-engagement-review.json), ends in a recommendation to the founder and
reads effort spent and founder time, which no record holds, and its 35 percent margin line is a number with no record
and no venture prior behind it. The readers the tests share are in [workflow-records.ts](./workflow-records.ts), beside
the workflows and not in them, because every `.ts` file in `workflows/` must be a workflow module
(`node scripts/workflow-json.ts`).

| Path | Holds |
|---|---|
| [function.json](./function.json) | The manifest: purpose, intake, measures, capability clusters |
| [record-types.json](./record-types.json) | The record types this function defines as data (F-record-types): `service-level` (`service-delivery/service-levels/[id]`). `node scripts/record-catalog.ts` generates each one's schema, transitions block, data-model entry, route and need-now priors; edit this file, never the generated ones. |
| [agent.md](./agent.md) | The service delivery agent's instructions |
| [decisions.json](./decisions.json) | The decision matrix |
| [workflow-records.ts](./workflow-records.ts) | The readers the workflow modules share: the records in one logical folder, the business's phase, its engagements and offers, today in its own zone, and when this workflow last finished |
| [workflows/service-delivery-code-test.ts](./workflows/service-delivery-code-test.ts) | Tests every test the modules carry, on a copy of the coaching example business held in memory, for a case that holds and a case that does not, and holds each shipped JSON to its module |
| [workflows/intake.json](./workflows/intake.json) | Workflow: learn the venture's services and engagements. Its steps for records need-now suggests only after Discovery, or never, are steps to consider that name the phase they start in (check-functions.ts). Its summarize step writes decisions, so the decision it raises is the evidence the run proof reads. |
| [workflows/weekly-engagement-review.json](./workflows/weekly-engagement-review.json) | Workflow: review every engagement each week |
| [skills/engagement-delivery](./skills/engagement-delivery) | Skill: run a client engagement from statement of work to close: acceptance criteria, change requests, margin and capacity, close review and productizing |
| [checklists/vault-and-tooling-consultancy-setup.md](./checklists/vault-and-tooling-consultancy-setup.md) | Vault + Tooling Consultancy Setup Checklist |
| [templates/research-program.md](./templates/research-program.md) | Template: the function's starter research program (autoresearch). Init and `naive upgrade` copy it to a venture's `programs/service-delivery.md` once, when the venture lists this function in venture.json departments and has no program; the copy is then the founder's, and only a person writes it |

## APQC processes

Every level 3 process of APQC category 5.0 (Deliver Services) has one workflow, named by its hierarchy id and carrying it in the workflow's `process` field, and every level 2 process group has one skill, named by its steps and carrying the group id in its frontmatter `process_group`. The names are APQC's own (PCF 8.0). Each of these workflows runs on request, after the founder has walked [workflows/intake.json](./workflows/intake.json) in a meeting.

| Process | APQC name | Workflow | Skill |
|---|---|---|---|
| 5.1.1 | Establish service delivery governance | [5-1-1-establish-service-delivery-governance.json](./workflows/5-1-1-establish-service-delivery-governance.json) | [establish-service-delivery-governance-and](./skills/establish-service-delivery-governance-and) |
| 5.1.2 | Develop service delivery strategies | [5-1-2-develop-service-delivery-strategies.json](./workflows/5-1-2-develop-service-delivery-strategies.json) | [establish-service-delivery-governance-and](./skills/establish-service-delivery-governance-and) |
| 5.2.1 | Manage service delivery resource demand | [5-2-1-manage-service-delivery-resource-demand.json](./workflows/5-2-1-manage-service-delivery-resource-demand.json) | [manage-service-delivery-resources](./skills/manage-service-delivery-resources) |
| 5.2.2 | Create and manage resource plan | [5-2-2-create-and-manage-resource-plan.json](./workflows/5-2-2-create-and-manage-resource-plan.json) | [manage-service-delivery-resources](./skills/manage-service-delivery-resources) |
| 5.2.3 | Enable service delivery resources | [5-2-3-enable-service-delivery-resources.json](./workflows/5-2-3-enable-service-delivery-resources.json) | [manage-service-delivery-resources](./skills/manage-service-delivery-resources) |
| 5.3.1 | Perform service delivery system planning | [5-3-1-perform-service-delivery-system-planning.json](./workflows/5-3-1-perform-service-delivery-system-planning.json) | [manage-and-operate-service-delivery-system](./skills/manage-and-operate-service-delivery-system) |
| 5.3.2 | Perform service delivery system startup | [5-3-2-perform-service-delivery-system-startup.json](./workflows/5-3-2-perform-service-delivery-system-startup.json) | [manage-and-operate-service-delivery-system](./skills/manage-and-operate-service-delivery-system) |
| 5.3.3 | Operate service delivery system | [5-3-3-operate-service-delivery-system.json](./workflows/5-3-3-operate-service-delivery-system.json) | [manage-and-operate-service-delivery-system](./skills/manage-and-operate-service-delivery-system) |
| 5.3.4 | Assure service delivery system service | [5-3-4-assure-service-delivery-system-service.json](./workflows/5-3-4-assure-service-delivery-system-service.json) | [manage-and-operate-service-delivery-system](./skills/manage-and-operate-service-delivery-system) |
| 5.4.1 | Initiate service delivery | [5-4-1-initiate-service-delivery.json](./workflows/5-4-1-initiate-service-delivery.json) | [deliver-service-to-customer](./skills/deliver-service-to-customer) |
| 5.4.2 | Execute service delivery | [5-4-2-execute-service-delivery.json](./workflows/5-4-2-execute-service-delivery.json) | [deliver-service-to-customer](./skills/deliver-service-to-customer) |
| 5.4.3 | Complete service delivery | [5-4-3-complete-service-delivery.json](./workflows/5-4-3-complete-service-delivery.json) | [deliver-service-to-customer](./skills/deliver-service-to-customer) |

A step of one of these workflows names the APQC level 4 activity it performs in its `activity` field. A step a venture in Discovery or Validation would not do carries a `consider` block with why and when, so it is optional; 5.2.3 is mostly such steps while the founder delivers alone.

Each workflow names its `goal`, what one run must make true, and the telos measure kinds it moves, which are a subset of this function's in `function.json`; `agent.md` names what the agent works toward, the routes it writes, what to do when it does not know, and when to load each skill in this module (EE-215). `node packages/naive/src/checks/check-functions.ts` fails on any drift between the three.

Each workflow's done criterion `records-valid` runs `node packages/naive/src/platform/check-records.ts "$NAIVE_VENTURE"`: it validates the business's records, the folder the handoff runner names in `NAIVE_VENTURE`, not Naive's own.

## Engines (EE-254)

Every step of these workflows names its `engine`, what decides its output: code, judge, generate or person. Each `feed-decisions` step is a judge match of findings to open decisions followed by `feed-decisions-write`, which writes them up. The engines were filled by `node scripts/fill-engines.ts` as a first pass for a person to review; the rules, and what `node packages/naive/src/checks/check-functions.ts` refuses, are in [the functions README](../README.md). Since EE-253 a shared judge step names its questions by path: each `feed-decisions` step reads [`feed-decisions.questions.json`](../../engine/feed-decisions.questions.json) under the `feed-decisions` detector, and a citation check, where a workflow has one, reads [`citation-check.questions.json`](../../engine/citation-check.questions.json), so the questions live in one file and `node packages/naive/src/checks/check-judges.ts` checks them.
